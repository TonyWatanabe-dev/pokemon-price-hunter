// Destaque de leitura manual da Amazon nos grupos (pedido do dono em 23/12/2026).
import assert from 'node:assert/strict';
import { parseDestaques, destaqueDe } from '../src/agents/social/destaques.js';
import { planejar, REGRAS_WHATSAPP } from '../src/agents/social/auto.js';

const mapa = parseDestaques({ itens: [{ item: 'amazon:B0HFNSM2T3', vezesPorDia: 3, gapHoras: 4, prioridade: true }] });
const cand = (id) => ({ item: { ofertaId: id }, oferta: { id, productId: 'c30-blister2', firstSeen: null }, afiliado: true });
const alvo = cand('amazon:B0HFNSM2T3');
assert.equal(destaqueDe(alvo.oferta, mapa).vezesPorDia, 3);

const regras = { ...REGRAS_WHATSAPP, destaques: mapa };
const h = (n) => Date.parse(`2026-12-23T${String(n).padStart(2, '0')}:00:00-03:00`);
const enviado = (n) => ({ ofertaId: alvo.item.ofertaId, at: new Date(h(n)).toISOString(), afiliado: true });
const primeiro = (diario, n) => planejar([cand('amazon:B000000000'), alvo], diario, { now: h(n), regras }).enviar[0]?.item.ofertaId;
assert.equal(primeiro([], 8), alvo.item.ofertaId);
assert.equal(primeiro([enviado(8)], 10), 'amazon:B000000000');
assert.equal(primeiro([enviado(8)], 12), alvo.item.ofertaId);
assert.equal(primeiro([enviado(8), enviado(12), enviado(16)], 22), 'amazon:B000000000');
console.log('ok social-destaque-amazon');
