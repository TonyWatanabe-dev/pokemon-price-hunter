// Social Media — ofertas em destaque nos grupos (pedido do dono em 16/12/2026): um anúncio pode sair mais de uma vez por dia
// (`vezesPorDia`, com `gapHoras` entre os envios) e, se `preVenda` for true, pode sair mesmo sendo pré-venda (hoje só estoque
// confirmado vira post). Config: config/social-destaques.json, chave = id do anúncio (MLB…, o `sku` da oferta do ML). Só vale
// para oferta que já existe e é elegível; a lista não cria oferta, link nem preço. Falha fechada: arquivo ilegível = sem destaques.
import fs from 'node:fs';

export const ARQUIVO = new URL('../../../config/social-destaques.json', import.meta.url);
const ID = /^(MLB\d{6,15}|amazon:[A-Z0-9]{10})$/;   // 23/12/2026 (pedido do dono): leitura manual da Amazon também pode ser destaque

/** { MLB…: { vezesPorDia (1–6), gapHoras (1–12), preVenda } } a partir do conteúdo do arquivo; entrada inválida é ignorada. */
export function parseDestaques(raw) {
  const out = {};
  for (const x of Array.isArray(raw?.itens) ? raw.itens : []) {
    const v = Number(x?.vezesPorDia); const g = Number(x?.gapHoras ?? 4);
    if (!ID.test(String(x?.item ?? '')) || !Number.isInteger(v) || v < 1 || v > 6 || !(g >= 1 && g <= 12)) continue;
    out[x.item] = Object.freeze({ vezesPorDia: v, gapHoras: g, preVenda: x.preVenda === true, ...(x.prioridade === true ? { prioridade: true } : {}) });
  }
  return Object.freeze(out);
}

export function lerDestaques(arquivo = ARQUIVO) {
  try { return parseDestaques(JSON.parse(fs.readFileSync(arquivo, 'utf8'))); } catch { return Object.freeze({}); }
}

export const DESTAQUES = lerDestaques();

/** Destaque da oferta (pelo `sku`), ou null. */
export const destaqueDe = (oferta, mapa = DESTAQUES) => (oferta && ((typeof oferta.sku === 'string' && mapa?.[oferta.sku]) || (typeof oferta.id === 'string' && oferta.id.startsWith('amazon:') && mapa?.[oferta.id]))) || null;
