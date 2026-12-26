// Lote do dia da extensão (funções puras, sem chrome.*): acumula por loja com dedupe por id (o último vence), monta o arquivo no
// formato do favorito e decide quando gravar (no máximo 1 gravação por loja a cada 30 s). Usado pelo service worker e pelos testes.
const LOJAS = ['mercadolivre', 'shopee', 'amazon'];
const NOMES = { mercadolivre: 'Mercado Livre', shopee: 'Shopee', amazon: 'Amazon' };
const INTERVALO_GRAVACAO_MS = 30000;

function dia(d) {
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}
function loteVazio(diaAtual) {
  return { dia: diaAtual, lojas: {} };
}
function itemValido(i) {
  return !!(i && typeof i.id === 'string' && i.id && typeof i.titulo === 'string' && i.titulo && Number(i.preco) > 0);
}
// Devolve o lote novo (não altera o recebido). Lote de outro dia recomeça vazio.
function acumular(lote, loja, itens, diaAtual) {
  if (!LOJAS.includes(loja)) return lote;
  const base = lote && lote.dia === diaAtual ? lote : loteVazio(diaAtual);
  const atual = base.lojas[loja] || { itens: {}, sujo: false, gravadoEm: null };
  const mapa = { ...atual.itens };
  let mudou = false;
  for (const i of itens || []) {
    if (!itemValido(i)) continue;
    // A busca da Amazon/Shopee não traz o vendedor: a releitura não apaga o que a página do produto já informou.
    const novo = i.vendedor || !(mapa[i.id] && mapa[i.id].vendedor) ? i : { ...i, vendedor: mapa[i.id].vendedor };
    if (JSON.stringify(mapa[i.id]) !== JSON.stringify(novo)) mudou = true;
    mapa[i.id] = novo;
  }
  return { dia: base.dia, lojas: { ...base.lojas, [loja]: { itens: mapa, sujo: atual.sujo || mudou, gravadoEm: atual.gravadoEm } } };
}
function total(lote, loja) {
  return lote && lote.lojas && lote.lojas[loja] ? Object.keys(lote.lojas[loja].itens).length : 0;
}
function montarArquivo(lote, loja) {
  return { versao: 1, loja, origem: 'extensao', itens: Object.values(lote.lojas[loja].itens) };
}
function nomeArquivo(loja, diaAtual) {
  return 'tph-capturas/captura-' + loja + '-' + diaAtual + '.json';
}
// Pronto para gravar agora? (tem mudança pendente e passaram 30 s da última gravação da loja)
function aGravar(lote, loja, agoraMs) {
  const l = lote && lote.lojas && lote.lojas[loja];
  if (!l || !l.sujo) return false;
  return l.gravadoEm == null || agoraMs - l.gravadoEm >= INTERVALO_GRAVACAO_MS;
}
// Quanto falta (ms) para poder gravar; 0 se já pode ou se não há nada pendente.
function esperaGravacao(lote, loja, agoraMs) {
  const l = lote && lote.lojas && lote.lojas[loja];
  if (!l || !l.sujo || l.gravadoEm == null) return 0;
  return Math.max(0, INTERVALO_GRAVACAO_MS - (agoraMs - l.gravadoEm));
}
function marcarGravado(lote, loja, agoraMs) {
  const l = lote.lojas[loja];
  return { dia: lote.dia, lojas: { ...lote.lojas, [loja]: { ...l, sujo: false, gravadoEm: agoraMs } } };
}
function urlDados(arquivo) {
  return 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(arquivo, null, 1));
}

