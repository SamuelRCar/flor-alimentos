import { createServer } from 'node:http';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { lerAjustes, gravarAjustes, transacao } from './db.js';
import { situacao, diaLocal } from './horarios.js';
import * as pedidos from './pedidos.js';
import { estatisticas, exportarCsv } from './estatisticas.js';
import { gerarDemo, limparDemo } from './demo.js';
import { json, lerJson, lerCookie, limitador, arquivo, cabecalhosSeguros } from './http.js';

const { Erro, texto, inteiro } = pedidos;
const PUBLICO = fileURLToPath(new URL('../public', import.meta.url));
const SESSAO_MS = 12 * 60 * 60 * 1000;

/** Uma vez por dia, tudo do cardápio volta a ficar disponível. */
function virarDia(db) {
  const hoje = diaLocal(Date.now());
  if (lerAjustes(db).diaAtual === hoje) return;
  transacao(db, () => {
    // o empório tem estoque próprio e não muda sozinho
    db.prepare(`UPDATE produtos SET disponivel_hoje = 1, estoque = NULL
      WHERE categoria_id IN (SELECT id FROM categorias WHERE area = 'cardapio')`).run();
    gravarAjustes(db, { diaAtual: hoje });
  });
}

function lerProdutos(db, { todos = false } = {}) {
  const linhas = db.prepare(`SELECT p.* FROM produtos p JOIN categorias c ON c.id = p.categoria_id
    ${todos ? '' : 'WHERE p.ativo = 1'} ORDER BY c.ordem, p.ordem`).all();
  return linhas.map((p) => ({
    ...p,
    variantes: JSON.parse(p.variantes),
    escolhas: JSON.parse(p.escolhas),
  }));
}

/** Tempo médio de preparo hoje, para avisar o cliente. Só com pelo menos 3 pedidos. */
function esperaHoje(db) {
  const r = db.prepare(`SELECT COUNT(*) AS n, AVG(pronto_em - criado_em) AS ms FROM (
    SELECT pronto_em, criado_em FROM pedidos
    WHERE dia = ? AND pronto_em > criado_em AND agendado_para IS NULL ORDER BY pronto_em DESC LIMIT 15)`)
    .get(diaLocal(Date.now()));
  return r.n >= 3 ? Math.min(90, Math.max(5, Math.round(r.ms / 60000))) : null;
}

function catalogo(db) {
  const a = lerAjustes(db);
  const s = situacao(a);
  return {
    loja: {
      nome: a.nome, whatsapp: a.whatsapp, instagram: a.instagram, endereco: a.endereco,
      chavePix: a.chavePix, taxaEntrega: a.taxaEntrega, mesas: a.mesas, demonstracao: a.modoDemonstracao,
      pausado: Boolean(a.pausado), esperaMin: esperaHoje(db),
    },
    situacao: s,
    categorias: db.prepare('SELECT * FROM categorias ORDER BY ordem').all(),
    produtos: lerProdutos(db),
    adicionais: db.prepare('SELECT id, nome, preco FROM adicionais WHERE ativo = 1 ORDER BY ordem').all(),
  };
}

/** Só o que o cliente precisa ver do próprio pedido. */
function visaoCliente(p) {
  return {
    numero: p.numero, token: p.token, status: p.status, canal: p.canal, mesa: p.mesa,
    criado_em: p.criado_em, pronto_em: p.pronto_em, agendado_para: p.agendado_para,
    nome: p.cliente_nome, endereco: p.endereco, pagamento: p.pagamento, pago: Boolean(p.pago_em),
    troco_para: p.troco_para, observacao: p.observacao,
    subtotal: p.subtotal, taxa: p.taxa, desconto: p.desconto, total: p.total,
    itens: p.itens.map((i) => ({
      nome: i.nome, variante: i.variante, escolhas: i.escolhas, adicionais: i.adicionais,
      observacao: i.observacao, quantidade: i.quantidade, total: i.total,
    })),
  };
}

