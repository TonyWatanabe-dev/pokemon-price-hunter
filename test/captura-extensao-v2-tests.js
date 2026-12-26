// Extensão de captura v2 (26/12/2026): preço sem confundir com cupom, vendedor na página do produto, busca parcial/vazia, fila de
// pendentes, loja pedindo verificação e service worker (alarme, virada do dia). Fixtures SINTÉTICAS, sem rede e sem Chrome.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const CAP = path.join(ROOT, 'tools', 'captura');
const EXT = path.join(CAP, 'extensao');
const fonte = (...p) => fs.readFileSync(path.join(...p), 'utf8');
const js = (x) => JSON.parse(JSON.stringify(x));
const AGORA = '2026-12-26T12:00:00.000Z';
const T0 = Date.parse(AGORA);

// ---- leitor
const L = vm.runInNewContext(`${fonte(CAP, 'leitor.js')}\n;({precosDoTexto, lerProduto, lerPagina, soPokemon})`, {});
assert.deepEqual(js(L.precosDoTexto('R$ 5 OFF\nR$ 89,90')), [89.9], 'cupom não é preço');
assert.deepEqual(js(L.precosDoTexto('Cupom de R$ 10\nR$ 1.049,90\n12x de R$ 99,90')), [1049.9], 'cupom antes e parcela ficam de fora');
assert.deepEqual(js(L.precosDoTexto('R$ 100,00 - R$ 150,00')), [100, 150]);
assert.deepEqual(js(L.precosDoTexto('Frete grátis\nR$ 40')), [40]);
const shopee = (texto) => L.lerPagina({ querySelectorAll: () => [{ href: 'https://shopee.com.br/x-i.1.2', innerText: texto }] }, { hostname: 'shopee.com.br' }, AGORA).itens[0];
assert.equal(shopee('2x Blister Triplo Pokémon\nR$ 15 OFF\nR$ 89,90\n1,2mil vendidos').titulo, '2x Blister Triplo Pokémon', 'título que começa com número vale');
assert.equal(shopee('2x Blister Triplo Pokémon\nR$ 15 OFF\nR$ 89,90').preco, 89.9);
assert.equal(shopee('Box Pokémon\nR$ 89,90\n-30%').precoDe, null);
assert.deepEqual(js(L.soPokemon([{ titulo: 'Fritadeira' }, { titulo: 'Box POKÉMON' }], false)), [{ titulo: 'Box POKÉMON' }]);
assert.equal(L.soPokemon([{ titulo: 'Deck' }], true).length, 1);

const el = (textContent, sel = {}) => ({ textContent, querySelector: (s) => sel[s] || null });
const docAz = (sel) => ({ querySelector: (s) => sel[s] || null, querySelectorAll: () => [] });
const AZ = { hostname: 'www.amazon.com.br', origin: 'https://www.amazon.com.br', pathname: '/Blister/dp/B0ABCDEF12/ref=sr_1' };
const CORE = '#corePriceDisplay_desktop_feature_div .a-price:not(.a-text-price)';
const p1 = L.lerProduto(docAz({ '#productTitle': el(' Blister Duplo Pokémon '), [CORE]: el('', { '.a-offscreen': el(' '), '.a-price-whole': el('57,'), '.a-price-fraction': el('26') }), '#sellerProfileTriggerId': el('LOJA X') }), AZ, AGORA);
assert.deepEqual([p1.id, p1.titulo, p1.preco, p1.vendedor, p1.url], ['B0ABCDEF12', 'Blister Duplo Pokémon', 57.26, 'LOJA X', 'https://www.amazon.com.br/dp/B0ABCDEF12']);
assert.equal(L.lerProduto(docAz({ '#productTitle': el('Pokémon') }), AZ, AGORA).preco, null, 'esgotado: sem preço');
assert.equal(L.lerProduto(docAz({}), { ...AZ, pathname: '/s' }, AGORA), null);
const SH = { hostname: 'shopee.com.br', origin: 'https://shopee.com.br', pathname: '/Blister-i.111.222' };
const ld = (o) => ({ querySelector: () => null, querySelectorAll: () => [{ textContent: 'não é json' }, { textContent: JSON.stringify(o) }] });
const prod = { '@type': 'Product', name: 'Blister Pokémon', url: 'https://shopee.com.br/Blister-i.111.222', offers: { price: '10', seller: { name: 'Loja Y' } } };
assert.deepEqual([L.lerProduto(ld(prod), SH, AGORA).vendedor, L.lerProduto(ld(prod), SH, AGORA).preco], ['Loja Y', null]);
assert.equal(L.lerProduto(ld({ ...prod, url: 'https://shopee.com.br/z-i.9.9' }), SH, AGORA).vendedor, null, 'dados do produto anterior não valem');

