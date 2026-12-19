import { mkdirSync, rmSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { networkInterfaces, hostname } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { abrirBanco, lerAjustes } from './db.js';
import { gerarDemo } from './demo.js';
import { criarApp } from './app.js';

const args = new Set(process.argv.slice(2));
const rede = args.has('--rede'); // libera para celulares no mesmo Wi-Fi
const porta = Number(process.env.PORT ?? 3000);
const host = process.env.HOST ?? (rede ? '0.0.0.0' : '127.0.0.1');
const pasta = process.env.DADOS ?? fileURLToPath(new URL('../data', import.meta.url));

if (args.has('--zerar')) {
  rmSync(pasta, { recursive: true, force: true });
  console.log('Dados apagados. Rode "npm start" para recomeçar.');
  process.exit(0);
}

mkdirSync(pasta, { recursive: true });
const db = abrirBanco(join(pasta, 'flor.db'));
if (!db.prepare('SELECT 1 AS x FROM pedidos LIMIT 1').get() && !args.has('--sem-demo')) gerarDemo(db);

// Senha padrão só vale quando o servidor aceita apenas este computador.
const soLocal = host === '127.0.0.1' || host === 'localhost' || host === '::1';
const senha = process.env.ADMIN_SENHA || (soLocal ? 'flor1234' : randomBytes(5).toString('hex'));

// Nomes pelos quais o servidor atende. Na hospedagem, informe o domínio em HOSTS.
const extras = (process.env.HOSTS ?? '').toLowerCase().split(',').map((h) => h.trim()).filter(Boolean);
const daMaquina = Object.values(networkInterfaces()).flat()
  .filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
const locais = ['localhost', '127.0.0.1', '[::1]'];
const hosts = soLocal || rede
  ? [...locais, ...(rede ? [...daMaquina, hostname().toLowerCase()] : []), ...extras]
  : extras.length ? [...locais, ...extras] : null;

criarApp({ db, senha, hosts }).listen(porta, host, () => {
  console.log(`\nFlor Alimentos no ar`);
  console.log(`  Site:    http://localhost:${porta}`);
  console.log(`  Painel:  http://localhost:${porta}/painel`);
  if (!process.env.ADMIN_SENHA) console.log(`  Senha do painel: ${senha}`);
  if (rede) for (const ip of daMaquina) console.log(`  No celular (mesmo Wi-Fi): http://${ip}:${porta}`);
  if (lerAjustes(db).modoDemonstracao) console.log('  Modo demonstração ligado: aceita pedidos a qualquer hora (Ajustes).');
  console.log('');
});