// ---------------------------------------------------------------- buscas feitas (popup: ✓ / pendente)
const VALIDADE_BUSCA_MS = 48 * 3600 * 1000; // mesma validade das leituras manuais no site
/** Chave estável de uma busca: ML pelo caminho, Shopee pelo keyword, Amazon pelo k (minúsculo, sem acento de codificação). */
function chaveBusca(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  const q = (n) => (u.searchParams.get(n) || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (/(^|\.)mercadolivre\.com\.br$/.test(u.hostname)) return 'mercadolivre:' + decodeURIComponent(u.pathname).replace(/\/+$/, '').toLowerCase();
  if (/(^|\.)shopee\.com\.br$/.test(u.hostname)) return q('keyword') ? 'shopee:' + q('keyword') : null;
  if (/(^|\.)amazon\.com\.br$/.test(u.hostname)) return q('k') ? 'amazon:' + q('k') + (q('page') && q('page') !== '1' ? '#p' + q('page') : '') : null;
  return null;
}
/** A busca é de Pokémon? (as outras buscas do dono no mesmo Chrome não interessam) */
function ehBuscaPokemon(url) {
  return /pok[eé]mon|\btcg\b|copag/i.test((chaveBusca(url) || '').replace(/^\w+:/, ''));
}
/**
 * Registra a leitura de uma busca. `fim`: a lista foi lida até o fim (na Shopee só depois de rolar; ML e Amazon vêm inteiros).
 * Página aberta sem nenhuma oferta só fica registrada com `vazia`, e nunca apaga uma leitura boa ainda válida.
 */
function marcarBusca(buscas, url, naPagina, agoraMs, { fim = true, vazia = false } = {}) {
  const k = chaveBusca(url);
  if (!k || (!(naPagina > 0) && !vazia)) return buscas || {};
  const ant = (buscas || {})[k];
  const recente = ant && agoraMs - ant.em < VALIDADE_BUSCA_MS;
  if (!(naPagina > 0)) return recente && ant.n > 0 ? buscas : { ...(buscas || {}), [k]: { em: agoraMs, n: 0, fim: false } };
  return { ...(buscas || {}), [k]: { em: agoraMs, n: recente ? Math.max(ant.n, naPagina) : naPagina, fim: fim || !!(recente && ant.n > 0 && ant.fim !== false) } };
}
/** Estado de uma busca: { feita, em, n, situacao: 'feita' | 'parcial' | 'vazia' | 'pendente' }. Só 'feita' sai da fila. */
function estadoBusca(buscas, url, agoraMs) {
  const b = (buscas || {})[chaveBusca(url)];
  if (!b || agoraMs - b.em >= VALIDADE_BUSCA_MS) return { feita: false, em: b ? b.em : null, n: 0, situacao: 'pendente' };
  const situacao = !(b.n > 0) ? 'vazia' : b.fim === false ? 'parcial' : 'feita';
  return { feita: situacao === 'feita', em: b.em, n: b.n, situacao };
}

// ---------------------------------------------------------------- loja pedindo verificação e fila de pendentes
const PAUSA_BARRADA_MS = 30 * 60 * 1000;
/** A página é de verificação/login da loja? A extensão só avisa: quem resolve é o dono. */
function ehVerificacao(url) {
  let u; try { u = new URL(url); } catch { return false; }
  return (/(^|\.)mercadolivre\.com\.br$/.test(u.hostname) && /account-verification/.test(u.pathname))
    || (/(^|\.)shopee\.com\.br$/.test(u.hostname) && /^\/(verify|buyer\/login)(\/|$)/.test(u.pathname));
}
function barrada(avisos, loja, agoraMs) {
  const em = (avisos || {})[loja];
  return !!em && agoraMs - em < PAUSA_BARRADA_MS;
}
/** Buscas a fazer, na ordem da lista; as já tentadas (parciais/vazias) vão para o fim, e loja que pediu verificação espera 30 min. */
function filaPendentes(lista, buscas, avisos, agoraMs) {
  const fila = LOJAS.flatMap((loja) => (barrada(avisos, loja, agoraMs) ? [] : (lista[loja] || []).map((b) => ({ ...b, loja, estado: estadoBusca(buscas, b.url, agoraMs) }))));
  const p = fila.filter((b) => !b.estado.feita);
  return [...p.filter((b) => b.estado.situacao === 'pendente'), ...p.filter((b) => b.estado.situacao !== 'pendente')];
}
/** Próxima busca a partir da página atual: a mesma loja primeiro, nunca a própria página. */
function proximaBusca(lista, buscas, avisos, urlAtual, agoraMs) {
  const atual = chaveBusca(urlAtual);
  const fila = filaPendentes(lista, buscas, avisos, agoraMs).filter((b) => chaveBusca(b.url) !== atual);
  const loja = atual ? atual.split(':')[0] : null;
  return fila.find((b) => b.loja === loja && b.estado.situacao === 'pendente') || fila[0] || null;
}

// ---------------------------------------------------------------- vendedor (Amazon e Shopee: só aparece na página do produto)
const VALIDADE_VENDEDOR_MS = 30 * 24 * 3600 * 1000;
/** Guarda id → vendedor lido na página do produto; descarta o que passou de 30 dias. */
function lembrarVendedor(mapa, item, agoraMs) {
  const m = Object.fromEntries(Object.entries(mapa || {}).filter(([, v]) => agoraMs - v.em < VALIDADE_VENDEDOR_MS));
  if (item && item.vendedor) m[item.loja + '|' + item.id] = { nome: item.vendedor, em: agoraMs };
  return m;
}
function comVendedor(itens, mapa, agoraMs) {
  return (itens || []).map((i) => {
    const v = !i.vendedor && (mapa || {})[i.loja + '|' + i.id];
    return v && agoraMs - v.em < VALIDADE_VENDEDOR_MS ? { ...i, vendedor: v.nome } : i;
  });
}
/** Página do produto sem preço (Shopee): só completa o vendedor do item que já está no lote. */
function completarVendedor(lote, item) {
  const l = lote && lote.lojas && lote.lojas[item.loja];
  const atual = l && l.itens[item.id];
  if (!atual || !item.vendedor || atual.vendedor === item.vendedor) return lote;
  return { dia: lote.dia, lojas: { ...lote.lojas, [item.loja]: { ...l, sujo: true, itens: { ...l.itens, [item.id]: { ...atual, vendedor: item.vendedor } } } } };
}
/** Produtos do lote que ainda não têm vendedor (o importador os descarta se o site também não souber quem vende). */
function semVendedor(lote, loja) {
  const l = lote && lote.lojas && lote.lojas[loja];
  return l && loja !== 'mercadolivre' ? Object.values(l.itens).filter((i) => !i.vendedor && ehSelado(i)) : [];
}
function ehSelado(i) {
  return /pok[eé]mon/i.test(i.titulo) && /blister|booster|treinador|\betb\b|\bbox\b|cole[cç]|\blata\b|combo|baralho|deck/i.test(i.titulo);
}

// ---------------------------------------------------------------- links de afiliado do dono (links.js, gerado do config)
/** Endereço limpo do anúncio: é o que os geradores oficiais aceitam. */
function urlAnuncio(i) {
  if (i.loja === 'mercadolivre') return 'https://produto.mercadolivre.com.br/MLB-' + i.id.replace(/^MLB/, '') + '-_JM';
  if (i.loja === 'shopee') return 'https://shopee.com.br/product/' + i.id;
  return 'https://www.amazon.com.br/dp/' + i.id;
}
/** Selados do lote separados em quem já tem link do dono (`com`, com o campo link) e quem falta gerar (`sem`), do mais barato ao mais caro. */
function separarLinks(lote, loja, links) {
  const l = lote && lote.lojas && lote.lojas[loja];
  const itens = l ? Object.values(l.itens).filter(ehSelado).sort((a, b) => a.preco - b.preco) : [];
  const mapa = (links && links[loja]) || {};
  return { com: itens.filter((i) => mapa[i.id]).map((i) => ({ ...i, link: mapa[i.id] })), sem: itens.filter((i) => !mapa[i.id]) };
}
function textoLinks(itens) {
  return itens.map((i) => i.titulo + '\nR$ ' + i.preco.toFixed(2).replace('.', ',') + '\n' + i.link).join('\n\n');
}

// ---------------------------------------------------------------- abrir todas
/**
 * Endereços que o clique em "Abrir todas" abre: as pendentes, menos as que já estão em alguma aba. De loja que pediu verificação ou
 * login abre só uma página, para o dono resolver; as outras dela voltam depois da primeira leitura.
 */
function aAbrir(lista, buscas, avisos, abertas, agoraMs, loja = null) {
  const jaAbertas = new Set((abertas || []).map(chaveBusca).filter(Boolean));
  return LOJAS.filter((l) => !loja || l === loja).flatMap((l) => {
    const p = filaPendentes({ [l]: lista[l] }, buscas, {}, agoraMs).filter((b) => !jaAbertas.has(chaveBusca(b.url)));
    return (barrada(avisos, l, agoraMs) ? p.slice(0, 1) : p).map((b) => ({ loja: l, url: b.url }));
  });
}
