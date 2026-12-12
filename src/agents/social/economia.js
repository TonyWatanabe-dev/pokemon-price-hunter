// Foco em economia no WhatsApp (pedido do dono em 03/11/2026: "focar em blister duplos, triplos e quadruplos em bons
// preços com de X por X, focar em economia mesmo [...] booster ou pack caros demais não vou perder tempo levando ao
// grupo"). Puro: sem rede, banco ou secrets.
//
//   • blister unitário, duplo, triplo e quádruplo e booster avulso (*-blister1/2/3/4, *-booster, em português; unitário e
//     booster desde 13/11/2026) até `precoMax` (padrão R$ 100);
//   • produto lacrado de caixa (booster box, combo de booster, ETB, box/coleção, lata — `ehLacrado`, pedido do dono em
//     04/12/2026: "lança outros produtos tbm no grupo, que estão em bom preço: combo de booster, booster box, lacrado de
//     caixa etc") com desconto de pelo menos `descontoLacrado` (padrão 15%) e até `precoMaxLacrado` (padrão R$ 700).
//     O teto antigo de R$ 250 barrava tudo isso: em 03/12/2026 havia 6 ofertas de 16% a 24% abaixo do sugerido Copag
//     (booster box 36 a R$ 339,90, combo a R$ 202,29, ETB a R$ 329,99) que nunca chegavam ao grupo. Nesses tipos a média
//     do mercado fica em torno do sugerido Copag (0,97 a 1,00 do msrp no ramo data de 03/12), então o desconto sobre a
//     referência é desconto de verdade, não defasagem da tabela;
//   • qualquer outro produto em português só com desconto forte (`descontoForte`, padrão 20%) e até `precoMaxForte`
//     (padrão R$ 250): oferta verdadeiramente barata entra, caixa cara não;
//   • "De X por Y" com referência honesta e rotulada: o preço sugerido da Copag do produto; sem ele, a média do mercado
//     que o site calcula. Blister entra com economia de pelo menos `economiaMin` (padrão 5%) sobre essa referência;
//   • o "De" do vendedor (listPrice) não é usado: costuma ser inflado.
import { reais } from './legenda.js';

// 25/11/2026 (pedido do dono, "afrouxar o filtro de economia só na Black Friday"): dentro da janela abaixo os tetos
// sobem e o desconto forte cai, para a semana da Black Friday não barrar oferta boa de ETB/box; fora dela volta sozinho
// ao padrão de 03/11. SOCIAL_FOCO_BF=0 desliga a janela; SOCIAL_PRECO_MAX e companhia continuam mandando mais que ela.
export const JANELA_BF = { de: '2026-11-25T00:00:00-03:00', ate: '2026-12-01T23:59:59-03:00' };
export const PADRAO = { precoMax: 100, economiaMin: 0.05, descontoForte: 0.2, precoMaxForte: 250, descontoLacrado: 0.15, precoMaxLacrado: 700, desconto30: 0.05, precoMax30: 900, precoMaxUpc: 1500 };
export const PADRAO_BF = { precoMax: 150, economiaMin: 0.05, descontoForte: 0.12, precoMaxForte: 400, descontoLacrado: 0.12, precoMaxLacrado: 900, desconto30: 0.05, precoMax30: 900, precoMaxUpc: 1500 };

/** Padrões do foco na hora `now`: os da Black Friday dentro da janela, os de sempre fora dela. */
export function padroesFoco(now = Date.now(), { janela = JANELA_BF } = {}) {
  const de = Date.parse(janela?.de); const ate = Date.parse(janela?.ate);
  const t = Number(now);
  const naJanela = Number.isFinite(de) && Number.isFinite(ate) && Number.isFinite(t) && t >= de && t <= ate;
  return { ...(naJanela ? PADRAO_BF : PADRAO), blackFriday: naJanela };
}

