#!/usr/bin/env node
// WhatsApp do TCG Price Hunter (#690) — automação NÃO oficial (Baileys, sessão de "aparelho conectado"), por decisão
// do proprietário em 14/10/2026 ("sim, assumo o risco"). O número do bot é admin do grupo; o proprietário também.
//
//   parear — liga o número ao bot: imprime um código de pareamento (WhatsApp → Aparelhos conectados → Conectar com
//            número de telefone), espera a conexão e salva a sessão CIFRADA (AES-256-GCM, chave SOCIAL_WHATSAPP_CHAVE).
//   enviar — uma rodada: restaura a sessão, confere o grupo pelo título exato, planeja com REGRAS_WHATSAPP (15 min entre
//            mensagens desde 02/11, 1 por rodada, teto de 70/24 h, madrugada só novidades, afiliada volta após 6 h) sobre a fila
//            candidatosWhatsApp (só afiliado, só promoção, revezando ML/Shopee/Amazon), posta e salva a sessão.
// A biblioteca Baileys é instalada só no workflow (npm install --no-save); aqui é importada dinamicamente.
// Uso: node tools/social-whatsapp.mjs parear --sessao arq --numero 5511...
//      node tools/social-whatsapp.mjs enviar --sessao arq --state state.json --diario diario.json --titulo "..." [--card-dir dir]
//           [--shopee leitura.json] [--amazon leitura.json] [--ml leitura.json]
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { candidatos, gerarCard, carregarCupons, fotoAcervo } from './social-telegram-piloto.mjs';
import { linhaCupomComPreco } from '../src/agents/social/cupons.js';
import { loadAffiliates, mlListingId } from '../api/_lib/affiliates.mjs';
import { ofertasExternas, candidatoExterno, intercalar, lerLeituras, horasExternas } from '../src/agents/social/externas.js';
import { focoEconomia, ordenarPorEconomia, padroesFoco } from '../src/agents/social/economia.js';
import { comLinksSociais } from '../src/agents/social/afiliados-links.js';
import { candidatosCampanha, fotoDoAnuncio, lerCampanha } from '../src/agents/social/blackfriday.js';
import { planejar, registrar, REGRAS_WHATSAPP } from '../src/agents/social/auto.js';
import { legendaWhatsApp, cifrarSessao, decifrarSessao, acharGrupo } from '../src/agents/social/whatsapp.js';

const OPCOES = ['--sessao', '--numero', '--state', '--diario', '--titulo', '--card-dir', '--shopee', '--amazon', '--ml', '--tentativas'];
export function lerArgs(argv) {
  const o = { modo: argv[0] };
  if (!['parear', 'enviar'].includes(o.modo)) throw new Error('modo deve ser parear|enviar');
  for (let i = 1; i < argv.length; i += 2) {
    const a = argv[i]; const v = argv[i + 1];
    if (!OPCOES.includes(a)) throw new Error(`argumento desconhecido: ${a}`);
    if (v === undefined || v.startsWith('--')) throw new Error(`${a} exige valor`);
    o[a.slice(2).replace('-d', 'D')] = v;
  }
  if (!o.sessao) throw new Error('--sessao é obrigatório');
  if (o.modo === 'parear' && !/^55\d{10,11}$/.test(o.numero || '')) throw new Error('--numero no formato 55DDDNUMERO');
  if (o.tentativas != null && !(Number(o.tentativas) > 0)) throw new Error('--tentativas deve ser um número maior que zero');
  if (o.modo === 'enviar') for (const k of ['state', 'diario', 'titulo']) if (!o[k]) throw new Error(`--${k} é obrigatório`);
  return o;
}

/** Último recurso para a imagem do post (09/12/2026: "estão faltando as imagens quando são publicadas nos grupos"): produto na
 *  lista de recorte ruim (config/social-sem-recorte.json) só tem a foto original da loja, e quando ela não baixa (link
 *  morto, bloqueio de IP) o post saía só texto. Se o acervo tem a foto revisada do produto (assets/social/produtos), ela
 *  vira JPEG sobre fundo branco e vai sem card. Devolve Uint8Array ou null; nunca lança. */
