// Variedade no grupo (04/12/2026, pedido do dono: "dá uma variada nas promos lá no zap, não só blister e unitário").
// Fora da janela da Black Friday a fila reveza blister → lacrado de caixa → outros, liderada pelo maior desconto, em vez
// de empilhar todo blister na frente: sai 1 mensagem por rodada e a fila é remontada a cada rodada, então enquanto
// blister ocupasse o topo inteiro o lacrado nunca saía. Dentro da janela da BF o blister segue com prioridade (13/11) e
// o baralho segue no fim (04/11). Sem rede e sem banco.
import assert from 'node:assert/strict';
import { ordenarPorEconomia, categoriaDe, ORDEM_CATEGORIAS, formatoDe, focoEconomia } from '../src/agents/social/economia.js';

let n = 0; const t = (nome, fn) => { try { fn(); n++; } catch (e) { e.message = `[${nome}] ${e.message}`; throw e; } };
const TIPO = { box36: 'booster_box', combo: 'combo', etb: 'etb' };
const c = (id, eco, { bf = false, loja = 'mercadolivre' } = {}) => {
  const sufixo = String(id).split('-').at(-1);
  return { loja, oferta: { productId: id, storeId: loja }, economia: eco, economiaReais: eco * 100, blackFriday: bf,
    categoria: categoriaDe(id, { type: TIPO[sufixo] || '' }) };
};
const ids = (l) => ordenarPorEconomia(l).map((x) => x.oferta.productId);
const cats = (l) => ordenarPorEconomia(l).map((x) => x.categoria);

t('categoriaDe separa as quatro famílias que a fila usa', () => {
  assert.equal(categoriaDe('me05-blister3', {}), 'foco');
  assert.equal(categoriaDe('me05-booster', {}), 'foco');
  assert.equal(categoriaDe('me04-box36', { type: 'booster_box' }), 'lacrado');
  assert.equal(categoriaDe('me02-colecao_ex-mega-venusaur', { type: 'colecao_ex' }), 'lacrado');
  assert.equal(categoriaDe('avulsos-deck-melmetal', { type: 'deck' }), 'baralho');
  assert.equal(categoriaDe('me05-desafio', { type: 'desafio' }), 'outro');
  assert.ok(!ORDEM_CATEGORIAS.includes('baralho'), 'baralho fica fora do revezamento: ele vai para o fim');
});

t('o grupo varia por formato: nunca o mesmo formato duas vezes seguidas quando há outro na fila (11/12/2026)', () => {
  const fila = ids([c('me05-blister3', 0.3), c('me04-blister3', 0.29), c('me05-blister1', 0.28), c('me05-blister4', 0.27), c('me04-box36', 0.24), c('me05-combo', 0.19)]);
  assert.deepEqual(fila, ['me05-blister3', 'me05-blister1', 'me05-blister4', 'me04-box36', 'me04-blister3', 'me05-combo']);
  const f = ordenarPorEconomia([c('me05-blister3', 0.3), c('me04-blister3', 0.29), c('me05-blister1', 0.28), c('me04-box36', 0.24)]).map((x) => x.formato || formatoDe(x.oferta.productId, { type: TIPO[x.oferta.productId.split('-').at(-1)] || '' }));
  for (let i = 1; i < f.length; i++) if (f[i] === f[i - 1]) assert.ok(f.slice(i).every((x) => x === f[i]), 'repete formato só quando não há outro');
});

t('formatoDe: unitário, duplo, triplo, quádruplo, box, 30 Anos e UPC', () => {
  assert.equal(formatoDe('me05-blister1', {}), 'unitario');
  assert.equal(formatoDe('me05-booster', {}), 'unitario');
  assert.equal(formatoDe('c30-blister2', {}), 'duplo');
  assert.equal(formatoDe('me05-blister3', {}), 'triplo');
  assert.equal(formatoDe('me05-blister4', {}), 'quadruplo');
  assert.equal(formatoDe('me04-box36', { type: 'booster_box' }), 'box');
  assert.equal(formatoDe('c30-etb', { type: 'etb' }), 'trinta');
  assert.equal(formatoDe('c30-colecao_premium-umbreon', { type: 'colecao_premium' }), 'upc');
  assert.equal(formatoDe('c30-colecao_premium-en', { type: 'colecao_premium' }), 'trinta', 'importado não é UPC do grupo');
});

