// Casca do site: topo, navegação, rotas e atualização em tempo real.
import { h, icone, trocar, vazio } from '../shared/dom.js';
import { estado, carregarCatalogo, lerMesa, totalItens, subtotal, ouvintes } from './estado.js';
import { inicio } from './inicio.js';
import { cardapio, linhaProduto } from './cardapio.js';
import { loja } from './loja.js';
import { carrinho, desenhar as redesenharCarrinho } from './carrinho.js';
import { pedido } from './pedido.js';
import { flor } from './flor.js';
import { dinheiro } from '../shared/dom.js';

const ROTAS = [
  ['/', 'Início', 'inicio', inicio],
  ['/cardapio', 'Cardápio', 'cardapio', cardapio],
  ['/loja', 'Empório', 'loja', loja],
  ['/flor', 'A Flor', 'flor', flor],
  ['/carrinho', 'Carrinho', 'sacola', carrinho],
];

const raiz = document.getElementById('app');
const principal = h('main', { id: 'conteudo', tabindex: '-1' });
const navegacao = (classe) => h('nav', { class: classe, 'aria-label': 'Principal' },
  ROTAS.map(([caminho, nome, icon]) => h('a', { href: caminho, 'data-rota': caminho },
    icone(icon), h('span', null, nome), caminho === '/carrinho' && h('b', { class: 'contador', hidden: true }))));

const barraTotal = h('a', { class: 'ver-sacola', href: '/carrinho', hidden: true });

function montarCasca() {
  trocar(raiz,
    h('a', { class: 'pular', href: '#conteudo' }, 'Pular para o conteúdo'),
    h('header', { class: 'barra' },
      h('a', { class: 'barra__marca', href: '/', 'aria-label': 'Flor Alimentos, início' },
        h('img', { src: '/img/logo.png', alt: '', width: 770, height: 490 })),
      navegacao('barra__nav')),
    principal,
    barraTotal,
    navegacao('rodape-nav'));
}

let atual = null;
const caminhoAtual = () => location.pathname.replace(/\/+$/, '') || '/';

function contadores() {
  const n = totalItens();
  for (const el of raiz.querySelectorAll('.contador')) {
    el.textContent = n;
    el.hidden = !n;
    el.parentElement.setAttribute('aria-label', n ? `Carrinho, ${n} ${n === 1 ? 'item' : 'itens'}` : 'Carrinho');
  }
  const mostrar = n && ['/', '/cardapio', '/loja'].includes(caminhoAtual());
  barraTotal.hidden = !mostrar;
  if (mostrar) {
    trocar(barraTotal, h('span', { class: 'ver-sacola__n' }, n), h('span', null, 'Ver carrinho'), h('strong', null, dinheiro(subtotal())));
  }
}

function rolarPara(hash) {
  const alvo = hash && document.getElementById(decodeURIComponent(hash.slice(1)));
  if (alvo) alvo.scrollIntoView();
  else scrollTo(0, 0);
}

function navegar({ focar = false, manterRolagem = false } = {}) {
  const caminho = caminhoAtual();
  const rota = ROTAS.find(([c]) => c === caminho);
  const token = /^\/pedido\/([a-f0-9]{32})$/.exec(caminho)?.[1];
  const y = scrollY;
  atual?.sair?.();
  atual = token ? pedido(token) : rota ? rota[3]()
    : vazio('busca', 'Página não encontrada', null, h('a', { class: 'botao', href: '/' }, 'Ir para o início'));
  trocar(principal, atual);
  document.title = token ? 'Seu pedido · Flor Alimentos' : `${rota && caminho !== '/' ? `${rota[1]} · ` : ''}Flor Alimentos`;
  document.body.dataset.rota = token ? 'pedido' : rota?.[2] ?? 'erro';
  for (const a of raiz.querySelectorAll('[data-rota]')) a.toggleAttribute('aria-current', a.dataset.rota === caminho);
  contadores();
  if (manterRolagem) scrollTo(0, y);
  else requestAnimationFrame(() => rolarPara(location.hash));
  if (focar) principal.focus({ preventScroll: true });
}

// links internos sem recarregar a página
addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href]');
  if (!a || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || a.target || a.origin !== location.origin) return;
  if (a.classList.contains('pular') || a.pathname.startsWith('/painel')) return;
  e.preventDefault();
  if (a.pathname === location.pathname && a.hash) {
    history.replaceState(null, '', a.href);
    rolarPara(a.hash);
    return;
  }
  history.pushState(null, '', a.href);
  navegar({ focar: true });
});
addEventListener('popstate', () => navegar());

ouvintes.add(() => {
  contadores();
  const caminho = caminhoAtual();
  if (caminho === '/carrinho') redesenharCarrinho(atual);
  if (caminho === '/cardapio') {
    // atualiza só o número no botão, sem perder a posição
    for (const li of principal.querySelectorAll('.item[data-produto]')) {
      const p = estado.catalogo.porId.get(li.dataset.produto);
      const foco = li.contains(document.activeElement);
      const novo = linhaProduto(p);
      li.replaceWith(novo);
      if (foco) novo.querySelector('.item__mais').focus({ preventScroll: true });
    }
  }
});

// cardápio mudou no painel (esgotou, preço novo...)
let espera = null;
function atualizarCatalogo() {
  clearTimeout(espera);
  espera = setTimeout(async () => {
    try { await carregarCatalogo(); } catch { return; }
    if (document.querySelector('dialog[open]') || principal.contains(document.activeElement) && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName)) return;
    const caminho = caminhoAtual();
    if (caminho === '/carrinho') redesenharCarrinho(atual);
    else if (!caminho.startsWith('/pedido/')) navegar({ manterRolagem: true });
  }, 300);
}

async function iniciar() {
  try {
    await carregarCatalogo();
  } catch (erro) {
    trocar(raiz, vazio('alerta', 'Não conseguimos abrir o cardápio', erro.message,
      h('button', { class: 'botao', type: 'button', onClick: () => location.reload() }, 'Tentar de novo')));
    return;
  }
  lerMesa();
  montarCasca();
  navegar();
  new EventSource('/api/eventos').addEventListener('cardapio', atualizarCatalogo);
}
iniciar();
