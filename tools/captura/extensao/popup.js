// Popup da extensão: próxima busca pendente, situação de cada busca (validade de 48 h, a do site), produtos sem vendedor,
// contagem do lote de hoje e avisos (loja pedindo verificação, layout mudado). Abas só abrem quando o dono clica.
(() => {
  const POR_VEZ = 6; // abas de fundo por clique: muitas de uma vez é o que faz a loja pedir verificação
  const $ = (id) => document.getElementById(id);
  const no = (tag, texto, classe) => { const e = document.createElement(tag); if (texto != null) e.textContent = texto; if (classe) e.className = classe; return e; };
  const hora = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  const quandoFoi = (ms) => (new Date(ms).toDateString() === new Date().toDateString() ? hora(ms) : new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' ' + hora(ms));
  const nomeBusca = (b) => b.rotulo + (b.pagina > 1 ? ' (pág. ' + b.pagina + ')' : '');
  const abertas = new Set(); let abrindo = false;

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
    const caixas = LOJAS.filter((l) => barrada(avisos, l, agora)).map((l) => no('p', NOMES[l] + ' pediu verificação às ' + hora(avisos[l]) + '. Resolva na página da loja; as buscas dela voltam para a fila em 30 min ou na próxima leitura.'));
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

  function desenharBuscas(buscas, avisos, agora) {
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
      det.append(sum, links);
      det.open = abertas.has(loja);
      det.addEventListener('toggle', () => (det.open ? abertas.add(loja) : abertas.delete(loja)));
      return det;
    }));
    const fila = filaPendentes(BUSCAS, buscas, avisos, agora);
    // A Shopee só desenha a lista com a aba à vista: em segundo plano ela não lê nada, então fica fora da abertura em lote.
    const emLote = fila.filter((b) => b.loja !== 'shopee' && b.estado.situacao === 'pendente').slice(0, POR_VEZ);
    $('resumo').textContent = feitas + ' de ' + todas + ' buscas feitas nas últimas 48 h';
    const bt = $('abrir'); const varias = $('lote');
    bt.textContent = fila.length ? 'Abrir a próxima: ' + NOMES[fila[0].loja] + ', ' + nomeBusca(fila[0]) : feitas === todas ? 'Tudo em dia ✓' : 'Lojas em pausa';
    bt.disabled = !fila.length;
    varias.hidden = emLote.length < 2;
    varias.disabled = abrindo;
    varias.textContent = abrindo ? 'Abrindo…' : 'Abrir ' + emLote.length + ' em segundo plano (ML e Amazon)';
    bt.onclick = () => chrome.tabs.create({ url: fila[0].url, active: true });
    varias.onclick = async () => {
      if (abrindo) return;
      abrindo = true; varias.disabled = true;
      for (const [i, b] of emLote.entries()) {
        if (i) await new Promise((r) => setTimeout(r, 1500));
        // A loja pediu verificação no meio: para de abrir páginas dela.
        if (barrada((await chrome.storage.local.get('avisos')).avisos, b.loja, Date.now())) continue;
        await chrome.tabs.create({ url: b.url, active: false });
      }
      abrindo = false;
      desenhar();
    };
  }

  function desenharVendedores(lote) {
    const faltam = ['amazon', 'shopee'].flatMap((l) => semVendedor(lote, l));
    const cx = $('vendedores');
    if (!faltam.length) return cx.replaceChildren();
    const det = no('details'); const sum = no('summary', 'Sem vendedor'); const links = no('div', null, 'links');
    sum.append(no('span', String(faltam.length)));
    links.append(no('p', 'Abra o produto para a extensão ler quem vende. Sem o vendedor, produto novo não entra no site.', 'nota'));
    for (const i of faltam.sort((a, b) => a.preco - b.preco).slice(0, 15)) {
      const a = no('a', i.titulo.length > 42 ? i.titulo.slice(0, 41) + '…' : i.titulo);
      a.href = i.url; a.target = '_blank'; a.rel = 'noopener'; a.title = i.titulo;
      a.append(no('small', i.preco.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })));
      links.append(a);
    }
    det.append(sum, links);
    det.open = abertas.has('vendedores');
    det.addEventListener('toggle', () => (det.open ? abertas.add('vendedores') : abertas.delete('vendedores')));
    cx.replaceChildren(det);
  }

  async function desenhar() {
    const s = await chrome.storage.local.get(['lote', 'buscas', 'avisos', 'diagnostico']);
    const agora = Date.now();
    const lote = s.lote && s.lote.dia === dia(new Date()) ? s.lote : null;
    desenharAvisos(s.avisos, s.diagnostico, agora);
    desenharBuscas(s.buscas, s.avisos, agora);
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
