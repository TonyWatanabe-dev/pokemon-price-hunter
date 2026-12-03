// Fila de leitura manual a partir das pistas de canais públicos do Telegram (#anjostcg e afins).
// Para que serve: com a API do Mercado Livre barrada, uma pista do ML não pode ser conferida pela API e fica como
// "PISTA (NÃO VERIFICADA)", fora do site e do ranking. Esta ferramenta lê a prévia pública do canal, identifica o
// produto no catálogo, segue o link curto do post só até descobrir o anúncio de destino (URL limpa, sem nenhum
// parâmetro — mesma regra de src/pistas-destino.js, decisão do dono de 17/10/2026) e devolve a fila de anúncios para
// leitura manual de preço/estoque no navegador. O link de afiliado de quem postou NUNCA é guardado nem publicado;
// a coluna "link" só diz se o anúncio já tem link do dono em config/affiliates.json.
// SOMENTE LEITURA: não grava no banco, não altera config e não publica nada. A gravação segue pelo fluxo normal
// (config/afiliados/ml-leituras.json + tools/captura-importar.mjs).
// Uso: node tools/pistas-fila-leitura.mjs [--canal anjostcg] [--horas 72] [--loja mercadolivre] [--json] [--out fila.json]
//   --canal  repetível; sem nenhum, usa os canais de config/pistas.json
//   --horas  idade máxima do post (padrão: horasMaximas de config/pistas.json, ou 72)
//   --loja   repetível; filtra o destino (mercadolivre, amazon, shopee). Padrão: todas.
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { get } from '../src/http.js';
import { guard } from '../src/adapters/common.js';
import { parseTelegram, channelOf, firstPrice } from '../src/tips.js';
import { matchProduct } from '../src/match.js';
import { resolverDestino } from '../src/pistas-destino.js';

export const HORAS_PADRAO = 72;
const LOJAS = new Set(['mercadolivre', 'amazon', 'shopee']);
const readJson = (rel, fb) => { try { return JSON.parse(fs.readFileSync(new URL(rel, import.meta.url), 'utf8')); } catch { return fb; } };
const brl = (n) => (n == null ? '—' : `R$ ${n.toFixed(2).replace('.', ',')}`);

/** Idade do post em horas, ou null quando a data é ilegível (mesma leniência de src/tips.js: futuro > 1 h não vale). */
export function horasDoPost(tip, nowMs) {
  const t = Date.parse(tip?.postedAt ?? '');
  if (!Number.isFinite(t) || t > nowMs + 3600e3) return null;
  return (nowMs - t) / 36e5;
}

/** Pistas dentro da janela, produto identificado pelo catálogo. Sem rede. */
export function prepararPistas(tips, catalog, { now = Date.now(), horas = HORAS_PADRAO } = {}) {
  const out = [];
  for (const t of tips) {
    if (t.expired) continue;
    const h = horasDoPost(t, now);
    if (h == null || h > horas) continue;
    const m = matchProduct({ title: t.title }, catalog) || {};
    const alt = !m.productId && t.text ? matchProduct({ title: t.text.split('\n').slice(0, 3).join(' ') }, catalog) : null;
    const best = m.productId ? m : alt?.productId ? alt : m;
    out.push({
      key: t.key, canal: t.source, postUrl: t.postUrl, titulo: t.title,
      precoPostado: t.price ?? firstPrice(t.text || '') ?? null, horas: Math.round(h * 10) / 10,
      productId: best.productId || null, produto: best.product?.name || null, confianca: best.confidence || 0,
      linkPost: t.url,
    });
  }
  return out.sort((a, b) => a.horas - b.horas);
}

/** Segue o link de cada pista até o anúncio (URL limpa). Rede: só redirecionamentos, como src/pistas-destino.js. */
export async function resolverFila(pistas, { fetch = globalThis.fetch, lojas = null, log = () => {} } = {}) {
  const fila = [];
  for (const p of pistas) {
    let destino = null, erro = null;
    try { const r = await resolverDestino(p.linkPost, { fetch }); if (r?.erro) erro = r.erro; else destino = r; }
    catch (e) { erro = String(e?.message || e).slice(0, 120); }
    if (erro) log(`[fila] ${p.key}: ${erro}`);
    if (lojas && !(destino && lojas.has(destino.loja))) continue; // com --loja, destino errado ou não resolvido fica fora
    const { linkPost, ...resto } = p; // o link do post (afiliado de quem postou) não entra na fila
    fila.push({ ...resto, loja: destino?.loja || null, anuncioId: destino?.id || null, url: destino?.url || null, erro });
  }
  return fila;
}

