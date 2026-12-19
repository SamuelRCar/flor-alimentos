// Cozinha: só o que precisa preparar, sem valores, com letra grande.
import { h, icone, api, vazio, trocar, horaCurta } from '../shared/dom.js';
import { nomeCanal, ehFuturo, quandoAgendado, detalhesItem, mudarPedido, tempoDesde, imprimir, botaoIcone } from './comum.js';

let tudo = localStorage.getItem('flor.cozinha.tudo') === '1';
const vistos = new Set();

export function cozinha(raiz) {
  const colunas = h('div', { class: 'cozinha' });
  let pedidos = [];
  let primeira = true;

  const itensDaTela = (p) => p.itens.filter((i) => tudo || i.estacao === 'cozinha');

  function comanda(p, acao) {
    const novo = !primeira && !vistos.has(p.id);
    return h('article', { class: `comanda${novo ? ' comanda--chegou' : ''}` },
      h('header', null,
        h('h3', null, nomeCanal(p)),
        h('span', null, `nº ${p.numero} · ${horaCurta(p.criado_em)}`),
        tempoDesde(p.criado_em, { atraso: !p.agendado_para && p.status !== 'pronto' })),
      p.cliente_nome && h('p', null, p.cliente_nome),
      p.agendado_para && h('p', { class: 'selo' }, `Para ${quandoAgendado(p)}`),
      h('ul', null, itensDaTela(p).map((i) => h('li', null,
        h('b', null, `${i.quantidade}x`),
        h('span', null, i.nome,
          detalhesItem(i) && h('small', null, detalhesItem(i)),
          i.observacao && h('em', null, i.observacao))))),
      p.observacao && h('p', { class: 'observacao' }, p.observacao),
      h('footer', null,
        acao && h('button', {
          class: `botao${acao[0] === 'pronto' ? '' : ' botao--amarelo'}`, type: 'button',
          onClick: async () => { if (await mudarPedido(p.id, { status: acao[0] })) atualizar(); },
        }, acao[1]),
        botaoIcone('imprimir', 'Imprimir comanda', () => imprimir(`Cozinha · ${nomeCanal(p)} · nº ${p.numero}`, [{ ...p, itens: itensDaTela(p) }], { valores: false }))));
  }

  function coluna(titulo, lista, acao) {
    return h('section', { class: 'cozinha__coluna' },
      h('h2', null, titulo, h('b', null, lista.length)),
      lista.length ? lista.map((p) => comanda(p, acao)) : h('p', { class: 'cozinha__vazio' }, 'Nenhum pedido.'));
  }

  function desenhar() {
    const fila = pedidos.filter((p) => !ehFuturo(p) && itensDaTela(p).length).reverse();
    const novos = fila.filter((p) => p.status === 'novo');
    const fazendo = fila.filter((p) => p.status === 'preparo');
    const prontos = fila.filter((p) => p.status === 'pronto');
    trocar(colunas, fila.some((p) => ['novo', 'preparo', 'pronto'].includes(p.status))
      ? [coluna('Novos', novos, ['preparo', 'Começar']), coluna('Preparando', fazendo, ['pronto', 'Pronto']), coluna('Prontos para sair', prontos, null)]
      : vazio('panela', 'Cozinha em dia', 'Quando chegar um pedido, ele aparece aqui sozinho.'));
    fila.forEach((p) => vistos.add(p.id));
    primeira = false;
  }

  async function atualizar() {
    pedidos = await api('GET', '/api/admin/pedidos');
    desenhar();
  }

  raiz.append(
    h('header', { class: 'tela__topo' },
      h('h1', null, 'Cozinha'),
      h('div', { class: 'tela__acoes' },
        h('label', { class: 'marcar' },
          h('input', { type: 'checkbox', checked: tudo, onChange: (e) => { tudo = e.target.checked; localStorage.setItem('flor.cozinha.tudo', tudo ? '1' : '0'); desenhar(); } }),
          'Mostrar itens do balcão'),
        h('button', {
          class: 'botao botao--linha botao--p', type: 'button',
          onClick: () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()),
        }, 'Tela cheia'))),
    colunas);

  // mantém a tela da cozinha acesa (só funciona em localhost ou HTTPS)
  let trava = null;
  let saiu = false;
  const acordar = async () => {
    if (saiu || document.visibilityState !== 'visible') return;
    try {
      trava = await navigator.wakeLock?.request('screen');
      if (saiu) trava?.release();
    } catch { /* bateria fraca ou navegador sem suporte */ }
  };
  document.addEventListener('visibilitychange', acordar);
  acordar();

  return {
    atualizar,
    sair() {
      saiu = true;
      document.removeEventListener('visibilitychange', acordar);
      trava?.release().catch(() => {});
    },
  };
}

export { icone };
