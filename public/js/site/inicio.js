import { h, icone, onda, dinheiro } from '../shared/dom.js';
import { estado, foto, esgotado, menorPreco, historico } from './estado.js';
import { abrirProduto, adicionarRapido } from './produto.js';
import { seloSituacao, linkZap, tabelaHorarios, rodapeQuitandas } from './comum.js';

function cartaoDestaque(p) {
  const fim = esgotado(p);
  return h('li', { class: `destaque${fim ? ' destaque--fim' : ''}` },
    h('button', { class: 'destaque__abrir', type: 'button', onClick: () => abrirProduto(p) },
      h('span', { class: 'mancha' }, h('img', { src: foto(p), alt: '', loading: 'lazy' })),
      h('strong', null, p.nome),
      h('span', { class: 'preco' }, fim ? 'Acabou' : `${p.variantes.length > 1 ? 'a partir de ' : ''}${dinheiro(menorPreco(p))}`)),
    !fim && h('button', { class: 'botao-icone destaque__mais', type: 'button', 'aria-label': `Adicionar ${p.nome}`, onClick: () => adicionarRapido(p) }, icone('mais')));
}

export function inicio() {
  const c = estado.catalogo;
  const destaques = c.produtos.filter((p) => p.destaque && c.categoriaPorId.get(p.categoria_id).area === 'cardapio')
    .sort((a, b) => Number(esgotado(a)) - Number(esgotado(b)));
  const anterior = historico()[0];
  const categorias = c.categorias.filter((x) => x.area === 'cardapio' && c.produtos.some((p) => p.categoria_id === x.id));

  return h('div', { class: 'inicio' },
    h('section', { class: 'capa' },
      h('div', { class: 'capa__conteudo' },
        h('div', { class: 'capa__texto' },
          h('img', { class: 'capa__logo', src: '/img/logo.png', alt: 'Empório Flor Alimentos', width: 770, height: 490 }),
          h('h1', { class: 'capa__slogan manuscrito' }, 'As melhores ', h('em', null, 'quitandas artesanais'), ' em sua mesa!'),
          seloSituacao(),
          h('div', { class: 'capa__acoes' },
            h('a', { class: 'botao botao--amarelo', href: '/cardapio' }, 'Fazer pedido', icone('seta')),
            h('a', { class: 'botao botao--linha capa__linha', href: '/loja' }, icone('loja'), 'Empório'))),
        h('div', { class: 'capa__foto' },
          h('span', { class: 'mancha mancha--grande' }, h('img', { src: '/img/pao-de-queijo.jpg', alt: 'Cesta de pães de queijo da Flor', width: 640, height: 457 })))),
      onda()),

    estado.mesa && h('p', { class: 'faixa-mesa' }, icone('mesa'), `Você está na mesa ${estado.mesa}. O pedido vai direto para a equipe.`),
    anterior && h('p', { class: 'faixa-mesa' }, icone('relogio'),
      h('a', { href: `/pedido/${anterior.token}` }, `Acompanhar seu último pedido (nº ${anterior.numero})`)),

    h('section', { class: 'bloco' },
      h('div', { class: 'titulo' }, h('h2', null, 'Hoje na Flor'), h('p', null, 'Feito aqui, todos os dias')),
      h('ul', { class: 'destaques' }, destaques.map(cartaoDestaque))),

    h('section', { class: 'bloco' },
      h('div', { class: 'titulo' }, h('h2', null, 'O que vai ser?'), h('a', { href: '/cardapio' }, 'Cardápio completo')),
      h('ul', { class: 'atalhos' }, categorias.map((cat) => h('li', null,
        h('a', { href: `/cardapio#${cat.id}` },
          cat.imagem && h('img', { src: `/img/${cat.imagem}.jpg`, alt: '', loading: 'lazy' }),
          h('span', null, cat.nome)))))),

    h('section', { class: 'emporio' },
      h('div', { class: 'emporio__dentro' },
        h('div', null,
          h('h2', { class: 'manuscrito' }, 'Leve a Flor para casa'),
          h('p', null, 'Pão de queijo congelado, queijos, café e cestas montadas do seu jeito. O sabor da nossa fábrica direto no seu forno.'),
          h('a', { class: 'botao botao--amarelo', href: '/loja' }, 'Ver o empório', icone('seta'))),
        h('div', { class: 'emporio__fotos' },
          h('span', { class: 'mancha' }, h('img', { src: '/img/congelado.jpg', alt: 'Pacote de pão de queijo congelado Flor', loading: 'lazy' })),
          h('span', { class: 'mancha' }, h('img', { src: '/img/pdq-aberto.jpg', alt: 'Pão de queijo aberto ao meio', loading: 'lazy' }))))),

    h('section', { class: 'bloco encomendas' },
      h('span', { class: 'mancha' }, h('img', { src: '/img/bolo-fatia.jpg', alt: 'Fatias de bolo com cobertura de chocolate', loading: 'lazy' })),
      h('div', null,
        h('h2', null, 'Aceitamos encomendas'),
        h('p', null, 'Festa, reunião, café da firma ou presente: conte o que precisa e a gente prepara.'),
        linkZap('Olá! Quero fazer uma encomenda.', 'Encomendar no WhatsApp'))),

    h('section', { class: 'bloco visite' },
      h('div', null,
        h('h2', null, 'Venha tomar um café'),
        h('p', null, icone('local'), c.loja.endereco),
        h('p', null, 'Desde 2017 entregando o melhor pão de queijo de Campos Altos para toda a região.')),
      tabelaHorarios()),

    rodapeQuitandas());
}
