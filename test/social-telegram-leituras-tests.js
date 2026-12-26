// 26/12/2026: leituras manuais do dono no Telegram (mesma regra do WhatsApp, 48 h) e preço do Pix rotulado no post.
process.env.SITE_SO_PARCEIROS = '0';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { main, candidatosManuais } from '../tools/social-telegram-auto.mjs';

const NOW = Date.parse('2026-12-26T15:00:00Z'); const h = (n) => new Date(NOW - n * 3600e3).toISOString();
const state = { generatedAt: h(0), products: [{ id: 'me05-blister3', collection: 'me05', name: 'Blister Triplo ME05', type: 'blister', boosters: 3, msrp: 42.99, image: 'https://img.test/b3.jpg' }],
  offers: [{ id: 'abc123', storeId: 'shopee', sku: '1234/567891', productId: 'me05-blister3', price: 30, stock: 'OUT_OF_STOCK' }] };
const sh = (at, x = {}) => ({ item: '1234/567891', productId: 'me05-blister3', title: 'Blister Triplo ME05', url: 'https://s.shopee.com.br/Abc1', price: 30, priceCupom: null, seller: 'Loja', capturedAt: at, ...x });
const base = { now: NOW, env: {}, afiliados: { anuncios: {} }, cupons: [], campanha: null };
const lista = (l) => candidatosManuais(state, { ...base, leituras: { shopee: [l], amazon: [], ml: [] } });

assert.equal(lista(sh(h(5))).length, 1, 'leitura de 5 h entra');
assert.equal(lista(sh(h(50))).length, 0, 'leitura de 50 h fica de fora');
assert.equal(lista(sh(h(5)))[0].item.ofertaId, 'abc123', 'usa o id do state: a mesma oferta não sai duas vezes');
assert.match(lista(sh(h(5), { precoPix: true }))[0].item.texto, /R\$\s?30,00<\/b> no Pix/);
assert.doesNotMatch(lista(sh(h(5)))[0].item.texto, /no Pix/);

// Rodada inteira (fetch falso): sem as leituras nada sai; com elas, sai um post com foto e entra no diário.
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tg-lei-')); const w = (n, o) => { const f = path.join(dir, n); fs.writeFileSync(f, JSON.stringify(o)); return f; };
const ENV = { SOCIAL_ENABLED: '1', SOCIAL_AUTO: '1', SOCIAL_CUPONS: '0', SOCIAL_TELEGRAM_BOT_TOKEN: '123456:ABCDEFGHIJKLMNOPQRSTUVWXYZabcd', SOCIAL_TELEGRAM_CHAT_ID: '-100123' };
const calls = []; const f = async (url) => { calls.push(String(url)); const d = String(url).includes('/getChat') ? { ok: true, result: { title: 'G' } } : { ok: true, result: { message_id: 9 } }; return { ok: true, status: 200, json: async () => d }; };
const io = { log() {}, error() {} }; const diario = path.join(dir, 'd.json');
const args = ['--state', w('s.json', state), '--diario', diario, '--titulo', 'G'];
assert.equal(await main(args, ENV, io, f, () => NOW), 0); assert.ok(!calls.some((u) => u.includes('/sendPhoto')), 'sem leituras: nada a postar');
assert.equal(await main([...args, '--shopee', w('sh.json', { ofertas: [sh(h(5))] })], ENV, io, f, () => NOW), 0);
assert.equal(calls.filter((u) => u.includes('/sendPhoto')).length, 1);
assert.deepEqual(JSON.parse(fs.readFileSync(diario, 'utf8')).map((d) => [d.ofertaId, d.afiliado]), [['abc123', true]]);
assert.match(fs.readFileSync(new URL('../.github/workflows/social-telegram-auto.yml', import.meta.url), 'utf8'), /--shopee config\/afiliados\/shopee-ofertas\.json --amazon config\/afiliados\/amazon\.json --ml config\/afiliados\/ml-leituras\.json/);
console.log('✓ Telegram: leituras manuais de 48 h e preço no Pix');
