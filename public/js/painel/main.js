// Casca do painel: login, abas, tempo real e aviso sonoro.
import { h, icone, api, avisar, confirmar, trocar, vazio, campo } from '../shared/dom.js';
import { visao } from './visao.js';
import { balcao } from './balcao.js';
import { cozinha } from './cozinha.js';
import { mesas } from './mesas.js';
import { hoje } from './hoje.js';
import { cardapio, emporio } from './produtos.js';
import { ajustes } from './ajustes.js';

const TELAS = [
  ['/painel', 'Visão geral', 'grafico', visao],
  ['/painel/balcao', 'Balcão', 'caixa', balcao],
  ['/painel/cozinha', 'Cozinha', 'panela', cozinha],
  ['/painel/mesas', 'Mesas', 'mesa', mesas],
  ['/painel/hoje', 'Hoje', 'hoje', hoje],
  ['/painel/cardapio', 'Cardápio', 'cardapio', cardapio],
  ['/painel/emporio', 'Empório', 'emporio', emporio],
  ['/painel/ajustes', 'Ajustes', 'ajustes', ajustes],
];

const raiz = document.getElementById('app');
const principal = h('main', { class: 'tela', tabindex: '-1' });
let atual = null;
let fonte = null;
let som = localStorage.getItem('flor.som') !== '0';
let audio = null;
let pendentes = 0;

function tocar() {
  if (!som) return;
  try {
    audio ??= new AudioContext();
    audio.resume();
    for (const [i, freq] of [880, 1175].entries()) {
      const o = audio.createOscillator();
      const g = audio.createGain();
      const t = audio.currentTime + i * 0.16;
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);
      o.connect(g).connect(audio.destination);
      o.start(t);
      o.stop(t + 0.32);
    }
  } catch { /* sem áudio */ }
}

function tratar(erro) {
  if (erro.codigo === 401) return entrar();
  avisar(erro.message, 'erro');
}

async function abrir(caminho) {
  const tela = TELAS.find(([c]) => c === caminho) ?? TELAS[0];
  const alvo = h('div', { class: `tela__dentro tela--${tela[2]}` });
  atual?.sair?.();
  trocar(principal, alvo);
  atual = tela[3](alvo);
  document.title = `${tela[1]} · Painel Flor`;
  for (const a of raiz.querySelectorAll('.lateral nav a')) a.toggleAttribute('aria-current', a.getAttribute('href') === tela[0]);
  raiz.querySelector(`.lateral a[href="${tela[0]}"]`)?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  if (tela[0] === '/painel/balcao') marcarPendentes(0);
  try { await atual.atualizar(); } catch (erro) { tratar(erro); }
}

function marcarPendentes(n) {
  pendentes = n;
  const el = raiz.querySelector('.lateral a[href="/painel/balcao"] b');
  if (el) {
    el.textContent = n;
    el.hidden = !n;
  }
}

let espera = null;
function escutar() {
  fonte?.close();
  fonte = new EventSource('/api/admin/eventos');
  const atualizar = () => {
    clearTimeout(espera);
    espera = setTimeout(() => atual?.atualizar().catch(tratar), 250);
  };
  fonte.addEventListener('pedidos', (e) => {
    const d = JSON.parse(e.data);
    if (d.tipo === 'novo') {
      tocar();
      avisar(`Pedido novo nº ${d.numero}`);
      // com a aba escondida, o título avisa
      if (document.hidden && !document.title.startsWith('●')) document.title = `● Pedido novo · ${document.title}`;
      if (location.pathname !== '/painel/balcao') marcarPendentes(pendentes + 1);
    }
    atualizar();
  });
  fonte.addEventListener('cardapio', () => {
    lerPausa();
    if (['/painel/hoje', '/painel/cardapio', '/painel/emporio'].includes(location.pathname)) atualizar();
  });
  fonte.onopen = () => raiz.querySelector('.conexao')?.setAttribute('hidden', '');
  fonte.onerror = async () => {
    raiz.querySelector('.conexao')?.removeAttribute('hidden');
    // sessão vencida ou servidor reiniciado
    const s = await api('GET', '/api/admin/sessao').catch(() => null);
    if (s && !s.logado) entrar();
  };
}