export function fotoAcervoJpeg(productId, saida, { run = spawnSync, dir } = {}) {
  try {
    const f = dir === undefined ? fotoAcervo(productId) : fotoAcervo(productId, dir);
    if (!f) return null;
    const py = 'import sys\nfrom PIL import Image\nim=Image.open(sys.argv[1]).convert("RGBA")\nbg=Image.new("RGB",im.size,(255,255,255))\nbg.paste(im,mask=im.split()[3])\nbg.thumbnail((1080,1080))\nbg.save(sys.argv[2],"JPEG",quality=90)';
    const x = run(process.env.SOCIAL_PYTHON || 'python3', ['-c', py, f, saida], { encoding: 'utf8', timeout: 60000 });
    return x.status === 0 && fs.existsSync(saida) ? new Uint8Array(fs.readFileSync(saida)) : null;
  } catch { return null; }
}

/** Fila do WhatsApp (02/11/2026, pedido do dono): só link de afiliado, só promoção, revezando ML → Shopee → Amazon.
 *  ML: ofertas do robô com afiliado abaixo do preço sugerido da Copag (discount) ou da média do mercado (vsMarket),
 *  maior desconto primeiro, um anúncio por produto.
 *  Shopee/Amazon: leituras manuais das últimas 24 h que são promoção (src/agents/social/externas.js); os arquivos vêm
 *  de --shopee/--amazon, passados pelo workflow (sem eles, só ML).
 *  ML fora do catálogo (06/11): planilha do dono via --ml, mesma regra; anúncio que o robô ou a campanha já têm não repete.
 *  SOCIAL_EXTERNAS=0 desliga Shopee/Amazon. A comissão não muda a ordem: dentro de cada loja vale o desconto. */
const promocao = (o) => Math.max(o?.discount ?? 0, o?.vsMarket ?? 0);
//  Black Friday (02/11/2026, pedido do dono: "quero priorizar elas"; só selado original e preço bom, sem carta avulsa):
//  a campanha de config/social-black-friday.json vem na frente — primeiro as com selo BLACK FRIDAY, maior desconto primeiro; as demais da campanha entram no
//  revezamento junto com ML/Shopee/Amazon. SOCIAL_BLACKFRIDAY=0 desliga. Fora da validade (24 h) a campanha some sozinha.
function filaWhatsApp(state, { now, env = {}, afiliados = {}, leituras = { shopee: [], amazon: [], ml: [] }, campanha = lerCampanha() } = {}) {
  const camp = candidatosCampanha(campanha, { now: now ?? Date.now(), env, state });   // só selado original com preço bom (02/11)
  const bf = camp.filter((c) => c.blackFriday); const campResto = camp.filter((c) => !c.blackFriday);
  const ml = candidatos(state, { now, env, afiliados, limite: 300 })
    .filter((c) => c.afiliado === true && promocao(c.oferta) > 0)
    .sort((a, b) => promocao(b.oferta) - promocao(a.oferta))
    .filter((c, i, l) => l.findIndex((x) => x.oferta.productId === c.oferta.productId) === i);   // um anúncio por produto
  // anúncio que já está na campanha não sai duplicado pela fila do robô
  const naCampanha = new Set(camp.map((c) => c.itemMl));
  const mlSemDup = ml.filter((c) => !naCampanha.has(mlListingId(c.oferta?.url)));
  if (env.SOCIAL_EXTERNAS === '0') return [...bf, ...intercalar(mlSemDup, campResto)];
  // produto que a campanha já leva naquela loja não sai de novo pela leitura manual (06/11: campanha com Shopee/Amazon)
  const campLoja = new Set(camp.map((c) => `${c.loja}|${c.oferta?.productId}`));
  // Janela das leituras manuais: 48 h enquanto a API do ML está barrada (JANELA_ML_BARRADO), 24 h fora disso.
  const agoraExt = now ?? Date.now();
  const hEnv = Number(env.SOCIAL_EXTERNAS_HORAS);
  const maxHoras = Number.isFinite(hEnv) && hEnv > 0 ? hEnv : horasExternas(agoraExt);
  const ext = ofertasExternas({ ...leituras, products: state.products, offers: state.offers, now: agoraExt, maxHoras }).map((o) => candidatoExterno(o, { now: agoraExt }))
    .filter((c) => !campLoja.has(`${c.loja}|${c.oferta?.productId}`));
  const doRobo = new Set([...naCampanha, ...ml.map((c) => mlListingId(c.oferta?.url))]);
  const mlPlanilha = ext.filter((c) => c.loja === 'mercadolivre' && !doRobo.has(c.itemMl));
  return [...bf, ...intercalar(mlSemDup, campResto, ext.filter((c) => c.loja === 'shopee'), ext.filter((c) => c.loja === 'amazon'), mlPlanilha)];
}

