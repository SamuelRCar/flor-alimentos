// Itens do dia: o que tem, o que acabou e quantas unidades restam.
import { h, icone, api, avisar, trocar, vazio } from '../shared/dom.js';

const normal = (s) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
// o que mais acaba aparece primeiro
const PRIMEIRO = ['quitandas', 'doces', 'salgados', 'pizzas', 'trenzim'];
let busca = '';
let soFaltando = false;

export function hoje(raiz) {
  const lista = h('div', { class: 'hoje' });
  const resumo = h('p', { class: 'resumo-topo' });
  let dados = null;

  const falta = (p) => !p.disponivel_hoje || p.estoque === 0;

  async function mudar(p, mudanca) {
    try {
      await api('PATCH', `/api/admin/produtos/${p.id}`, mudanca);
      await atualizar();
    } catch (erro) {
      avisar(erro.message, 'erro');
    }
  }

  function linha(p) {
    const fora = falta(p);
    return h('li', { class: fora ? 'hoje__fora' : '' },
      h('span', { class: 'hoje__nome' }, p.nome, p.estoque > 0 && h('small', null, `restam ${p.estoque}`)),
      h('label', { class: 'hoje__qtd' },
        h('span', { class: 'invisivel' }, `Quantidade de ${p.nome}`),
        h('input', {
          class: 'entrada', type: 'number', min: 0, max: 9999, inputmode: 'numeric', placeholder: 'Qtd.', value: p.estoque ?? '',
          onChange: (e) => mudar(p, { estoque: e.target.value === '' ? null : Math.max(0, Math.round(Number(e.target.value))), disponivel_hoje: true }),
        })),
      h('button', {
        class: `interruptor${fora ? '' : ' interruptor--ligado'}`, type: 'button', role: 'switch', 'aria-checked': String(!fora),
        'aria-label': `${p.nome} disponível`,
        onClick: () => mudar(p, fora ? { disponivel_hoje: true, estoque: p.estoque === 0 ? null : p.estoque } : { disponivel_hoje: false }),
      }, h('span', null, fora ? 'Acabou' : 'Tem')));
  }

  function desenhar() {
    if (!dados) return;
    const termo = normal(busca.trim());
    const ativos = dados.produtos.filter((p) => p.ativo);
    resumo.textContent = `${ativos.filter(falta).length} em falta agora. Tudo do cardápio volta a ficar disponível amanhã.`;
    const ordem = [...dados.categorias].sort((a, b) => {
      const i = (c) => { const x = PRIMEIRO.indexOf(c.id); return x < 0 ? 99 : x; };
      return i(a) - i(b) || a.ordem - b.ordem;
    });
    const blocos = ordem.map((c) => {
      const itens = ativos.filter((p) => p.categoria_id === c.id && (!termo || normal(p.nome).includes(termo)) && (!soFaltando || falta(p)));
      if (!itens.length) return null;
      return h('section', { class: 'cartao' },
        h('header', { class: 'cartao__topo' }, h('h2', null, c.nome),
          h('button', {
            class: 'ligacao', type: 'button',
            onClick: async () => {
              const acabar = itens.some((p) => !falta(p));
              for (const p of itens) await api('PATCH', `/api/admin/produtos/${p.id}`, acabar ? { disponivel_hoje: false } : { disponivel_hoje: true, estoque: p.estoque === 0 ? null : p.estoque }).catch((e) => avisar(e.message, 'erro'));
              atualizar();
            },
          }, itens.some((p) => !falta(p)) ? 'Marcar tudo como acabou' : 'Voltar tudo')),
        h('ul', null, itens.map(linha)));
    }).filter(Boolean);
    const foco = document.activeElement?.getAttribute('aria-label');
    trocar(lista, blocos.length ? blocos : vazio('certo', soFaltando ? 'Nada em falta' : 'Nenhum produto', null));
    if (foco) lista.querySelector(`[aria-label="${CSS.escape(foco)}"]`)?.focus({ preventScroll: true });
  }

  async function atualizar() {
    dados = await api('GET', '/api/admin/cardapio');
    // não redesenha enquanto se digita uma quantidade
    if (lista.contains(document.activeElement) && document.activeElement.type === 'number') return;
    desenhar();
  }

  raiz.append(
    h('header', { class: 'tela__topo' },
      h('div', null, h('h1', null, 'O que tem hoje'), resumo),
      h('div', { class: 'tela__acoes' },
        h('input', { class: 'entrada', type: 'search', placeholder: 'Buscar', 'aria-label': 'Buscar produto', value: busca, onInput: (e) => { busca = e.target.value; desenhar(); } }),
        h('label', { class: 'marcar' }, h('input', { type: 'checkbox', checked: soFaltando, onChange: (e) => { soFaltando = e.target.checked; desenhar(); } }), 'Só o que acabou'))),
    lista);
  return { atualizar };
}

export { icone };
