// Entrada de CLI que funciona no Windows (02/12/2026). O `tools/captura-importar.mjs` ficava atrás de
// `import.meta.url === \`file://${process.argv[1]}\``: no Windows o argv vem "C:\...\x.mjs" e o import.meta.url vem
// "file:///C:/.../x.mjs", nunca iguais — o processo saía 0 sem rodar nada. A tarefa agendada do dono rodava a cada 30 min,
// "importava" as capturas, não via mudança e marcava tudo como publicado. Três dias sem preço novo no site e no grupo.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const TOOLS = fileURLToPath(new URL('../tools', import.meta.url));
let n = 0; const t = (nome, fn) => { try { fn(); n++; } catch (e) { e.message = `[${nome}] ${e.message}`; throw e; } };

const mjs = [];
const varrer = (dir) => { for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
  const p = path.join(dir, e.name);
  if (e.isDirectory()) varrer(p); else if (e.name.endsWith('.mjs')) mjs.push(p);
} };
varrer(TOOLS);

t('nenhuma ferramenta compara import.meta.url com `file://` + argv', () => {
  const ruins = mjs.filter((f) => /import\.meta\.url\s*===\s*`file:\/\/\$\{process\.argv\[1\]\}`/.test(fs.readFileSync(f, 'utf8')));
  assert.deepEqual(ruins.map((f) => path.relative(TOOLS, f)), [], 'use pathToFileURL(process.argv[1]).href');
});

t('a comparação certa bate no formato de caminho do Windows', () => {
  const win = 'C:\\Users\\Pichau\\Projects\\tph-robo-ml\\tools\\captura-importar.mjs';
  assert.notEqual(`file://${win}`, 'file:///C:/Users/Pichau/Projects/tph-robo-ml/tools/captura-importar.mjs', 'é esse o jeito que falhava');
  const posix = fileURLToPath(new URL('../tools/captura-importar.mjs', import.meta.url));
  assert.equal(pathToFileURL(posix).href, new URL('../tools/captura-importar.mjs', import.meta.url).href, 'pathToFileURL casa com import.meta.url');
});

t('quem tem main() atrás do guard importa o pathToFileURL', () => {
  for (const f of mjs) {
    const src = fs.readFileSync(f, 'utf8');
    if (!/pathToFileURL\(process\.argv\[1\]\)/.test(src)) continue;
    assert.match(src, /import \{[^}]*pathToFileURL[^}]*\} from 'node:url'/, `${path.relative(TOOLS, f)}: usa pathToFileURL sem importar`);
  }
});

console.log(`✓ cli-entrypoint-windows: ${n} grupos passaram`);
