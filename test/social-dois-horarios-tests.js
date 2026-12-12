// Cadência dos grupos (11/12/2026, pedido do dono): blister de qualquer tipo e unitário saem até 2 vezes por dia (dois
// horários); o resto sai no máximo 1 vez por dia. Vale para Telegram e WhatsApp. Sem rede e sem banco.
import assert from 'node:assert/strict';
import { planejar, REGRAS, REGRAS_WHATSAPP } from '../src/agents/social/auto.js';

let n = 0; const t = (nome, fn) => { try { fn(); n++; } catch (e) { e.message = `[${nome}] ${e.message}`; throw e; } };
const BR = (hhmm, dia = '2026-12-12') => Date.parse(`${dia}T${hhmm}:00-03:00`);
const cand = (id, afiliado = true) => ({ afiliado, loja: 'mercadolivre', oferta: { productId: id, storeId: 'mercadolivre', firstSeen: '2026-12-01T00:00:00Z' }, item: { ofertaId: `o-${id}` } });
const env = (id, at) => ({ ofertaId: `o-${id}`, at: new Date(at).toISOString(), afiliado: true });
const sai = (regras, c, diario, now) => planejar([c], diario, { now, regras }).enviar.length === 1;

for (const [nome, regras] of [['Telegram', REGRAS], ['WhatsApp', REGRAS_WHATSAPP]]) {
  t(`${nome}: blister sai no 2º horário do dia, depois de 6 h`, () => {
    const b = cand('me05-blister3');
    assert.equal(sai(regras, b, [env('me05-blister3', BR('09:00'))], BR('10:00')), false, 'antes do intervalo entre os horários');
    assert.equal(sai(regras, b, [env('me05-blister3', BR('09:00'))], BR('15:30')), true, '2º horário');
  });
  t(`${nome}: blister não sai uma 3ª vez no mesmo dia`, () => {
    const b = cand('me05-blister1');
    assert.equal(sai(regras, b, [env('me05-blister1', BR('08:00')), env('me05-blister1', BR('15:00'))], BR('22:00')), false);
    assert.equal(sai(regras, b, [env('me05-blister1', BR('08:00')), env('me05-blister1', BR('15:00'))], BR('08:30', '2026-12-13')), true, 'no dia seguinte volta');
  });
  t(`${nome}: o resto (box, ETB, 30 Anos) sai 1 vez por dia`, () => {
    for (const id of ['me04-box36', 'me05-etb', 'c30-colecao_poster']) {
      assert.equal(sai(regras, cand(id), [env(id, BR('09:00'))], BR('16:00')), false, `${id} no mesmo dia`);
      assert.equal(sai(regras, cand(id), [env(id, BR('09:00'))], BR('09:30', '2026-12-13')), true, `${id} no dia seguinte`);
    }
  });
}
console.log(`✓ social-dois-horarios: ${n} grupos passaram`);