t('UPC entra até R$ 1.500 com 5% de desconto; acima disso não (11/12/2026)', () => {
  const produtos = new Map([['c30-colecao_premium-umbreon', { type: 'colecao_premium', msrp: 1700 }]]);
  const cand = (preco) => ({ preco, oferta: { productId: 'c30-colecao_premium-umbreon', price: preco }, item: { texto: `x\nPor <b>R$ ${preco}</b>` } });
  assert.ok(focoEconomia(cand(1400), { produtos }), 'R$ 1.400 sobre 1.700 passa');
  assert.equal(focoEconomia(cand(1600), { produtos }), null, 'acima de R$ 1.500 fica de fora');
});

t('a frente da fila continua sendo do maior desconto', () => {
  assert.deepEqual(ids([c('me05-blister3', 0.1), c('me04-box36', 0.6)]), ['me04-box36', 'me05-blister3']);
  assert.deepEqual(ids([c('me05-blister3', 0.6), c('me04-box36', 0.1)]), ['me05-blister3', 'me04-box36']);
});

t('acabando o lacrado, o resto da fila segue por desconto', () => {
  const fila = ids([c('me05-blister3', 0.3), c('me05-blister1', 0.2), c('me05-blister4', 0.15), c('me04-box36', 0.25)]);
  assert.deepEqual(fila, ['me05-blister3', 'me04-box36', 'me05-blister1', 'me05-blister4']);
});

t('na janela da Black Friday o blister mantém a prioridade (13/11/2026)', () => {
  const fila = cats([c('me04-box36', 0.5, { bf: true }), c('me05-blister3', 0.1, { bf: true }), c('me05-combo', 0.4, { bf: true })]);
  assert.deepEqual(fila, ['foco', 'lacrado', 'lacrado'], 'dentro da BF o blister vem antes mesmo com menos desconto');
});

t('Black Friday inteira antes do resto, e baralho sempre no fim (04/11/2026)', () => {
  const fila = ordenarPorEconomia([c('avulsos-deck-melmetal', 0.7), c('me04-box36', 0.2), c('me05-blister3', 0.05, { bf: true })]);
  assert.deepEqual(fila.map((x) => x.oferta.productId), ['me05-blister3', 'me04-box36', 'avulsos-deck-melmetal'],
    'baralho de 70% ainda assim no fim');
});

t('o revezamento não perde nem duplica oferta', () => {
  const lista = [c('me05-blister3', 0.3), c('me05-blister1', 0.2), c('me04-box36', 0.25), c('me05-combo', 0.1),
    c('me05-desafio', 0.4), c('avulsos-deck-melmetal', 0.5), c('me05-blister4', 0.22, { bf: true })];
  const fila = ordenarPorEconomia(lista);
  assert.equal(fila.length, lista.length);
  assert.deepEqual([...new Set(fila.map((x) => x.oferta.productId))].sort(), lista.map((x) => x.oferta.productId).sort());
});

t('uma categoria só: a ordem é a de sempre, sem buraco', () => {
  assert.deepEqual(ids([c('me05-blister1', 0.1), c('me05-blister3', 0.3), c('me05-blister4', 0.2)]),
    ['me05-blister3', 'me05-blister4', 'me05-blister1']);
  assert.deepEqual(ordenarPorEconomia([]), []);
});

t('candidato sem categoria marcada ainda é classificado pelo id', () => {
  const crua = (id, eco) => ({ loja: 'amazon', oferta: { productId: id, storeId: 'amazon' }, economia: eco, economiaReais: eco });
  assert.deepEqual(ordenarPorEconomia([crua('avulsos-deck-x', 0.9), crua('me05-blister3', 0.1)]).map((x) => x.oferta.productId),
    ['me05-blister3', 'avulsos-deck-x'], 'sem a marca, o baralho ainda vai para o fim');
});

console.log(`✓ social-variedade-categorias: ${n} grupos passaram`);
