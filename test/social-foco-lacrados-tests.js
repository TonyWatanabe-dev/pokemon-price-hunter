// Lacrado de caixa no grupo (04/12/2026, pedido do dono: "lança outros produtos tbm no grupo de whatsapp, que estão em
// bom preço. combo de booster, booster box, lacrado de caixa etc"): booster box, combo, ETB, box/coleção e lata entram
// com 15%+ abaixo da referência e até R$ 700; o teto antigo de R$ 250 barrava tudo isso. Blister e booster avulso
// seguem na regra deles, e baralho/desafio continuam precisando de desconto forte. Sem rede e sem banco.
process.env.SITE_SO_PARCEIROS = '0';
import assert from 'node:assert/strict';
import { focoEconomia, ehLacrado, PADRAO, TIPOS_LACRADO } from '../src/agents/social/economia.js';
import { candidatosWhatsApp } from '../tools/social-whatsapp.mjs';

let n = 0; const t = (nome, fn) => { try { fn(); n++; } catch (e) { e.message = `[${nome}] ${e.message}`; throw e; } };

t('ehLacrado: pelo tipo do produto, inclusive coleção com sufixo no id', () => {
  for (const tipo of TIPOS_LACRADO) assert.equal(ehLacrado({ type: tipo }), true, tipo);
  assert.equal(ehLacrado({ type: 'colecao_ex' }), true, 'Box Pokémon ex (id me02-colecao_ex-mega-venusaur)');
  assert.equal(ehLacrado({ type: 'colecao_premium' }), true);
  for (const tipo of ['blister_3', 'booster_pack', 'deck', 'desafio']) assert.equal(ehLacrado({ type: tipo }), false, tipo);
  assert.equal(ehLacrado(undefined), false, 'produto desconhecido não é lacrado');
  assert.equal(ehLacrado({}), false);
});

// Ofertas vivas do ramo data em 03/12/2026 que a regra antiga barrava (todas com sugerido Copag).
const produtos = new Map([
  ['me04-box36', { id: 'me04-box36', name: 'Caos Ascendente - Booster Box 36', type: 'booster_box', msrp: 449.99 }],
  ['me05-combo', { id: 'me05-combo', name: 'Reinado Delta - Combo de Booster', type: 'combo', msrp: 249.99 }],
  ['me05-etb', { id: 'me05-etb', name: 'Reinado Delta - ETB', type: 'etb', msrp: 399.99 }],
  ['me05-deck-x', { id: 'me05-deck-x', name: 'Baralho de Batalha', type: 'deck', msrp: 399.99 }],
  ['me05-blister3', { id: 'me05-blister3', name: 'Blister Triplo', type: 'blister_3', msrp: 42.99 }],
]);
const cand = (pid, preco) => ({ loja: 'mercadolivre', preco, oferta: { productId: pid, price: preco }, item: { texto: `Oferta\nPor <b>R$ ${preco}</b>` } });
const entra = (pid, preco, cfg = PADRAO) => !!focoEconomia(cand(pid, preco), { produtos, ...cfg });

t('as ofertas reais de 03/12 que ficavam de fora agora entram', () => {
  assert.ok(entra('me04-box36', 339.9), 'booster box 36 a R$ 339,90 (24%)');
  assert.ok(entra('me05-combo', 202.29), 'combo de booster a R$ 202,29 (19%)');
  assert.ok(entra('me05-etb', 329.99), 'ETB a R$ 329,99 (18%)');
  const box = focoEconomia(cand('me04-box36', 339.9), { produtos, ...PADRAO });
  assert.match(box.item.texto, /De <b>R\$ 449,99<\/b> \(sugerido Copag\) ❌/);
  assert.match(box.item.texto, /💰 Economia de <b>R\$ 110,09<\/b> \(24%\)/);
});

t('preço de tabela não vira oferta', () => {
  assert.equal(entra('me04-box36', 400), false, '11% abaixo do sugerido não é "bom preço"');
  assert.equal(entra('me04-box36', 449.99), false, 'no sugerido não entra');
  assert.equal(entra('me04-box36', 520), false, 'acima do sugerido não entra');
});

t('o teto do lacrado continua existindo', () => {
  const caros = new Map([['x-colecao_premium', { id: 'x-colecao_premium', type: 'colecao_premium', msrp: 2000 }]]);
  assert.equal(!!focoEconomia(cand('x-colecao_premium', 1200), { produtos: caros, ...PADRAO }), false, 'R$ 1.200 passa do teto mesmo com 40%');
  assert.equal(!!focoEconomia(cand('x-colecao_premium', 690), { produtos: caros, ...PADRAO }), true, 'dentro do teto entra');
});

t('as outras regras não mudaram', () => {
  assert.ok(entra('me05-blister3', 39), 'blister com 9% continua entrando');
  assert.equal(entra('me05-blister3', 120), false, 'blister acima de R$ 100 continua fora');
  assert.equal(entra('me05-deck-x', 339.99), false, 'baralho caro com 15% continua fora: precisa de desconto forte e R$ 250');
  assert.equal(entra('me05-deck-x', 199), true, 'baralho com 50% e abaixo de R$ 250 entra pela regra antiga');
});

t('produto sem referência não entra, nem lacrado', () => {
  const semRef = new Map([['y-box36', { id: 'y-box36', type: 'booster_box' }]]);
  assert.equal(!!focoEconomia(cand('y-box36', 100), { produtos: semRef, ...PADRAO }), false);
});

t('candidatosWhatsApp leva o booster box e respeita as variáveis do dono', () => {
  const agora = '2026-12-04T15:00:00.000Z';
  const oferta = { id: 'me04-box36', productId: 'me04-box36', storeId: 'mercadolivre', storeName: 'Mercado Livre',
    url: 'https://produto.mercadolivre.com.br/MLB-3333333333-box', image: 'https://i/x.jpg', title: 'Booster Box 36 ME04',
    price: 339.9, total: 339.9, shippingKnown: true, shipping: 0, stock: 'IN_STOCK', confirmed: true, stale: false,
    anomalous: false, firstSeen: agora, source_timestamp: agora, discount: 0.24 };
  const state = { generatedAt: agora, products: [...produtos.values()], offers: [oferta] };
  const base = { afiliados: { anuncios: { MLB3333333333: 'https://meli.la/box' } }, leituras: { shopee: [], amazon: [], ml: [] }, cupons: { cupons: [] } };
  const now = Date.parse(agora);
  assert.equal(candidatosWhatsApp(state, { ...base, now, env: {} }).length, 1, 'o booster box entra na fila');
  assert.equal(candidatosWhatsApp(state, { ...base, now, env: { SOCIAL_DESCONTO_LACRADO: '0.30' } }).length, 0, 'SOCIAL_DESCONTO_LACRADO aperta');
  assert.equal(candidatosWhatsApp(state, { ...base, now, env: { SOCIAL_PRECO_MAX_LACRADO: '300' } }).length, 0, 'SOCIAL_PRECO_MAX_LACRADO aperta');
});

console.log(`✓ social-foco-lacrados: ${n} grupos passaram`);
