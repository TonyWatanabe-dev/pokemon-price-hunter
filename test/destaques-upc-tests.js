// 16/12/2026 (pedido do dono): UPC Celebração 30 Anos (Espeon e Umbreon) no site e nos grupos, 3 posts por dia, com pré-venda.
// Offline: sem rede nem banco.
process.env.SITE_SO_PARCEIROS = '1';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { matchProduct } from '../src/match.js';
import { loadCatalog } from '../src/run.js';
import { ofertasManuaisParceiras, parseAffiliates } from '../api/_lib/affiliates.mjs';
import { parseDestaques, destaqueDe, DESTAQUES } from '../src/agents/social/destaques.js';
import { ofertaElegivel, MOTIVOS } from '../src/agents/social/elegiveis.js';
import { planejar, REGRAS, REGRAS_WHATSAPP } from '../src/agents/social/auto.js';
import { melhorCupom } from '../src/agents/social/cupons.js';

let n = 0;
const t = (name, fn) => { try { fn(); n++; } catch (e) { e.message = `${name}: ${e.message}`; throw e; } };
const cat = loadCatalog();
const T = (nome) => `Celebração de 30 anos – Box coleção Celebração de 30 anos ${nome} (UPC)`;

t('matcher: UPC Espeon e Umbreon são produtos diferentes; sem nome ou com dois nomes, nenhum produto', () => {
  assert.equal(matchProduct({ title: T('Espeon') }, cat).productId, 'c30-colecao_premium-espeon');
  assert.equal(matchProduct({ title: T('Umbreon') }, cat).productId, 'c30-colecao_premium-umbreon');
  assert.ok(matchProduct({ title: T('Espeon') }, cat).confidence >= 0.8);
  assert.equal(matchProduct({ title: T('Umbreon e Espeon') }, cat).productId ?? null, null);
  assert.equal(matchProduct({ title: 'Celebração de 30 anos – Box coleção Celebração de 30 anos (UPC)' }, cat).productId ?? null, null);
});

const AGORA = '2026-12-16T20:00:00Z';
const ml = (o = {}) => ({ ofertas: [{ productId: 'c30-colecao_premium-espeon', item: 'MLB5716872975', title: `${T('Espeon')} – Pré-venda (lançamento 26/12)`, price: 1044.99, listPrice: 1099.99,
  seller: 'Pokémon', freeShipping: null, capturedAt: '2026-12-16T19:20:26Z', availableFrom: '2026-12-26', ...o }] });
const cfg = parseAffiliates({ mercadolivre: { anuncios: { MLB5716872975: 'https://meli.la/1zfMX7V' } } });
const manual = (mlx) => ofertasManuaisParceiras({ now: new Date(AGORA), products: new Set(['c30-colecao_premium-espeon']), amazon: null, shopee: null, ml: mlx, cfg });

t('oferta manual do ML com "pré-venda" no título vira PRE_ORDER com data; sem isso segue IN_STOCK', () => {
  const [o] = manual(ml());
  assert.equal(o.stock, 'PRE_ORDER'); assert.equal(o.availableFrom, '2026-12-26'); assert.equal(o.price, 1044.99); assert.equal(o.listPrice, 1099.99);
  assert.equal(o.sku, 'MLB5716872975');
  const [n2] = manual(ml({ title: T('Espeon'), availableFrom: undefined }));
  assert.equal(n2.stock, 'IN_STOCK'); assert.equal(n2.availableFrom, null);
});

t('elegibilidade: pré-venda só vira post quando o anúncio está em destaque com preVenda', () => {
  const [o] = manual(ml());
  const oferta = { ...o, source_timestamp: '2026-12-16T19:50:00Z' };
  const at = Date.parse(AGORA);
  const r = ofertaElegivel(oferta, { now: at });
  assert.deepEqual(r, { ok: true, motivo: '' }, 'MLB5716872975 está em config/social-destaques.json');
  assert.equal(ofertaElegivel({ ...oferta, sku: 'MLB9999999999' }, { now: at }).motivo, MOTIVOS.ESTOQUE, 'outra pré-venda continua barrada');
  assert.equal(ofertaElegivel({ ...oferta, stock: 'OUT_OF_STOCK' }, { now: at }).motivo, MOTIVOS.ESTOQUE, 'esgotado nunca passa');
});

t('config de destaques: só id MLB, 1 a 6 por dia, folga de 1 a 12 h; arquivo real carregado', () => {
  const m = parseDestaques({ itens: [{ item: 'MLB1234567', vezesPorDia: 3 }, { item: 'x', vezesPorDia: 3 }, { item: 'MLB7654321', vezesPorDia: 9 }, { item: 'MLB7654322', vezesPorDia: 2, gapHoras: 0 }] });
  assert.deepEqual(Object.keys(m), ['MLB1234567']); assert.deepEqual({ ...m.MLB1234567 }, { vezesPorDia: 3, gapHoras: 4, preVenda: false });
  assert.deepEqual(parseDestaques(null), {});
  assert.equal(DESTAQUES.MLB5716872975.vezesPorDia, 3); assert.equal(DESTAQUES.MLB5716046995.preVenda, true);
  assert.equal(destaqueDe({ sku: 'MLB5716046995' })?.vezesPorDia, 3); assert.equal(destaqueDe({ sku: 'outro' }), null); assert.equal(destaqueDe(null), null);
});

