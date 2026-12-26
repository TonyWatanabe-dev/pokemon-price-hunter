// GERADO por tools/captura/build-extensao.mjs — não edite aqui; edite a fonte e rode o build.
// Leitor compartilhado da captura de ofertas (favorito e extensão do Chrome). Lê SÓ o DOM da página de busca que o dono já abriu
// (ML, Shopee ou Amazon): id do anúncio, título, preço, preço "de", vendedor, frete grátis. Na Amazon e na Shopee a busca não
// mostra quem vende: o vendedor sai da página do produto, quando o dono a abre (lerProduto). Não navega, não rola, não clica e
// não faz requisição. Script clássico, sem imports: o favorito (build.mjs) e a extensão (build-extensao.mjs) concatenam este arquivo.
function lojaDoHost(host) {
  return /mercadoli[bv]re\./.test(host) ? 'mercadolivre' : /shopee\./.test(host) ? 'shopee' : /amazon\./.test(host) ? 'amazon' : null;
}
// Preços de um cartão em texto corrido. "R$ 5 OFF", "cupom de R$ 10", "economize R$ 8" e parcela ("12x de R$ 9,90") não são preço.
function precosDoTexto(t) {
  const out = [];
  for (const m of String(t || '').matchAll(/R\$\s*([\d.]+(?:,\d{1,2})?)/g)) {
    const antes = t.slice(Math.max(0, m.index - 24), m.index).split('\n').pop();
    const depois = t.slice(m.index + m[0].length, m.index + m[0].length + 14).split('\n')[0];
    if (/(cupom|desconto|economize|off|frete|m[ií]nim[ao]|acima|\d+\s*x)(\s+(de|a|por|até))*\s*$/i.test(antes) || /^\s*(off\b|de desconto|de cashback)/i.test(depois)) continue;
    const v = Number(m[1].replace(/\./g, '').replace(',', '.'));
    if (v > 0) out.push(v);
  }
  return out;
}
// Página de UM produto (Amazon /dp/, Shopee -i.loja.item): é onde aparece o vendedor. Devolve null fora dela ou sem dados.
function lerProduto(document, location, agora) {
  const loja = lojaDoHost(location.hostname);
  const caminho = location.pathname || '';
  const txt = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
  const q = (s) => document.querySelector(s);
  if (loja === 'amazon') {
    const m = /\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:[/?]|$)/.exec(caminho);
    if (!m) return null;
    const caixa = q('#corePriceDisplay_desktop_feature_div .a-price:not(.a-text-price)') || q('#corePrice_feature_div .a-price:not(.a-text-price)');
    let preco = null;
    if (caixa) {
      preco = precosDoTexto(txt(caixa.querySelector('.a-offscreen')))[0] ?? null;
      const i = txt(caixa.querySelector('.a-price-whole')).replace(/\D/g, ''); const c = txt(caixa.querySelector('.a-price-fraction')).replace(/\D/g, '');
      if (preco == null && i) preco = Number(i + '.' + (c || '00'));
    }
    const antes = precosDoTexto(txt(q('#corePriceDisplay_desktop_feature_div .basisPrice .a-offscreen')))[0] ?? null;
    const vendedor = txt(q('#sellerProfileTriggerId')) || txt(q('#merchantInfoFeature_feature_div .offer-display-feature-text-message')) || null;
    return { loja, id: m[1], titulo: txt(q('#productTitle')), preco, precoDe: antes > preco ? antes : null, vendedor, freteGratis: /frete gr[áa]tis/i.test(txt(q('#deliveryBlockMessage'))), url: location.origin + '/dp/' + m[1], capturadoEm: agora };
  }
  if (loja === 'shopee') {
    const m = /-i\.(\d+)\.(\d+)/.exec(caminho) || /^\/product\/(\d+)\/(\d+)/.exec(caminho);
    if (!m) return null;
    // As classes da Shopee mudam a cada versão; os dados estruturados da página (schema.org) não. O preço continua vindo da busca:
    // a página do produto pode ter variações, e o valor dela é o de uma variação qualquer.
    let vendedor = null; let titulo = '';
    for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
      let d; try { d = JSON.parse(s.textContent); } catch { continue; }
      for (const n of [].concat(d && d['@graph'] ? d['@graph'] : d)) {
        if (!n || n['@type'] !== 'Product') continue;
        const doItem = [n.url, n['@id'], n.productID].some((x) => String(x || '').includes(m[2]));
        if (!doItem) continue; // SPA: os dados podem ser do produto anterior
        titulo = String(n.name || '');
        const v = n.offers && n.offers.seller && n.offers.seller.name;
        if (typeof v === 'string' && v.trim()) vendedor = v.trim();
      }
    }
    return { loja, id: m[1] + '/' + m[2], titulo, preco: null, precoDe: null, vendedor, freteGratis: false, url: location.origin + '/product/' + m[1] + '/' + m[2], capturadoEm: agora };
  }
  return null;
}
function lerPagina(document, location, agora) {
  const loja = lojaDoHost(location.hostname);
  if (!loja) return { loja: null, itens: [] };
  const txt = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
  const brl = (s) => { const m = /R\$\s*([\d.]+(?:,\d{1,2})?)/.exec(s || ''); return m ? Number(m[1].replace(/\./g, '').replace(',', '.')) : null; };
  const andes = (el) => {
    if (!el) return null;
    const f = el.querySelector('.andes-money-amount__fraction'); const c = el.querySelector('.andes-money-amount__cents');
    if (f) return Number(txt(f).replace(/\./g, '') + '.' + (c ? txt(c).padEnd(2, '0') : '00'));
    return brl(el.getAttribute('aria-label') || txt(el));
  };
  const itens = [];
  if (loja === 'mercadolivre') {
    const cards = new Set([...document.querySelectorAll('.poly-card, li.ui-search-layout__item, .ui-search-result__wrapper')].map((c) => c.closest('li') || c));
    for (const c of cards) {
      const links = [...c.querySelectorAll('a[href]')].map((a) => { try { return decodeURIComponent(a.href); } catch { return a.href; } });
      let id = null;
      for (const h of links) { const m = /[?&#]wid=MLB-?(\d+)/i.exec(h) || /item_id[:=]MLB-?(\d+)/i.exec(h) || /\/MLB-(\d{6,})/.exec(h); if (m) { id = 'MLB' + m[1]; break; } }
      const titulo = txt(c.querySelector('.poly-component__title, .ui-search-item__title, h2, h3'));
      const preco = andes(c.querySelector('.poly-price__current .andes-money-amount, .ui-search-price__second-line .andes-money-amount, .andes-money-amount:not(.andes-money-amount--previous)'));
      const precoDe = andes(c.querySelector('.andes-money-amount--previous'));
      const vendedor = txt(c.querySelector('.poly-component__seller, .ui-search-official-store-label')).replace(/^por\s+/i, '') || null;
      itens.push({ loja, id, titulo, preco, precoDe: precoDe > preco ? precoDe : null, vendedor, freteGratis: /frete gr[áa]tis/i.test(c.textContent), url: links[0] || null, capturadoEm: agora });
    }
  } else if (loja === 'amazon') {
    for (const c of document.querySelectorAll('[data-component-type="s-search-result"][data-asin]')) {
      const id = c.getAttribute('data-asin');
      if (!id) continue;
      const titulo = txt(c.querySelector('h2 span, h2'));
      const preco = brl(txt(c.querySelector('.a-price:not(.a-text-price) .a-offscreen')));
      const precoDe = brl(txt(c.querySelector('.a-price.a-text-price .a-offscreen')));
      itens.push({ loja, id, titulo, preco, precoDe: precoDe > preco ? precoDe : null, vendedor: null, freteGratis: /frete gr[áa]tis/i.test(c.textContent), url: location.origin + '/dp/' + id, capturadoEm: agora });
    }
  } else {
    const vistos = new Set();
    for (const a of document.querySelectorAll('a[href]')) {
      const m = /-i\.(\d+)\.(\d+)/.exec(a.href) || /\/product\/(\d+)\/(\d+)/.exec(a.href);
      if (!m) continue;
      const id = m[1] + '/' + m[2];
      if (vistos.has(id)) continue; vistos.add(id);
      const t = a.innerText || '';
      const linhas = t.split('\n').map((s) => s.trim()).filter(Boolean);
      const titulo = linhas.filter((l) => !/R\$|\bvendid[oa]s?\s*$|\d\s*%|^[\d.,+\s]*$/i.test(l) && !(/^\d/.test(l) && !/pok[eé]mon|blister|booster|carta/i.test(l))).sort((x, y) => y.length - x.length)[0] || '';
      const precos = precosDoTexto(t);
      const faixa = /R\$\s*[\d.,]+\s*-\s*R\$/.test(t);
      itens.push({ loja, id, titulo: faixa ? titulo + ' / várias opções' : titulo, preco: precos.length ? Math.min(...precos) : null, precoDe: precos.length > 1 && Math.max(...precos) > Math.min(...precos) ? Math.max(...precos) : null,
        vendedor: null, freteGratis: /frete gr[áa]tis/i.test(t), url: a.href.split('?')[0], capturadoEm: agora });
    }
  }
  return { loja, itens };
}
function itensValidos(itens) {
  return itens.filter((i) => i.id && i.titulo && i.preco > 0);
}
// Busca que não é de Pokémon (o dono comprando outra coisa no mesmo Chrome): só ficam os anúncios que dizem Pokémon no título.
function soPokemon(itens, buscaEhPokemon) {
  return buscaEhPokemon ? itens : itens.filter((i) => /pok[eé]mon/i.test(i.titulo || ''));
}
