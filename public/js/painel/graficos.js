// Gráficos em SVG, uma série por vez (um tom só), com dica e tabela.
import { h, trocar } from '../shared/dom.js';

const NS = 'http://www.w3.org/2000/svg';
const s = (tag, attrs = {}, texto) => {
  const el = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (texto !== undefined) el.textContent = texto;
  return el;
};

function topoRedondo(x, y, l, a, r) {
  const raio = Math.min(r, l / 2, a);
  return `M${x} ${y + a}V${y + raio}Q${x} ${y} ${x + raio} ${y}H${x + l - raio}Q${x + l} ${y} ${x + l} ${y + raio}V${y + a}z`;
}

function teto(maximo) {
  if (maximo <= 0) return 4;
  const base = 10 ** Math.floor(Math.log10(maximo));
  return [1, 2, 4, 5, 8, 10].map((m) => m * base).find((v) => v >= maximo);
}

/**
 * Colunas. dados = [{ rotulo, valor, dica }]. `eixo` formata os números do eixo.
 */
export function colunas({ titulo, dados, eixo, valor, altura = 220, cabecalhos = ['Período', 'Valor'] }) {
  const area = h('div', { class: 'grafico__area' });
  const dica = h('div', { class: 'grafico__dica', hidden: true });
  const tabela = h('div', { class: 'grafico__tabela', hidden: true },
    h('table', null,
      h('thead', null, h('tr', null, cabecalhos.map((c) => h('th', { scope: 'col' }, c)))),
      h('tbody', null, dados.map((d) => h('tr', null, h('th', { scope: 'row' }, d.rotulo), h('td', null, valor(d.valor)))))));
  const alternar = h('button', {
    class: 'ligacao', type: 'button', 'aria-pressed': 'false',
    onClick: () => {
      tabela.hidden = !tabela.hidden;
      area.hidden = !tabela.hidden;
      alternar.textContent = tabela.hidden ? 'Ver tabela' : 'Ver gráfico';
      alternar.setAttribute('aria-pressed', String(!tabela.hidden));
    },
  }, 'Ver tabela');

  function desenhar(largura) {
    const margem = { e: 58, d: 4, t: 14, b: 26 };
    const l = largura - margem.e - margem.d;
    const a = altura - margem.t - margem.b;
    const max = teto(Math.max(...dados.map((d) => d.valor)));
    const svg = s('svg', { width: largura, height: altura, viewBox: `0 0 ${largura} ${altura}`, role: 'img', 'aria-label': titulo });
    for (let i = 0; i <= 4; i++) {
      const y = margem.t + a - (a * i) / 4;
      svg.append(s('line', { x1: margem.e, x2: largura - margem.d, y1: y, y2: y, class: i ? 'grade' : 'base' }));
      svg.append(s('text', { x: margem.e - 8, y: y + 4, 'text-anchor': 'end' }, eixo((max * i) / 4)));
    }
    const passo = l / dados.length;
    const largo = Math.max(2, Math.min(34, passo - Math.max(2, passo * 0.25)));
    const cada = Math.ceil(dados.length / Math.max(1, Math.floor(l / 46)));
    const maior = Math.max(...dados.map((d) => d.valor));
    dados.forEach((d, i) => {
      const x = margem.e + passo * i + (passo - largo) / 2;
      const alto = (d.valor / max) * a;
      const barra = s('path', { d: topoRedondo(x, margem.t + a - alto, largo, alto, 4), class: 'barra' });
      const alvo = s('rect', { x: margem.e + passo * i, y: margem.t, width: passo, height: a, class: 'alvo', tabindex: 0, 'aria-label': `${d.rotulo}: ${valor(d.valor)}` });
      const mostrar = () => {
        barra.classList.add('barra--foco');
        dica.hidden = false;
        trocar(dica, h('strong', null, valor(d.valor)), h('span', null, d.dica ?? d.rotulo));
        const centro = x + largo / 2;
        dica.style.left = `${Math.max(60, Math.min(largura - 60, centro))}px`;
        dica.style.top = `${margem.t + a - alto}px`;
      };
      const esconder = () => { barra.classList.remove('barra--foco'); dica.hidden = true; };
      alvo.addEventListener('pointerenter', mostrar);
      alvo.addEventListener('focus', mostrar);
      alvo.addEventListener('pointerleave', esconder);
      alvo.addEventListener('blur', esconder);
      svg.append(barra, alvo);
      // rótulo direto só no maior valor
      if (d.valor === maior && maior > 0 && dados.findIndex((x2) => x2.valor === maior) === i) {
        svg.append(s('text', { x: Math.max(margem.e + 20, Math.min(largura - 26, x + largo / 2)), y: margem.t + a - alto - 4, 'text-anchor': 'middle', class: 'valor' }, eixo(d.valor)));
      }
      if ((dados.length - 1 - i) % cada === 0) {
        svg.append(s('text', { x: margem.e + passo * i + passo / 2, y: altura - 8, 'text-anchor': 'middle' }, d.curto ?? d.rotulo));
      }
    });
    trocar(area, svg, dica);
  }

  new ResizeObserver(([e]) => {
    const largura = Math.round(e.contentRect.width);
    if (largura > 80) desenhar(largura);
  }).observe(area);

  return h('section', { class: 'cartao grafico' },
    h('header', { class: 'cartao__topo' }, h('h2', null, titulo), alternar),
    area, tabela);
}

/** Barras deitadas com nome e valor escritos. linhas = [{ nome, valor, detalhe }] */
export function ranking({ titulo, linhas, valor, vazio = 'Sem vendas no período.' }) {
  const max = Math.max(1, ...linhas.map((l) => l.valor));
  return h('section', { class: 'cartao' },
    h('header', { class: 'cartao__topo' }, h('h2', null, titulo)),
    linhas.length ? h('ol', { class: 'ranking' }, linhas.map((l) => {
      const barra = h('span', { class: 'ranking__barra' });
      barra.style.width = `${Math.max(1.5, (l.valor / max) * 100)}%`;
      return h('li', null,
        h('span', { class: 'ranking__nome' }, l.nome, l.detalhe && h('small', null, l.detalhe)),
        h('span', { class: 'ranking__valor' }, valor(l.valor)),
        h('span', { class: 'ranking__trilho' }, barra));
    })) : h('p', { class: 'ajuda' }, vazio));
}
