// esperarChecks (16/12/2026): `gh pr checks --watch` sai na hora com "no checks reported" quando o PR acabou de abrir; isso não é falha.
import assert from 'node:assert/strict';
import { esperarChecks } from '../tools/captura/publicar-pr.mjs';

const roda = (respostas) => { const logs = []; let pausas = 0; let i = 0;
  const run = () => respostas[Math.min(i++, respostas.length - 1)];
  return { logs, pausas: () => pausas, chamadas: () => i, run, call: (extra = {}) => esperarChecks({ run, log: (m) => logs.push(m), pr: 'u/7', dormir: () => { pausas++; }, ...extra }) };
};
const semChecks = { status: 1, stdout: '', stderr: "no checks reported on the 'x' branch" };

{ const t = roda([semChecks, semChecks, { status: 8, stdout: '', stderr: '' }, { status: 0, stdout: '', stderr: '' }]);
  assert.equal(t.call(), true); assert.equal(t.pausas(), 3); assert.equal(t.chamadas(), 4); }
{ const t = roda([{ status: 0, stdout: '', stderr: '' }]); assert.equal(t.call(), true); assert.equal(t.pausas(), 0); }
{ const t = roda([{ status: 1, stdout: 'test\tfail', stderr: '' }]); assert.equal(t.call(), false); assert.equal(t.pausas(), 0, 'vermelho de verdade falha sem esperar'); }
{ const t = roda([semChecks]); assert.equal(t.call({ tentativas: 3 }), false); assert.equal(t.chamadas(), 3); assert.equal(t.pausas(), 2); }
console.log('publicar-pr-checks-tests: ok');
