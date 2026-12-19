// Peças pequenas de HTTP, para não depender de framework.
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { Erro } from './pedidos.js';

const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');

export function cabecalhosSeguros(res) {
  res.setHeader('Content-Security-Policy', CSP);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
}

export function json(res, codigo, dados, cabecalhos = {}) {
  res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...cabecalhos });
  res.end(JSON.stringify(dados));
}

export async function lerJson(req, limite = 64 * 1024) {
  if (!String(req.headers['content-type'] ?? '').startsWith('application/json')) {
    throw new Erro('Envie os dados em JSON.', 415);
  }
  const partes = [];
  let tamanho = 0;
  for await (const parte of req) {
    tamanho += parte.length;
    if (tamanho > limite) throw new Erro('Dados grandes demais.', 413);
    partes.push(parte);
  }
  try {
    const dados = JSON.parse(Buffer.concat(partes).toString('utf8'));
    if (dados === null || typeof dados !== 'object' || Array.isArray(dados)) throw new Error();
    return dados;
  } catch {
    throw new Erro('JSON inválido.');
  }
}

export function lerCookie(req, nome) {
  for (const par of String(req.headers.cookie ?? '').split(';')) {
    const [chave, ...valor] = par.trim().split('=');
    if (chave === nome) return valor.join('=');
  }
  return null;
}

/** Limite de tentativas por IP, em memória. */
export function limitador(maximo, janelaMs) {
  const mapa = new Map();
  return (chave, agora = Date.now()) => {
    if (mapa.size > 5000) mapa.clear();
    const lista = (mapa.get(chave) ?? []).filter((t) => agora - t < janelaMs);
    if (lista.length >= maximo) {
      mapa.set(chave, lista);
      return false;
    }
    lista.push(agora);
    mapa.set(chave, lista);
    return true;
  };
}

const TIPOS = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};

export async function arquivo(res, raiz, caminho) {
  const alvo = resolve(raiz, `.${caminho}`);
  if (!alvo.startsWith(resolve(raiz) + sep)) return false;
  const tipo = TIPOS[extname(alvo).toLowerCase()];
  if (!tipo) return false;
  const info = await stat(alvo).catch(() => null);
  if (!info?.isFile()) return false;
  // o navegador sempre pergunta se mudou; se não mudou, a resposta é um 304 vazio
  const etag = `W/"${info.size}-${Math.round(info.mtimeMs)}"`;
  const cache = { ETag: etag, 'Cache-Control': 'no-cache' };
  if (res.req?.headers['if-none-match'] === etag) {
    res.writeHead(304, cache);
    res.end();
    return true;
  }
  res.writeHead(200, { 'Content-Type': tipo, 'Content-Length': info.size, ...cache });
  createReadStream(alvo).pipe(res);
  return true;
}
