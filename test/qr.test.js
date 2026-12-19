// Confere o gerador de QR com um leitor escrito à parte e com valores de referência do padrão.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gerarQr, reedSolomon, bitsDeFormato, moldura, percorrer, MASCARAS } from '../public/js/shared/qr.js';

const EXP = [];
const LOG = [];
for (let i = 0, v = 1; i < 255; i++) {
  EXP[i] = v;
  LOG[v] = i;
  v <<= 1;
  if (v & 256) v ^= 0x11d;
}
/** Síndromes zeradas = bloco de Reed-Solomon íntegro. */
const integro = (bloco, grau) => Array.from({ length: grau }, (_, i) =>
  bloco.reduce((s, c) => (s ? EXP[(LOG[s] + i) % 255] : 0) ^ c, 0)).every((s) => s === 0);

const BLOCOS = [
  [10, [16]], [16, [28]], [26, [44]], [18, [32, 32]], [24, [43, 43]], [16, [27, 27, 27, 27]],
  [18, [31, 31, 31, 31]], [22, [38, 38, 39, 39]], [22, [36, 36, 36, 37, 37]], [26, [43, 43, 43, 43, 44]],
];
const TOTAL = [26, 44, 70, 100, 134, 172, 196, 242, 292, 346];

function ler(m) {
  const n = m.length;
  const versao = (n - 17) / 4;
  // formato: primeira cópia, ao redor do localizador de cima à esquerda
  const posicoes = [[8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8], [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8]];
  const formato = posicoes.reduce((s, [x, y], i) => s | ((m[y][x] ? 1 : 0) << i), 0);
  const copia = [...Array(15).keys()].reduce((s, i) => {
    const [x, y] = i < 8 ? [n - 1 - i, 8] : [8, n - 15 + i];
    return s | ((m[y][x] ? 1 : 0) << i);
  }, 0);
  assert.equal(formato, copia, 'as duas cópias do formato diferem');
  const dadosFormato = (formato ^ 0x5412) >>> 10;
  assert.equal(dadosFormato >>> 3, 0, 'nível de correção deveria ser M');
  const mascara = MASCARAS[dadosFormato & 7];

  const { fixo } = moldura(versao);
  const bits = [];
  percorrer(n, fixo, (x, y) => bits.push(m[y][x] !== mascara(x, y) ? 1 : 0));
  const codigos = Array.from({ length: TOTAL[versao - 1] }, (_, i) => Number.parseInt(bits.slice(i * 8, i * 8 + 8).join(''), 2));

  const [correcao, tamanhos] = BLOCOS[versao - 1];
  const blocos = tamanhos.map(() => []);
  let k = 0;
  for (let i = 0; i < Math.max(...tamanhos); i++) tamanhos.forEach((t, b) => { if (i < t) blocos[b].push(codigos[k++]); });
  for (let i = 0; i < correcao; i++) blocos.forEach((bloco) => bloco.push(codigos[k++]));
  for (const b of blocos) assert.ok(integro(b, correcao), 'bloco com erro');

  const fluxo = blocos.flatMap((b, i) => b.slice(0, tamanhos[i])).map((v) => v.toString(2).padStart(8, '0')).join('');
  assert.equal(fluxo.slice(0, 4), '0100', 'modo byte');
  const cont = versao < 10 ? 8 : 16;
  const tamanho = Number.parseInt(fluxo.slice(4, 4 + cont), 2);
  const bytes = Array.from({ length: tamanho }, (_, i) => Number.parseInt(fluxo.slice(4 + cont + i * 8, 12 + cont + i * 8), 2));
  return new TextDecoder().decode(new Uint8Array(bytes));
}

test('Reed-Solomon bate com o exemplo publicado (HELLO WORLD, 1-M)', () => {
  const dados = [32, 91, 11, 120, 209, 114, 220, 77, 67, 64, 236, 17, 236, 17, 236, 17];
  assert.deepEqual(reedSolomon(dados, 10), [196, 35, 39, 119, 235, 215, 231, 226, 93, 23]);
});

test('bits de formato batem com a tabela do padrão (nível M)', () => {
  const tabela = ['101010000010010', '101000100100101', '101111001111100', '101101101001011', '100010111111001', '100000011001110', '100111110010111', '100101010100000'];
  assert.deepEqual(tabela.map((_, i) => bitsDeFormato(i).toString(2).padStart(15, '0')), tabela);
});

test('o que o QR guarda é o que foi pedido, em todas as versões', () => {
  const textos = ['A', 'http://192.168.0.10:3000/cardapio?mesa=12&c=a1b2c3d4', 'https://flor.com.br/cardapio?mesa=3&c=00ff00ff', 'Pão de queijo à mineira'];
  for (let n = 10; n <= 210; n += 10) textos.push('x'.repeat(n));
  const versoes = new Set();
  for (const texto of textos) {
    const m = gerarQr(texto);
    versoes.add((m.length - 17) / 4);
    assert.equal(ler(m), texto);
  }
  assert.equal(versoes.size, 10, `versões testadas: ${[...versoes]}`);
});

test('texto grande demais é recusado', () => {
  assert.throws(() => gerarQr('x'.repeat(300)));
});