export const TIPOS = /-blister[234]$/;
// 13/11/2026 (pedido do dono: "no grupo só quero as ofertas de todos os blisters, unitários e promoções de outros produtos
// que realmente valem a pena"): blister unitário e booster avulso entram pela mesma regra dos blisters 2/3/4.
export const TIPOS_FOCO = /-(blister[1234]|booster)$/;
const IMPORTADO = /-(en|ja|zh|ko)$/;
// Lacrado de caixa (04/12/2026): vai pelo `type` do produto, não pelo id — "me02-colecao_ex-mega-venusaur" não termina
// no tipo. Carta avulsa, acessório e baralho ficam de fora: baralho já tem regra própria na ordenação.
export const TIPOS_LACRADO = new Set(['booster_box', 'combo', 'etb', 'lata', 'minilata']);
// 09/12/2026 (pedido do dono: "quero mais ofertas de 30 anos nos grupos, dá uma diversificada"): a linha Celebração de 30 Anos
// (ids c30-*) é lançamento e quase tudo dela passava do teto de blister (R$ 100) ou não chegava a 15% de desconto, então
// quase não saía no grupo. Ela ganha regra própria: qualquer produto da linha, em português, com pelo menos `desconto30` (5%)
// sobre a referência honesta (sugerido Copag ou média do mercado) e até `precoMax30`, e a fila reserva metade das vagas a ela.
export const ehTrintaAnos = (pid) => /^c30-/.test(String(pid ?? ''));
// 11/12/2026 (pedido do dono): UPC (Ultra Premium Collection de 30 Anos, ids c30-colecao_premium-*) entra no rodízio com teto
// próprio de R$ 1.500 e o mesmo desconto mínimo da linha 30 Anos.
export const ehUpc = (pid) => /^c30-colecao_premium-/.test(String(pid ?? '')) && !/-(en|ja|zh|ko)$/.test(String(pid ?? ''));
export const ehLacrado = (produto) => { const t = String(produto?.type ?? ''); return TIPOS_LACRADO.has(t) || t.startsWith('colecao'); };
const pos = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** Referência do "De": preço sugerido Copag; sem ele, média do mercado. null sem nenhuma. */
export function referencia(produto) {
  const msrp = pos(produto?.msrp); if (msrp) return { ref: msrp, rotulo: 'sugerido Copag' };
  const media = pos(produto?.marketAverage); if (media) return { ref: media, rotulo: 'média do mercado' };
  return null;
}

/** Candidato da fila → mesmo candidato com "De X (rótulo) ❌" e a economia no texto, ou null se não for o foco. */
export function focoEconomia(c, { produtos, precoMax = PADRAO.precoMax, economiaMin = PADRAO.economiaMin, descontoForte = PADRAO.descontoForte, precoMaxForte = PADRAO.precoMaxForte, descontoLacrado = PADRAO.descontoLacrado, precoMaxLacrado = PADRAO.precoMaxLacrado, desconto30 = PADRAO.desconto30, precoMax30 = PADRAO.precoMax30, precoMaxUpc = PADRAO.precoMaxUpc } = {}) {
  const pid = c?.oferta?.productId; const preco = pos(c?.preco ?? c?.oferta?.price);
  if (!pid || IMPORTADO.test(pid) || !preco) return null;
  const produto = produtos?.get(pid);
  const r = referencia(produto); if (!r) return null;
  const economia = 1 - preco / r.ref;
  // Blister/booster avulso: até precoMax com economiaMin. Lacrado de caixa (04/12): desconto de pelo menos
  // descontoLacrado e até precoMaxLacrado. Qualquer outro produto (03/11: "ofertas verdadeiramente baratas, aonde os
  // descontos são bons"): só com desconto forte (descontoForte) e até precoMaxForte.
  const limites = ehUpc(pid) ? { teto: precoMaxUpc, min: desconto30 }
    : ehTrintaAnos(pid) ? { teto: precoMax30, min: desconto30 }
    : TIPOS_FOCO.test(pid) ? { teto: precoMax, min: economiaMin }
    : ehLacrado(produto) ? { teto: precoMaxLacrado, min: descontoLacrado }
    : { teto: precoMaxForte, min: descontoForte };
  if (preco > limites.teto || economia < limites.min) return null;
  let texto = String(c.item?.texto ?? '');
  if (!/\nPor <b>/.test(texto)) return null;                       // sem a linha "Por": não há como montar o "De X por Y"
  // O "De" do vendedor (listPrice) e a linha 💰 de outra base (campanha) saem: fica uma referência só, a do foco.
  texto = texto.replace(/\nDe <b>[^\n]*/g, '').replace(/\n💰[^\n]*/g, '').replace(/\n{3,}/g, '\n\n');
  const de = `\nDe <b>${esc(reais(r.ref))}</b> (${r.rotulo}) ❌`;
  const eco = `\n💰 Economia de <b>${esc(reais(r.ref - preco))}</b> (${Math.round(economia * 100)}%)`;
  texto = texto.replace(/(\nPor <b>[^\n]*)/, `${de}$1${eco}`);
  return { ...c, item: { ...c.item, texto }, economia, economiaReais: r.ref - preco, categoria: categoriaDe(pid, produto), formato: formatoDe(pid, produto) };
}