// ---- lote, buscas e fila
const NOMES_LOTE = 'LOJAS, acumular, loteVazio, marcarBusca, estadoBusca, ehBuscaPokemon, ehVerificacao, filaPendentes, proximaBusca, lembrarVendedor, comVendedor, completarVendedor, semVendedor, separarLinks, textoLinks, urlAnuncio, aAbrir, marcarGravado, VALIDADE_BUSCA_MS, PAUSA_BARRADA_MS';
const B = vm.runInNewContext(`${fonte(EXT, 'lote.js')}\n;({${NOMES_LOTE}})`, { URL });
const S1 = 'https://shopee.com.br/search?keyword=pokemon%20tcg%20blister'; const S2 = 'https://shopee.com.br/search?keyword=pokemon%20lata';
const M1 = 'https://lista.mercadolivre.com.br/pokemon-tcg-blister-duplo'; const M2 = 'https://lista.mercadolivre.com.br/pokemon-tcg-30-anos';
let b = B.marcarBusca({}, S1, 8, T0, { fim: false });
assert.deepEqual([B.estadoBusca(b, S1, T0).situacao, B.estadoBusca(b, S1, T0).feita], ['parcial', false], 'Shopee sem rolar não conta como feita');
b = B.marcarBusca(b, S1, 60, T0 + 1, { fim: true });
assert.equal(B.estadoBusca(b, S1, T0 + 1).situacao, 'feita');
b = B.marcarBusca(b, S1, 10, T0 + 2, { fim: false });
assert.equal(B.estadoBusca(b, S1, T0 + 2).situacao, 'feita', 'reabrir não desfaz a busca completa');
assert.equal(B.marcarBusca(b, S1, 0, T0 + 3, { vazia: true }), b, 'página vazia não apaga leitura boa');
assert.equal(B.estadoBusca(B.marcarBusca({}, M1, 0, T0, { vazia: true }), M1, T0).situacao, 'vazia');
assert.equal(B.estadoBusca({ 'mercadolivre:/pokemon-tcg-blister-duplo': { em: T0, n: 5 } }, M1, T0).feita, true, 'registro da v1 continua valendo');
assert.ok(B.ehBuscaPokemon(M1) && B.ehBuscaPokemon('https://www.amazon.com.br/s?k=Pok%C3%A9mon+lata') && !B.ehBuscaPokemon('https://www.amazon.com.br/s?k=air+fryer'));
assert.ok(B.ehVerificacao('https://www.mercadolivre.com.br/gz/account-verification?go=x') && B.ehVerificacao('https://shopee.com.br/verify/captcha?x=1') && !B.ehVerificacao(S1) && !B.ehVerificacao('https://exemplo.test/verify/'));
const LISTA = { mercadolivre: [{ url: M1 }, { url: M2 }], shopee: [{ url: S1 }, { url: S2 }], amazon: [] };
assert.deepEqual(js(B.filaPendentes(LISTA, {}, {}, T0).map((x) => x.url)), [M1, M2, S1, S2]);
assert.deepEqual(js(B.filaPendentes(LISTA, {}, { mercadolivre: T0 }, T0 + 1000).map((x) => x.url)), [S1, S2], 'loja que pediu verificação espera');
assert.equal(B.filaPendentes(LISTA, {}, { mercadolivre: T0 }, T0 + B.PAUSA_BARRADA_MS).length, 4);
const parcial = B.marcarBusca({}, S1, 3, T0, { fim: false });
assert.equal(B.filaPendentes(LISTA, parcial, {}, T0).at(-1).url, S1, 'já tentada vai para o fim da fila');
assert.equal(B.proximaBusca(LISTA, parcial, {}, S1, T0).url, S2, 'segue na mesma loja');
assert.equal(B.proximaBusca({ mercadolivre: [{ url: M1 }] }, {}, {}, M1, T0), null, 'nunca aponta para a própria página');

// abrir todas: Shopee incluída, sem repetir aba aberta; loja que pediu verificação abre só uma página
assert.deepEqual(js(B.aAbrir(LISTA, {}, {}, [], T0).map((x) => x.url)), [M1, M2, S1, S2]);
assert.deepEqual(js(B.aAbrir(LISTA, {}, {}, [S1, 'https://shopee.com.br/', undefined], T0).map((x) => x.url)), [M1, M2, S2]);
assert.deepEqual(js(B.aAbrir(LISTA, {}, { shopee: T0 }, [], T0).map((x) => x.url)), [M1, M2, S1]);
assert.deepEqual(js(B.aAbrir(LISTA, {}, {}, [], T0, 'shopee').map((x) => x.loja)), ['shopee', 'shopee']);

