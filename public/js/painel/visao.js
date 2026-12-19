// Visão geral: faturamento, ticket médio, movimento e rankings.
import { h, icone, dinheiro, api, trocar } from '../shared/dom.js';
import { colunas, ranking } from './graficos.js';
import { CANAIS, PAGAMENTOS } from './comum.js';

const PERIODOS = [['hoje', 'Hoje'], ['7d', '7 dias'], ['30d', '30 dias'], ['90d', '90 dias']];
const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
let periodo = '7d';

const curto = (c) => (c >= 100000 ? `R$ ${(c / 100000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : `R$ ${Math.round(c / 100)}`);
const diaMes = (dia) => `${dia.slice(8)}/${dia.slice(5, 7)}`;

function indicador(nome, valor, atual, anterior, { menorEhMelhor = false, comparar = true } = {}) {
  let variacao = null;
  if (comparar && anterior) {
    const p = Math.round(((atual - anterior) / anterior) * 100);
    const bom = p === 0 ? null : (p > 0) !== menorEhMelhor;
    variacao = h('span', { class: `variacao${bom === true ? ' variacao--boa' : bom === false ? ' variacao--ruim' : ''}` },
      p === 0 ? 'igual ao período anterior' : `${p > 0 ? 'subiu' : 'caiu'} ${Math.abs(p)}%`);
  }
  return h('div', { class: 'indicador' }, h('dt', null, nome), h('dd', null, valor, variacao));
}

export function visao(raiz) {
  const corpo = h('div', { class: 'pilha pilha--g' });
  const abas = h('div', { class: 'segmentos', role: 'group', 'aria-label': 'Período' });
  const exportar = h('a', { class: 'botao botao--linha botao--p' }, icone('baixar'), 'Exportar planilha');

  function marcarAbas() {
    trocar(abas, PERIODOS.map(([id, nome]) => h('button', {
      type: 'button', 'aria-pressed': String(id === periodo), onClick: () => { periodo = id; marcarAbas(); atualizar(); },
    }, nome)));
    exportar.href = `/api/admin/exportar.csv?periodo=${periodo === 'hoje' ? 'hoje' : periodo}`;
  }

  async function atualizar() {
    const d = await api('GET', `/api/admin/estatisticas?periodo=${periodo}`);
    if (d.periodo !== periodo) return;
    const { atual: a, anterior: b } = d;
    const umDia = periodo === 'hoje';

    trocar(corpo,
      d.temDemo && h('p', { class: 'faixa-demo' }, icone('alerta'), 'Estes números incluem pedidos de demonstração. Apague em Ajustes antes de usar de verdade.'),
      h('dl', { class: 'indicadores' },
        indicador('Faturamento', dinheiro(a.faturamento), a.faturamento, b.faturamento),
        indicador('Ticket médio', dinheiro(a.ticket), a.ticket, b.ticket),
        indicador('Pedidos', a.pedidos, a.pedidos, b.pedidos),
        indicador('Itens vendidos', a.itens, a.itens, b.itens),
        indicador('A receber', dinheiro(a.aReceber), a.aReceber, b.aReceber, { comparar: false }),
        indicador('Tempo médio de preparo', a.preparoMin === null ? '-' : `${a.preparoMin} min`, a.preparoMin, b.preparoMin, { menorEhMelhor: true }),
        indicador('Clientes com WhatsApp', a.clientes, a.clientes, b.clientes),
        indicador('Cancelados', a.cancelados, a.cancelados, b.cancelados, { menorEhMelhor: true })),

      umDia ? null : colunas({
        titulo: 'Faturamento por dia',
        cabecalhos: ['Dia', 'Faturamento'],
        dados: d.serie.map((x) => ({ rotulo: diaMes(x.dia), valor: x.valor, dica: `${diaMes(x.dia)} · ${x.pedidos} pedidos` })),
        eixo: curto, valor: dinheiro, altura: 240,
      }),
      h('div', { class: 'dupla' },
        colunas({
          titulo: 'Pedidos por hora',
          cabecalhos: ['Hora', 'Pedidos'],
          dados: d.porHora.map((x) => ({ rotulo: `${x.hora}h`, valor: x.pedidos })),
          eixo: (v) => Math.round(v), valor: (v) => `${v} ${v === 1 ? 'pedido' : 'pedidos'}`,
        }),
        umDia
          ? ranking({ titulo: 'Vendas por categoria', linhas: d.porCategoria.map((x) => ({ nome: x.chave, valor: x.valor, detalhe: `${x.itens} itens` })), valor: dinheiro })
          : colunas({
            titulo: 'Faturamento por dia da semana',
            cabecalhos: ['Dia', 'Faturamento'],
            dados: [1, 2, 3, 4, 5, 6, 0].map((i) => ({ rotulo: SEMANA[i], valor: d.porSemana[i].valor })),
            eixo: curto, valor: dinheiro,
          })),
      h('div', { class: 'dupla' },
        ranking({ titulo: 'Mais vendidos', linhas: d.maisVendidos.map((x) => ({ nome: x.chave, valor: x.itens, detalhe: dinheiro(x.valor) })), valor: (v) => `${v} un.` }),
        umDia ? null : ranking({ titulo: 'Vendas por categoria', linhas: d.porCategoria.slice(0, 10).map((x) => ({ nome: x.chave, valor: x.valor, detalhe: `${x.itens} itens` })), valor: dinheiro })),
      h('div', { class: 'dupla' },
        ranking({ titulo: 'Como o cliente pede', linhas: d.porCanal.map((x) => ({ nome: CANAIS[x.chave] ?? x.chave, valor: x.valor, detalhe: `${x.pedidos} pedidos` })), valor: dinheiro }),
        ranking({ titulo: 'Como o cliente paga', linhas: d.porPagamento.map((x) => ({ nome: PAGAMENTOS[x.chave] ?? x.chave, valor: x.valor, detalhe: `${x.pedidos} pedidos` })), valor: dinheiro })),
      ranking({
        titulo: 'Clientes que mais compram',
        linhas: d.topClientes.map((x) => ({ nome: x.nome || 'Sem nome', valor: x.valor, detalhe: `${x.fone} · ${x.pedidos} ${x.pedidos === 1 ? 'pedido' : 'pedidos'}` })),
        valor: dinheiro, vazio: 'Aparecem aqui os clientes de entrega e retirada.',
      }));
  }

  marcarAbas();
  raiz.append(
    h('header', { class: 'tela__topo' }, h('h1', null, 'Visão geral'), h('div', { class: 'tela__acoes' }, abas, exportar)),
    corpo);
  return { atualizar, silencioso: true };
}
