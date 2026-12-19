// Catálogo carregado, carrinho (guardado no aparelho) e navegação.
import { api } from '../shared/dom.js';

export const estado = { catalogo: null, mesa: null, codigoMesa: null };
export const ouvintes = new Set();

const ler = (chave, padrao) => {
  try { return JSON.parse(localStorage.getItem(chave)) ?? padrao; } catch { return padrao; }
};
const gravar = (chave, valor) => {
  try { localStorage.setItem(chave, JSON.stringify(valor)); } catch { /* modo privado */ }
};

export async function carregarCatalogo() {
  const c = await api('GET', '/api/catalogo');
  c.porId = new Map(c.produtos.map((p) => [p.id, p]));
  c.adicionaisPorId = new Map(c.adicionais.map((a) => [a.id, a]));
  c.categoriaPorId = new Map(c.categorias.map((x) => [x.id, x]));
  estado.catalogo = c;
  return c;
}

export const foto = (produto) => {
  const nome = produto.imagem ?? estado.catalogo.categoriaPorId.get(produto.categoria_id)?.imagem;
  return nome ? `/img/${nome}.jpg` : null;
};
export const esgotado = (p) => !p.disponivel_hoje || p.estoque === 0;
export const menorPreco = (p) => Math.min(...p.variantes.map((v) => v.preco));
export const temEscolha = (p) => p.variantes.length > 1 || p.escolhas.length > 0 || Boolean(p.aceita_adicionais);

// ---------- carrinho ----------
let itens = ler('flor.sacola', []);
export const sacola = () => itens;

function mudou() {
  gravar('flor.sacola', itens);
  ouvintes.forEach((fn) => fn());
}

const chaveDe = (i) => JSON.stringify([i.produtoId, i.varianteId, i.escolhas, [...i.adicionais].sort(), i.observacao]);

export function adicionar(item) {
  const novo = { escolhas: {}, adicionais: [], observacao: '', ...item };
  const igual = itens.find((i) => chaveDe(i) === chaveDe(novo));
  if (igual) igual.quantidade = Math.min(99, igual.quantidade + novo.quantidade);
  else itens.push(novo);
  mudou();
}

export function substituir(indice, item) {
  itens[indice] = item;
  mudou();
}

export function mudarQuantidade(indice, quantidade) {
  if (quantidade < 1) itens.splice(indice, 1);
  else itens[indice].quantidade = Math.min(99, quantidade);
  mudou();
}

export function limparSacola() {
  itens = [];
  mudou();
}

/** Preço e situação de um item do carrinho, segundo o catálogo atual. */
export function detalhar(item) {
  const produto = estado.catalogo.porId.get(item.produtoId);
  if (!produto) return { produto: null, problema: 'Saiu do cardápio', total: 0, resumo: '' };
  const variante = produto.variantes.find((v) => v.id === item.varianteId)
    ?? (produto.variantes.length === 1 ? produto.variantes[0] : null);
  const adicionais = item.adicionais.map((id) => estado.catalogo.adicionaisPorId.get(id));
  let problema = null;
  if (esgotado(produto)) problema = 'Acabou por hoje';
  else if (!variante || adicionais.includes(undefined) || produto.escolhas.some((g) => !g.opcoes.includes(item.escolhas[g.id]))) problema = 'Mudou no cardápio';
  else if (produto.estoque !== null && quantidadeNaSacola(produto.id) > produto.estoque) problema = `Só restam ${produto.estoque}`;
  const unitario = (variante?.preco ?? 0) + adicionais.reduce((s, a) => s + (a?.preco ?? 0), 0);
  const resumo = [
    variante?.nome,
    ...produto.escolhas.map((g) => item.escolhas[g.id]),
    ...adicionais.filter(Boolean).map((a) => `+ ${a.nome}`),
  ].filter(Boolean).join(' · ');
  return { produto, variante, problema, unitario, total: unitario * item.quantidade, resumo };
}

export const quantidadeNaSacola = (produtoId) =>
  itens.filter((i) => i.produtoId === produtoId).reduce((s, i) => s + i.quantidade, 0);
export const totalItens = () => itens.reduce((s, i) => s + i.quantidade, 0);
export const subtotal = () => itens.reduce((s, i) => s + detalhar(i).total, 0);

// ---------- dados do cliente e pedidos anteriores ----------
export const cliente = ler('flor.cliente', { nome: '', fone: '', rua: '', numero: '', bairro: '', complemento: '', referencia: '', lembrar: true });
export function guardarCliente() {
  if (cliente.lembrar) gravar('flor.cliente', cliente);
  else {
    try { localStorage.removeItem('flor.cliente'); } catch { /* nada */ }
  }
}

export const historico = () => ler('flor.pedidos', []);
export function registrarPedido(p) {
  gravar('flor.pedidos', [{ token: p.token, numero: p.numero, total: p.total, em: p.criado_em }, ...historico()].slice(0, 8));
}

// ---------- mesa (o QR code da mesa abre /cardapio?mesa=3&c=código) ----------
export function lerMesa() {
  const url = new URLSearchParams(location.search);
  const daUrl = Number(url.get('mesa'));
  if (Number.isInteger(daUrl) && daUrl > 0 && url.get('c')) {
    sessionStorage.setItem('flor.mesa', String(daUrl));
    sessionStorage.setItem('flor.mesaCodigo', url.get('c'));
  }
  const guardada = Number(sessionStorage.getItem('flor.mesa'));
  estado.codigoMesa = sessionStorage.getItem('flor.mesaCodigo');
  estado.mesa = estado.codigoMesa && guardada > 0 && guardada <= estado.catalogo.loja.mesas ? guardada : null;
}
export function sairDaMesa() {
  sessionStorage.removeItem('flor.mesa');
  sessionStorage.removeItem('flor.mesaCodigo');
  estado.mesa = null;
}