// links do dono: prontos x a gerar
{
  const i = (id, preco, titulo = 'Blister Pokémon') => ({ loja: 'shopee', id, titulo, preco });
  const l = B.acumular(B.loteVazio('d'), 'shopee', [i('1/2', 20), i('3/4', 10), i('5/6', 5, 'Pelúcia Pokémon')], 'd');
  const r = B.separarLinks(l, 'shopee', { shopee: { '1/2': 'https://s.shopee.com.br/abc' } });
  assert.deepEqual(js([r.com.map((x) => x.link), r.sem.map((x) => x.id)]), [['https://s.shopee.com.br/abc'], ['3/4']], 'pelúcia fica fora');
  assert.equal(B.textoLinks(r.com), 'Blister Pokémon\nR$ 20,00\nhttps://s.shopee.com.br/abc');
  assert.deepEqual([B.urlAnuncio(i('3/4', 1)), B.urlAnuncio({ loja: 'mercadolivre', id: 'MLB123' }), B.urlAnuncio({ loja: 'amazon', id: 'B0A' })], ['https://shopee.com.br/product/3/4', 'https://produto.mercadolivre.com.br/MLB-123-_JM', 'https://www.amazon.com.br/dp/B0A']);
  const { linksDoDono } = await import('../api/_lib/affiliates.mjs');
  const d = linksDoDono();
  assert.ok(Object.keys(d.mercadolivre).length && Object.values(d.shopee).every((u) => u.startsWith('https://s.shopee.com.br/')) && Object.values(d.amazon).every((u) => u.startsWith('https://link.amazon/')));
}

// ---- vendedor
const it = { loja: 'amazon', id: 'B0A', titulo: 'Blister Pokémon', preco: 10, vendedor: null };
const vs = B.lembrarVendedor({ 'amazon|VELHO': { nome: 'v', em: T0 - 31 * 864e5 } }, { ...it, vendedor: 'LOJA X' }, T0);
assert.deepEqual(js(vs), { 'amazon|B0A': { nome: 'LOJA X', em: T0 } }, 'esquece depois de 30 dias');
assert.equal(B.comVendedor([it], vs, T0)[0].vendedor, 'LOJA X');
assert.equal(B.comVendedor([it], undefined, T0)[0].vendedor, null);
let lote = B.acumular(B.loteVazio('d'), 'amazon', [it], 'd');
assert.equal(B.semVendedor(lote, 'amazon').length, 1);
lote = B.completarVendedor(lote, { ...it, vendedor: 'LOJA X' });
assert.equal(B.semVendedor(lote, 'amazon').length, 0);
assert.equal(B.acumular(lote, 'amazon', [{ ...it, preco: 9 }], 'd').lojas.amazon.itens.B0A.vendedor, 'LOJA X', 'reler a busca não apaga o vendedor');

// ---- service worker com chrome simulado
{
  const store = {}; const baixados = []; const alarmes = {}; let aoAlarme; let aoMsg;
  const evento = (f) => ({ addListener: f || (() => {}) });
  const ctx = vm.createContext({ URL, console, setTimeout, clearTimeout, encodeURIComponent });
  ctx.importScripts = () => vm.runInContext(fonte(EXT, 'lote.js'), ctx);
  ctx.chrome = {
    storage: { local: { get: async (k) => js(Object.fromEntries([].concat(k).filter((x) => x in store).map((x) => [x, store[x]]))), set: async (o) => { Object.assign(store, js(o)); } } },
    downloads: { download: async (o) => { baixados.push(o.filename); } },
    alarms: { create: (n, o) => { alarmes[n] = o; }, clear: async (n) => { delete alarmes[n]; }, onAlarm: evento((f) => { aoAlarme = f; }) },
    action: { setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {} },
    runtime: { onStartup: evento(), onMessage: evento((f) => { aoMsg = f; }) },
  };
  // Leitura de ontem que não chegou a ser gravada.
  store.lote = js(B.acumular(B.loteVazio('2026-01-01'), 'shopee', [{ ...it, loja: 'shopee', id: '1/2' }], '2026-01-01'));
  vm.runInContext(fonte(EXT, 'background.js'), ctx);
  const mandar = (m) => new Promise((r) => { assert.equal(aoMsg(m, {}, r), true); });
  assert.deepEqual(js(await mandar({ tipo: 'itens', loja: 'amazon', itens: [it], url: 'https://www.amazon.com.br/s?k=pokemon', naPagina: 1, fim: true })), { ok: true });
  assert.deepEqual(baixados, ['tph-capturas/captura-shopee-2026-01-01.json'], 'virada do dia grava o lote de ontem antes de recomeçar');
  assert.ok(alarmes['gravar:amazon'], 'gravação agendada por alarme');
  aoAlarme({ name: 'gravar:amazon' });
  await mandar({ tipo: 'produto', item: { ...it, vendedor: 'LOJA X' } });
  assert.match(baixados[1], /captura-amazon-/);
  assert.equal(store.lote.lojas.amazon.itens.B0A.vendedor, 'LOJA X');
  await mandar({ tipo: 'verificacao', loja: 'amazon' });
  assert.ok(store.avisos.amazon);
  await mandar({ tipo: 'itens', loja: 'amazon', itens: [it], url: 'https://www.amazon.com.br/s?k=pokemon', naPagina: 1, fim: true });
  assert.equal(store.avisos.amazon, null, 'voltou a ler: tira o aviso');
  assert.equal(aoMsg({ tipo: 'outro' }, {}, () => {}), false);
}
console.log('captura-extensao-v2-tests: ok');
