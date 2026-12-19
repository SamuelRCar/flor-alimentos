// Cardápio no desenho do impresso: nome, linha pontilhada, preço e botão.
import { h, icone, dinheiro, vazio, trocar } from '../shared/dom.js';
import { estado, esgotado, menorPreco, quantidadeNaSacola } from './estado.js';
import { abrirProduto, adicionarRapido } from './produto.js';
import { cabecalhoPagina, rodapeQuitandas, seloSituacao } from './comum.js';

let busca = '';
const normal = (s) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export function linhaProduto(p) {
  const fim = esgotado(p);
  const qtd = quantidadeNaSacola(p.id);
  return h('li', { class: `item${fim ? ' item--fim' : ''}`, 'data-produto': p.id },
    h('button', { class: 'item__abrir', type: 'button', onClick: () => abrirProduto(p) },
      h('span', { class: 'item__linha' },
        h('span', { class: 'item__nome' }, p.nome),
        h('span', { class: 'item__pontos', 'aria-hidden': 'true' }),
        h('span', { class: 'preco' }, p.variantes.length > 1 ? h('small', null, 'a partir de ') : null, dinheiro(menorPreco(p)))),
      (p.descricao || p.variantes.length > 1) && h('span', { class: 'item__descricao' },
        [p.descricao, p.variantes.length > 1 ? p.variantes.map((v) => v.nome).join(', ') : ''].filter(Boolean).join(' · ')),
      fim ? h('span', { class: 'selo selo--erro' }, 'Acabou por hoje')
        : p.estoque !== null && p.estoque <= 6 ? h('span', { class: 'selo' }, `Restam ${p.estoque}`) : null),
    h('button', {
      class: `botao-icone item__mais${qtd ? ' item__mais--tem' : ''}`, type: 'button', disabled: fim,
      'aria-label': `Adicionar ${p.nome}${qtd ? `, ${qtd} no carrinho` : ''}`, onClick: () => adicionarRapido(p),
    }, qtd ? h('span', null, qtd) : icone('mais')));
}

function secoes() {
  const c = estado.catalogo;
  const termo = normal(busca.trim());
  const blocos = c.categorias.filter((cat) => cat.area === 'cardapio').map((cat) => {
    const itens = c.produtos.filter((p) => p.categoria_id === cat.id
      && (!termo || normal(`${p.nome} ${p.descricao} ${cat.nome}`).includes(termo)));
    if (!itens.length) return null;
    return h('section', { class: 'secao', id: cat.id, 'aria-labelledby': `t-${cat.id}` },
      h('div', { class: 'secao__topo' },
        h('h2', { id: `t-${cat.id}` }, cat.nome),
        h('p', null, cat.subtitulo)),
      !termo && cat.imagem && h('span', { class: 'mancha secao__foto' }, h('img', { src: `/img/${cat.imagem}.jpg`, alt: '', loading: 'lazy' })),
      cat.id === 'quitandas' && !termo
        ? [h('ul', null, itens.filter((p) => p.descricao !== 'Recheado').map(linhaProduto)),
          h('h3', { class: 'faixa' }, 'Nossos Recheados'),
          h('ul', null, itens.filter((p) => p.descricao === 'Recheado').map(linhaProduto))]
        : h('ul', null, itens.map(linhaProduto)),
      cat.id === 'trenzim' && !termo && c.adicionais.length ? h('div', { class: 'adicionais' },
        h('h3', { class: 'faixa' }, 'Adicionais'),
        h('ul', null, c.adicionais.map((a) => h('li', null, h('span', null, a.nome), h('strong', null, dinheiro(a.preco)))))) : null);
  }).filter(Boolean);
  return blocos.length ? blocos : vazio('busca', 'Nada com esse nome', `Não achamos "${busca.trim()}". Tente outra palavra.`);
}

export function cardapio() {
  const c = estado.catalogo;
  const lista = h('div', { class: 'cardapio__lista' }, secoes());
  const categorias = c.categorias.filter((cat) => cat.area === 'cardapio' && c.produtos.some((p) => p.categoria_id === cat.id));
  const chips = h('nav', { class: 'chips', 'aria-label': 'Categorias' },
    categorias.map((cat) => h('a', { href: `/cardapio#${cat.id}`, 'data-cat': cat.id }, cat.nome)));

  const pagina = h('div', { class: 'cardapio' },
    cabecalhoPagina('Cardápio', estado.mesa ? `Pedindo na mesa ${estado.mesa}` : 'Peça e a gente prepara'),
    h('div', { class: 'ferramentas' },
      seloSituacao(),
      h('label', { class: 'busca' }, icone('busca'),
        h('span', { class: 'invisivel' }, 'Buscar no cardápio'),
        h('input', {
          type: 'search', placeholder: 'Buscar: pão de queijo, latte...', value: busca, maxlength: 40,
          onInput: (e) => { busca = e.target.value; trocar(lista, secoes()); },
        }))),
    chips,
    lista,
    rodapeQuitandas());

  // destaca a categoria que está na tela
  requestAnimationFrame(() => {
    const observador = new IntersectionObserver((entradas) => {
      for (const e of entradas) {
        if (!e.isIntersecting) continue;
        for (const a of chips.children) {
          const ativo = a.dataset.cat === e.target.id;
          a.toggleAttribute('aria-current', ativo);
          if (ativo) chips.scrollTo({ left: a.offsetLeft - chips.clientWidth / 2 + a.offsetWidth / 2, behavior: 'smooth' });
        }
      }
    }, { rootMargin: '-25% 0px -65% 0px' });
    lista.querySelectorAll('.secao').forEach((s) => observador.observe(s));
  });
  return pagina;
}
