// Gerador de QR code (ISO/IEC 18004): modo byte, correção de erro M, versões 1 a 10.
// Cabe até 213 bytes, de sobra para o link de uma mesa.

// [bytes de correção por bloco, [tamanhos dos blocos de dados]] por versão
const BLOCOS = [
  [10, [16]], [16, [28]], [26, [44]], [18, [32, 32]], [24, [43, 43]], [16, [27, 27, 27, 27]],
  [18, [31, 31, 31, 31]], [22, [38, 38, 39, 39]], [22, [36, 36, 36, 37, 37]], [26, [43, 43, 43, 43, 44]],
];
const ALINHAMENTO = [[], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];

export const MASCARAS = [
  (x, y) => (x + y) % 2 === 0,
  (x, y) => y % 2 === 0,
  (x) => x % 3 === 0,
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
  (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
  (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
  (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
];

// aritmética no corpo GF(256) com o polinômio 0x11D
function multiplicar(a, b) {
  let r = 0;
  for (let i = 7; i >= 0; i--) {
    r = (r << 1) ^ ((r >>> 7) * 0x11d);
    r ^= ((b >>> i) & 1) * a;
  }
  return r;
}

export function reedSolomon(dados, grau) {
  const gerador = new Array(grau).fill(0);
  gerador[grau - 1] = 1;
  let raiz = 1;
  for (let i = 0; i < grau; i++) {
    for (let j = 0; j < grau; j++) {
      gerador[j] = multiplicar(gerador[j], raiz);
      if (j + 1 < grau) gerador[j] ^= gerador[j + 1];
    }
    raiz = multiplicar(raiz, 2);
  }
  const resto = new Array(grau).fill(0);
  for (const byte of dados) {
    const fator = byte ^ resto.shift();
    resto.push(0);
    gerador.forEach((g, i) => { resto[i] ^= multiplicar(g, fator); });
  }
  return resto;
}

function codificar(texto) {
  const bytes = [...new TextEncoder().encode(texto)];
  const indice = BLOCOS.findIndex(([, blocos], i) => {
    const capacidade = blocos.reduce((s, n) => s + n, 0) * 8;
    return 4 + (i + 1 < 10 ? 8 : 16) + bytes.length * 8 <= capacidade;
  });
  if (indice < 0) throw new Error('Texto grande demais para o QR code.');
  const versao = indice + 1;
  const [correcao, blocos] = BLOCOS[indice];
  const totalDados = blocos.reduce((s, n) => s + n, 0);

  const bits = [];
  const por = (valor, n) => { for (let i = n - 1; i >= 0; i--) bits.push((valor >>> i) & 1); };
  por(0b0100, 4);
  por(bytes.length, versao < 10 ? 8 : 16);
  for (const b of bytes) por(b, 8);
  por(0, Math.min(4, totalDados * 8 - bits.length));
  por(0, (8 - (bits.length % 8)) % 8);
  const dados = [];
  for (let i = 0; i < bits.length; i += 8) dados.push(Number.parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let i = 0; dados.length < totalDados; i++) dados.push(i % 2 ? 0x11 : 0xec);

  let inicio = 0;
  const partes = blocos.map((n) => {
    const d = dados.slice(inicio, (inicio += n));
    return { d, c: reedSolomon(d, correcao) };
  });
  // intercala: um byte de cada bloco por vez, dados e depois correção
  const saida = [];
  for (let i = 0; i < Math.max(...blocos); i++) for (const p of partes) if (i < p.d.length) saida.push(p.d[i]);
  for (let i = 0; i < correcao; i++) for (const p of partes) saida.push(p.c[i]);
  return { versao, codigos: saida };
}

/** Posições fixas (localizadores, réguas, alinhamento, formato e versão). */
export function moldura(versao) {
  const n = 17 + 4 * versao;
  const escuro = Array.from({ length: n }, () => new Array(n).fill(false));
  const fixo = Array.from({ length: n }, () => new Array(n).fill(false));
  const marcar = (x, y, v) => { escuro[y][x] = v; fixo[y][x] = true; };

  for (let i = 0; i < n; i++) {
    marcar(6, i, i % 2 === 0);
    marcar(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const x = cx + dx;
        const y = cy + dy;
        const d = Math.max(Math.abs(dx), Math.abs(dy));
        if (x >= 0 && y >= 0 && x < n && y < n) marcar(x, y, d !== 2 && d !== 4);
      }
    }
  }
  const pos = ALINHAMENTO[versao - 1];
  pos.forEach((cx, i) => pos.forEach((cy, j) => {
    const ultimo = pos.length - 1;
    if ((i === 0 && j === 0) || (i === 0 && j === ultimo) || (i === ultimo && j === 0)) return;
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) marcar(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));
  // reserva o formato (os bits entram depois) e o módulo sempre escuro
  for (let i = 0; i < 9; i++) if (i !== 6) { marcar(8, i, false); marcar(i, 8, false); }
  for (let i = 0; i < 8; i++) { marcar(n - 1 - i, 8, false); marcar(8, n - 1 - i, false); }
  marcar(8, n - 8, true);

  if (versao >= 7) {
    let resto = versao;
    for (let i = 0; i < 12; i++) resto = (resto << 1) ^ ((resto >>> 11) * 0x1f25);
    const bits = (versao << 12) | resto;
    for (let i = 0; i < 18; i++) {
      const v = Boolean((bits >>> i) & 1);
      const a = n - 11 + (i % 3);
      const b = Math.floor(i / 3);
      marcar(a, b, v);
      marcar(b, a, v);
    }
  }
  return { n, escuro, fixo };
}

/** Percorre os módulos de dados na ordem do padrão (ziguezague de baixo para cima). */
export function percorrer(n, fixo, visitar) {
  for (let direita = n - 1; direita >= 1; direita -= 2) {
    if (direita === 6) direita = 5;
    for (let v = 0; v < n; v++) {
      for (let j = 0; j < 2; j++) {
        const x = direita - j;
        const y = ((direita + 1) & 2) === 0 ? n - 1 - v : v;
        if (!fixo[y][x]) visitar(x, y);
      }
    }
  }
}

export function bitsDeFormato(mascara) {
  // correção M = 00 nos dois bits de cima
  let resto = mascara;
  for (let i = 0; i < 10; i++) resto = (resto << 1) ^ ((resto >>> 9) * 0x537);
  return ((mascara << 10) | resto) ^ 0x5412;
}

function escreverFormato(escuro, n, mascara) {
  const bits = bitsDeFormato(mascara);
  const bit = (i) => Boolean((bits >>> i) & 1);
  for (let i = 0; i <= 5; i++) escuro[i][8] = bit(i);
  escuro[7][8] = bit(6);
  escuro[8][8] = bit(7);
  escuro[8][7] = bit(8);
  for (let i = 9; i < 15; i++) escuro[8][14 - i] = bit(i);
  for (let i = 0; i < 8; i++) escuro[8][n - 1 - i] = bit(i);
  for (let i = 8; i < 15; i++) escuro[n - 15 + i][8] = bit(i);
}

// quanto menor, mais fácil de a câmera ler
function penalidade(m) {
  const n = m.length;
  let total = 0;
  const linhas = [...m, ...m.map((_, x) => m.map((l) => l[x]))];
  for (const linha of linhas) {
    const s = linha.map((v) => (v ? '1' : '0')).join('');
    for (const corrida of s.match(/0{5,}|1{5,}/g) ?? []) total += corrida.length - 2;
    total += 40 * (s.match(/(?=10111010000|00001011101)/g)?.length ?? 0);
  }
  for (let y = 0; y < n - 1; y++) {
    for (let x = 0; x < n - 1; x++) {
      if (m[y][x] === m[y][x + 1] && m[y][x] === m[y + 1][x] && m[y][x] === m[y + 1][x + 1]) total += 3;
    }
  }
  const escuros = m.flat().filter(Boolean).length;
  return total + 10 * Math.floor(Math.abs((escuros * 20) / (n * n) - 10));
}

/** Matriz de módulos (true = escuro) para o texto. */
export function gerarQr(texto) {
  const { versao, codigos } = codificar(texto);
  const { n, escuro, fixo } = moldura(versao);
  let i = 0;
  percorrer(n, fixo, (x, y) => {
    escuro[y][x] = i < codigos.length * 8 && Boolean((codigos[i >>> 3] >>> (7 - (i & 7))) & 1);
    i++;
  });
  let melhor = null;
  for (let mascara = 0; mascara < 8; mascara++) {
    const m = escuro.map((linha, y) => linha.map((v, x) => (!fixo[y][x] && MASCARAS[mascara](x, y) ? !v : v)));
    escreverFormato(m, n, mascara);
    const nota = penalidade(m);
    if (!melhor || nota < melhor.nota) melhor = { m, nota };
  }
  return melhor.m;
}

/** Desenha como SVG, com a margem branca de 4 módulos que a leitura exige. */
export function svgQr(texto, rotulo = 'QR code') {
  const m = gerarQr(texto);
  const lado = m.length + 8;
  let caminho = '';
  m.forEach((linha, y) => linha.forEach((v, x) => { if (v) caminho += `M${x + 4} ${y + 4}h1v1h-1z`; }));
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${lado} ${lado}`);
  svg.setAttribute('shape-rendering', 'crispEdges');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', rotulo);
  const fundo = document.createElementNS(NS, 'rect');
  fundo.setAttribute('width', lado);
  fundo.setAttribute('height', lado);
  fundo.setAttribute('fill', '#fff');
  const pontos = document.createElementNS(NS, 'path');
  pontos.setAttribute('d', caminho);
  pontos.setAttribute('fill', '#000');
  svg.append(fundo, pontos);
  return svg;
}
