// Janela das leituras manuais no grupo (29/11/2026, decisão do dono): enquanto a API do ML está barrada, 48 h em vez
// de 24 h, porque com 24 h o grupo ficava mudo por meio dia a cada captura. Fora da janela volta sozinho para 24 h.
process.env.SITE_SO_PARCEIROS = '0';
import assert from 'node:assert/strict';
import { horasExternas, ofertasExternas, candidatoExterno, HORAS_PADRAO, HORAS_ML_BARRADO, JANELA_ML_BARRADO } from '../src/agents/social/externas.js';
import { candidatosWhatsApp } from '../tools/social-whatsapp.mjs';

const DENTRO = Date.parse('2026-12-01T18:00:00Z');
const FORA = Date.parse('2026-12-25T18:00:00Z');
let n = 0; const t = (nome, fn) => { try { fn(); n++; } catch (e) { e.message = `[${nome}] ${e.message}`; throw e; } };

t('horasExternas: 48 h na janela, 24 h fora, nas duas pontas', () => {
  assert.equal(horasExternas(DENTRO), HORAS_ML_BARRADO);
  assert.equal(horasExternas(FORA), HORAS_PADRAO);
  assert.equal(horasExternas(Date.parse(JANELA_ML_BARRADO.de)), HORAS_ML_BARRADO);
  assert.equal(horasExternas(Date.parse(JANELA_ML_BARRADO.ate)), HORAS_ML_BARRADO);
  assert.equal(horasExternas(Date.parse(JANELA_ML_BARRADO.de) - 1), HORAS_PADRAO);
  assert.equal(horasExternas(Date.parse(JANELA_ML_BARRADO.ate) + 1), HORAS_PADRAO);
  assert.ok(HORAS_ML_BARRADO === 48 && HORAS_PADRAO === 24);
});

const products = [{ id: 'me05-blister3', name: 'Blister Triplo ME05', msrp: 42.99, image: 'https://img/b3.jpg' }];
const leitura = (h, now) => ({ item: 'MLB1111111111', productId: 'me05-blister3', title: 'ML', url: 'https://meli.la/1',
  price: 29.9, capturedAt: new Date(now - h * 3600e3).toISOString() });

t('leitura de 36 h entra na janela e fica de fora depois dela', () => {
  const dentro = ofertasExternas({ now: DENTRO, products, offers: [], ml: [leitura(36, DENTRO)], maxHoras: horasExternas(DENTRO) });
  assert.equal(dentro.length, 1, '36 h < 48 h');
  const fora = ofertasExternas({ now: FORA, products, offers: [], ml: [leitura(36, FORA)], maxHoras: horasExternas(FORA) });
  assert.equal(fora.length, 0, '36 h > 24 h');
  assert.equal(ofertasExternas({ now: DENTRO, products, offers: [], ml: [leitura(50, DENTRO)], maxHoras: horasExternas(DENTRO) }).length, 0, '50 h não entra nem na janela');
});

t('candidatosWhatsApp usa a janela pelo now; SOCIAL_EXTERNAS_HORAS manda mais', () => {
  const state = { generatedAt: new Date(DENTRO).toISOString(), products, offers: [] };
  const base = { afiliados: { anuncios: {} }, cupons: { cupons: [] } };
  const comLeitura = (now) => ({ ...base, now, leituras: { shopee: [], amazon: [], ml: [leitura(36, now)] } });
  assert.equal(candidatosWhatsApp(state, { ...comLeitura(DENTRO), env: {} }).length, 1, 'na janela o de 36 h entra');
  assert.equal(candidatosWhatsApp({ ...state, generatedAt: new Date(FORA).toISOString() }, { ...comLeitura(FORA), env: {} }).length, 0, 'fora da janela não');
  assert.equal(candidatosWhatsApp(state, { ...comLeitura(DENTRO), env: { SOCIAL_EXTERNAS_HORAS: '24' } }).length, 0, 'a variável do dono volta para 24 h');
  assert.equal(candidatosWhatsApp({ ...state, generatedAt: new Date(FORA).toISOString() }, { ...comLeitura(FORA), env: { SOCIAL_EXTERNAS_HORAS: '48' } }).length, 1, 'e também estica fora da janela');
});

t('o post continua dizendo a hora da leitura', () => {
  const [o] = ofertasExternas({ now: DENTRO, products, offers: [], ml: [leitura(36, DENTRO)], maxHoras: 48 });
  assert.match(candidatoExterno(o).item.texto, /🕒 Preço lido em \d{2}\/\d{2} às \d{2}:\d{2}/, 'leitura de 36 h vai com a hora no post');
});

console.log(`✓ social-janela-externas: ${n} grupos passaram`);
