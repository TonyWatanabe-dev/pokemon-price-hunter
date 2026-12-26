#!/usr/bin/env node
// Gera os arquivos da extensão do Chrome a partir das fontes compartilhadas:
//   tools/captura/leitor.js       → extensao/leitor.js   (cópia: a mesma leitura do favorito)
//   tools/captura/content-cola.js → extensao/content.js  (cola do content script)
//   robo-ml.mjs (buscas do ML) + buscas da Shopee/Amazon abaixo → extensao/buscas.js (links do popup)
// Uso: node tools/captura/build-extensao.mjs   (os arquivos gerados ficam versionados; o teste confere que estão em dia)
import fs from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { listaDeBuscas, urlBusca } from './robo-ml.mjs';
import { linksDoDono } from '../../api/_lib/affiliates.mjs';

const dir = fileURLToPath(new URL('.', import.meta.url));
const AVISO = '// GERADO por tools/captura/build-extensao.mjs — não edite aqui; edite a fonte e rode o build.\n';

// Mesmos termos da página "Capturar ofertas" do dono (Shopee e Amazon).
export const TERMOS = Object.freeze([
  'pokemon tcg blister', 'pokemon tcg booster copag', 'pokemon treinador avançado',
  'pokemon tcg box coleção', 'pokemon reinado delta', 'pokemon tcg 30 anos',
]);

// UPCs da Celebração de 30 Anos (Box Ultra Premium): Espeon (dia) e Umbreon (noite). Atalhos só da extensão, em todos os marketplaces.
export const TERMOS_UPC = Object.freeze(['pokemon tcg box ultra premium 30 anos espeon', 'pokemon tcg box ultra premium 30 anos umbreon']);

// Formatos que o dono prioriza (blister e caixa), sem depender da busca genérica: Shopee e Amazon. No ML os blisters 1 a 4 e a caixa já vêm
// de robo-ml.mjs; faltavam o quíntuplo e a mini lata.
export const TERMOS_FORMATO = Object.freeze(['pokemon tcg blister duplo', 'pokemon tcg blister triplo', 'pokemon tcg blister quadruplo', 'pokemon tcg booster box']);
export const TERMOS_FORMATO_ML = Object.freeze(['pokemon tcg blister quintuplo', 'pokemon tcg mini lata']);
// O endereço do ML não leva acento; o rótulo do popup leva.
const ACENTOS = { unitario: 'unitário', quadruplo: 'quádruplo', quintuplo: 'quíntuplo', avancado: 'avançado', colecao: 'coleção', escuridao: 'escuridão' };
const slugML = (t) => t.replace(/ /g, '-');

export function buscasDaExtensao() {
  const ml = listaDeBuscas().map((b) => ({ rotulo: b.slug.replace(/^pokemon-tcg-?/, '').replace(/-/g, ' ') || 'pokemon tcg', pagina: b.pagina, url: b.url }));
  const shopee = TERMOS.map((t) => ({ rotulo: t.replace(/^pokemon (tcg )?/, '') || 'pokemon tcg', pagina: 1, url: 'https://shopee.com.br/search?keyword=' + encodeURIComponent(t) }));
  const amazon = TERMOS.map((t) => ({ rotulo: t.replace(/^pokemon (tcg )?/, '') || 'pokemon tcg', pagina: 1, url: 'https://www.amazon.com.br/s?k=' + encodeURIComponent(t).replace(/%20/g, '+') }));
  const rot = (t) => t.replace(/^pokemon tcg /, '');
  const upcMl = TERMOS_UPC.flatMap((t) => [1, 2].map((pagina) => ({ rotulo: rot(t), pagina, url: urlBusca(slugML(t), pagina) })));
  const upcShopee = TERMOS_UPC.map((t) => ({ rotulo: rot(t), pagina: 1, url: 'https://shopee.com.br/search?keyword=' + encodeURIComponent(t) }));
  const upcAmazon = TERMOS_UPC.map((t) => ({ rotulo: rot(t), pagina: 1, url: 'https://www.amazon.com.br/s?k=' + encodeURIComponent(t).replace(/%20/g, '+') }));
  const fmtMl = TERMOS_FORMATO_ML.map((t) => ({ rotulo: rot(t), pagina: 1, url: urlBusca(slugML(t), 1) }));
  const fmtShopee = TERMOS_FORMATO.map((t) => ({ rotulo: rot(t), pagina: 1, url: 'https://shopee.com.br/search?keyword=' + encodeURIComponent(t) }));
  const fmtAmazon = TERMOS_FORMATO.map((t) => ({ rotulo: rot(t), pagina: 1, url: 'https://www.amazon.com.br/s?k=' + encodeURIComponent(t).replace(/%20/g, '+') }));
  for (const b of [...ml, ...fmtMl, ...fmtShopee, ...fmtAmazon]) b.rotulo = b.rotulo.replace(/unitario|quadruplo|quintuplo|avancado|colecao|escuridao/g, (x) => ACENTOS[x]);
  return { mercadolivre: [...ml, ...fmtMl, ...upcMl], shopee: [...fmtShopee, ...shopee, ...upcShopee], amazon: [...fmtAmazon, ...amazon, ...upcAmazon] };
}

export function gerarArquivos() {
  const le = (n) => fs.readFileSync(new URL(n, import.meta.url), 'utf8');
  return {
    'leitor.js': AVISO + le('./leitor.js'),
    'content.js': AVISO + le('./content-cola.js'),
    'buscas.js': AVISO + 'const BUSCAS = ' + JSON.stringify(buscasDaExtensao(), null, 1) + ';\n',
  };
}

// Os links mudam a cada lote gerado: este arquivo não entra na conferência "em dia" do teste, só é refeito a cada build.
export function gerarLinks(hoje = new Date().toISOString().slice(0, 10)) {
  return AVISO + 'const LINKS = ' + JSON.stringify({ em: hoje, ...linksDoDono() }) + ';\n';
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  fs.mkdirSync(dir + 'extensao', { recursive: true });
  for (const [nome, conteudo] of Object.entries({ ...gerarArquivos(), 'links.js': gerarLinks() })) {
    fs.writeFileSync(dir + 'extensao/' + nome, conteudo);
    console.log('extensao/' + nome);
  }
}
