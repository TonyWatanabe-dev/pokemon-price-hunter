// 26/12/2026: cupom de loja chega às leituras manuais (o vendedor vai junto), "COPAG por X" vale pelo vendedor X, e a releitura da
// Shopee com o mesmo preço "com cupom" não desconta o cupom duas vezes. Anúncio que mistura formatos não casa com um produto só.
process.env.SITE_SO_PARCEIROS = '0';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { gravarCaptura } from '../api/_lib/affiliates.mjs';
import { melhorCupom, vendedorReal } from '../src/agents/social/cupons.js';
import { candidatosWhatsApp } from '../tools/social-whatsapp.mjs';
import { selecionar } from '../tools/captura-importar.mjs';
import { loadCatalog } from '../src/run.js';

const NOW = Date.parse('2026-12-26T15:00:00Z');
assert.equal(vendedorReal('COPAG por Beltaf'), 'Beltaf'); assert.equal(vendedorReal('Canal 40'), 'Canal 40'); assert.equal(vendedorReal(null), '');
const cupons = [{ loja: 'mercadolivre', escopo: 'vendedor', tipo: 'pct', valor: 5, minimo: 10, vendedor: 'Beltaf', validoAte: '2026-12-31' },
  { loja: 'shopee', escopo: 'vendedor', tipo: 'pct', valor: 10, minimo: 10, limite: 1, vendedor: 'NakamuraTCG', validoAte: '2027-01-31' }];
assert.equal(melhorCupom({ loja: 'mercadolivre', preco: 100, seller: 'COPAG por Beltaf' }, cupons, NOW).final, 95);
assert.equal(melhorCupom({ loja: 'mercadolivre', preco: 100, seller: 'COPAG' }, cupons, NOW), null, 'só a marca não diz quem vende');

const state = { generatedAt: new Date(NOW).toISOString(), offers: [], products: [{ id: 'me04-blister3', collection: 'me04', name: 'Blister Triplo ME04', type: 'blister', boosters: 3, msrp: 60, image: 'https://img.test/a.jpg' }] };
const leitura = { item: '819402616/58211183099', productId: 'me04-blister3', title: 'Blister Triplo ME04', url: 'https://s.shopee.com.br/Abc1', price: 47.41, priceCupom: 46.41, seller: 'NakamuraTCG', capturedAt: '2026-12-26T14:00:00Z' };
const [c] = candidatosWhatsApp(state, { now: NOW, env: {}, afiliados: { anuncios: {} }, cupons, campanha: null, leituras: { shopee: [leitura], amazon: [], ml: [] } });
assert.match(c.item.texto, /Cupom da loja .*10% OFF \(até R\$\s?1\).*\n➡️ Com o cupom sai por <b>R\$ 46,41<\/b>/);
assert.equal((c.item.texto.match(/🎟️/g) || []).length, 1, 'uma linha de cupom só');

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cup-')); fs.mkdirSync(path.join(dir, 'afiliados'));
const w = (f, o) => fs.writeFileSync(path.join(dir, f), JSON.stringify(o));
w('affiliates.json', { mercadolivre: { anuncios: {} } }); w('afiliados/shopee.json', { links: { [leitura.item]: leitura.url } }); w('afiliados/amazon.json', { links: [] });
w('afiliados/shopee-ofertas.json', { ofertas: [{ ...leitura, selo: null, stockNote: null }] });
const reler = (preco) => { gravarCaptura([{ loja: 'shopee', id: leitura.item, productId: 'me04-blister3', titulo: leitura.title, preco, vendedor: null, capturadoEm: '2026-12-26T14:30:00Z' }], { dir });
  const o = JSON.parse(fs.readFileSync(path.join(dir, 'afiliados/shopee-ofertas.json'), 'utf8')).ofertas[0]; return [o.price, o.priceCupom, o.selo]; };
assert.deepEqual(reler(46.41), [47.41, 46.41, null], 'mesmo preço com cupom: mantém os dois');
assert.deepEqual(reler(40), [40, null, null], 'preço mudou: o cupom antigo não vale mais');

const it = (titulo) => ({ loja: 'shopee', id: '123456/7891011', titulo, preco: 18.9, capturadoEm: '2026-12-26T14:00:00Z' });
for (const x of ['Pokémon MegaEvolução - Blister Quadruplo/Triplo/Unitário - Escuridão Absoluta', 'Celebração 30 Anos Pokémon TCG, Mini Booster, Box Pôster e Duplo Blister em Português', 'Box 360 Cartas Pokémon Brilhantes Aniversário TCG Booster'])
  assert.equal(selecionar([it(x)], loadCatalog()).sel.length, 0, x);
console.log('✓ cupom de loja nas leituras manuais, releitura com cupom e anúncio misturado');
