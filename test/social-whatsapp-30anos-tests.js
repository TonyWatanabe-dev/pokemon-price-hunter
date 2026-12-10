// WhatsApp: mais ofertas da Celebração de 30 Anos, variadas (pedido do dono em 09/12/2026).
process.env.SITE_SO_PARCEIROS = '0';
import assert from 'node:assert/strict';
import { focoEconomia, ordenarPorEconomia, ehTrintaAnos } from '../src/agents/social/economia.js';
import { montarLegenda } from '../src/agents/social/legenda.js';

let n = 0; const t = (nome, fn) => { try { fn(); n++; } catch (e) { e.message = `[${nome}] ${e.message}`; throw e; } };
const produtos = new Map([
  ['c30-blister2', { id: 'c30-blister2', msrp: 129.9 }],
  ['c30-etb', { id: 'c30-etb', type: 'etb', msrp: 799 }],
  ['c30-minilata', { id: 'c30-minilata', type: 'minilata', msrp: 139.9 }],
  ['me04-etb', { id: 'me04-etb', type: 'etb', msrp: 249.99 }],
  ['c30-etb-en', { id: 'c30-etb-en', msrp: 799 }],
]);
const cand = (productId, preco, loja = 'mercadolivre') => ({ loja, item: { ofertaId: productId, texto: montarLegenda({ titulo: `T ${productId}`, atual: preco, loja: 'Mercado Livre', link: 'https://meli.la/x' }).texto }, oferta: { productId, price: preco, storeId: loja } });

t('ehTrintaAnos reconhece só a linha c30-', () => {
  assert.ok(ehTrintaAnos('c30-etb')); assert.ok(!ehTrintaAnos('me04-etb')); assert.ok(!ehTrintaAnos(null));
});

t('30 Anos entra com 5%+ de desconto e até R$ 900, mesmo acima do teto de blister', () => {
  const ok = (pid, preco, o = {}) => focoEconomia(cand(pid, preco), { produtos, ...o });
  assert.ok(ok('c30-blister2', 118.66), 'blister duplo a R$ 118 passava do teto de R$ 100');
  assert.ok(ok('c30-etb', 735), 'ETB 8% abaixo do sugerido');
  assert.equal(ok('c30-etb', 780), null, 'menos de 5%');
  assert.equal(ok('c30-etb', 735, { precoMax30: 700 }), null, 'teto ajustável');
  assert.equal(ok('c30-etb-en', 600), null, 'importado fica de fora');
  assert.equal(ok('me04-etb', 235), null, 'fora da linha 30 Anos segue a regra de sempre');
});

t('fila: 30 Anos ocupa vagas alternadas e varia produto e loja', () => {
  const mk = (pid, preco, loja) => focoEconomia(cand(pid, preco, loja), { produtos });
  const fila = ordenarPorEconomia([
    mk('c30-etb', 700, 'mercadolivre'), mk('c30-etb', 705, 'shopee'), mk('c30-blister2', 118, 'amazon'),
    mk('c30-minilata', 124, 'mercadolivre'), mk('me04-etb', 189, 'mercadolivre'),
  ].filter(Boolean));
  const pids = fila.map((c) => c.oferta.productId);
  assert.equal(pids.length, 5);
  assert.ok(ehTrintaAnos(pids[0]) && !ehTrintaAnos(pids[1]) && ehTrintaAnos(pids[2]), `alternância: ${pids}`);
  const t30 = pids.filter(ehTrintaAnos);
  assert.notEqual(t30[0], t30[1], 'não repete o mesmo produto em seguida');
  assert.notEqual(t30[1], t30[2]);
});

t('sem 30 Anos a fila é a de sempre', () => {
  const c = (id, loja, economia) => ({ id, loja, economia, economiaReais: 10, oferta: { productId: 'me04-blister4' } });
  assert.deepEqual(ordenarPorEconomia([c('a', 'ml', 0.3), c('b', 'ml', 0.2)]).map((x) => x.id), ['a', 'b']);
});

console.log(`✓ WhatsApp 30 Anos: ${n} grupos passaram`);
