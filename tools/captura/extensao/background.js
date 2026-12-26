// Service worker da extensão "TCG Price Hunter – Captura". Recebe os itens lidos pelo content script, acumula o lote do dia por
// loja em chrome.storage.local e grava o arquivo em Downloads/tph-capturas/ (no máximo 1 gravação por loja a cada 30 s).
// A gravação é agendada por chrome.alarms: o Chrome desliga o service worker parado, e um setTimeout morreria com ele.
// Não faz requisição de rede, não guarda token, senha nem cookie.
importScripts('lote.js');

let fila = Promise.resolve(); // serializa as leituras/escritas do storage

const emFila = (fn) => { const p = fila.then(fn); fila = p.catch(() => {}); return p; };
const pegar = async (chave) => (await chrome.storage.local.get(chave))[chave];
const ler = async () => (await pegar('lote')) || loteVazio(dia(new Date()));
const salvar = (lote) => chrome.storage.local.set({ lote });

async function gravar(loja, forcar = false) {
  const lote = await ler();
  const agora = Date.now();
  if (!lote.lojas[loja]?.sujo) return;
  if (!forcar && !aGravar(lote, loja, agora)) { agendarGravacao(lote, loja); return; }
  await chrome.downloads.download({
    url: urlDados(montarArquivo(lote, loja)),
    filename: nomeArquivo(loja, lote.dia),
    conflictAction: 'overwrite',
    saveAs: false,
  });
  await salvar(marcarGravado(lote, loja, agora));
}
async function gravarTudo() {
  for (const l of LOJAS) await gravar(l, true);
}

function agendarGravacao(lote, loja) {
  chrome.alarms.create('gravar:' + loja, { when: Date.now() + Math.max(1000, esperaGravacao(lote, loja, Date.now())) });
}
chrome.alarms.onAlarm.addListener((a) => {
  const loja = a.name.startsWith('gravar:') ? a.name.slice(7) : null;
  if (loja) emFila(() => gravar(loja)).catch(() => {});
});
// Chrome fechado com gravação pendente: sai assim que ele abre de novo.
chrome.runtime.onStartup.addListener(() => { emFila(gravarTudo).catch(() => {}); });

// Virou o dia com leitura ainda não gravada: grava o arquivo de ontem antes de começar o lote novo.
async function loteDeHoje() {
  const lote = await ler();
  if (lote.dia === dia(new Date())) return lote;
  await gravarTudo();
  return loteVazio(dia(new Date()));
}

async function selo(lote, loja, sender) {
  if (!sender.tab) return;
  await chrome.action.setBadgeBackgroundColor({ color: '#FFCB05', tabId: sender.tab.id });
  await chrome.action.setBadgeText({ text: String(total(lote, loja)), tabId: sender.tab.id });
}

async function aoReceber(msg, sender) {
  const agora = Date.now();
  if (msg.tipo === 'itens') {
    const lote = acumular(await loteDeHoje(), msg.loja, comVendedor(msg.itens, await pegar('vendedores'), agora), dia(new Date()));
    await salvar(lote);
    const { buscas, avisos } = await chrome.storage.local.get(['buscas', 'avisos']);
    const mudancas = { buscas: marcarBusca(buscas, msg.url, msg.naPagina, agora, { fim: !!msg.fim, vazia: !!msg.vazia }) };
    if (msg.naPagina > 0 && avisos?.[msg.loja]) mudancas.avisos = { ...avisos, [msg.loja]: null };
    if (msg.naPagina > 0 && (await pegar('diagnostico'))?.loja === msg.loja) mudancas.diagnostico = null; // voltou a ler
    if (msg.diagnostico) mudancas.diagnostico = { ...msg.diagnostico, loja: msg.loja, em: agora };
    await chrome.storage.local.set(mudancas);
    if (lote.lojas[msg.loja]?.sujo) agendarGravacao(lote, msg.loja);
    await selo(lote, msg.loja, sender).catch(() => {}); // a aba pode ter fechado
  } else if (msg.tipo === 'produto') {
    const i = msg.item;
    await chrome.storage.local.set({ vendedores: lembrarVendedor(await pegar('vendedores'), i, agora) });
    const base = await loteDeHoje();
    const lote = i.preco > 0 ? acumular(base, i.loja, [i], dia(new Date())) : completarVendedor(base, i);
    await salvar(lote);
    if (lote.lojas[i.loja]?.sujo) agendarGravacao(lote, i.loja);
  } else if (msg.tipo === 'verificacao') {
    await chrome.storage.local.set({ avisos: { ...(await pegar('avisos')), [msg.loja]: agora } });
  } else if (msg.tipo === 'gravar') {
    await gravarTudo();
  } else if (msg.tipo === 'limpar') {
    await salvar(loteVazio(dia(new Date())));
    for (const l of LOJAS) await chrome.alarms.clear('gravar:' + l);
    await chrome.action.setBadgeText({ text: '' });
  }
}

// "Abrir todas": roda aqui e não no popup, que fecha (e pararia no meio) assim que o dono clica fora. Só começa com o clique dele, uma
// aba por vez a cada 1,5 s. Se a loja pedir verificação no meio, para de abrir páginas dela. `abrindo` mostra o andamento no popup.
const HOSTS = /^https:\/\/(lista\.mercadolivre|shopee|www\.amazon)\.com\.br\//;
let parar = false; let emCurso = false;
async function abrirTodas(paginas) {
  if (emCurso) return;
  emCurso = true; parar = false;
  const lista = (paginas || []).filter((p) => HOSTS.test(p.url));
  const jaBarradas = (await pegar('avisos')) || {};
  try {
    for (const [i, p] of lista.entries()) {
      if (i) await new Promise((r) => setTimeout(r, 1500));
      if (parar) break;
      await chrome.storage.local.set({ abrindo: { feitas: i + 1, total: lista.length, em: Date.now() } });
      const aviso = ((await pegar('avisos')) || {})[p.loja];
      if (aviso && aviso !== jaBarradas[p.loja]) continue;
      await chrome.tabs.create({ url: p.url, active: false });
    }
  } finally {
    emCurso = false;
    await chrome.storage.local.set({ abrindo: null });
  }
}

const TIPOS = ['itens', 'produto', 'verificacao', 'gravar', 'limpar'];
chrome.runtime.onMessage.addListener((msg, sender, responder) => {
  if (msg?.tipo === 'abrir') { abrirTodas(msg.paginas).catch(() => {}); responder({ ok: true }); return false; }
  if (msg?.tipo === 'parar') { parar = true; responder({ ok: true }); return false; }
  if (!msg || !TIPOS.includes(msg.tipo)) return false;
  emFila(() => aoReceber(msg, sender)).then(() => responder({ ok: true }), () => responder({ ok: false }));
  return true;
});
