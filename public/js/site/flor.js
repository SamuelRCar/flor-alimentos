// Sobre a Flor: história, horários, contato e privacidade.
import { h, icone, dinheiro } from '../shared/dom.js';
import { estado } from './estado.js';
import { cabecalhoPagina, tabelaHorarios, linkZap, rodapeQuitandas } from './comum.js';

export function flor() {
  const { loja, situacao } = estado.catalogo;
  const DIAS = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const entrega = situacao.entregaDias.map((d) => DIAS[d]);
  // dias seguidos viram "de segunda a sexta"
  const emTexto = (dias) => (dias.length > 2 && dias.every((d, i) => i === 0 || d === dias[i - 1] + 1)
    ? `de ${DIAS[dias[0]]} a ${DIAS[dias.at(-1)]}`
    : entrega.join(', '));
  return h('div', { class: 'sobre' },
    cabecalhoPagina('A Flor', 'Empório, fábrica e cafeteria'),
    h('section', { class: 'bloco sobre__historia' },
      h('div', null,
        h('h2', null, 'Gostinho de casa de vó'),
        h('p', null, 'A Flor nasceu em Campos Altos, em 2017, fazendo pão de queijo congelado. Hoje é fábrica, empório e cafeteria: quitandas assadas todos os dias, café passado na hora e produtos artesanais da região.'),
        h('p', null, 'Amor, carinho, memórias, aconchego e tempo de qualidade: é isso que vai em cada fornada.')),
      h('span', { class: 'mancha mancha--grande' }, h('img', { src: '/img/quitandas.jpg', alt: 'Quitandas recém-assadas na bandeja', loading: 'lazy' }))),
    h('section', { class: 'bloco visite' },
      h('div', { class: 'pilha' },
        h('h2', null, 'Onde e como falar'),
        h('p', null, icone('local'), loja.endereco),
        h('p', null, icone('moto'), entrega.length ? `Entrega por ${dinheiro(loja.taxaEntrega)}, ${emTexto(situacao.entregaDias)}` : 'Sem entrega no momento'),
        h('p', null, icone('instagram'), h('a', { href: `https://instagram.com/${loja.instagram}`, target: '_blank', rel: 'noopener' }, `@${loja.instagram}`)),
        linkZap('Olá! Vim pelo site.', 'Chamar no WhatsApp')),
      tabelaHorarios()),
    h('section', { class: 'bloco', id: 'privacidade' },
      h('h2', null, 'Privacidade'),
      h('p', null, 'Ao fazer um pedido, guardamos o nome, o WhatsApp, o endereço (se for entrega) e os itens, só para preparar, entregar e controlar as vendas da Flor. Não vendemos nem repassamos esses dados.'),
      h('p', null, 'Se você marcar "lembrar meus dados", eles ficam salvos apenas no seu aparelho. Para ver, corrigir ou apagar o que temos sobre você, chame a gente no WhatsApp (LGPD, Lei 13.709/2018).')),
    rodapeQuitandas());
}