const CAMPOS_PRODUTO = {
  nome: (v) => texto(v, 80, 'o nome', true),
  descricao: (v) => texto(v, 200, 'a descrição'),
  categoria_id: (v) => texto(v, 40, 'a categoria', true),
  ativo: (v) => (v ? 1 : 0),
  disponivel_hoje: (v) => (v ? 1 : 0),
  destaque: (v) => (v ? 1 : 0),
  preco_exemplo: (v) => (v ? 1 : 0),
  aceita_adicionais: (v) => (v ? 1 : 0),
  estoque: (v) => (v === null || v === '' ? null : inteiro(v, 0, 9999, 'estoque')),
  variantes: (v) => {
    if (!Array.isArray(v) || !v.length || v.length > 8) throw new Erro('Informe de 1 a 8 preços.');
    const vistos = new Set();
    return JSON.stringify(v.map((x, i) => {
      let id = typeof x?.id === 'string' && /^[a-z0-9]{1,8}$/.test(x.id) ? x.id : `v${i + 1}`;
      while (vistos.has(id)) id = `${id}x`;
      vistos.add(id);
      const nome = texto(x?.nome, 30, 'o nome do tamanho', v.length > 1);
      return { id, nome, preco: inteiro(x?.preco, 1, 10000000, 'preço') };
    }));
  },
};

function validarProduto(db, dados, novo) {
  const campos = {};
  for (const [nome, limpar] of Object.entries(CAMPOS_PRODUTO)) {
    if (dados[nome] !== undefined) campos[nome] = limpar(dados[nome]);
  }
  if (novo && (!campos.nome || !campos.categoria_id || !campos.variantes)) throw new Erro('Preencha nome, categoria e preço.');
  if (campos.categoria_id && !db.prepare('SELECT 1 AS x FROM categorias WHERE id = ?').get(campos.categoria_id)) {
    throw new Erro('Categoria inexistente.');
  }
  return campos;
}

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
function validarSemana(tabela) {
  if (!tabela || typeof tabela !== 'object') throw new Erro('Horários inválidos.');
  return Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => {
    const f = tabela[d];
    if (!f) return [d, null];
    if (!Array.isArray(f) || !HORA.test(f[0]) || !HORA.test(f[1]) || f[0] >= f[1]) throw new Erro('Confira os horários de abertura e fechamento.');
    return [d, [f[0], f[1]]];
  }));
}
const validarDias = (lista) => [0, 1, 2, 3, 4, 5, 6].filter((d) => Array.isArray(lista) && lista.includes(d));

function validarAjustes(dados) {
  const limpo = {};
  if (dados.whatsapp !== undefined) {
    limpo.whatsapp = texto(dados.whatsapp, 20, 'o WhatsApp', true).replace(/\D/g, '');
    if (limpo.whatsapp.length < 12) throw new Erro('WhatsApp com DDI e DDD, ex.: 5537999999999.');
  }
  if (dados.endereco !== undefined) limpo.endereco = texto(dados.endereco, 120, 'o endereço', true);
  if (dados.chavePix !== undefined) limpo.chavePix = texto(dados.chavePix, 80, 'a chave Pix');
  if (dados.taxaEntrega !== undefined) limpo.taxaEntrega = inteiro(dados.taxaEntrega, 0, 100000, 'taxa de entrega');
  if (dados.mesas !== undefined) limpo.mesas = inteiro(dados.mesas, 1, 80, 'quantidade de mesas');
  if (dados.modoDemonstracao !== undefined) limpo.modoDemonstracao = Boolean(dados.modoDemonstracao);
  if (dados.pausado !== undefined) limpo.pausado = Boolean(dados.pausado);
  if (dados.horarios !== undefined) {
    const h = dados.horarios;
    const especial = h.especial ? {
      nome: texto(h.especial.nome, 60, 'o nome do horário especial', true),
      de: texto(h.especial.de, 10, 'a data inicial', true),
      ate: texto(h.especial.ate, 10, 'a data final', true),
      dias: validarSemana(h.especial.dias),
      entregaDias: validarDias(h.especial.entregaDias),
    } : null;
    if (especial && !(/^\d{4}-\d{2}-\d{2}$/.test(especial.de) && /^\d{4}-\d{2}-\d{2}$/.test(especial.ate) && especial.de <= especial.ate)) {
      throw new Erro('Confira as datas do horário especial.');
    }
    limpo.horarios = { normal: validarSemana(h.normal), entregaDias: validarDias(h.entregaDias), especial };
  }
  return limpo;
}