/** Categoria do candidato, usada só para revezar a fila (ordenarPorEconomia). Não muda quem entra nem o ranking. */
export function categoriaDe(pid, produto) {
  if (/-deck-/.test(String(pid ?? ''))) return 'baralho';
  if (ehTrintaAnos(pid)) return 'trinta';
  if (TIPOS_FOCO.test(String(pid ?? ''))) return 'foco';
  if (ehLacrado(produto)) return 'lacrado';
  return 'outro';
}

/** Formato do produto para o rodízio do grupo (11/12/2026): unitário/booster, blister duplo, triplo, quádruplo, quíntuplo,
 *  box de booster, 30 Anos, UPC; o resto fica em lacrado ou outro. Só ordena a fila: não muda quem entra. */
export function formatoDe(pid, produto) {
  const id = String(pid ?? '');
  if (ehUpc(id)) return 'upc';
  if (/-deck-/.test(id)) return 'baralho';
  const b = /-blister([1-5])$/.exec(id);
  if (b) return ({ 1: 'unitario', 2: 'duplo', 3: 'triplo', 4: 'quadruplo', 5: 'quintuplo' })[b[1]];
  if (/-booster$/.test(id)) return 'unitario';
  if (ehTrintaAnos(id)) return 'trinta';
  if (String(produto?.type ?? '') === 'booster_box') return 'box';
  return ehLacrado(produto) ? 'lacrado' : 'outro';
}

const lojaDe = (c) => c.loja || c.oferta?.storeId || '';
// Revezamento da fila: blister/booster avulso, lacrado de caixa, o resto. Baralho não entra no revezamento — ele fica
// no fim de cada bloco desde 04/11/2026.
export const ORDEM_CATEGORIAS = Object.freeze(['foco', 'lacrado', 'outro']);
/** Ordem da fila (04/11/2026: "privilegiando os com mais desconto e melhor valor", nos 3 marketplaces):
 *  Black Friday primeiro; dentro de cada bloco, maior desconto (%) e, no empate, maior economia em reais. Para variar
 *  de loja, a oferta de outra loja passa na frente só se o desconto dela estiver a até `folga` (5 pontos) do melhor:
 *  desconto alto nunca perde a vez para um fraco só para revezar. */
