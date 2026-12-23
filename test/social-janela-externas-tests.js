// Janela das leituras manuais no grupo (29/11/2026, decisão do dono): enquanto a API do ML está barrada, 48 h em vez
// de 24 h, porque com 24 h o grupo ficava mudo por meio dia a cada captura. Fora da janela volta sozinho para 48 h (23/12/2026).
process.env.SITE_SO_PARCEIROS = '0';
import assert from 'node:assert/strict';
import { horasExternas, ofertasExternas, candidatoExterno, HORAS_PADRAO, HORAS_ML_BARRADO, JANELA_ML_BARRADO } from '../src/agents/social/externas.js';
import { candidatosWhatsApp } from '../tools/social-whatsapp.mjs';

const DENTRO = Date.parse('2026-12-01T18:00:00Z');
const FORA = Date.parse('2026-12-25T18:00:00Z');
let n = 0; const t = (nome, fn) => { try { fn(); n++; } catch (e) { e.message = `[${nome}] ${e.message}`; throw e; } };

t('horasExternas: 72 h na janela, 48 h fora, nas duas pontas', () => {
  assert.equal(horasExternas(DENTRO), HORAS_ML_BARRADO);
  assert.equal(horasExternas(FORA), HORAS_PADRAO);
  assert.equal(horasExternas(Date.parse(JANELA_ML_BARRADO.de)), HORAS_ML_BARRADO);
  assert.equal(horasExternas(Date.parse(JANELA_ML_BARRADO.ate)), HORAS_ML_BARRADO);
  assert.equal(horasExternas(Date.parse(JANELA_ML_BARRADO.de) - 1), HORAS_PADRAO);
  assert.equal(horasExternas(Date.parse(JANELA_ML_BARRADO.ate) + 1), HORAS_PADRAO);
  assert.ok(HORAS_ML_BARRADO === 72 && HORAS_PADRAO === 48, 'janela de 3 dias (07/12/2026) contra 48 h fora dela (23/12/2026)');
});

const products = [{ id: 'me05-blister3', name: 'Blister Triplo ME05', msrp: 42.99, image: 'https://img/b3.jpg' }];
const leitura = (h, now) => ({ item: 'MLB1111111111', productId: 'me05-blister3', title: 'ML', url: 'https://meli.la/1',
  price: 29.9, capturedAt: new Date(now - h * 3600e3).toISOString() });

t('leitura de 36 h entra na janela e fica de fora depois dela', () => {
  const dentro = ofertasExternas({ now: DENTRO, products, offers: [], ml: [leitura(36, DENTRO)], maxHoras: horasExternas(DENTRO) });
  assert.equal(dentro.length, 1, '36 h < 72 h');
  const fora = ofertasExternas({ now: FORA, products, offers: [], ml: [leitura(50, FORA)], maxHoras: horasExternas(FORA) });
  assert.equal(fora.length, 0, '50 h > 48 h');
  assert.equal(ofertasExternas({ now: DENTRO, products, offers: [], ml: [leitura(50, DENTRO)], maxHoras: horasExternas(DENTRO) }).length, 1, '50 h entra desde 07/12 (janela de 3 dias)');
  assert.equal(ofertasExternas({ now: DENTRO, products, offers: [], ml: [leitura(80, DENTRO)], maxHoras: horasExternas(DENTRO) }).length, 0, '80 h não entra nem na janela');
});

t('candidatosWhatsApp usa a janela pelo now; SOCIAL_EXTERNAS_HORAS manda mais', () => {
  const state = { generatedAt: new Date(DENTRO).toISOString(), products, offers: [] };
  const base = { afiliados: { anuncios: {} }, cupons: { cupons: [] } };
  const comLeitura = (now) => ({ ...base, now, leituras: { shopee: [], amazon: [], ml: [leitura(36, now)] } });
  assert.equal(candidatosWhatsApp(state, { ...comLeitura(DENTRO), env: {} }).length, 1, 'na janela o de 36 h entra');
  assert.equal(candidatosWhatsApp({ ...state, generatedAt: new Date(FORA).toISOString() }, { ...base, now: FORA, env: {}, leituras: { shopee: [], amazon: [], ml: [leitura(50, FORA)] } }).length, 0, 'fora da janela, 50 h não');
  assert.equal(candidatosWhatsApp(state, { ...comLeitura(DENTRO), env: { SOCIAL_EXTERNAS_HORAS: '24' } }).length, 0, 'a variável do dono volta para 24 h');
  assert.equal(candidatosWhatsApp({ ...state, generatedAt: new Date(FORA).toISOString() }, { ...comLeitura(FORA), env: { SOCIAL_EXTERNAS_HORAS: '72' } }).length, 1, 'e também estica fora da janela');
});

