// WhatsApp: post sem foto da loja cai na foto revisada do acervo (09/12/2026).
process.env.SITE_SO_PARCEIROS = '0';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fotoAcervoJpeg } from '../tools/social-whatsapp.mjs';

let n = 0; const t = (nome, fn) => { try { fn(); n++; } catch (e) { e.message = `[${nome}] ${e.message}`; throw e; } };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-img-'));
const dir = path.join(tmp, 'acervo'); fs.mkdirSync(dir);
fs.writeFileSync(path.join(dir, 'c30-combo.webp'), 'x');

t('produto sem foto no acervo: null e não chama o Python', () => {
  let chamou = false;
  assert.equal(fotoAcervoJpeg('c30-inexistente', path.join(tmp, 'a.jpg'), { dir, run: () => { chamou = true; return { status: 0 }; } }), null);
  assert.equal(chamou, false);
});

t('com foto no acervo: converte e devolve o JPEG', () => {
  const saida = path.join(tmp, 'b.jpg');
  const r = fotoAcervoJpeg('c30-combo', saida, { dir, run: (_py, args) => { assert.equal(args.at(-1), saida); fs.writeFileSync(saida, Buffer.from([0xff, 0xd8, 0xff])); return { status: 0 }; } });
  assert.deepEqual([...r], [0xff, 0xd8, 0xff]);
});

t('conversão falhou ou id inválido: null, nunca lança', () => {
  assert.equal(fotoAcervoJpeg('c30-combo', path.join(tmp, 'c.jpg'), { dir, run: () => ({ status: 1 }) }), null);
  assert.equal(fotoAcervoJpeg('../x', path.join(tmp, 'd.jpg'), { dir }), null);
  assert.equal(fotoAcervoJpeg('c30-combo', path.join(tmp, 'e.jpg'), { dir, run: () => { throw new Error('boom'); } }), null);
});

t('acervo real: o combo 30 Anos converte de verdade', () => {
  const saida = path.join(tmp, 'real.jpg');
  const r = fotoAcervoJpeg('c30-combo', saida);
  if (r === null) return;   // sem Python/Pillow nesta máquina: o workflow tem
  assert.ok(r.length > 5000 && r[0] === 0xff && r[1] === 0xd8, 'JPEG válido');
});

console.log(`✓ WhatsApp imagem (fallback acervo): ${n} grupos passaram`);