export function ordenarPorEconomia(lista, { folga = 0.05 } = {}) {
  const ordem = (a, b) => (b.economia ?? 0) - (a.economia ?? 0) || (b.economiaReais ?? 0) - (a.economiaReais ?? 0);
  const intercala = (l) => {
    const resto = [...l].sort(ordem); const out = [];
    while (resto.length) {
      const ultima = out.length ? lojaDe(out.at(-1)) : null;
      const topo = resto[0].economia ?? 0;
      const i = lojaDe(resto[0]) === ultima ? resto.findIndex((c) => lojaDe(c) !== ultima && (c.economia ?? 0) >= topo - folga) : 0;
      out.push(resto.splice(i < 0 ? 0 : i, 1)[0]);
    }
    return out;
  };
  const cat = (c) => c.categoria || categoriaDe(c.oferta?.productId, null);
  // 04/11/2026 ("melhor dar preferência para blister, ETBs e etc do que baralho"): baralho de batalha vai para o fim de cada bloco.
  const bloco = (l) => [...intercala(l.filter((c) => cat(c) !== 'baralho')), ...intercala(l.filter((c) => cat(c) === 'baralho'))];
  // 13/11/2026 ("tudo que for black friday de blister e unitário tem prioridade de postagem"): na janela da Black Friday
  // blister e booster avulso vêm antes dos outros produtos.
  const prioridadeFoco = (l) => [...bloco(l.filter((c) => cat(c) === 'foco')), ...bloco(l.filter((c) => cat(c) !== 'foco'))];
  // 04/12/2026 ("dá uma variada nas promos lá no zap, não só blister e unitário"): fora da Black Friday a fila reveza as
  // categorias — blister, lacrado de caixa, outros — em vez de empilhar todo blister na frente. Sai 1 mensagem por
  // rodada e a fila é remontada a cada rodada, então enquanto blister ocupasse o topo inteiro o grupo só via blister:
  // a próxima rodada achava outro blister no topo e o lacrado nunca chegava a sair.
  // A frente da fila continua sendo do maior desconto (04/11/2026): as categorias entram no revezamento ordenadas pela
  // melhor oferta de cada uma, então o que varia é a categoria da vez, não o critério. Dentro de cada categoria a ordem
  // é a de sempre (maior desconto, revezando de loja).
  const revezaCategorias = (l) => {
    // 11/12/2026: o revezamento é por formato (unitário, duplo, triplo, quádruplo, quíntuplo, box, lacrado, outro), não só
    // por categoria; a categoria do candidato continua valendo para o resto da fila.
    const fmt = (c) => c.formato || formatoDe(c.oferta?.productId, null);
    const formatos = [...new Set(l.filter((c) => ORDEM_CATEGORIAS.includes(cat(c))).map(fmt))];
    const filas = formatos.map((k) => intercala(l.filter((c) => ORDEM_CATEGORIAS.includes(cat(c)) && fmt(c) === k))).filter((f) => f.length)
      .sort((a, b) => ordem(a[0], b[0]));
    const out = [];
    let i = 0;
    while (filas.length) {
      if (i >= filas.length) i = 0;
      out.push(filas[i].shift());
      if (!filas[i].length) filas.splice(i, 1); else i += 1;
    }
    // Baralho de batalha continua no fim (04/11/2026), fora do revezamento.
    return [...out, ...intercala(l.filter((c) => cat(c) === 'baralho'))];
  };
  // 09/12/2026: a Celebração de 30 Anos ocupa vagas alternadas (1 de 30 Anos, 1 do resto), e dentro dela o revezamento é
  // por produto (ETB, blister, minilata, coleção...) e depois por loja, sempre dentro da folga de desconto: o grupo vê a
  // linha variada, não o mesmo item repetido. Quando uma das listas acaba, a outra segue sozinha.
  const variaProdutos = (l) => {
    const resto = [...l].sort(ordem); const out = [];
    const pidDe = (c) => c.oferta?.productId ?? c.id;
    while (resto.length) {
      const u = out.at(-1); const topo = resto[0].economia ?? 0;
      const perto = (c) => (c.economia ?? 0) >= topo - folga;
      const i = [
        (c) => perto(c) && pidDe(c) !== pidDe(u) && lojaDe(c) !== lojaDe(u),
        (c) => perto(c) && pidDe(c) !== pidDe(u),
        (c) => pidDe(c) !== pidDe(u) && lojaDe(c) !== lojaDe(u),
      ].map((f) => (u ? resto.findIndex(f) : -1)).find((k) => k >= 0) ?? 0;
      out.push(resto.splice(i, 1)[0]);
    }
    return out;
  };
  const alternaTrinta = (l) => {
    const t30 = variaProdutos(l.filter((c) => cat(c) === 'trinta'));
    const resto = revezaCategorias(l.filter((c) => cat(c) !== 'trinta'));
    const out = [];
    while (t30.length || resto.length) { if (t30.length) out.push(t30.shift()); if (resto.length) out.push(resto.shift()); }
    return out;
  };
  return [...prioridadeFoco(lista.filter((c) => c.blackFriday)), ...alternaTrinta(lista.filter((c) => !c.blackFriday))];
}
