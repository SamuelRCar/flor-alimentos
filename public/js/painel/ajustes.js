// Ajustes: contato, taxa, mesas, horários e dados de demonstração.
import { h, icone, centavos, api, avisar, confirmar, campo, trocar } from '../shared/dom.js';

const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const ORDEM = [1, 2, 3, 4, 5, 6, 0];

function semana(tabela, entregaDias) {
  return h('table', { class: 'semana' },
    h('thead', null, h('tr', null, ['Dia', 'Abre', 'Fecha', 'Aberto', 'Entrega'].map((c) => h('th', { scope: 'col' }, c)))),
    h('tbody', null, ORDEM.map((d) => {
      const faixa = tabela[d];
      return h('tr', null,
        h('th', { scope: 'row' }, DIAS[d]),
        h('td', null, h('input', { class: 'entrada', type: 'time', 'aria-label': `${DIAS[d]} abre`, 'data-d': d, 'data-k': 'abre', value: faixa?.[0] ?? '06:00' })),
        h('td', null, h('input', { class: 'entrada', type: 'time', 'aria-label': `${DIAS[d]} fecha`, 'data-d': d, 'data-k': 'fecha', value: faixa?.[1] ?? '18:00' })),
        h('td', null, h('input', { type: 'checkbox', 'aria-label': `${DIAS[d]} aberto`, 'data-d': d, 'data-k': 'aberto', checked: Boolean(faixa) })),
        h('td', null, h('input', { type: 'checkbox', 'aria-label': `${DIAS[d]} tem entrega`, 'data-d': d, 'data-k': 'entrega', checked: entregaDias.includes(d) })));
    })));
}

function lerSemana(tabela) {
  const pegar = (d, k) => tabela.querySelector(`[data-d="${d}"][data-k="${k}"]`);
  return {
    dias: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, pegar(d, 'aberto').checked ? [pegar(d, 'abre').value, pegar(d, 'fecha').value] : null])),
    entregaDias: [0, 1, 2, 3, 4, 5, 6].filter((d) => pegar(d, 'entrega').checked),
  };
}

export function ajustes(raiz) {
  const corpo = h('div', { class: 'pilha pilha--g ajustes' });

  async function salvar(dados) {
    try {
      await api('PUT', '/api/admin/ajustes', dados);
      avisar('Ajustes salvos.');
    } catch (erro) {
      avisar(erro.message, 'erro');
    }
  }

  async function demo(acao) {
    const texto = acao === 'limpar'
      ? 'Apaga todos os pedidos de demonstração. Pedidos reais continuam.'
      : 'Apaga a demonstração atual e gera um novo histórico fictício até agora.';
    if (!(await confirmar(acao === 'limpar' ? 'Apagar demonstração?' : 'Gerar demonstração?', texto, 'Confirmar', acao === 'limpar'))) return;
    try {
      await api('POST', '/api/admin/demo', { acao });
      avisar('Pronto.');
    } catch (erro) {
      avisar(erro.message, 'erro');
    }
  }

  async function atualizar() {
    if (corpo.childElementCount) return; // não apaga o que está sendo digitado
    const a = await api('GET', '/api/admin/ajustes');
    const h0 = a.horarios;
    const normal = semana(h0.normal, h0.entregaDias);
    const especial = semana(h0.especial?.dias ?? h0.normal, h0.especial?.entregaDias ?? h0.entregaDias);
    const e = {
      ligado: Boolean(h0.especial), nome: h0.especial?.nome ?? 'Horário especial',
      de: h0.especial?.de ?? '', ate: h0.especial?.ate ?? '',
    };
    const f = { whatsapp: a.whatsapp, endereco: a.endereco, chavePix: a.chavePix, taxa: (a.taxaEntrega / 100).toFixed(2).replace('.', ','), mesas: a.mesas, demo: a.modoDemonstracao };
    const ligar = (alvo, k) => (ev) => { alvo[k] = ev.target.value; };

    trocar(corpo,
      h('section', { class: 'cartao pilha' },
        h('h2', null, 'Loja'),
        h('div', { class: 'linha-campos' },
          campo('WhatsApp (com 55 e DDD)', { value: f.whatsapp, inputmode: 'numeric', onInput: ligar(f, 'whatsapp') }),
          campo('Endereço', { value: f.endereco, maxlength: 120, onInput: ligar(f, 'endereco') })),
        h('div', { class: 'linha-campos' },
          campo('Chave Pix', { value: f.chavePix, maxlength: 80, placeholder: 'CNPJ, telefone ou e-mail', onInput: ligar(f, 'chavePix') }),
          campo('Taxa de entrega (R$)', { value: f.taxa, inputmode: 'decimal', onInput: ligar(f, 'taxa') }),
          campo('Quantidade de mesas', { type: 'number', min: 1, max: 80, value: f.mesas, onInput: ligar(f, 'mesas') })),
        h('label', { class: 'marcar' },
          h('input', { type: 'checkbox', checked: f.demo, onChange: (ev) => { f.demo = ev.target.checked; } }),
          'Modo demonstração: aceitar pedidos a qualquer hora'),
        h('button', {
          class: 'botao', type: 'button',
          onClick: () => salvar({ whatsapp: f.whatsapp, endereco: f.endereco, chavePix: f.chavePix, taxaEntrega: centavos(f.taxa), mesas: Number(f.mesas), modoDemonstracao: f.demo }),
        }, 'Salvar loja')),

      h('section', { class: 'cartao pilha' },
        h('h2', null, 'Horário normal'),
        h('div', { class: 'rolagem' }, normal),
        h('h2', null, 'Horário especial'),
        h('label', { class: 'marcar' }, h('input', { type: 'checkbox', checked: e.ligado, onChange: (ev) => { e.ligado = ev.target.checked; } }), 'Usar um horário diferente em um período (ex.: dezembro)'),
        h('div', { class: 'linha-campos' },
          campo('Aviso no site', { value: e.nome, maxlength: 60, onInput: ligar(e, 'nome') }),
          campo('De', { type: 'date', value: e.de, onInput: ligar(e, 'de') }),
          campo('Até', { type: 'date', value: e.ate, onInput: ligar(e, 'ate') })),
        h('div', { class: 'rolagem' }, especial),
        h('button', {
          class: 'botao', type: 'button',
          onClick: () => {
            const n = lerSemana(normal);
            const s = lerSemana(especial);
            salvar({ horarios: { normal: n.dias, entregaDias: n.entregaDias, especial: e.ligado ? { nome: e.nome, de: e.de, ate: e.ate, dias: s.dias, entregaDias: s.entregaDias } : null } });
          },
        }, 'Salvar horários')),

      h('section', { class: 'cartao pilha' },
        h('h2', null, 'Dados de demonstração'),
        h('p', { class: 'ajuda' }, 'O histórico fictício serve para apresentar o painel. Apague antes de começar a vender de verdade.'),
        h('div', { class: 'tela__acoes' },
          h('button', { class: 'botao botao--linha', type: 'button', onClick: () => demo('gerar') }, 'Gerar de novo'),
          h('button', { class: 'botao botao--perigo', type: 'button', onClick: () => demo('limpar') }, icone('lixo'), 'Apagar demonstração'))));
  }

  raiz.append(h('header', { class: 'tela__topo' }, h('h1', null, 'Ajustes')), corpo);
  return { atualizar };
}