/** Fila do WhatsApp com o foco em economia (03/11/2026, src/agents/social/economia.js): só blister duplo/triplo/quádruplo
 *  até R$ 100 (SOCIAL_PRECO_MAX) e pelo menos 5% abaixo do sugerido Copag ou da média do mercado (SOCIAL_ECONOMIA_MIN),
 *  com "De X por Y"; lacrado de caixa (booster box, combo, ETB, box/coleção, lata) com 15%+ de desconto e até R$ 700
 *  (SOCIAL_DESCONTO_LACRADO, SOCIAL_PRECO_MAX_LACRADO, pedido do dono em 04/12/2026); qualquer outro produto só com 20%+
 *  de desconto e até R$ 250 (SOCIAL_DESCONTO_FORTE, SOCIAL_PRECO_MAX_FORTE).
 *  Fora da janela da Black Friday a fila reveza as categorias (blister, lacrado, outros) a partir do maior desconto, para
 *  o grupo não ver só blister (pedido do dono em 04/12/2026).
 *  Na janela da Black Friday (25/11 a 01/12/2026, economia.js) o padrão é R$ 150 / 12% / R$ 400 e depois volta sozinho;
 *  SOCIAL_FOCO_BF=0 desliga a janela.
 *  Só link de afiliado do dono (ML, Shopee, Amazon). Ordem (04/11): Black Friday primeiro, depois maior desconto e maior
 *  economia em reais (outra loja só passa na frente com desconto a até 5 pontos do melhor), baralho no fim. SOCIAL_FOCO=0 volta à fila completa. */
export function candidatosWhatsApp(state, opts = {}) {
  const lista = filaWhatsApp(state, opts); const env = opts.env || {};
  if (env.SOCIAL_FOCO === '0') return lista;
  const num = (v, d) => { const n = Number(v); return v != null && v !== '' && Number.isFinite(n) && n > 0 ? n : d; };
  const produtos = new Map((state?.products || []).map((p) => [p.id, p]));
  // 25/11/2026 (pedido do dono): na semana da Black Friday o padrão do foco é mais folgado (padroesFoco); as variáveis
  // SOCIAL_* continuam valendo mais que ele e SOCIAL_FOCO_BF=0 volta ao padrão de sempre.
  const p0 = env.SOCIAL_FOCO_BF === '0' ? padroesFoco(0) : padroesFoco(opts.now ?? Date.now());
  const cfg = { produtos, precoMax: num(env.SOCIAL_PRECO_MAX, p0.precoMax), economiaMin: num(env.SOCIAL_ECONOMIA_MIN, p0.economiaMin),
    descontoForte: num(env.SOCIAL_DESCONTO_FORTE, p0.descontoForte), precoMaxForte: num(env.SOCIAL_PRECO_MAX_FORTE, p0.precoMaxForte),
    descontoLacrado: num(env.SOCIAL_DESCONTO_LACRADO, p0.descontoLacrado), precoMaxLacrado: num(env.SOCIAL_PRECO_MAX_LACRADO, p0.precoMaxLacrado),
    desconto30: num(env.SOCIAL_DESCONTO_30, p0.desconto30), precoMax30: num(env.SOCIAL_PRECO_MAX_30, p0.precoMax30) };
  const fila = ordenarPorEconomia(lista.map((c) => focoEconomia(c, cfg)).filter(Boolean));
  if (env.SOCIAL_CUPONS === '0') return fila;
  return fila.map((c) => comCupom(c, opts.cupons ?? carregarCupons(), opts.now ?? Date.now()));
}

