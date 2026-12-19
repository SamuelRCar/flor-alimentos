// Balcão: todos os pedidos, andamento, pagamento e impressão.
import { h, icone, dinheiro, api, vazio, trocar, horaCurta } from '../shared/dom.js';
import {
  PAGAMENTOS, nomeCanal, ehFuturo, quandoAgendado, detalhesItem, proximoPasso, mudarPedido, tempoDesde, seloStatus,
  zapCliente, receberPedido, cancelarPedido, imprimir, botaoIcone,
} from './comum.js';
import { novoPedido } from './novo-pedido.js';

const ANDAMENTO = ['novo', 'preparo', 'pronto', 'saiu'];
const FILTROS = {
  andamento: ['Em andamento', (p) => ANDAMENTO.includes(p.status) && !ehFuturo(p)],
  receber: ['A receber', (p) => !p.pago_em && p.status !== 'cancelado' && !ehFuturo(p)],
  encomendas: ['Encomendas', (p) => p.agendado_para && !['concluido', 'cancelado'].includes(p.status)],
  todos: ['Tudo de hoje', () => true],
};
let filtro = 'andamento';

export function cartaoPedido(p, atualizar) {
  const passo = proximoPasso(p);
  const aberto = p.status !== 'cancelado';
  return h('article', { class: `pedido-cartao pedido-cartao--${p.status}` },
    h('header', null,
      h('h3', null, `nº ${p.numero}`, h('span', { class: 'canal' }, nomeCanal(p))),
      seloStatus(p)),
    h('p', { class: 'pedido-cartao__meta' },
      `${horaCurta(p.criado_em)} · `, tempoDesde(p.criado_em, { atraso: ANDAMENTO.includes(p.status) && !p.agendado_para }),
      p.origem === 'site' ? ' · pelo site' : ''),
    p.agendado_para && h('p', { class: 'selo' }, icone('relogio'), `Para ${quandoAgendado(p)}`),
    p.cliente_nome && h('p', null, h('strong', null, p.cliente_nome),
      p.cliente_fone && h('a', {
        class: 'pedido-cartao__zap', target: '_blank', rel: 'noopener',
        href: zapCliente(p, p.status === 'pronto' ? `Olá, ${p.cliente_nome}! Seu pedido nº ${p.numero} da Flor está pronto.` : `Olá, ${p.cliente_nome}! Sobre o seu pedido nº ${p.numero} da Flor:`),
      }, icone('zap'), 'Avisar')),
    p.endereco && h('p', { class: 'pedido-cartao__endereco' }, icone('local'),
      `${p.endereco.rua}, ${p.endereco.numero} - ${p.endereco.bairro}${p.endereco.complemento ? `, ${p.endereco.complemento}` : ''}${p.endereco.referencia ? ` (${p.endereco.referencia})` : ''}`),
    h('ul', { class: 'pedido-cartao__itens' }, p.itens.map((i) => h('li', null,
      h('span', null, h('b', null, `${i.quantidade}x `), i.nome,
        (detalhesItem(i) || i.observacao) && h('small', null, [detalhesItem(i), i.observacao].filter(Boolean).join(' · '))),
      h('span', { class: 'numero' }, dinheiro(i.total))))),
    p.observacao && h('p', { class: 'observacao' }, p.observacao),
    h('p', { class: 'pedido-cartao__total' },
      h('span', null,
        p.pago_em ? h('span', { class: 'selo selo--ok' }, `Pago · ${PAGAMENTOS[p.pagamento]}`)
          : aberto ? h('span', { class: 'selo' }, p.pagamento ? `A receber · ${PAGAMENTOS[p.pagamento]}${p.troco_para ? `, troco p/ ${dinheiro(p.troco_para)}` : ''}` : 'A receber') : null),
      h('strong', null, dinheiro(p.total))),
    aberto && h('footer', null,
      passo && h('button', { class: 'botao botao--p', type: 'button', onClick: async () => { if (await mudarPedido(p.id, { status: passo[0] })) atualizar(); } }, passo[1]),
      !p.pago_em && h('button', { class: 'botao botao--p botao--amarelo', type: 'button', onClick: () => receberPedido(p, atualizar) }, icone('caixa'), 'Receber'),
      h('span', { class: 'pedido-cartao__icones' },
        botaoIcone('imprimir', 'Imprimir', () => imprimir(`Pedido nº ${p.numero} · ${nomeCanal(p)}`, [p])),
        !p.pago_em && p.status !== 'concluido' && botaoIcone('lixo', 'Cancelar pedido', () => cancelarPedido(p, atualizar)))));
}

export function balcao(raiz) {
  const lista = h('div', { class: 'grade-pedidos' });
  const abas = h('div', { class: 'segmentos', role: 'group', 'aria-label': 'Filtrar pedidos' });
  const resumo = h('p', { class: 'resumo-topo' });
  let pedidos = [];

  function desenhar() {
    trocar(abas, Object.entries(FILTROS).map(([id, [nome, f]]) => h('button', {
      type: 'button', 'aria-pressed': String(id === filtro), onClick: () => { filtro = id; desenhar(); },
    }, nome, h('b', null, pedidos.filter(f).length))));
    const visiveis = pedidos.filter(FILTROS[filtro][1]);
    if (filtro !== 'todos') visiveis.reverse(); // fila: o mais antigo primeiro
    const aReceber = pedidos.filter(FILTROS.receber[1]).reduce((s, p) => s + p.total, 0);
    resumo.textContent = `A receber agora: ${dinheiro(aReceber)}`;
    trocar(lista, visiveis.length ? visiveis.map((p) => cartaoPedido(p, atualizar))
      : vazio('certo', 'Nada por aqui', 'Os pedidos novos aparecem sozinhos.'));
  }

  async function atualizar() {
    pedidos = await api('GET', '/api/admin/pedidos');
    desenhar();
  }

  raiz.append(
    h('header', { class: 'tela__topo' },
      h('div', null, h('h1', null, 'Balcão'), resumo),
      h('button', { class: 'botao', type: 'button', onClick: () => novoPedido({ aoTerminar: atualizar }) }, icone('mais'), 'Novo pedido')),
    abas, lista);
  return { atualizar };
}