/** Marca quais anúncios já têm link de afiliado do dono (config/affiliates.json). Sem rede. */
export function marcarLinkDoDono(fila, afiliados) {
  const anuncios = afiliados?.mercadolivre?.anuncios || {};
  return fila.map((f) => ({ ...f, linkDono: f.loja === 'mercadolivre' && f.anuncioId ? !!anuncios[f.anuncioId] : null }));
}

export function markdown(rep) {
  const l = [`# Fila de leitura — pistas (${rep.geradoEm})`, '', `Canais: ${rep.canais.join(', ') || '—'} · janela: ${rep.horas} h · pistas na janela: ${rep.pistas} · na fila: ${rep.fila.length}`, ''];
  if (rep.falhas.length) l.push('Canais com falha: ' + rep.falhas.map((f) => `${f.source} (${f.reason})`).join('; '), '');
  if (!rep.fila.length) l.push('Nada para ler.');
  else {
    l.push('| h | loja | anúncio | preço postado | produto | link do dono | url |', '|--:|---|---|--:|---|---|---|');
    for (const f of rep.fila) {
      const link = f.linkDono === null ? '—' : f.linkDono ? 'tem' : '**FALTA**';
      l.push(`| ${f.horas} | ${f.loja || '?'} | ${f.anuncioId || (f.erro ? 'erro: ' + f.erro : '?')} | ${brl(f.precoPostado)} | ${f.produto || '**sem match**'} | ${link} | ${f.url || ''} |`);
    }
  }
  return l.join('\n') + '\n';
}

/** Prévia pública do canal, respeitando robots.txt. Injetável nos testes para não tocar a rede. */
export async function lerCanalTelegram(ch) {
  const url = `https://t.me/s/${ch}`;
  await guard(url);
  const r = await get(url);
  if (!/tgme_widget_message/.test(r.text)) throw new Error('canal privado, grupo ou nome errado (só canais públicos têm prévia)');
  return r.text;
}

export async function main(argv = process.argv.slice(2), { fetch = globalThis.fetch, lerCanal = lerCanalTelegram, log = (s) => process.stdout.write(s), now = Date.now() } = {}) {
  const conhecidas = new Set(['--canal', '--horas', '--loja', '--json', '--out']);
  for (const a of argv) if (a.startsWith('--') && !conhecidas.has(a)) throw new Error(`argumento desconhecido: ${a}`);
  const valores = (flag) => argv.flatMap((a, i) => (a === flag && argv[i + 1] ? [argv[i + 1]] : []));
  const cfg = readJson('../config/pistas.json', {});
  const canais = (valores('--canal').length ? valores('--canal') : cfg.telegram || []).map(channelOf).filter((c) => /^[A-Za-z0-9_]{4,}$/.test(c));
  if (!canais.length) throw new Error('nenhum canal válido (use --canal <@canal> ou configure config/pistas.json)');
  const hArg = Number(valores('--horas')[0]);
  const horas = Number.isFinite(hArg) && hArg > 0 ? hArg : Number(cfg.horasMaximas) || HORAS_PADRAO;
  const pedidas = valores('--loja').map((s) => s.toLowerCase());
  for (const l of pedidas) if (!LOJAS.has(l)) throw new Error(`loja desconhecida: ${l} (use ${[...LOJAS].join(', ')})`);
  const lojas = pedidas.length ? new Set(pedidas) : null;

  const catalog = readJson('../config/catalog.json', { products: [] });
  const tips = []; const falhas = [];
  for (const ch of canais) {
    try { tips.push(...parseTelegram(await lerCanal(ch), ch)); }
    catch (e) { falhas.push({ source: '@' + ch, reason: String(e?.message || e).slice(0, 120) }); }
  }
  const pistas = prepararPistas(tips, catalog, { now, horas });
  const fila = marcarLinkDoDono(await resolverFila(pistas, { fetch, lojas }), readJson('../config/affiliates.json', {}));
  const rep = { geradoEm: new Date(now).toISOString(), canais, horas, pistas: pistas.length, falhas, fila };
  const out = valores('--out')[0];
  if (out) fs.writeFileSync(out, JSON.stringify(rep, null, 2) + '\n');
  log(argv.includes('--json') ? JSON.stringify(rep, null, 2) + '\n' : markdown(rep));
  return rep;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((e) => { console.error(`Fila não gerada: ${String(e?.message || e).slice(0, 200)}`); process.exitCode = 1; });
}
