// Versão do WhatsApp Web anunciada na conexão (02/12/2026). O Baileys embute uma versão fixa; quando o WhatsApp para de
// aceitá-la, toda conexão morre com "conexão fechada (código 405)" — foi o que derrubou o grupo e também o pareamento.
// Agora a versão é buscada na hora, e uma falha na busca não pode impedir a tentativa de envio.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { versaoWA } from '../tools/social-whatsapp.mjs';

let n = 0; const t = async (nome, fn) => { try { await fn(); n++; } catch (e) { e.message = `[${nome}] ${e.message}`; throw e; } };

await t('usa a versão que o Baileys buscar, e registra qual', async () => {
  const logs = [];
  const r = await versaoWA({ fetchLatestBaileysVersion: async () => ({ version: [2, 3000, 10], isLatest: true }) }, { log: (m) => logs.push(m) });
  assert.deepEqual(r, { version: [2, 3000, 10] });
  assert.match(logs.join(' '), /WhatsApp Web 2\.3000\.10/);
});

await t('busca que falha não derruba a conexão: segue com a versão embutida', async () => {
  const logs = [];
  const r = await versaoWA({ fetchLatestBaileysVersion: async () => { throw new Error('sem rede'); } }, { log: (m) => logs.push(m) });
  assert.deepEqual(r, {}, 'sem version, o makeWASocket usa a do Baileys');
  assert.match(logs.join(' '), /não deu para buscar a versão.*sem rede/);
});

await t('resposta estranha também não derruba', async () => {
  assert.deepEqual(await versaoWA({ fetchLatestBaileysVersion: async () => ({}) }), {});
  assert.deepEqual(await versaoWA({ fetchLatestBaileysVersion: async () => ({ version: 'nova' }) }), {});
});

await t('a conexão só manda version quando tem uma', () => {
  const src = fs.readFileSync(new URL('../tools/social-whatsapp.mjs', import.meta.url), 'utf8');
  assert.match(src, /\.\.\.\(version \? \{ version \} : \{\}\)/, 'spread condicional, para não mandar version indefinido');
});

await t('os três workflows instalam a mesma versão do Baileys, fixada', () => {
  const vs = ['social-whatsapp-auto', 'social-whatsapp-parear', 'social-top'].map((n2) => {
    const y = fs.readFileSync(new URL(`../.github/workflows/${n2}.yml`, import.meta.url), 'utf8');
    const m = y.match(/@whiskeysockets\/baileys@([^']+)'/);
    assert.ok(m, `${n2}: sem Baileys fixado`);
    return m[1];
  });
  assert.equal(new Set(vs).size, 1, `versões diferentes entre os workflows: ${vs.join(', ')}`);
  assert.doesNotMatch(vs[0], /-rc\d+$/, 'release candidate não: o 405 de 02/12 veio com a rc14');
});

console.log(`✓ whatsapp versão WA: ${n} grupos passaram`);
