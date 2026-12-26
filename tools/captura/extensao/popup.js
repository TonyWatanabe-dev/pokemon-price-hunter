// Popup da extensão: próxima busca pendente, situação de cada busca (validade de 48 h, a do site), produtos sem vendedor,
// contagem do lote de hoje e avisos (loja pedindo verificação, layout mudado). Abas só abrem quando o dono clica.
(() => {
  const $ = (id) => document.getElementById(id);
  const no = (tag, texto, classe) => { const e = document.createElement(tag); if (texto != null) e.textContent = texto; if (classe) e.className = classe; return e; };
  const hora = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const quandoFoi = (ms) => (new Date(ms).toDateString() === new Date().toDateString() ? hora(ms) : new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + hora(ms));
  const nomeBusca = (b) => b.rotulo + (b.pagina > 1 ? ' (pág. ' + b.pagina + ')' : '');
  const abertas = new Set(); const passo = {};
  const lembrarAberto = (det, chave) => { det.open = abertas.has(chave); det.addEventListener('toggle', () => (det.open ? abertas.add(chave) : abertas.delete(chave))); };

  function desenharContagens(lote) {
    $('contagens').replaceChildren(...LOJAS.map((loja) => {
      const l = lote && lote.lojas[loja];
      const linha = no('div', null, 'linha');
      linha.append(no('span', NOMES[loja] + ': ' + total(lote, loja)), no('small', !l ? 'nada hoje' : l.sujo ? 'gravação pendente' : 'gravado às ' + hora(l.gravadoEm)));
      return linha;
    }));
    $('gravar').disabled = !lote || !LOJAS.some((l) => lote.lojas[l]?.sujo);
  }

  function desenharAvisos(avisos, diagnostico, agora) {
    const caixas = LOJAS.filter((l) => barrada(avisos, l, agora)).map((l) => no('p', NOMES[l] + ' pediu verificação às ' + hora(avisos[l]) + '. Resolva na página da loja; as outras buscas dela voltam na próxima leitura.'));
    if (diagnostico && agora - diagnostico.em < VALIDADE_BUSCA_MS) {
      const p = no('p', NOMES[diagnostico.loja] + ': a página abriu, mas nenhuma oferta foi lida. O layout pode ter mudado.');
      const b = no('button', 'Copiar diagnóstico', 'leve');
      b.type = 'button';
      b.addEventListener('click', async () => { await navigator.clipboard.writeText(JSON.stringify(diagnostico, null, 1)); b.textContent = 'Diagnóstico copiado'; });
      p.append(b);
      caixas.push(p);
    }
    $('avisos').replaceChildren(...caixas);
  }

  function desenharBuscas(buscas, avisos, abas, abrindo, agora) {
    let feitas = 0; let todas = 0;
    $('buscas').replaceChildren(...LOJAS.map((loja) => {
      const det = no('details'); const sum = no('summary', NOMES[loja]); const links = no('div', null, 'links');
      let ok = 0;
      for (const b of BUSCAS[loja]) {
        const e = estadoBusca(buscas, b.url, agora);
        const a = no('a', nomeBusca(b), e.situacao);
        a.href = b.url; a.target = '_blank'; a.rel = 'noopener';
        a.append(no('small', { feita: '✓ ' + e.n + ' ofertas, ' + quandoFoi(e.em || 0), parcial: e.n + ' lidas, role até o fim', vazia: 'nada lido', pendente: 'pendente' }[e.situacao]));
        links.append(a);
        if (e.feita) ok++;
      }
      feitas += ok; todas += BUSCAS[loja].length;
      sum.append(no('span', ok + ' de ' + BUSCAS[loja].length));
      const daLoja = aAbrir(BUSCAS, buscas, avisos, abas, agora, loja);
      if (daLoja.length > 1) links.prepend(botao('Abrir as ' + daLoja.length + (loja === 'mercadolivre' ? ' do ' : ' da ') + NOMES[loja], () => chrome.runtime.sendMessage({ tipo: 'abrir', paginas: daLoja })));
      if (loja === 'shopee') links.prepend(no('p', 'A Shopee só mostra a lista com a aba à vista: passe por cada aba e role até o fim.', 'nota'));
      det.append(sum, links);
      lembrarAberto(det, loja);
      return det;
    }));
    const fila = filaPendentes(BUSCAS, buscas, avisos, agora);
    const todasP = aAbrir(BUSCAS, buscas, avisos, abas, agora);
    const andando = abrindo && agora - abrindo.em < 10000;
    $('resumo').textContent = feitas + ' de ' + todas + ' buscas feitas nas últimas 48 h';
    const bt = $('abrir'); const prox = $('proxima');
    bt.disabled = !andando && !todasP.length;
    bt.textContent = andando ? 'Abrindo ' + abrindo.feitas + ' de ' + abrindo.total + '. Clique para parar' : todasP.length ? (todasP.length === 1 ? 'Abrir a busca que falta' : 'Abrir todas as ' + todasP.length + ' em abas separadas') : feitas === todas ? 'Tudo em dia ✓' : 'As pendentes já estão abertas';
    bt.onclick = () => chrome.runtime.sendMessage(andando ? { tipo: 'parar' } : { tipo: 'abrir', paginas: todasP });
    prox.hidden = andando || !fila.length;
    if (fila.length) prox.textContent = 'Abrir só a próxima: ' + NOMES[fila[0].loja] + ', ' + nomeBusca(fila[0]);
    prox.onclick = () => chrome.tabs.create({ url: fila[0].url, active: true });
  }

  const copiar = async (b, texto, feito) => { await navigator.clipboard.writeText(texto); b.textContent = feito; };
  const botao = (texto, aoClicar) => { const b = no('button', texto, 'leve'); b.type = 'button'; b.addEventListener('click', () => aoClicar(b)); return b; };

  // Links prontos para colar e, para quem falta, os endereços no tamanho de lote que cada gerador oficial aceita.
  function desenharLinks(lote) {
    const LOTE = { mercadolivre: 30, shopee: 5, amazon: 10 };
    const dados = LOJAS.map((loja) => ({ loja, ...separarLinks(lote, loja, LINKS) })).filter((d) => d.com.length + d.sem.length);
    if (!dados.length) return $('links').replaceChildren();
    const det = no('details'); const sum = no('summary', 'Meus links de afiliado');
    sum.append(no('span', dados.reduce((n, d) => n + d.com.length, 0) + ' prontos'));
    det.append(sum);
    for (const d of dados) {
      const g = no('div', null, 'grupo');
      g.append(no('strong', NOMES[d.loja]));
      if (d.com.length) g.append(botao('Copiar ' + d.com.length + ' com link pronto', (b) => copiar(b, textoLinks(d.com), 'Copiado ✓')));
      if (d.sem.length) {
        const de = passo[d.loja] && passo[d.loja] < d.sem.length ? passo[d.loja] : 0;
        const parte = d.sem.slice(de, de + LOTE[d.loja]);
        const faixa = (de + 1) + ' a ' + (de + parte.length) + ' de ' + d.sem.length + ' sem link';
        const avancar = () => { passo[d.loja] = de + parte.length; };
        if (d.loja === 'amazon') g.append(botao('Abrir ' + faixa + ' para gerar no SiteStripe', () => { avancar(); chrome.runtime.sendMessage({ tipo: 'abrir', paginas: parte.map((i) => ({ loja: i.loja, url: urlAnuncio(i) })) }); }));
        else g.append(botao('Copiar ' + faixa, async (b) => { await copiar(b, parte.map(urlAnuncio).join('\n'), 'Copiado ✓ Cole no gerador'); avancar(); setTimeout(desenhar, 2500); }));
      }
      det.append(g);
    }
    det.append(no('p', 'Links do site em ' + LINKS.em.split('-').reverse().join('/') + '.', 'nota'));
    lembrarAberto(det, 'links');
    $('links').replaceChildren(det);
  }

  function desenharVendedores(lote) {
    const faltam = ['amazon', 'shopee'].flatMap((l) => semVendedor(lote, l));
    const cx = $('vendedores');
    if (!faltam.length) return cx.replaceChildren();
    const det = no('details'); const sum = no('summary', 'Sem vendedor'); const links = no('div', null, 'links');
    sum.append(no('span', String(faltam.length)));
    links.append(no('p', 'Abra o produto para a extensão ler quem vende. Sem o vendedor, produto novo não entra no site.', 'nota'));
    const mostra = faltam.sort((a, b) => a.preco - b.preco).slice(0, 15);
    if (mostra.length > 1) links.append(botao('Abrir estes ' + mostra.length + ' em abas separadas', () => chrome.runtime.sendMessage({ tipo: 'abrir', paginas: mostra.map((i) => ({ loja: i.loja, url: urlAnuncio(i) })) })));
    for (const i of mostra) {
      const a = no('a', i.titulo.length > 42 ? i.titulo.slice(0, 41) + '…' : i.titulo);
      a.href = urlAnuncio(i); a.target = '_blank'; a.rel = 'noopener'; a.title = i.titulo;
      a.append(no('small', i.preco.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })));
      links.append(a);
    }
    det.append(sum, links);
    lembrarAberto(det, 'vendedores');
    cx.replaceChildren(det);
  }

  async function desenhar() {
    const s = await chrome.storage.local.get(['lote', 'buscas', 'avisos', 'diagnostico', 'abrindo']);
    const abas = (await chrome.tabs.query({ url: ['https://lista.mercadolivre.com.br/*', 'https://shopee.com.br/*', 'https://www.amazon.com.br/*'] })).map((t) => t.url || t.pendingUrl);
    const agora = Date.now();
    const lote = s.lote && s.lote.dia === dia(new Date()) ? s.lote : null;
    desenharAvisos(s.avisos, s.diagnostico, agora);
    desenharBuscas(s.buscas, s.avisos, abas, s.abrindo, agora);
    desenharLinks(lote);
    desenharVendedores(lote);
    desenharContagens(lote);
  }

  $('versao').textContent = 'v' + chrome.runtime.getManifest().version;
  $('gravar').addEventListener('click', () => chrome.runtime.sendMessage({ tipo: 'gravar' }));
  // Dois cliques: apaga as leituras de hoje que ainda não viraram arquivo.
  $('limpar').addEventListener('click', async (ev) => {
    const b = ev.currentTarget;
    if (!b.dataset.certeza) { b.dataset.certeza = '1'; b.textContent = 'Clique de novo para limpar'; setTimeout(() => { delete b.dataset.certeza; b.textContent = 'Limpar o lote de hoje'; }, 4000); return; }
    delete b.dataset.certeza; b.textContent = 'Limpar o lote de hoje';
    await chrome.runtime.sendMessage({ tipo: 'limpar' });
  });
  chrome.storage.onChanged.addListener(desenhar);
  desenhar();
})();
