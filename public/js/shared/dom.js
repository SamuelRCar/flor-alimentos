// Ferramentas compartilhadas pelo site e pelo painel.
// h() monta elementos sem innerHTML: texto do usuário nunca vira HTML.

const PROPRIEDADES = new Set(['value', 'checked', 'disabled', 'selected', 'hidden']);

export function h(tag, props, ...filhos) {
  const el = document.createElement(tag);
  for (const [chave, valor] of Object.entries(props ?? {})) {
    if (valor === null || valor === undefined || valor === false) continue;
    if (chave.startsWith('on')) el.addEventListener(chave.slice(2).toLowerCase(), valor);
    else if (chave === 'class') el.className = valor;
    else if (PROPRIEDADES.has(chave)) el[chave] = valor;
    else el.setAttribute(chave, valor === true ? '' : valor);
  }
  anexar(el, filhos);
  return el;
}

function anexar(el, filhos) {
  for (const f of filhos) {
    if (f === null || f === undefined || f === false) continue;
    if (Array.isArray(f)) anexar(el, f);
    else el.append(f instanceof Node ? f : document.createTextNode(String(f)));
  }
}

export function trocar(el, ...filhos) {
  el.replaceChildren();
  anexar(el, filhos);
  return el;
}

// Ícones próprios, um traço só (24x24).
const ICONES = {
  inicio: '<path d="M3 11.5 12 4l9 7.5"/><path d="M5.5 10v10h13V10"/><path d="M10 20v-5h4v5"/>',
  cardapio: '<path d="M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  loja: '<path d="M4 9 5.2 4h13.6L20 9"/><path d="M4 9a2.7 2.7 0 0 0 5.33 0 2.7 2.7 0 0 0 5.34 0A2.7 2.7 0 0 0 20 9"/><path d="M5 12v8h14v-8"/><path d="M9.5 20v-4h5v4"/>',
  sacola: '<path d="M6 8h12l1 12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1z"/><path d="M9 10V6a3 3 0 0 1 6 0v4"/>',
  flor: '<circle cx="12" cy="12" r="2.6"/><path d="M12 9.4C9 6.500 10 3 12 3s3 3.500 0 6.4zM14.6 12c2.900-3 6.400-2 6.400 0s-3.500 3-6.400 0zM12 14.6c3 2.900 2 6.400 0 6.400s-3-3.500 0-6.400zM9.400 12c-2.900 3-6.400 2-6.400 0s3.500-3 6.400 0z"/>',
  mais: '<path d="M12 5v14M5 12h14"/>',
  menos: '<path d="M5 12h14"/>',
  fechar: '<path d="m6 6 12 12M18 6 6 18"/>',
  busca: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.500 4.500"/>',
  zap: '<path d="M3.500 20.500 5 16.200a8.500 8.500 0 1 1 3 3z"/><path d="M9 8.500c-.5 3 3.500 7 6.500 6.500l1-1.800-2.200-1-1 1c-1.200-.4-2.300-1.500-2.700-2.700l1-1-1-2.200z"/>',
  instagram: '<rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.500"/><path d="M16.500 7.500h.01"/>',
  relogio: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>',
  local: '<path d="M12 21s-6.500-6-6.500-11a6.500 6.500 0 0 1 13 0c0 5-6.500 11-6.500 11z"/><circle cx="12" cy="10" r="2.200"/>',
  certo: '<path d="m5 12.500 4.500 4.500L19 7.500"/>',
  seta: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  voltar: '<path d="M19 12H5M11 6l-6 6 6 6"/>',
  moto: '<circle cx="6" cy="17" r="2.500"/><circle cx="18" cy="17" r="2.500"/><path d="M8.500 17h7l2-7h-3M15 6h2.500l1.500 8M5 12h6l2 5"/>',
  mesa: '<path d="M3 9h18M5 9l-1 11M19 9l1 11M12 9v11M8 5h8"/>',
  grafico: '<path d="M4 4v16h16"/><path d="m7 15 4-5 3 3 5-6"/>',
  caixa: '<rect x="3" y="6" width="18" height="13" rx="2"/><circle cx="12" cy="12.500" r="2.800"/><path d="M6.500 9.500v.01M17.500 15.500v.01"/>',
  panela: '<path d="M5 10h14v6a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4z"/><path d="M2.500 11H5M19 11h2.500M9 6.500c0-1.500 1-1.500 1-3M14 6.500c0-1.500 1-1.500 1-3"/>',
  hoje: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4M9 15l2 2 4-4"/>',
  emporio: '<path d="m12 3 8.500 4.500v9L12 21l-8.500-4.500v-9z"/><path d="M3.500 7.500 12 12l8.500-4.500M12 12v9"/>',
  ajustes: '<path d="M4 7h10M18 7h2M4 17h2M10 17h10"/><circle cx="16" cy="7" r="2"/><circle cx="8" cy="17" r="2"/>',
  editar: '<path d="M4 20h4L19 9l-4-4L4 16zM13.500 6.500l4 4"/>',
  lixo: '<path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/>',
  imprimir: '<path d="M7 9V4h10v5M7 17H4v-7h16v7h-3"/><path d="M7 14h10v6H7z"/>',
  baixar: '<path d="M12 4v11M7 11l5 5 5-5M5 20h14"/>',
  sino: '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.500 2h-15zM10 20.500h4"/>',
  sair: '<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h10"/>',
  copiar: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a1 1 0 0 0-1-1H5a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h3"/>',
  alerta: '<path d="M12 4 2.500 20h19zM12 10v4.500M12 17.500v.01"/>',
  telefone: '<path d="M5 4h4l2 5-2.500 1.500a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A15 15 0 0 1 4 5a1 1 0 0 1 1-1z"/>',
};

