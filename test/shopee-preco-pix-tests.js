// Leitura manual da Shopee com `precoPix: true` sai como preço do Pix (site e grupos dizem "no Pix"); sem a marca, continua preço da loja.
import assert from 'node:assert/strict';
import { ofertasManuaisParceiras } from '../api/_lib/affiliates.mjs';

const now = new Date('2026-12-26T14:00:00Z');
const linha = (item, extra = {}) => ({ productId: 'c30-etb', item, title: 'ETB 30 Anos', url: `https://s.shopee.com.br/x${item.slice(-3)}`, price: 643.91, priceCupom: null, seller: 'Loja', stockNote: null, capturedAt: '2026-12-26T13:00:00Z', ...extra });
const out = ofertasManuaisParceiras({ now, products: ['c30-etb'], amazon: { links: [] }, ml: { ofertas: [] }, cfg: { anuncios: {} },
  shopee: { ofertas: [linha('1234/567891', { precoPix: true }), linha('1234/567892')] } });
const de = (sku) => out.find((o) => o.sku === sku);
assert.equal(out.length, 2);
assert.deepEqual([de('1234/567891').priceKind, de('1234/567891').priceKindLabel, de('1234/567891').prices], ['pix', 'Pix', { pix: 643.91 }]);
assert.deepEqual([de('1234/567892').priceKind, de('1234/567892').prices], ['base', { base: 643.91 }]);
console.log('ok shopee-preco-pix');