/** 13/11/2026 (pedido do dono): todo post leva o melhor cupom vigente da loja e o preço que sai com ele; sem cupom que
 *  sirva, nenhuma linha de cupom (a dica antiga do ML e a linha de cupom da campanha saem, para não haver duas). */
export function comCupom(c, cupons, now) {
  const loja = c.loja || c.oferta?.storeId; const preco = c.preco ?? c.oferta?.price;
  const linha = linhaCupomComPreco({ loja, preco, seller: c.oferta?.seller ?? null }, cupons, now);
  let texto = String(c.item?.texto ?? '').replace(/\n🎟️[^\n]*/g, '').replace(/\n➡️[^\n]*/g, '');
  if (linha) texto = texto.replace(/(\n💰[^\n]*|\nPor <b>[^\n]*)(?![\s\S]*\n(?:💰|Por <b>))/, `$1\n${linha}`);
  return { ...c, item: { ...c.item, texto }, cupom: linha ? true : false };
}


const lerJson = (f, padrao) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return padrao; } };
const pastaTemp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'wa-'));
function despejar(arquivos, dir) { for (const [n, c] of Object.entries(arquivos)) if (!n.includes('/') && !n.startsWith('.')) fs.writeFileSync(path.join(dir, n), c); }
function recolher(dir) { return Object.fromEntries(fs.readdirSync(dir).map((n) => [n, fs.readFileSync(path.join(dir, n), 'utf8')])); }

/**
 * Versão do WhatsApp Web que o cliente vai anunciar. O Baileys traz uma versão fixa embutida, e quando o WhatsApp para de
 * aceitá-la toda conexão morre com "conexão fechada (código 405)" — foi o que derrubou o grupo em 02/12/2026, inclusive o
 * pareamento. Buscar a versão atual na hora resolve sem depender de a biblioteca ser republicada. Se a busca falhar,
 * seguimos com a versão embutida: melhor tentar do que não enviar.
 */
export async function versaoWA(b, { log = () => {} } = {}) {
  try {
    const { version, isLatest } = await b.fetchLatestBaileysVersion();
    if (!Array.isArray(version)) return {};
    log(`WhatsApp Web ${version.join('.')}${isLatest ? '' : ' (a biblioteca conhece uma mais nova)'}`);
    return { version };
  } catch (e) {
    log(`não deu para buscar a versão do WhatsApp Web (${e?.message || e}); usando a embutida no Baileys`);
    return {};
  }
}

/** Conexão real (Baileys). Devolve { sock, aberta: Promise, fechar() }. Reconecta uma vez em "restart required". */
export async function conectarBaileys(dir, { aoCodigo, numero, timeoutMs = 90000, log = () => {} } = {}) {
  const b = await import('@whiskeysockets/baileys');
  const pino = (await import('pino')).default;
  const makeWASocket = b.default || b.makeWASocket;
  const { version } = await versaoWA(b, { log });
  const { state, saveCreds } = await b.useMultiFileAuthState(dir);
  let sock; let pediuCodigo = false;
  const abrir = () => new Promise((resolve, reject) => {
    sock = makeWASocket({ auth: state, logger: pino({ level: 'silent' }), browser: b.Browsers.ubuntu('Chrome'), markOnlineOnConnect: false, syncFullHistory: false, ...(version ? { version } : {}) });
    sock.ev.on('creds.update', saveCreds);
    const t = setTimeout(() => reject(new Error('tempo esgotado esperando a conexão com o WhatsApp')), timeoutMs);
    sock.ev.on('connection.update', async (u) => {
      if (u.qr && numero && !pediuCodigo && !state.creds.registered) {
        pediuCodigo = true;
        try { aoCodigo?.(await sock.requestPairingCode(numero)); } catch (e) { clearTimeout(t); reject(e); }
      }
      if (u.connection === 'open') { clearTimeout(t); resolve(); }
      if (u.connection === 'close') {
        clearTimeout(t);
        const code = u.lastDisconnect?.error?.output?.statusCode;
        if (code === b.DisconnectReason.restartRequired) abrir().then(resolve, reject);
        else reject(new Error(`conexão fechada (código ${code ?? 'desconhecido'})`));
      }
    });
  });
  await abrir();
  return { sock: () => sock, fechar: async () => { try { await sock.end(undefined); } catch { /* já fechada */ } } };
}