export function icone(nome) {
  const t = document.createElement('template');
  t.innerHTML = `<svg class="icone" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${ICONES[nome] ?? ''}</svg>`;
  return t.content.firstChild;
}

/** Onda marrom/amarela do cardápio. `cor` é o fundo que vem depois dela. */
export function onda(cor = 'var(--creme)') {
  const t = document.createElement('template');
  t.innerHTML = '<svg class="onda" viewBox="0 0 1440 60" preserveAspectRatio="none" aria-hidden="true"><path d="M0 8C220 52 430 46 690 24S1180-4 1440 34V60H0z" fill="#f7d416"/><path d="M0 22C220 64 430 58 690 37S1180 10 1440 48V60H0z"/></svg>';
  const svg = t.content.firstChild;
  svg.lastChild.style.fill = cor;
  return svg;
}

const formato = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const dinheiro = (centavos) => formato.format((centavos ?? 0) / 100);

/** "12,50" -> 1250. Devolve null se não for um valor. */
export function centavos(texto) {
  const limpo = String(texto).replace(/[^\d,.-]/g, '').replace(/\.(?=\d{3}(\D|$))/g, '').replace(',', '.');
  if (limpo === '') return null;
  const n = Number(limpo);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : null;
}

export const horaCurta = (ms) => new Date(ms).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
export const dataCurta = (ms) => new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' });

export async function api(metodo, caminho, corpo) {
  let resposta;
  try {
    resposta = await fetch(caminho, {
      method: metodo,
      headers: corpo ? { 'Content-Type': 'application/json' } : undefined,
      body: corpo ? JSON.stringify(corpo) : undefined,
    });
  } catch {
    throw Object.assign(new Error('Sem conexão. Confira a internet e tente de novo.'), { codigo: 0 });
  }
  const dados = await resposta.json().catch(() => ({}));
  if (!resposta.ok) throw Object.assign(new Error(dados.erro ?? 'Algo deu errado.'), { codigo: resposta.status });
  return dados;
}

export function avisar(mensagem, tipo = 'ok') {
  let area = document.querySelector('.avisos');
  if (!area) {
    area = h('div', { class: 'avisos', role: 'status', 'aria-live': 'polite' });
    document.body.append(area);
  }
  // dentro de uma janela aberta o aviso precisa ficar na camada dela
  const janela = [...document.querySelectorAll('dialog[open]')].at(-1);
  (janela ?? document.body).append(area);
  // no máximo dois avisos, sem repetir o mesmo
  [...area.children].filter((x) => x.textContent === mensagem).forEach((x) => x.remove());
  while (area.childElementCount > 1) area.firstChild.remove();
  const aviso = h('div', { class: `aviso${tipo === 'erro' ? ' aviso--erro' : ''}` }, icone(tipo === 'erro' ? 'alerta' : 'certo'), mensagem);
  area.append(aviso);
  setTimeout(() => {
    aviso.remove();
    if (!area.childElementCount) area.remove();
  }, tipo === 'erro' ? 5000 : 2400);
}

/** Abre uma janela modal. Devolve { el, corpo, pe, fechar }. */
export function janela({ titulo, larga = false, aoFechar } = {}) {
  const corpo = h('div', { class: 'janela__corpo' });
  const pe = h('div', { class: 'janela__pe' });
  const el = h('dialog', { class: `janela${larga ? ' janela--larga' : ''}`, 'aria-label': titulo },
    h('div', { class: 'janela__topo' },
      h('h2', null, titulo),
      h('button', { class: 'botao-icone', type: 'button', 'aria-label': 'Fechar', onClick: () => el.close() }, icone('fechar'))),
    corpo, pe);
  el.addEventListener('click', (e) => { if (e.target === el) el.close(); });
  el.addEventListener('close', () => {
    aoFechar?.();
    const avisos = el.querySelector('.avisos');
    if (avisos) document.body.append(avisos);
    setTimeout(() => el.remove(), 300);
  });
  document.body.append(el);
  el.showModal();
  return { el, corpo, pe, fechar: () => el.close() };
}

export function confirmar(titulo, mensagem, rotulo = 'Confirmar', perigo = false) {
  return new Promise((resolver) => {
    let resposta = false;
    const j = janela({ titulo, aoFechar: () => resolver(resposta) });
    j.corpo.append(h('p', null, mensagem));
    j.pe.append(
      h('button', { class: 'botao botao--linha', type: 'button', onClick: j.fechar }, 'Voltar'),
      h('button', { class: `botao${perigo ? ' botao--perigo' : ''}`, type: 'button', onClick: () => { resposta = true; j.fechar(); } }, rotulo));
  });
}

export function vazio(nomeIcone, titulo, texto, acao) {
  return h('div', { class: 'vazio' }, icone(nomeIcone), h('strong', null, titulo), texto && h('p', null, texto), acao);
}

/** Campo com rótulo. `props` vai para o input/textarea/select. */
export function campo(rotulo, props = {}, extra) {
  const { tag = 'input', opcoes, ...resto } = props;
  const controle = h(tag, resto, opcoes?.map(([valor, nome]) => h('option', { value: valor, selected: String(valor) === String(resto.value) }, nome)));
  if (tag === 'textarea' && resto.value) controle.value = resto.value;
  return h('label', { class: 'campo' }, h('span', null, rotulo, extra && h('small', null, ` ${extra}`)), controle);
}

export async function copiar(texto) {
  try {
    await navigator.clipboard.writeText(texto);
    avisar('Copiado.');
  } catch {
    avisar('Não deu para copiar. Selecione e copie manualmente.', 'erro');
  }
}
