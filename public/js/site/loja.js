// Empório: produtos para levar, com foto grande.
import { h, icone, dinheiro } from '../shared/dom.js';
import { estado, foto, esgotado, menorPreco } from './estado.js';
import { abrirProduto, adicionarRapido } from './produto.js';
import { cabecalhoPagina, rodapeQuitandas, linkZap } from './comum.js';

function produtoLoja(p) {
  const fim = esgotado(p);
  return h('li', { class: `peca${fim ? ' peca--fim' : ''}`, 'data-produto': p.id },
    h('button', { class: 'peca__foto', type: 'button', 'aria-label': `Ver ${p.nome}`, onClick: () => abrirProduto(p) },
      h('img', { src: foto(p), alt: '', loading: 'lazy' }),
      fim && h('span', { class: 'selo selo--erro' }, 'Esgotado'),
      !fim && p.estoque !== null && p.estoque <= 6 && h('span', { class: 'selo' }, `Restam ${p.estoque}`)),
    h('div', { class: 'peca__texto' },
      h('h3', null, p.nome),
      p.descricao && h('p', null, p.descricao),
      h('div', { class: 'peca__pe' },
        h('div', null,
          h('span', { class: 'preco' }, dinheiro(menorPreco(p))),
          p.preco_exemplo ? h('small', null, 'preço ilustrativo') : null),
        h('button', { class: 'botao botao--p', type: 'button', disabled: fim, onClick: () => adicionarRapido(p) }, icone('mais'), 'Levar'))));
}

export function loja() {
  const c = estado.catalogo;
  const categorias = c.categorias.filter((cat) => cat.area === 'loja' && c.produtos.some((p) => p.categoria_id === cat.id));
  return h('div', { class: 'loja' },
    cabecalhoPagina('Empório', 'Da nossa fábrica para a sua casa'),
    h('nav', { class: 'chips', 'aria-label': 'Seções do empório' },
      categorias.map((cat) => h('a', { href: `/loja#${cat.id}` }, cat.nome))),
    categorias.map((cat) => h('section', { class: 'secao secao--loja', id: cat.id },
      h('div', { class: 'secao__topo' }, h('h2', null, cat.nome), h('p', null, cat.subtitulo)),
      h('ul', { class: 'pecas' }, c.produtos.filter((p) => p.categoria_id === cat.id).map(produtoLoja)))),
    h('section', { class: 'bloco pedir-outro' },
      h('h2', null, 'Procurando outra coisa?'),
      h('p', null, 'O empório tem produtos que mudam conforme a semana. Pergunte o que chegou.'),
      linkZap('Olá! O que tem de novo no empório?', 'Perguntar no WhatsApp')),
    rodapeQuitandas());
}
