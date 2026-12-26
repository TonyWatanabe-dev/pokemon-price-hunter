// Shopee e Amazon nos posts do WhatsApp (pedido do proprietário em 02/11/2026: "15 min, variando entre os 3
// marketplaces, sempre com meus links de afiliado, as melhores promoções"). Puro: sem rede, banco ou secrets.
//
// Mercado Livre (06/11/2026, pedido do dono): anúncio fora do catálogo o robô não enxerga (a API do ML não abre anúncio
// avulso de terceiros), então a planilha do dono com preço e link meli.la entra pela mesma regra das leituras manuais.
//
// O robô não lê Shopee nem Amazon: os preços vêm das leituras manuais com link de afiliado do dono
// (leituras de Shopee e Amazon carregadas por api/_lib/affiliates.mjs). Por isso, diferente das ofertas do ML
// (frescor de 30 min), aqui vale:
//   • só leitura das últimas `maxHoras` (48 h, ou 72 h na janela em que a API do ML está barrada — veja
//     JANELA_ML_BARRADO abaixo), e o post diz quando o preço foi lido (acima de 48 h ele diz também há quantos dias);
//   • só promoção: preço efetivo (com cupom da Shopee, quando houver) até o preço sugerido da Copag (msrp) ou até o
//     menor preço em estoque do site para o mesmo produto;
//   • Amazon "Não disponível" fica de fora; um anúncio por produto e loja (o mais barato).
import { montarLegenda, reais } from './legenda.js';

const H = 3600e3;

// Janela das leituras manuais no grupo (29/11/2026, decisão do dono): enquanto a API do ML está barrada (403
// PolicyAgent desde 23/11), o preço do ML só chega pela captura manual do dono. Com 24 h o grupo ficava mudo por
// meio dia a cada captura. Fora da janela volta sozinho para 24 h; SOCIAL_EXTERNAS_HORAS manda mais que ela, nos
// dois sentidos.
//
// 07/12/2026, pedido do dono ("as ofertas não podem durar 3 dias?"): de 48 h para 72 h. Antes de mexer, medimos nas
// capturas do próprio dono quanto o preço do ML muda de fato em três dias (mesmo anúncio nas duas capturas):
//   • 02/12 → 05/12, 431 anúncios: 81% com o mesmo preço, 15% caíram, 4% subiram (maior alta +38%).
//   • 27/11 → 02/12, 389 anúncios: 46% iguais, 13% caíram e 41% SUBIRAM (122 deles 5% ou mais, maior alta +67%).
// Em semana normal envelhecer a leitura um dia a mais custa pouco, e o que muda cai mais do que sobe — o leitor
// encontra mais barato, não mais caro. A segunda janela é o fim da Black Friday: é em fim de promoção que o preço
// volta a subir e a leitura velha engana. Daí o preço de postar 3 dias: o aviso da idade fica mais forte acima de
// 48 h (`avisoLeitura`), e em período de promoção com fim marcado o certo é apertar a janela por
// SOCIAL_EXTERNAS_HORAS, não confiar nos 72 h.
export const JANELA_ML_BARRADO = { de: '2026-11-29T00:00:00-03:00', ate: '2026-12-20T23:59:59-03:00' };
// 23/12/2026, decisão do dono ("o grupo não está postando"): fora da janela, de 24 h para 48 h, o mesmo prazo do site.
export const HORAS_PADRAO = 48;
export const HORAS_ML_BARRADO = 72;
// Acima disso o post diz há quantos dias o preço foi lido, não só a data.
export const HORAS_AVISO_FORTE = 48;

/** Quantas horas de leitura manual valem no grupo em `now`. */
export function horasExternas(now = Date.now(), { janela = JANELA_ML_BARRADO } = {}) {
  const de = Date.parse(janela?.de); const ate = Date.parse(janela?.ate); const t = Number(now);
  const dentro = Number.isFinite(de) && Number.isFinite(ate) && Number.isFinite(t) && t >= de && t <= ate;
  return dentro ? HORAS_ML_BARRADO : HORAS_PADRAO;
}
const pos = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const quando = (iso) => {
  const d = new Date(iso);
  const f = (o) => d.toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', ...o });
  return `${f({ day: '2-digit', month: '2-digit' })} às ${f({ hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}`;
};

/** Menor preço em estoque por produto, nas ofertas do robô (state.offers). */
export function melhoresDoSite(offers) {
  const m = new Map();
  for (const o of Array.isArray(offers) ? offers : []) {
    if (o?.stock !== 'IN_STOCK' || o.stale === true || !pos(o.price) || !o.productId) continue;
    m.set(o.productId, Math.min(m.get(o.productId) ?? Infinity, o.price));
  }
  return m;
}