t('o post continua dizendo a hora da leitura', () => {
  const [o] = ofertasExternas({ now: DENTRO, products, offers: [], ml: [leitura(36, DENTRO)], maxHoras: 48 });
  assert.match(candidatoExterno(o, { now: DENTRO }).item.texto, /🕒 Preço lido em \d{2}\/\d{2} às \d{2}:\d{2}/, 'leitura de 36 h vai com a hora no post');
});


// 07/12/2026 ("as ofertas não podem durar 3 dias?"): a janela foi de 48 h para 72 h, e acima de 48 h o post diz há
// quantos dias o preço foi lido — 3 dias não se lê numa data. Medido nas capturas do dono: de 02/12 para 05/12, 81%
// dos 431 anúncios do ML mantiveram o preço e só 4% subiram; mas de 27/11 para 02/12 (fim da Black Friday) 41%
// subiram. O aviso é o que protege o leitor quando a leitura envelhece.
{
  const { avisoLeitura, candidatoExterno, HORAS_AVISO_FORTE, ofertasExternas } = await import('../src/agents/social/externas.js');
  const AGORA = Date.parse('2026-12-07T15:00:00-03:00');
  const atras = (h) => new Date(AGORA - h * 3600e3).toISOString();

  t('avisoLeitura: até 48 h diz a data; acima diz há quantos dias', () => {
    assert.match(avisoLeitura(atras(2), AGORA), /^🕒 Preço lido em \d\d\/\d\d às \d\d:\d\d; pode ter mudado$/);
    assert.match(avisoLeitura(atras(47), AGORA), /pode ter mudado$/);
    assert.match(avisoLeitura(atras(49), AGORA), /, há 2 dias; confira na página antes de comprar$/);
    assert.match(avisoLeitura(atras(71), AGORA), /, há 2 dias; confira/);
    assert.equal(HORAS_AVISO_FORTE, 48);
  });

  t('avisoLeitura: data ilegível não inventa idade', () => {
    assert.match(avisoLeitura(null, AGORA), /pode ter mudado$/);
    assert.match(avisoLeitura('ontem', AGORA), /pode ter mudado$/);
  });

  t('candidatoExterno: o aviso forte entra no texto da mensagem', () => {
    const o = { loja: 'mercadolivre', ofertaId: 'mercadolivre:MLB1', titulo: 'Blister Triplo', preco: 39.9, precoCupom: null,
      link: 'https://meli.la/abc', productId: 'me06-blister3', capturedAt: atras(60), image: null };
    assert.match(candidatoExterno(o, { now: AGORA }).item.texto, /há 2 dias; confira na página/);
    assert.match(candidatoExterno({ ...o, capturedAt: atras(3) }, { now: AGORA }).item.texto, /pode ter mudado/);
  });

  t('leitura de 3 dias entra na fila; de 73 h, não', () => {
    const base = (h) => ({ ml: [{ item: 'MLB1', productId: 'me06-blister3', title: 'Blister Triplo', price: 39.9, url: 'https://meli.la/abc', capturedAt: atras(h) }],
      products: [{ id: 'me06-blister3', msrp: 45.44 }], offers: [], now: AGORA, maxHoras: 72 });
    assert.equal(ofertasExternas(base(71)).length, 1, '71 h ainda vale');
    assert.equal(ofertasExternas(base(73)).length, 0, '73 h já passou da janela');
  });
}
console.log(`✓ social-janela-externas: ${n} grupos passaram`);
