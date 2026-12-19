import { h, icone, onda } from '../shared/dom.js';
import { estado } from './estado.js';

const DIAS = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

export function seloSituacao() {
  const { situacao } = estado.catalogo;
  if (situacao.aberto) {
    return h('p', { class: 'selo selo--ok' }, h('span', { class: 'ponto' }), `Aberto agora, até ${situacao.hoje[1]}`);
  }
  const p = situacao.proximo;
  const quando = !p ? '' : p.salto === 0 ? `abre hoje às ${p.abre}` : p.salto === 1 ? `abre amanhã às ${p.abre}` : `abre ${DIAS[p.dia].toLowerCase()} às ${p.abre}`;
  return h('p', { class: 'selo' }, h('span', { class: 'ponto' }), `Fechado, ${quando}`);
}

export function tabelaHorarios() {
  const { situacao } = estado.catalogo;
  const hoje = new Date(Date.now() - 3 * 3600000).getUTCDay();
  // agrupa dias seguidos com o mesmo horário
  const grupos = [];
  for (const d of [1, 2, 3, 4, 5, 6, 0]) {
    const faixa = situacao.tabela[d];
    const texto = faixa ? `${faixa[0]} às ${faixa[1]}` : 'Fechado';
    const ultimo = grupos.at(-1);
    if (ultimo?.texto === texto) ultimo.dias.push(d);
    else grupos.push({ texto, dias: [d] });
  }
  const nome = (dias) => dias.length === 1 ? DIAS[dias[0]] : `${DIAS[dias[0]]} a ${DIAS[dias.at(-1)].toLowerCase()}`;
  return h('div', { class: 'horarios' },
    h('h3', null, icone('relogio'), 'Horários'),
    situacao.especial && h('p', { class: 'selo' }, situacao.especial),
    h('dl', null, grupos.map((g) => h('div', { class: g.dias.includes(hoje) ? 'horarios__hoje' : '' },
      h('dt', null, nome(g.dias)), h('dd', null, g.texto)))));
}

export function linkZap(mensagem, rotulo, classe = 'botao botao--zap') {
  return h('a', {
    class: classe, target: '_blank', rel: 'noopener',
    href: `https://wa.me/${estado.catalogo.loja.whatsapp}?text=${encodeURIComponent(mensagem)}`,
  }, icone('zap'), rotulo);
}

export function cabecalhoPagina(titulo, subtitulo) {
  return h('header', { class: 'topo-pagina' },
    h('div', { class: 'topo-pagina__texto' }, h('h1', { class: 'manuscrito' }, titulo), subtitulo && h('p', null, subtitulo)),
    onda());
}

export function rodapeQuitandas() {
  const { loja } = estado.catalogo;
  return h('footer', { class: 'rodape' },
    onda('var(--marrom-escuro)'),
    h('div', { class: 'rodape__corpo' },
      h('p', { class: 'rodape__frase' }, 'Nossas quitandas são feitas diariamente.', h('br'), 'Consulte disponibilidade de sabores do dia!'),
      h('div', { class: 'rodape__links' },
        linkZap('Olá! Vim pelo site.', 'WhatsApp', 'rodape__link'),
        h('a', { class: 'rodape__link', href: `https://instagram.com/${loja.instagram}`, target: '_blank', rel: 'noopener' }, icone('instagram'), `@${loja.instagram}`),
        h('a', { class: 'rodape__link', href: '/flor#privacidade' }, 'Privacidade')),
      h('p', { class: 'rodape__nexo' }, 'Protótipo desenvolvido pela Nexo')));
}