/** Leituras manuais → ofertas de promoção { loja, ofertaId, titulo, preco, precoCupom, efetivo, desconto, link, productId, capturedAt }. */
export function ofertasExternas({ shopee = [], amazon = [], ml = [], products = [], offers = [], now = Date.now(), maxHoras = HORAS_PADRAO } = {}) {
  const prod = new Map((Array.isArray(products) ? products : []).map((p) => [p.id, p]));
  const site = melhoresDoSite(offers);
  const brutas = [
    ...(Array.isArray(shopee) ? shopee : []).map((x) => ({ loja: 'shopee', ofertaId: `shopee:${x.item}`, titulo: x.title, preco: pos(x.price), precoCupom: pos(x.priceCupom), pix: x.precoPix === true, link: x.url, productId: x.productId, seller: x.seller ?? null, capturedAt: x.capturedAt })),
    ...(Array.isArray(amazon) ? amazon : []).filter((x) => x?.stockNote !== 'Não disponível')
      .map((x) => ({ loja: 'amazon', ofertaId: `amazon:${x.asin}`, titulo: x.title, preco: pos(x.price), precoCupom: null, link: x.shortUrl, productId: x.productId, seller: x.seller ?? null, capturedAt: x.capturedAt })),
    ...(Array.isArray(ml) ? ml : []).map((x) => ({ loja: 'mercadolivre', ofertaId: `mercadolivre:${x.item}`, itemMl: x.item, titulo: x.title, preco: pos(x.price), precoCupom: null, link: x.url, productId: x.productId, seller: x.seller ?? null, capturedAt: x.capturedAt })),
  ];
  const melhor = new Map();
  for (const o of brutas) {
    const t = Date.parse(o.capturedAt);
    if (!o.preco || !o.productId || !o.titulo || !Number.isFinite(t) || t > now + 5 * 60e3 || now - t > maxHoras * H) continue;
    if (!/^https:\/\//.test(String(o.link || ''))) continue;
    const p = prod.get(o.productId); if (!p) continue;
    const efetivo = o.precoCupom && o.precoCupom < o.preco ? o.precoCupom : o.preco;
    const msrp = pos(p.msrp); const doSite = site.get(o.productId);
    if (!((msrp && efetivo <= msrp) || (doSite != null && efetivo <= doSite))) continue;
    const desconto = msrp ? 1 - efetivo / msrp : 0;
    const k = `${o.loja}|${o.productId}`; const atual = melhor.get(k);
    if (!atual || efetivo < atual.efetivo) melhor.set(k, { ...o, efetivo, desconto, image: p.image ?? null });
  }
  return [...melhor.values()].sort((a, b) => b.desconto - a.desconto || a.efetivo - b.efetivo);
}

const SHOPEE_LINK = /^https:\/\/s\.shopee\.com\.br\/[A-Za-z0-9]+$/;
const AMAZON_CURTO = /^https:\/\/link\.amazon\/[A-Za-z0-9]+$/;
const MELI_LINK = /^https:\/\/meli\.la\/[A-Za-z0-9]+$/;
/** JSON das leituras (o workflow passa os caminhos) → { shopee, amazon, ml }; só links curtos de afiliado do dono. */
export function lerLeituras(shopeeJson, amazonJson, mlJson = null) {
  const am = amazonJson?.links;
  return {
    ml: (Array.isArray(mlJson?.ofertas) ? mlJson.ofertas : []).filter((x) => /^MLB\d+$/.test(x?.item || '') && MELI_LINK.test(x?.url || '')),
    shopee: (Array.isArray(shopeeJson?.ofertas) ? shopeeJson.ofertas : []).filter((x) => SHOPEE_LINK.test(x?.url || '')),
    amazon: (Array.isArray(am) ? am : Object.values(am && typeof am === 'object' ? am : {})).filter((x) => /^[A-Z0-9]{10}$/.test(x?.asin || '') && AMAZON_CURTO.test(x?.shortUrl || '')),
  };
}

const NOME = { shopee: 'Shopee', amazon: 'Amazon', mercadolivre: 'Mercado Livre' };

/** Linha do "lido em": acima de HORAS_AVISO_FORTE diz também há quantos dias, porque 3 dias não se lê numa data. */
export function avisoLeitura(capturedAt, now = Date.now()) {
  const t = Date.parse(capturedAt);
  const horas = Number.isFinite(t) ? (Number(now) - t) / H : null;
  if (horas == null || horas < HORAS_AVISO_FORTE) return `🕒 Preço lido em ${quando(capturedAt)}; pode ter mudado`;
  const dias = Math.max(2, Math.floor(horas / 24));
  return `🕒 Preço lido em ${quando(capturedAt)}, há ${dias} dias; confira na página antes de comprar`;
}

/** Oferta externa → candidato no formato de candidatos() (item.texto em HTML do Telegram; o WhatsApp converte). */
export function candidatoExterno(o, { now = Date.now() } = {}) {
  const { texto, parseMode } = montarLegenda({ titulo: o.titulo, atual: o.preco, loja: NOME[o.loja], link: o.link, afiliado: true, produtoId: o.productId, pix: o.pix === true });
  const extra = [
    o.precoCupom && o.precoCupom < o.preco ? `🎟️ Com cupom da Shopee: <b>${esc(reais(o.precoCupom))}</b> (o cupom aparece na página)` : null,
    avisoLeitura(o.capturedAt, now),
  ].filter(Boolean).join('\n');
  const t = `${texto}\n\n${extra}`;
  return { item: { ofertaId: o.ofertaId, texto: t, canal: 'whatsapp' }, oferta: { id: o.ofertaId, productId: o.productId, storeId: o.loja, seller: o.seller ?? null, firstSeen: null }, foto: o.image, parseMode, afiliado: true, loja: o.loja, preco: o.preco, ...(o.itemMl ? { itemMl: o.itemMl } : {}) };
}

/** Intercala as listas na ordem dada (ML, Shopee, Amazon, ML, ...). Lista que acaba sai da roda. */
export function intercalar(...listas) {
  const out = []; const ls = listas.map((l) => [...l]);
  while (ls.some((l) => l.length)) for (const l of ls) if (l.length) out.push(l.shift());
  return out;
}
