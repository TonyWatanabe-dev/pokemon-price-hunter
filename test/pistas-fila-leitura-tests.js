// Fila de leitura manual das pistas (tools/pistas-fila-leitura.mjs): janela por idade do post, match de produto,
// destino limpo sem link de afiliado de terceiro e marcação de quem já tem link do dono. Sem rede e sem banco.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { prepararPistas, resolverFila, marcarLinkDoDono, horasDoPost, main } from '../tools/pistas-fila-leitura.mjs';

const t = (name, fn) => { try { fn(); } catch (e) { e.message = `${name}: ${e.message}`; throw e; } };
const ta = async (name, fn) => { try { await fn(); } catch (e) { e.message = `${name}: ${e.message}`; throw e; } };
const AGORA = Date.parse('2026-12-03T12:00:00Z');
const iso = (h) => new Date(AGORA - h * 36e5).toISOString();
const catalog = JSON.parse(fs.readFileSync(new URL('../config/catalog.json', import.meta.url), 'utf8'));

const pista = (over = {}) => ({ key: 'tg:anjostcg/1', source: 'Telegram anjostcg', postUrl: 'https://t.me/anjostcg/1',
  title: 'Blister Triplo Celebração 30 Anos Lucario', text: 'Blister Triplo Celebração 30 Anos\nR$ 219,99', price: 219.99,
  url: 'https://meli.la/abc123', postedAt: iso(2), expired: false, ...over });

t('horasDoPost: data ilegível ou no futuro não vira idade', () => {
  assert.equal(horasDoPost({ postedAt: null }, AGORA), null);
  assert.equal(horasDoPost({ postedAt: 'ontem' }, AGORA), null);
  assert.equal(horasDoPost({ postedAt: iso(-5) }, AGORA), null); // 5 h no futuro
  assert.equal(Math.round(horasDoPost({ postedAt: iso(3) }, AGORA)), 3);
});

t('prepararPistas: respeita janela, descarta expirada e identifica o produto', () => {
  const r = prepararPistas([pista(), pista({ key: 'tg:anjostcg/2', postedAt: iso(100) }), pista({ key: 'tg:anjostcg/3', expired: true })],
    catalog, { now: AGORA, horas: 72 });
  assert.equal(r.length, 1);
  assert.equal(r[0].key, 'tg:anjostcg/1');
  assert.equal(r[0].precoPostado, 219.99);
  assert.equal(r[0].productId, 'c30-blister3');
  assert.match(r[0].produto, /Blister Triplo/);
});

t('prepararPistas: sem data válida a pista fica fora da fila', () => {
  assert.equal(prepararPistas([pista({ postedAt: null })], catalog, { now: AGORA }).length, 0);
});

await ta('resolverFila: guarda o anúncio limpo e nunca o link do post', async () => {
  const fetch = async (url) => (url === 'https://meli.la/abc123'
    ? { status: 302, headers: new Map([['location', 'https://produto.mercadolivre.com.br/MLB-5566778899-box-_JM?tracking=anjos']]), text: async () => '' }
    : { status: 200, headers: new Map(), text: async () => '' });
  const fila = await resolverFila(prepararPistas([pista()], catalog, { now: AGORA }), { fetch });
  assert.equal(fila.length, 1);
  assert.equal(fila[0].loja, 'mercadolivre');
  assert.equal(fila[0].anuncioId, 'MLB5566778899');
  assert.ok(!fila[0].url.includes('tracking'), 'parâmetro de rastreio na url');
  const serial = JSON.stringify(fila);
  assert.ok(!serial.includes('meli.la'), 'link de afiliado de terceiro vazou para a fila');
  assert.ok(!('linkPost' in fila[0]), 'linkPost ficou na fila');
});

await ta('resolverFila: destino não resolvido entra com o erro, sem derrubar a fila', async () => {
  const fetch = async () => { throw new Error('bloqueado'); };
  const fila = await resolverFila(prepararPistas([pista()], catalog, { now: AGORA }), { fetch });
  assert.equal(fila.length, 1);
  assert.equal(fila[0].anuncioId, null);
  assert.ok(fila[0].erro);
});

await ta('resolverFila: --loja filtra o destino de outra loja', async () => {
  const fetch = async () => ({ status: 302, headers: new Map([['location', 'https://www.amazon.com.br/dp/B0TEST1234']]), text: async () => '' });
  const p = prepararPistas([pista({ url: 'https://link.amazon/B0bpIccPE' })], catalog, { now: AGORA });
  assert.equal((await resolverFila(p, { fetch })).length, 1, 'sem --loja a pista da Amazon entra');
  assert.equal((await resolverFila(p, { fetch, lojas: new Set(['mercadolivre']) })).length, 0);
});

await ta('resolverFila: com --loja, destino não resolvido fica fora', async () => {
  const fetch = async () => { throw new Error('bloqueado'); };
  const fila = await resolverFila(prepararPistas([pista()], catalog, { now: AGORA }), { fetch, lojas: new Set(['mercadolivre']) });
  assert.equal(fila.length, 0);
});

t('marcarLinkDoDono: diz quem já tem link no mapa de afiliados', () => {
  const afiliados = { mercadolivre: { anuncios: { MLB111: 'https://meli.la/dono' } } };
  const r = marcarLinkDoDono([{ loja: 'mercadolivre', anuncioId: 'MLB111' }, { loja: 'mercadolivre', anuncioId: 'MLB222' }, { loja: 'amazon', anuncioId: 'B0X' }], afiliados);
  assert.deepEqual(r.map((x) => x.linkDono), [true, false, null]);
});

await ta('main: argumento desconhecido falha fechado', async () => {
  await assert.rejects(() => main(['--canal', 'anjostcg', '--turbo'], { lerCanal: async () => '' }), /argumento desconhecido/);
});

await ta('main: canal com falha vira aviso e a fila segue vazia', async () => {
  const rep = await main(['--canal', 'anjostcg'], { lerCanal: async () => { throw new Error('canal privado'); }, log: () => {}, now: AGORA });
  assert.equal(rep.fila.length, 0);
  assert.equal(rep.falhas.length, 1);
  assert.match(rep.falhas[0].reason, /privado/);
});

console.log('pistas-fila-leitura-tests ok');
