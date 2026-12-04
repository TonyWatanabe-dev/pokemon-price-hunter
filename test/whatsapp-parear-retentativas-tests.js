// Pareamento que aguenta o código expirar (03/12/2026). O WhatsApp derruba a conexão com 408 uns 2 min e meio depois de
// emitir o código; antes disso o job inteiro falhava e era preciso disparar o workflow de novo, correndo contra o relógio.
// Agora o mesmo job pede um código novo a cada expiração.
process.env.SITE_SO_PARCEIROS = '0';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { main, lerArgs } from '../tools/social-whatsapp.mjs';

const CHAVE = 'x'.repeat(32);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'parear-'));
const ENV = { SOCIAL_WHATSAPP_CHAVE: CHAVE, SOCIAL_ENABLED: '1', SOCIAL_WHATSAPP_AUTO: '1' };
const io = () => { const l = []; const e = []; return { l, e, io: { log: (m) => l.push(String(m)), error: (m) => e.push(String(m)) } }; };
const sock = () => ({ groupFetchAllParticipating: async () => ({ '1@g.us': { subject: 'TCG Price Hunter | 01' } }) });

/** conectar falso: `falhas` diz o que acontece em cada tentativa ('408', 'outro' ou null para conectar). */
const fakeConectar = (falhas) => { const codigos = []; let n = 0;
  return { codigos, conectar: async (dir, o) => {
    const falha = falhas[n]; n += 1;
    o.aoCodigo?.(`COD${n}`); codigos.push(`COD${n}`);
    if (falha === '408') throw new Error('conexão fechada (código 408)');
    if (falha === 'outro') throw new Error('conexão fechada (código 401)');
    fs.writeFileSync(path.join(dir, 'creds.json'), '{"registered":true}');
    return { sock, fechar: async () => {} };
  } };
};
const args = (sessao, extra = []) => ['parear', '--sessao', sessao, '--numero', '5511927405250', ...extra];
const deps = (conectar) => ({ conectar, esperar: async () => {}, now: () => 0 });

let n = 0; const t = async (nome, fn) => { try { await fn(); n += 1; } catch (e) { e.message = `[${nome}] ${e.message}`; throw e; } };

await t('código que expira não derruba o job: pede outro e conecta', async () => {
  const sessao = path.join(tmp, 's1.bin'); const f = fakeConectar(['408', '408', null]); const x = io();
  assert.equal(await main(args(sessao), ENV, x.io, deps(f.conectar)), 0);
  assert.deepEqual(f.codigos, ['COD1', 'COD2', 'COD3'], 'três códigos, um por tentativa');
  const texto = x.l.join('\n');
  assert.match(texto, /Código de pareamento \(1 de 5\)/);
  assert.match(texto, /O código 1 expirou sem ser digitado\. Pedindo outro/);
  assert.match(texto, /Código de pareamento \(3 de 5\)/);
  assert.match(texto, /\*\*Conectado\.\*\*/);
  assert.ok(fs.existsSync(sessao), 'sessão cifrada salva');
});

await t('se todos expirarem, falha dizendo o que fazer — e não salva sessão', async () => {
  const sessao = path.join(tmp, 's2.bin'); const f = fakeConectar(['408', '408']); const x = io();
  assert.equal(await main(args(sessao, ['--tentativas', '2']), ENV, x.io, deps(f.conectar)), 2);
  assert.equal(f.codigos.length, 2);
  assert.match(x.e.join('\n'), /os 2 códigos expiraram sem ser digitados.*Conectar com número de telefone/s);
  assert.ok(!fs.existsSync(sessao));
});

await t('erro que não é expiração para na hora, sem queimar códigos', async () => {
  const sessao = path.join(tmp, 's3.bin'); const f = fakeConectar(['outro', null]); const x = io();
  assert.equal(await main(args(sessao), ENV, x.io, deps(f.conectar)), 2);
  assert.equal(f.codigos.length, 1, 'não insiste quando o motivo é outro');
  assert.match(x.e.join('\n'), /código 401/);
});

await t('--tentativas é validado', () => {
  assert.equal(lerArgs(args('s', ['--tentativas', '3'])).tentativas, '3');
  assert.throws(() => lerArgs(args('s', ['--tentativas', '0'])), /maior que zero/);
  assert.throws(() => lerArgs(args('s', ['--tentativas', 'muitas'])), /maior que zero/);
});

await t('o workflow de pareamento não precisa de mudança para isso', () => {
  const y = fs.readFileSync(new URL('../.github/workflows/social-whatsapp-parear.yml', import.meta.url), 'utf8');
  assert.match(y, /social-whatsapp\.mjs parear/);
  assert.doesNotMatch(y, /timeout-minutes: [1-9]\b/, 'o job precisa de tempo para emitir vários códigos');
});

fs.rmSync(tmp, { recursive: true, force: true });
console.log(`✓ whatsapp parear retentativas: ${n} grupos passaram`);