// 15h BRT. Planejador: 3 posts por dia para o destaque, com 4 h entre eles; o resto segue 1 por dia.
const NOW = Date.parse('2026-12-16T18:00:00Z');
const hAtras = (h) => new Date(NOW - h * 3600e3).toISOString();
const cand = (id, sku, afiliado = true) => ({ item: { ofertaId: id }, oferta: { sku, firstSeen: hAtras(500) }, afiliado });
const DQ = 'MLB5716872975';

t('planejador: destaque sai até 3 vezes no dia, com folga de 4 h; a 4ª não; no dia seguinte volta', () => {
  const R = REGRAS;
  const d = (...h) => h.map((x) => ({ ofertaId: 'U', at: hAtras(x), afiliado: true }));
  assert.equal(planejar([cand('U', DQ)], d(5), { now: NOW, regras: R }).enviar.length, 1, '2º do dia, 5 h depois do 1º');
  assert.deepEqual(planejar([cand('U', DQ)], d(2), { now: NOW, regras: R }).enviar, [], 'só 2 h depois: espera');
  assert.equal(planejar([cand('U', DQ)], d(9, 5), { now: NOW, regras: R }).enviar.length, 1, '3º do dia');
  assert.deepEqual(planejar([cand('U', DQ)], d(13, 9, 5), { now: NOW, regras: R }).enviar, [], 'já saiu 3 vezes hoje');
  assert.equal(planejar([cand('U', DQ)], d(19, 15, 11), { now: NOW, regras: R }).enviar.length, 1, 'os envios eram de ontem (BRT): hoje é outro dia');
});

t('planejador: oferta comum com afiliado continua 1 vez por dia; WhatsApp herda o destaque', () => {
  assert.deepEqual(planejar([cand('A', 'MLB1111111')], [{ ofertaId: 'A', at: hAtras(5), afiliado: true }], { now: NOW, regras: REGRAS }).enviar, []);
  assert.equal(REGRAS_WHATSAPP.destaques.MLB5716872975.vezesPorDia, 3);
  const w = { ...REGRAS_WHATSAPP, maxDia: 70 };
  assert.equal(planejar([cand('U', DQ)], [{ ofertaId: 'U', at: hAtras(5), afiliado: true }], { now: NOW, regras: w }).enviar.length, 1);
});

t('cupom BDMEL18: R$ 964 sobre o Pix de R$ 1.044,99, só no vendedor Pokémon e a partir de R$ 1.000', () => {
  // cupom vencido em 18/12 saiu de config/social-cupons.json em 26/12/2026; a regra continua testada com ele fixo aqui
  const cupons = [{ loja: 'mercadolivre', escopo: 'vendedor', tipo: 'reais', valor: 80.99, minimo: 1000, vendedor: 'Pokémon', codigo: 'BDMEL18', validoAte: '2026-12-18' }];
  const hoje = Date.parse('2026-12-16T20:00:00Z');
  const r = melhorCupom({ loja: 'mercadolivre', preco: 1044.99, seller: 'Pokémon' }, cupons, hoje);
  assert.equal(r.cupom.codigo, 'BDMEL18'); assert.equal(r.final, 964);
  assert.equal(melhorCupom({ loja: 'mercadolivre', preco: 399, seller: 'Pokémon' }, cupons, hoje)?.cupom.codigo ?? null, null, 'abaixo do mínimo');
  assert.equal(melhorCupom({ loja: 'mercadolivre', preco: 1044.99, seller: 'Outra Loja' }, cupons, hoje)?.cupom.codigo ?? null, null, 'outro vendedor');
  assert.equal(melhorCupom({ loja: 'mercadolivre', preco: 1044.99, seller: 'Pokémon' }, cupons, Date.parse('2026-12-20T12:00:00Z'))?.cupom.codigo ?? null, null, 'vencido em 18/12');
});

t('dados: as duas UPC têm link do dono e leitura de pré-venda com data de lançamento', () => {
  const aff = JSON.parse(fs.readFileSync(new URL('../config/affiliates.json', import.meta.url), 'utf8')).mercadolivre.anuncios;
  assert.equal(aff.MLB5716872975, 'https://meli.la/1zfMX7V'); assert.equal(aff.MLB5716046995, 'https://meli.la/1Q6L3P9');
  const of = JSON.parse(fs.readFileSync(new URL('../config/afiliados/ml-ofertas.json', import.meta.url), 'utf8')).ofertas;
  for (const [id, p] of [['MLB5716872975', 'c30-colecao_premium-espeon'], ['MLB5716046995', 'c30-colecao_premium-umbreon']]) {
    const o = of.find((x) => x.item === id); assert.ok(o, id); assert.equal(o.productId, p); assert.equal(o.availableFrom, '2026-12-26'); assert.match(o.title, /pr[eé]-venda/i);
  }
});

t('Booster Box Fogo Fantasmagórico (DELTATCG): link do dono, oferta me02-box36 e 2 posts por dia sem liberar pré-venda', () => {
  const aff = JSON.parse(fs.readFileSync(new URL('../config/affiliates.json', import.meta.url), 'utf8')).mercadolivre.anuncios;
  assert.equal(aff.MLB4738195751, 'https://meli.la/1rBMwff');
  const o = JSON.parse(fs.readFileSync(new URL('../config/afiliados/ml-ofertas.json', import.meta.url), 'utf8')).ofertas.find((x) => x.item === 'MLB4738195751');
  assert.equal(o.productId, 'me02-box36'); assert.equal(o.price, 599); assert.equal(o.seller, 'DELTATCG');
  assert.deepEqual({ ...DESTAQUES.MLB4738195751 }, { vezesPorDia: 2, gapHoras: 6, preVenda: false });
});

console.log(`destaques-upc: ${n} testes ok`);