/** `hosts`: nomes aceitos no cabeçalho Host. Sem a lista, aceita qualquer um. */
export function criarApp({ db, senha, ipsPorProxy = false, hosts = null, pedidosPorIpEm10Min = 20 }) {
  const sal = randomBytes(16);
  const resumoSenha = scryptSync(senha, sal, 32);
  const sessoes = new Map();
  const assinantes = new Set();
  const tentativas = limitador(8, 5 * 60000);
  const pedidosPorIp = limitador(pedidosPorIpEm10Min, 10 * 60000);

  const ip = (req) => (ipsPorProxy && req.headers['x-forwarded-for']?.split(',')[0].trim()) || req.socket.remoteAddress;

  function emitir(evento, dados, filtro) {
    for (const a of assinantes) {
      // sessão vencida ou encerrada deixa de receber
      if (a.admin && !((sessoes.get(a.sessao) ?? 0) > Date.now())) {
        a.res.end();
        assinantes.delete(a);
        continue;
      }
      if (!filtro || filtro(a)) a.res.write(`event: ${evento}\ndata: ${JSON.stringify(dados)}\n\n`);
    }
  }
  const avisarPedido = (p, tipo) => {
    emitir('pedidos', { tipo, id: p.id, numero: p.numero, canal: p.canal }, (a) => a.admin);
    emitir('pedido', { status: p.status }, (a) => a.token === p.token);
  };
  const avisarCardapio = () => emitir('cardapio', {});
  const avisarTudo = () => emitir('pedidos', { tipo: 'mudou' }, (a) => a.admin);

  function assinar(req, res, dados) {
    // o painel tem vagas próprias: visitantes não conseguem lotar o tempo real dele
    const mesmos = [...assinantes].filter((a) => Boolean(a.admin) === Boolean(dados.admin));
    const origem = ip(req);
    const cheio = dados.admin
      ? mesmos.length >= 30
      : mesmos.length >= 300 || mesmos.filter((a) => a.ip === origem).length >= 40;
    if (cheio) throw new Erro('Muitas conexões.', 503);
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });
    res.write('retry: 3000\n\n');
    const a = { res, ip: origem, ...dados };
    assinantes.add(a);
    const ping = setInterval(() => res.write(': ping\n\n'), 25000);
    req.on('close', () => {
      clearInterval(ping);
      assinantes.delete(a);
    });
  }

  function sessaoValida(req) {
    const id = lerCookie(req, 'flor_sessao');
    const expira = id && sessoes.get(id);
    if (!expira) return false;
    if (expira < Date.now()) {
      sessoes.delete(id);
      return false;
    }
    return true;
  }

  const rotas = [];
  const rota = (metodo, padrao, fn, { admin = false } = {}) => rotas.push({ metodo, padrao, fn, admin });
  const restrito = (metodo, padrao, fn) => rota(metodo, padrao, fn, { admin: true });

  // ---------- público ----------
  rota('GET', /^\/api\/catalogo$/, ({ res }) => json(res, 200, catalogo(db)));
  rota('POST', /^\/api\/pedidos$/, async ({ req, res }) => {
    const dados = await lerJson(req);
    if (!pedidosPorIp(ip(req))) throw new Erro('Muitos pedidos seguidos. Espere um pouco.', 429);
    const p = pedidos.criarPedido(db, dados, { origem: 'site' });
    avisarPedido(p, 'novo');
    avisarCardapio();
    json(res, 201, visaoCliente(p));
  });
  rota('GET', /^\/api\/pedidos\/([a-f0-9]{32})$/, ({ res, params }) => {
    const p = pedidos.obterPorToken(db, params[0]);
    if (!p) throw new Erro('Pedido não encontrado.', 404);
    json(res, 200, visaoCliente(p));
  });
  rota('GET', /^\/api\/pedidos\/([a-f0-9]{32})\/eventos$/, ({ req, res, params }) => {
    if (!pedidos.obterPorToken(db, params[0])) throw new Erro('Pedido não encontrado.', 404);
    assinar(req, res, { token: params[0] });
  });
  rota('GET', /^\/api\/eventos$/, ({ req, res }) => assinar(req, res, {}));

  // ---------- login ----------
  rota('POST', /^\/api\/admin\/login$/, async ({ req, res }) => {
    const dados = await lerJson(req, 2048);
    if (!tentativas(ip(req))) throw new Erro('Muitas tentativas. Espere 5 minutos.', 429);
    const tentativa = scryptSync(String(dados.senha ?? '').slice(0, 200), sal, 32);
    if (!timingSafeEqual(tentativa, resumoSenha)) throw new Erro('Senha incorreta.', 401);
    const id = randomBytes(32).toString('hex');
    sessoes.set(id, Date.now() + SESSAO_MS);
    const seguro = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
    json(res, 200, { ok: true }, {
      'Set-Cookie': `flor_sessao=${id}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSAO_MS / 1000}${seguro}`,
    });
  });
  rota('POST', /^\/api\/admin\/logout$/, ({ req, res }) => {
    const id = lerCookie(req, 'flor_sessao');
    sessoes.delete(id);
    for (const a of assinantes) if (a.admin && a.sessao === id) a.res.end();
    json(res, 200, { ok: true }, { 'Set-Cookie': 'flor_sessao=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
  });
  rota('GET', /^\/api\/admin\/sessao$/, ({ req, res }) => json(res, 200, { logado: sessaoValida(req) }));

  // ---------- painel ----------
  restrito('GET', /^\/api\/admin\/eventos$/, ({ req, res }) =>
    assinar(req, res, { admin: true, sessao: lerCookie(req, 'flor_sessao') }));
  restrito('GET', /^\/api\/admin\/pedidos$/, ({ res, url }) => {
    const dia = url.searchParams.get('dia') ?? undefined;
    if (dia && !/^\d{4}-\d{2}-\d{2}$/.test(dia)) throw new Erro('Data inválida.');
    json(res, 200, pedidos.listarPedidos(db, { dia }));
  });
  restrito('POST', /^\/api\/admin\/pedidos$/, async ({ req, res }) => {
    const p = pedidos.criarPedido(db, await lerJson(req), { origem: 'painel' });
    avisarPedido(p, 'novo');
    avisarCardapio();
    json(res, 201, p);
  });
  restrito('PATCH', /^\/api\/admin\/pedidos\/(\d+)$/, async ({ req, res, params }) => {
    const p = pedidos.atualizarPedido(db, Number(params[0]), await lerJson(req));
    avisarPedido(p, 'mudou');
    if (p.status === 'cancelado') avisarCardapio();
    json(res, 200, p);
  });

  restrito('GET', /^\/api\/admin\/mesas$/, ({ res }) => json(res, 200, pedidos.mesas(db)));
  restrito('POST', /^\/api\/admin\/mesas\/(\d+)\/fechar$/, async ({ req, res, params }) => {
    const { pagamento, pedidos: vistos } = await lerJson(req);
    const r = pedidos.fecharMesa(db, Number(params[0]), pagamento, vistos);
    avisarTudo();
    json(res, 200, r);
  });
  restrito('POST', /^\/api\/admin\/mesas\/(\d+)\/codigo$/, ({ res, params }) => {
    const numero = inteiro(Number(params[0]), 1, lerAjustes(db).mesas, 'mesa');
    json(res, 200, { codigo: pedidos.codigoMesa(db, numero, { trocarAgora: true }) });
  });
  restrito('POST', /^\/api\/admin\/mesas\/(\d+)\/transferir$/, async ({ req, res, params }) => {
    const r = pedidos.transferirMesa(db, Number(params[0]), (await lerJson(req)).para);
    avisarTudo();
    json(res, 200, r);
  });

  restrito('GET', /^\/api\/admin\/estatisticas$/, ({ res, url }) =>
    json(res, 200, estatisticas(db, url.searchParams.get('periodo') ?? '7d')));
  restrito('GET', /^\/api\/admin\/exportar\.csv$/, ({ res, url }) => {
    res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="flor-pedidos-${diaLocal(Date.now())}.csv"`,
      'Cache-Control': 'no-store',
    });
    res.end(exportarCsv(db, url.searchParams.get('periodo') ?? '30d'));
  });

  restrito('GET', /^\/api\/admin\/cardapio$/, ({ res }) => json(res, 200, {
    categorias: db.prepare('SELECT * FROM categorias ORDER BY ordem').all(),
    produtos: lerProdutos(db, { todos: true }),
    adicionais: db.prepare('SELECT * FROM adicionais ORDER BY ordem').all(),
  }));
  restrito('POST', /^\/api\/admin\/produtos$/, async ({ req, res }) => {
    const campos = validarProduto(db, await lerJson(req), true);
    campos.id = `p-${randomBytes(6).toString('hex')}`;
    campos.ordem = db.prepare('SELECT COALESCE(MAX(ordem), 0) + 1 AS n FROM produtos').get().n;
    const nomes = Object.keys(campos);
    db.prepare(`INSERT INTO produtos (${nomes.join(', ')}) VALUES (${nomes.map(() => '?').join(', ')})`)
      .run(...nomes.map((n) => campos[n]));
    avisarCardapio();
    json(res, 201, { id: campos.id });
  });
  restrito('PATCH', /^\/api\/admin\/produtos\/([a-z0-9-]+)$/, async ({ req, res, params }) => {
    const campos = validarProduto(db, await lerJson(req), false);
    const nomes = Object.keys(campos);
    if (!nomes.length) throw new Erro('Nada para mudar.');
    const r = db.prepare(`UPDATE produtos SET ${nomes.map((n) => `${n} = ?`).join(', ')} WHERE id = ?`)
      .run(...nomes.map((n) => campos[n]), params[0]);
    if (!r.changes) throw new Erro('Produto não encontrado.', 404);
    avisarCardapio();
    json(res, 200, { ok: true });
  });
  restrito('DELETE', /^\/api\/admin\/produtos\/([a-z0-9-]+)$/, ({ res, params }) => {
    const r = db.prepare('DELETE FROM produtos WHERE id = ?').run(params[0]);
    if (!r.changes) throw new Erro('Produto não encontrado.', 404);
    avisarCardapio();
    json(res, 200, { ok: true });
  });
  restrito('PATCH', /^\/api\/admin\/adicionais\/([a-z0-9-]+)$/, async ({ req, res, params }) => {
    const d = await lerJson(req);
    const atual = db.prepare('SELECT * FROM adicionais WHERE id = ?').get(params[0]);
    if (!atual) throw new Erro('Adicional não encontrado.', 404);
    db.prepare('UPDATE adicionais SET nome = ?, preco = ?, ativo = ? WHERE id = ?').run(
      d.nome === undefined ? atual.nome : texto(d.nome, 40, 'o nome', true),
      d.preco === undefined ? atual.preco : inteiro(d.preco, 0, 100000, 'preço'),
      d.ativo === undefined ? atual.ativo : (d.ativo ? 1 : 0),
      params[0],
    );
    avisarCardapio();
    json(res, 200, { ok: true });
  });

  restrito('GET', /^\/api\/admin\/ajustes$/, ({ res }) => json(res, 200, lerAjustes(db)));
  restrito('PUT', /^\/api\/admin\/ajustes$/, async ({ req, res }) => {
    const limpo = validarAjustes(await lerJson(req));
    gravarAjustes(db, limpo);
    avisarCardapio();
    json(res, 200, lerAjustes(db));
  });
  restrito('POST', /^\/api\/admin\/demo$/, async ({ req, res }) => {
    const { acao } = await lerJson(req);
    if (acao !== 'gerar' && acao !== 'limpar') throw new Erro('Ação inválida.');
    limparDemo(db);
    if (acao === 'gerar') gerarDemo(db);
    avisarTudo();
    json(res, 200, { ok: true });
  });

  async function atender(req, res) {
    cabecalhosSeguros(res);
    // impede que um site de fora alcance o servidor local trocando o próprio DNS
    if (hosts && !hosts.includes(String(req.headers.host ?? '').replace(/:\d+$/, '').toLowerCase())) {
      throw new Erro('Endereço não reconhecido.', 421);
    }
    const url = new URL(req.url, 'http://local');
    const caminho = decodeURIComponent(url.pathname);

    if (caminho.startsWith('/api/')) {
      // bloqueia escrita vinda de outro site
      const origem = req.headers.origin;
      if (req.method !== 'GET' && origem && URL.parse(origem)?.host !== req.headers.host) {
        throw new Erro('Origem não permitida.', 403);
      }
      virarDia(db);
      for (const r of rotas) {
        const m = r.metodo === req.method && r.padrao.exec(caminho);
        if (!m) continue;
        if (r.admin && !sessaoValida(req)) throw new Erro('Entre no painel novamente.', 401);
        return r.fn({ req, res, url, params: m.slice(1) });
      }
      throw new Erro('Rota não encontrada.', 404);
    }

    if (req.method !== 'GET' && req.method !== 'HEAD') throw new Erro('Método não permitido.', 405);
    if (await arquivo(res, PUBLICO, caminho)) return;
    if (/\.[a-z0-9]+$/i.test(caminho)) throw new Erro('Arquivo não encontrado.', 404);
    const pagina = caminho === '/painel' || caminho.startsWith('/painel/') ? '/painel.html' : '/index.html';
    if (await arquivo(res, PUBLICO, pagina)) return;
    throw new Erro('Página não encontrada.', 404);
  }

  const servidor = createServer((req, res) => {
    atender(req, res).catch((erro) => {
      const codigo = erro instanceof Erro ? erro.codigo : erro instanceof URIError ? 400 : 500;
      if (codigo === 500) console.error(erro);
      if (res.headersSent) return res.end();
      json(res, codigo, { erro: codigo === 500 ? 'Algo deu errado. Tente de novo.' : erro.message });
    });
  });
  // encerra as conexões de tempo real junto com o servidor
  servidor.encerrar = () => new Promise((ok) => {
    for (const a of assinantes) a.res.end();
    servidor.close(ok);
    servidor.closeAllConnections();
  });
  return servidor;
}