export async function main(argv = process.argv.slice(2), env = process.env, io = { log: console.log, error: console.error },
  { conectar = conectarBaileys, fetchFn = globalThis.fetch, now = Date.now, esperar = (ms) => new Promise((r) => setTimeout(r, ms)),
    carregarAfiliados = loadAffiliates, leituras: leiturasFixas = null } = {}) {
  let o; try { o = lerArgs(argv); } catch (e) { io.error(e.message); return 1; }
  const segredo = env.SOCIAL_WHATSAPP_CHAVE || '';
  const dir = pastaTemp();
  let con = null;
  const salvar = () => { fs.writeFileSync(o.sessao, cifrarSessao(recolher(dir), segredo)); };
  try {
    if (o.modo === 'parear') {
      if (!segredo) { io.error('SOCIAL_WHATSAPP_CHAVE ausente'); return 2; }
      // O WhatsApp derruba a conexão (408) uns 2 min e meio depois de emitir o código, e aí o job inteiro falhava: na
      // prática não dava tempo de pegar o código no log e digitar no celular (03/12/2026). Agora o job pede um código
      // novo a cada expiração, até TENTATIVAS vezes, sem precisar disparar o workflow de novo.
      const tentativas = Math.max(1, Number(o.tentativas) || 5);
      for (let i = 1; i <= tentativas; i += 1) {
        try {
          con = await conectar(dir, { numero: o.numero, timeoutMs: 4 * 60e3, log: (m) => io.log(m),
            aoCodigo: (c) => io.log(`## Código de pareamento (${i} de ${tentativas}): \`${c}\`\n\nNo celular do número do bot: WhatsApp → Aparelhos conectados → Conectar aparelho → Conectar com número de telefone. Vale uns 2 minutos; se expirar, este mesmo job emite outro.`) });
          break;
        } catch (e) {
          const expirou = /código 408|tempo esgotado/i.test(String(e?.message));
          try { await con?.fechar?.(); } catch { /* nem abriu */ }
          con = null;
          if (!expirou || i === tentativas) {
            io.error(expirou ? `os ${tentativas} códigos expiraram sem ser digitados; rode o pareamento de novo com o celular já na tela de "Conectar com número de telefone"` : e.message);
            return 2;
          }
          io.log(`\nO código ${i} expirou sem ser digitado. Pedindo outro…`);
          await esperar(2000);
        }
      }
      await esperar(8000);                                  // deixa a sessão sincronizar as chaves antes de salvar
      const grupos = await con.sock().groupFetchAllParticipating();
      io.log(`\n**Conectado.** Grupos visíveis: ${Object.values(grupos).map((g) => `"${g.subject}"`).join(', ') || '(nenhum)'}`);
      salvar();
      return 0;
    }
    if (env.SOCIAL_ENABLED !== '1' || env.SOCIAL_WHATSAPP_AUTO !== '1') { io.log('WhatsApp automático desligado (SOCIAL_ENABLED/SOCIAL_WHATSAPP_AUTO).'); return 0; }
    if (!segredo) { io.error('SOCIAL_WHATSAPP_CHAVE ausente'); return 2; }
    if (!fs.existsSync(o.sessao)) { io.error('sessão do WhatsApp não encontrada: rode o workflow de pareamento'); return 2; }
    despejar(decifrarSessao(fs.readFileSync(o.sessao), segredo), dir);
    const state = lerJson(o.state, null);
    if (!state) { io.error('state.json ilegível'); return 1; }
    let afiliados = {}; try { afiliados = carregarAfiliados(); } catch { /* links originais */ }
    const diario = lerJson(o.diario, []);
    const leituras = leiturasFixas ?? lerLeituras(o.shopee ? lerJson(o.shopee, null) : null, o.amazon ? lerJson(o.amazon, null) : null, o.ml ? lerJson(o.ml, null) : null);
    let lista = candidatosWhatsApp(state, { now: now(), env, afiliados, leituras });
    let plano = planejar(lista, Array.isArray(diario) ? diario : [], { now: now(), regras: REGRAS_WHATSAPP });
    if (plano.enviar.length) {   // só resolve os links curtos de afiliado quando há o que postar (ordem: afiliado primeiro)
      afiliados = await comLinksSociais(afiliados, fetchFn);
      lista = candidatosWhatsApp(state, { now: now(), env, afiliados, leituras });
      plano = planejar(lista, Array.isArray(diario) ? diario : [], { now: now(), regras: REGRAS_WHATSAPP });
    }
    io.log(`## WhatsApp automático\n\nElegíveis agora: ${lista.length} · nesta rodada: ${plano.enviar.length} (${plano.motivo})`);
    if (!plano.enviar.length) return 0;                     // não conecta à toa
    // Prepara cards e fotos ANTES de conectar: o card pode levar mais de um minuto (modelo de recorte) e o WhatsApp
    // derruba conexão ociosa ("Connection Closed"). Conectado, só confere o grupo e posta.
    const prontos = [];
    for (const [i, c] of plano.enviar.entries()) {
      if (!c.foto && c.itemMl) c.foto = await fotoDoAnuncio(c.itemMl, fetchFn);   // campanha: foto do próprio anúncio
      let img = o.cardDir && c.foto ? await gerarCard(c.foto, path.join(o.cardDir, `wa-card-${i}.jpg`), fetchFn, undefined, c.oferta?.productId, undefined, { tema: c.tema }) : null;
      if (!img && c.foto) { try { const r = await fetchFn(c.foto, { signal: AbortSignal.timeout(15000) }); if (r.ok) img = new Uint8Array(await r.arrayBuffer()); } catch { /* sem foto */ } }
      if (!img) img = fotoAcervoJpeg(c.oferta?.productId, path.join(o.cardDir || os.tmpdir(), `wa-acervo-${i}.jpg`));
      const caption = legendaWhatsApp(c.item.texto);
      prontos.push({ c, msg: img ? { image: Buffer.from(img), caption } : { text: caption } });
    }
    // Uma reconexão se a conexão cair logo depois de abrir (comum na 1ª conexão após o pareamento).
    const tentar = async (fn) => {
      try { return await fn(); } catch (e) {
        if (!/connection closed|conexão fechada/i.test(String(e?.message))) throw e;
        await con.fechar(); await esperar(3000); con = await conectar(dir, {});
        return fn();
      }
    };
    con = await conectar(dir, {});
    await esperar(2000);
    const jid = acharGrupo(await tentar(() => con.sock().groupFetchAllParticipating()), o.titulo);
    if (!jid) { io.error(`envio recusado: grupo "${o.titulo}" não encontrado (ou mais de um com esse nome)`); salvar(); return 2; }
    const feitos = [];
    for (const { c, msg } of prontos) {
      const r = await tentar(() => con.sock().sendMessage(jid, msg));
      feitos.push({ ofertaId: c.item.ofertaId, afiliado: c.afiliado === true, at: new Date(now()).toISOString(), messageId: r?.key?.id ?? null });
      fs.writeFileSync(o.diario, JSON.stringify(registrar(Array.isArray(diario) ? diario : [], feitos, { now: now(), regras: REGRAS_WHATSAPP })));
      io.log(`- enviado \`${c.item.ofertaId}\`${c.blackFriday ? ' · Black Friday' : ''}${msg.image ? ' · com imagem' : ' · só texto'}`);
    }
    await esperar(3000);
    salvar();
    return 0;
  } catch (e) {
    io.error(`WhatsApp: ${String(e?.message || e).slice(0, 300)}`);
    io.log(`WhatsApp: ${String(e?.message || e).slice(0, 300)}`);
    // Não persistir credenciais após falha: a conexão pode ter invalidado ou parcialmente atualizado a sessão.
    // O cache anterior válido deve permanecer como fonte de recuperação.
    return 1;
  } finally {
    if (con) await con.fechar();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === fs.realpathSync(process.argv[1])) process.exitCode = await main();
