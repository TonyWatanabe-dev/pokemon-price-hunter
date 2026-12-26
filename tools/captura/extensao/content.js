// GERADO por tools/captura/build-extensao.mjs — não edite aqui; edite a fonte e rode o build.
// Cola do content script da extensão (vira extensao/content.js pelo build-extensao.mjs; depende de leitor.js, lote.js e buscas.js).
// Lê a página que o dono abriu: ao carregar, quando o DOM muda (2 s de calma, no máximo 6 s de espera) e quando ele rola. Só observa
// e lê: não navega, não rola, não clica e não faz requisição. O painel no canto mostra o que foi lido e um link para a próxima
// busca pendente, que só abre se o dono clicar. Buscas que não são de Pokémon ficam de fora.
(() => {
  const ESPERA_MS = 2000; const ESPERA_MAX_MS = 6000; const VAZIA_MS = 12000;
  let chave = null; let desde = Date.now(); let fim = false; let ultimo = ''; let enviados = new Map();
  let t = null; let primeira = 0; let fechado = false; let raiz = null; let morta = false;

  const viva = () => { try { return !!chrome.runtime?.id; } catch { return false; } };
  const enviar = async (msg) => { try { const r = await chrome.runtime.sendMessage(msg); return !!r?.ok; } catch { return false; } };
  const assinatura = (i) => [i.preco, i.precoDe, i.titulo, i.vendedor].join('|');

  // Shopee desenha a lista aos poucos: só está completa quando o dono chega perto do fim. ML e Amazon vêm inteiros.
  function chegouAoFim(loja) {
    if (loja !== 'shopee') return true;
    const alt = document.documentElement.scrollHeight;
    return document.visibilityState === 'visible' && window.scrollY + window.innerHeight >= alt * 0.8;
  }

  async function ler() {
    primeira = 0;
    if (morta) return;
    if (!viva()) { morta = true; obs.disconnect(); painel('Extensão atualizada', 'Recarregue esta página (F5) para voltar a capturar.', null); return; }
    const url = location.href; const agora = new Date().toISOString();
    const loja = lojaDoHost(location.hostname);
    const k = chaveBusca(url) || url.split('?')[0];
    if (k !== chave) { chave = k; desde = Date.now(); fim = false; ultimo = ''; enviados = new Map(); }

    if (ehVerificacao(url)) {
      if (ultimo !== 'verificacao' && await enviar({ tipo: 'verificacao', loja })) ultimo = 'verificacao';
      painel(NOMES[loja] + ' pediu verificação', 'Resolva você mesmo nesta página. As buscas desta loja ficam em pausa por 30 min.', null);
      return;
    }
    const produto = lerProduto(document, location, agora);
    if (produto) return lerUmProduto(produto);
    // No ML todo endereço lista.* é busca; na Shopee e na Amazon só com o termo na URL.
    if (!chaveBusca(url) || (loja === 'shopee' && !location.pathname.startsWith('/search'))) return painel(null);

    const ehPokemon = ehBuscaPokemon(url);
    const { itens } = lerPagina(document, location, agora);
    const validos = soPokemon(itensValidos(itens), ehPokemon);
    if (!ehPokemon && !validos.length) return painel(null);
    fim = fim || (validos.length > 0 && chegouAoFim(loja));
    const vazia = !validos.length && Date.now() - desde >= VAZIA_MS;
    if (!validos.length && !vazia) { setTimeout(agendar, VAZIA_MS - (Date.now() - desde) + 100); return; }

    const novos = validos.filter((i) => enviados.get(i.id) !== assinatura(i));
    const estado = [validos.length, fim, vazia].join('|');
    if (novos.length || estado !== ultimo) {
      const msg = { tipo: 'itens', loja, itens: novos, url, naPagina: validos.length, fim, vazia };
      // Cartões na tela e nada legível = a loja mudou o layout: guarda uma amostra para o conserto.
      if (vazia && itens.length) msg.diagnostico = { url: url.split('?')[0], cartoes: itens.length, amostra: amostra(loja) };
      // Só conta como enviado quando o service worker confirma; senão a próxima leitura manda de novo.
      if (await enviar(msg)) { for (const i of novos) enviados.set(i.id, assinatura(i)); ultimo = estado; }
    }
    if (vazia) return painel('Nada lido aqui', itens.length ? 'A loja pode ter mudado o layout. Copie o diagnóstico no ícone da extensão.' : 'Recarregue a página ou siga para a próxima.', url);
    const baratos = loja === 'mercadolivre' ? '' : ' Vendedor: só na página do produto.';
    painel(validos.length + ' ofertas lidas', fim ? 'Busca completa ✓' + baratos : 'Role até o fim para completar.', url);
  }

  async function lerUmProduto(p) {
    if (!/pok[eé]mon/i.test(p.titulo)) return painel(null);
    const a = assinatura(p);
    if (enviados.get(p.id) !== a && (p.vendedor || p.preco > 0) && await enviar({ tipo: 'produto', item: p })) enviados.set(p.id, a);
    painel(p.vendedor ? 'Vendedor: ' + p.vendedor : 'Vendedor não encontrado', p.vendedor ? 'Guardado para as próximas buscas ✓' : 'Sem o nome, este produto não entra no site.', null);
  }

  function amostra(loja) {
    const c = document.querySelector({ mercadolivre: '.poly-card, li.ui-search-layout__item', amazon: '[data-component-type="s-search-result"]', shopee: 'a[href*="-i."]' }[loja]);
    return c ? c.outerHTML.slice(0, 3000) : '';
  }

  // Painel em shadow DOM fechado: não herda nem altera o estilo da loja, e não dispara o MutationObserver.
  async function painel(titulo, texto, url) {
    let host = document.getElementById('tph-captura-ext');
    if (!titulo || fechado) { if (host) host.remove(); raiz = null; return; }
    let prox = null; let faltam = 0;
    if (url && viva()) {
      const s = await chrome.storage.local.get(['buscas', 'avisos']);
      prox = proximaBusca(BUSCAS, s.buscas, s.avisos, url, Date.now());
      faltam = filaPendentes(BUSCAS, s.buscas, s.avisos, Date.now()).length;
    }
    host = document.getElementById('tph-captura-ext');
    if (!host || !raiz) {
      if (host) host.remove();
      host = document.createElement('div');
      host.id = 'tph-captura-ext';
      host.style.cssText = 'all:initial;position:fixed;z-index:2147483647;left:16px;bottom:16px';
      raiz = host.attachShadow({ mode: 'closed' });
      document.documentElement.append(host);
    }
    const no = (tag, css, conteudo) => { const e = document.createElement(tag); e.style.cssText = css; if (conteudo) e.textContent = conteudo; return e; };
    const cx = no('div', 'box-sizing:border-box;width:264px;padding:12px 14px;border-radius:12px;background:#15171c;color:#fff;font:13px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35)');
    cx.setAttribute('role', 'status');
    const topo = no('div', 'display:flex;justify-content:space-between;gap:8px;align-items:start');
    const x = no('button', 'all:unset;cursor:pointer;padding:0 6px;font-size:16px;line-height:20px;color:#c3c7d0', '×');
    x.setAttribute('aria-label', 'Fechar painel nesta página');
    x.addEventListener('click', () => { fechado = true; host.remove(); });
    topo.append(no('strong', 'font-size:14px;color:#FFCB05', titulo), x);
    cx.append(topo, no('div', 'margin-top:2px;color:#e4e6eb', texto));
    if (prox) {
      const a = no('a', 'display:block;margin-top:10px;padding:8px 10px;border-radius:8px;background:#FFCB05;color:#15171c;font-weight:700;text-decoration:none;text-align:center', 'Próxima: ' + NOMES[prox.loja] + ', ' + prox.rotulo + (prox.pagina > 1 ? ' (pág. ' + prox.pagina + ')' : ''));
      a.href = prox.url;
      cx.append(a, no('div', 'margin-top:6px;color:#c3c7d0;font-size:12px;text-align:center', faltam === 1 ? 'Falta 1 busca' : 'Faltam ' + faltam + ' buscas'));
    } else if (url) cx.append(no('div', 'margin-top:8px;font-weight:700', 'Nenhuma outra busca pendente'));
    raiz.replaceChildren(cx);
  }

  // Calma de 2 s, com teto de 6 s: página que nunca para de mudar (carrossel, contador) não segura a leitura para sempre.
  function agendar() {
    const agora = Date.now();
    if (!primeira) primeira = agora;
    clearTimeout(t);
    t = setTimeout(ler, Math.max(0, Math.min(ESPERA_MS, primeira + ESPERA_MAX_MS - agora)));
  }
  const obs = new MutationObserver(agendar);
  obs.observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('scroll', agendar, { passive: true });
  document.addEventListener('visibilitychange', agendar);
  ler();
})();