/** Liga e desliga os pedidos do site (cozinha lotada, por exemplo). */
let pausado = false;
function pintarPausa() {
  const botao = raiz.querySelector('.lateral__pausa');
  if (!botao) return;
  botao.classList.toggle('lateral__pausa--ativa', pausado);
  botao.title = pausado ? 'Voltar a receber pedidos pelo site' : 'Pausar pedidos pelo site';
  botao.setAttribute('aria-label', botao.title);
  botao.lastChild.textContent = pausado ? 'Site pausado' : 'Recebendo pedidos';
  raiz.querySelector('.painel')?.classList.toggle('painel--pausado', pausado);
}
async function lerPausa() {
  const a = await api('GET', '/api/admin/ajustes').catch(() => null);
  if (!a) return;
  pausado = Boolean(a.pausado);
  pintarPausa();
}
async function alternarPausa() {
  if (!pausado && !(await confirmar('Pausar os pedidos do site?', 'Ninguém consegue enviar pedido pelo site até você voltar. O painel e as encomendas continuam funcionando.', 'Pausar pedidos'))) return;
  try {
    await api('PUT', '/api/admin/ajustes', { pausado: !pausado });
    pausado = !pausado;
    pintarPausa();
    avisar(pausado ? 'Pedidos do site pausados.' : 'O site voltou a receber pedidos.');
  } catch (erro) { tratar(erro); }
}

function montar() {
  const botaoSom = h('button', {
    class: 'lateral__botao', type: 'button', 'aria-pressed': String(som),
    onClick: () => {
      som = !som;
      localStorage.setItem('flor.som', som ? '1' : '0');
      botaoSom.setAttribute('aria-pressed', String(som));
      botaoSom.lastChild.textContent = som ? 'Som ligado' : 'Som desligado';
      tocar();
    },
  }, icone('sino'), h('span', null, som ? 'Som ligado' : 'Som desligado'));

  trocar(raiz, h('div', { class: 'painel' },
    h('aside', { class: 'lateral' },
      h('a', { class: 'lateral__marca', href: '/painel' }, h('img', { src: '/img/logo.png', alt: 'Flor Alimentos', width: 1083, height: 677 })),
      h('nav', { 'aria-label': 'Telas do painel' }, TELAS.map(([c, nome, icon]) => h('a', { href: c }, icone(icon), h('span', null, nome), c === '/painel/balcao' && h('b', { hidden: true })))),
      h('div', { class: 'lateral__pe' },
        h('p', { class: 'conexao', hidden: true }, icone('alerta'), 'Reconectando...'),
        h('button', { class: 'lateral__botao lateral__pausa', type: 'button', onClick: alternarPausa }, icone('moto'), h('span', null, 'Recebendo pedidos')),
        botaoSom,
        h('a', { class: 'lateral__botao', href: '/', target: '_blank', rel: 'noopener' }, icone('loja'), h('span', null, 'Ver o site')),
        h('button', { class: 'lateral__botao', type: 'button', onClick: async () => { await api('POST', '/api/admin/logout', {}).catch(() => {}); entrar(); } }, icone('sair'), h('span', null, 'Sair')))),
    principal));
  escutar();
  lerPausa();
  abrir(location.pathname.replace(/\/+$/, ''));
}

function entrar() {
  fonte?.close();
  fonte = null;
  atual = null;
  document.querySelectorAll('dialog').forEach((d) => d.close());
  const senha = campo('Senha do painel', { type: 'password', required: true, autocomplete: 'current-password' });
  const erro = h('p', { class: 'selo selo--erro', role: 'alert', hidden: true });
  trocar(raiz, h('div', { class: 'entrada-painel' },
    h('form', {
      onSubmit: async (e) => {
        e.preventDefault();
        try {
          await api('POST', '/api/admin/login', { senha: senha.querySelector('input').value });
          montar();
        } catch (falha) {
          erro.textContent = falha.message;
          erro.hidden = false;
        }
      },
    },
    h('img', { src: '/img/logo.png', alt: 'Flor Alimentos', width: 1083, height: 677 }),
    h('h1', null, 'Painel da Flor'),
    senha, erro,
    h('button', { class: 'botao botao--largo', type: 'submit' }, 'Entrar'),
    h('a', { href: '/' }, 'Voltar para o site'))));
  senha.querySelector('input').focus();
}

addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href^="/painel"]');
  if (!a || a.target || e.ctrlKey || e.metaKey || e.button !== 0) return;
  e.preventDefault();
  history.pushState(null, '', a.getAttribute('href'));
  abrir(a.getAttribute('href'));
  principal.focus({ preventScroll: true });
  scrollTo(0, 0);
});
addEventListener('popstate', () => atual && abrir(location.pathname));
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) document.title = document.title.replace('● Pedido novo · ', '');
});

api('GET', '/api/admin/sessao')
  .then((s) => (s.logado ? montar() : entrar()))
  .catch((e) => trocar(raiz, vazio('alerta', 'Sem resposta do servidor', e.message)));
