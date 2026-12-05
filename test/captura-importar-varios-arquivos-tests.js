// CLI do importador de capturas (tools/captura-importar.mjs): aceita vários arquivos numa chamada e soma o resumo.
// Até 05/12/2026 só o primeiro argumento era lido e os demais eram ignorados em silêncio — importar as três lojas de
// uma vez gravava só a primeira e o resumo dizia "gravados 0" nas outras, que é fácil de ler como "não tinha nada".
// Tudo com --seco: não grava nada em config/. Sem rede e sem banco.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { lerArgs, main } from '../tools/captura-importar.mjs';

let n = 0; const t = (nome, fn) => { try { fn(); n++; } catch (e) { e.message = `[${nome}] ${e.message}`; throw e; } };
const ta = async (nome, fn) => { try { await fn(); n++; } catch (e) { e.message = `[${nome}] ${e.message}`; throw e; } };

t('lerArgs: vários caminhos e --seco em qualquer posição', () => {
  assert.deepEqual(lerArgs(['a.json', 'b.json']), { arquivos: ['a.json', 'b.json'], seco: false });
  assert.deepEqual(lerArgs(['a.json', '--seco', 'b.json']), { arquivos: ['a.json', 'b.json'], seco: true });
});

t('lerArgs: falha fechado em flag desconhecida e sem arquivo', () => {
  assert.throws(() => lerArgs(['a.json', '--turbo']), /argumento desconhecido: --turbo/);
  assert.throws(() => lerArgs(['--seco']), /uso:/);
  assert.throws(() => lerArgs([]), /uso:/);
});

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'tph-captura-'));
const escrever = (nome, loja, itens) => {
  const p = path.join(tmp, nome);
  fs.writeFileSync(p, JSON.stringify({ versao: 1, loja, origem: 'extensao', itens }));
  return p;
};
const item = (titulo, preco) => ({ capturadoEm: '2026-12-05T13:00:00.000Z', id: `${titulo.length}${preco}`, loja: 'x',
  preco, precoDe: null, titulo, url: 'https://exemplo.invalido/anuncio', vendedor: null, freteGratis: false });

const ml = escrever('captura-mercadolivre-fixture.json', 'mercadolivre', [item('Blister Triplo Pokémon Reinado Delta', 39.9), item('Carta avulsa Pikachu ex', 12)]);
const sh = escrever('captura-shopee-fixture.json', 'shopee', [item('Booster Box Reinado Delta 36 Pacotes', 360.81)]);
const am = escrever('captura-amazon-fixture.json', 'amazon', [item('Box Treinador Avançado Reinado Delta', 427.41)]);

await ta('main: lê os três arquivos e soma, com o detalhe por arquivo', async () => {
  const r = await main([ml, sh, am, '--seco'], { log: () => {} });
  assert.equal(r.lidos, 4, 'somou os itens dos três arquivos');
  assert.equal(r.arquivos.length, 3);
  assert.deepEqual(r.arquivos.map((a) => a.loja), ['mercadolivre', 'shopee', 'amazon']);
  assert.deepEqual(r.arquivos.map((a) => a.lidos), [2, 1, 1]);
  assert.equal(r.seco, true);
});

await ta('main: um arquivo só continua funcionando igual', async () => {
  const r = await main([ml, '--seco'], { log: () => {} });
  assert.equal(r.lidos, 2);
  assert.equal(r.arquivos.length, 1);
});

await ta('main: arquivo ilegível diz qual é, e nenhum resumo sai pela metade', async () => {
  const ruim = path.join(tmp, 'quebrado.json');
  fs.writeFileSync(ruim, '{ isso não é json');
  await assert.rejects(() => main([ml, ruim, '--seco'], { log: () => {} }), /arquivo ilegível \(quebrado\.json\)/);
});

await ta('main: --seco não escreve nada em config/ nem em tools/captura/', async () => {
  const antes = ['config/afiliados/ml-ofertas.json', 'config/afiliados/shopee-ofertas.json', 'config/afiliados/amazon.json',
    'tools/captura/sem-link-mercadolivre.txt'].map((f) => {
    const p = new URL('../' + f, import.meta.url);
    try { return fs.readFileSync(p, 'utf8'); } catch { return null; }
  });
  await main([ml, sh, am, '--seco'], { log: () => {} });
  const depois = ['config/afiliados/ml-ofertas.json', 'config/afiliados/shopee-ofertas.json', 'config/afiliados/amazon.json',
    'tools/captura/sem-link-mercadolivre.txt'].map((f) => {
    const p = new URL('../' + f, import.meta.url);
    try { return fs.readFileSync(p, 'utf8'); } catch { return null; }
  });
  assert.deepEqual(depois, antes);
});

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`✓ captura-importar vários arquivos: ${n} grupos passaram`);
