import { DatabaseSync } from 'node:sqlite';
import { CATEGORIAS, PRODUTOS, ADICIONAIS, AJUSTES } from './catalogo.js';

const ESQUEMA = `
CREATE TABLE IF NOT EXISTS ajustes (chave TEXT PRIMARY KEY, valor TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS categorias (
  id TEXT PRIMARY KEY, nome TEXT NOT NULL, subtitulo TEXT, area TEXT NOT NULL,
  estacao TEXT NOT NULL, imagem TEXT, ordem INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS produtos (
  id TEXT PRIMARY KEY, categoria_id TEXT NOT NULL REFERENCES categorias(id),
  nome TEXT NOT NULL, descricao TEXT NOT NULL DEFAULT '', variantes TEXT NOT NULL,
  escolhas TEXT NOT NULL DEFAULT '[]', aceita_adicionais INTEGER NOT NULL DEFAULT 0,
  imagem TEXT, destaque INTEGER NOT NULL DEFAULT 0, ativo INTEGER NOT NULL DEFAULT 1,
  disponivel_hoje INTEGER NOT NULL DEFAULT 1, estoque INTEGER,
  preco_exemplo INTEGER NOT NULL DEFAULT 0, ordem INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS adicionais (
  id TEXT PRIMARY KEY, nome TEXT NOT NULL, preco INTEGER NOT NULL,
  ativo INTEGER NOT NULL DEFAULT 1, ordem INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS pedidos (
  id INTEGER PRIMARY KEY, token TEXT NOT NULL UNIQUE, numero INTEGER NOT NULL, dia TEXT NOT NULL,
  criado_em INTEGER NOT NULL, atualizado_em INTEGER NOT NULL,
  preparo_em INTEGER, pronto_em INTEGER, concluido_em INTEGER,
  canal TEXT NOT NULL, origem TEXT NOT NULL, mesa INTEGER,
  cliente_nome TEXT NOT NULL DEFAULT '', cliente_fone TEXT NOT NULL DEFAULT '',
  endereco TEXT, observacao TEXT NOT NULL DEFAULT '', agendado_para TEXT,
  pagamento TEXT, troco_para INTEGER, pago_em INTEGER, status TEXT NOT NULL,
  subtotal INTEGER NOT NULL, taxa INTEGER NOT NULL DEFAULT 0,
  desconto INTEGER NOT NULL DEFAULT 0, total INTEGER NOT NULL, demo INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS itens (
  id INTEGER PRIMARY KEY, pedido_id INTEGER NOT NULL REFERENCES pedidos(id) ON DELETE CASCADE,
  produto_id TEXT NOT NULL, categoria_id TEXT NOT NULL, area TEXT NOT NULL, estacao TEXT NOT NULL,
  nome TEXT NOT NULL, variante TEXT NOT NULL DEFAULT '', escolhas TEXT NOT NULL DEFAULT '[]',
  adicionais TEXT NOT NULL DEFAULT '[]', observacao TEXT NOT NULL DEFAULT '',
  quantidade INTEGER NOT NULL, preco_unit INTEGER NOT NULL, total INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS pedidos_criado ON pedidos(criado_em);
CREATE INDEX IF NOT EXISTS pedidos_status ON pedidos(status);
CREATE INDEX IF NOT EXISTS itens_pedido ON itens(pedido_id);
`;

export function abrirBanco(caminho) {
  const db = new DatabaseSync(caminho);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(ESQUEMA);
  if (!db.prepare('SELECT 1 AS x FROM categorias LIMIT 1').get()) semear(db);
  return db;
}

export function transacao(db, fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const resultado = fn();
    db.exec('COMMIT');
    return resultado;
  } catch (erro) {
    db.exec('ROLLBACK');
    throw erro;
  }
}

function semear(db) {
  transacao(db, () => {
    const cat = db.prepare('INSERT INTO categorias VALUES (?,?,?,?,?,?,?)');
    for (const c of CATEGORIAS) cat.run(c.id, c.nome, c.subtitulo, c.area, c.estacao, c.imagem, c.ordem);

    const prod = db.prepare(`INSERT INTO produtos
      (id, categoria_id, nome, descricao, variantes, escolhas, aceita_adicionais, imagem, destaque, estoque, preco_exemplo, ordem)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`);
    for (const p of PRODUTOS) {
      prod.run(p.id, p.categoria_id, p.nome, p.descricao, JSON.stringify(p.variantes), JSON.stringify(p.escolhas),
        p.aceita_adicionais, p.imagem, p.destaque, p.estoque, p.preco_exemplo, p.ordem);
    }

    const adc = db.prepare('INSERT INTO adicionais VALUES (?,?,?,?,?)');
    for (const a of ADICIONAIS) adc.run(a.id, a.nome, a.preco, a.ativo, a.ordem);

    gravarAjustes(db, AJUSTES);
  });
}

export function lerAjustes(db) {
  const linhas = db.prepare('SELECT chave, valor FROM ajustes').all();
  return Object.fromEntries(linhas.map((l) => [l.chave, JSON.parse(l.valor)]));
}

export function gravarAjustes(db, parcial) {
  const up = db.prepare('INSERT INTO ajustes (chave, valor) VALUES (?, ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor');
  for (const [chave, valor] of Object.entries(parcial)) up.run(chave, JSON.stringify(valor));
}
