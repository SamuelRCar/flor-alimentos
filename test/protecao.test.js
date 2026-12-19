// Um teste por falha achada na revisão de segurança e regras.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { abrirBanco, gravarAjustes } from '../src/db.js';
import { criarApp } from '../src/app.js';
import { criarPedido, atualizarPedido, fecharMesa, codigoMesa, mesas } from '../src/pedidos.js';
import { estatisticas } from '../src/estatisticas.js';

let db;
let servidor;
let porta;
let cookie;

before(async () => {
  db = abrirBanco(':memory:');
  servidor = criarApp({ db, senha: 'senha-de-teste', hosts: ['localhost', '127.0.0.1'] });
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
  porta = servidor.address().port;
  const login = await chamar('POST', '/api/admin/login', { senha: 'senha-de-teste' });
  cookie = login.cabecalhos['set-cookie'][0].split(';')[0];
});
after(() => servidor.encerrar());

// http.request em vez de fetch: só assim dá para forjar o cabeçalho Host
function chamar(metodo, caminho, corpo, cabecalhos = {}) {
  return new Promise((ok, falha) => {
    const req = request({
      host: '127.0.0.1', port: porta, method: metodo, path: caminho,
      headers: { ...(corpo ? { 'Content-Type': 'application/json' } : {}), ...(cookie ? { cookie } : {}), ...cabecalhos },
    }, (res) => {
      if (String(res.headers['content-type']).startsWith('text/event-stream')) {
        ok({ status: res.statusCode, cabecalhos: res.headers, fluxo: res, req });
        return;
      }
      let texto = '';
      res.on('data', (parte) => { texto += parte; });
      res.on('end', () => ok({ status: res.statusCode, cabecalhos: res.headers, dados: texto ? JSON.parse(texto) : null }));
    });
    req.on('error', falha);
    req.end(corpo ? JSON.stringify(corpo) : undefined);
  });
}

const noSite = (extra) => criarPedido(db, {
  canal: 'retirada', cliente: { nome: 'Teste', fone: '37911110000' }, pagamento: 'pix',
  itens: [{ produtoId: 'pao-de-queijo', quantidade: 1 }], ...extra,
}, { origem: 'site' });

const naMesa = (mesa, extra) => noSite({ canal: 'mesa', mesa, codigo: codigoMesa(db, mesa), pagamento: null, ...extra });

const estoqueDe = (id) => db.prepare('SELECT estoque FROM produtos WHERE id = ?').get(id).estoque;

test('pedido de mesa pelo site exige o código do QR', () => {
  assert.throws(() => noSite({ canal: 'mesa', mesa: 1, pagamento: null }), { codigo: 403 });
  assert.throws(() => noSite({ canal: 'mesa', mesa: 1, codigo: 'palpite', pagamento: null }), { codigo: 403 });
  const antigo = codigoMesa(db, 1);
  assert.equal(naMesa(1).mesa, 1);
  codigoMesa(db, 1, { trocarAgora: true });
  assert.throws(() => noSite({ canal: 'mesa', mesa: 1, codigo: antigo, pagamento: null }), { codigo: 403 });
});

test('um pedido do site não consegue zerar o estoque do empório', () => {
  const antes = estoqueDe('cong-tradicional');
  assert.ok(antes > 10);
  assert.throws(() => noSite({ itens: [{ produtoId: 'cong-tradicional', quantidade: antes }] }), /são até 10/);
  assert.throws(() => noSite({ itens: [{ produtoId: 'cong-tradicional', quantidade: 6 }, { produtoId: 'cong-tradicional', quantidade: 6 }] }), /são até 10/);
  assert.throws(() => naMesa(2, { itens: [{ produtoId: 'pao-de-queijo', quantidade: 51 }] }), /grande demais/);
  assert.equal(estoqueDe('cong-tradicional'), antes);
});

test('fechar a mesa recusa se chegou pedido depois que a conta foi vista', () => {
  naMesa(4);
  const vistos = mesas(db)[3].pedidos.map((p) => p.id);
  naMesa(4);
  assert.throws(() => fecharMesa(db, 4, 'pix', vistos), { codigo: 409 });
  assert.throws(() => fecharMesa(db, 4, 'pix'), { codigo: 409 });
  const atualizados = mesas(db)[3].pedidos.map((p) => p.id);
  assert.equal(fecharMesa(db, 4, 'pix', atualizados).pedidos, 2);
});

test('pedido concluído não volta para a cozinha e pagamento não muda escondido', () => {
  const p = noSite();
  atualizarPedido(db, p.id, { status: 'concluido' });
  atualizarPedido(db, p.id, { pago: true });
  assert.throws(() => atualizarPedido(db, p.id, { status: 'novo' }), { codigo: 409 });
  assert.throws(() => atualizarPedido(db, p.id, { pagamento: 'dinheiro' }), { codigo: 409 });
  assert.equal(atualizarPedido(db, p.id, { pago: false }).pago_em, null);
  assert.equal(atualizarPedido(db, p.id, { pagamento: 'dinheiro' }).pagamento, 'dinheiro');
});

test('cancelar pedido de ontem não soma no estoque do cardápio de hoje', () => {
  db.prepare("UPDATE produtos SET estoque = 5 WHERE id = 'pao-de-queijo'").run();
  const ontem = noSite({ itens: [{ produtoId: 'pao-de-queijo', quantidade: 2 }, { produtoId: 'cong-tradicional', quantidade: 1 }] });
  const congelado = estoqueDe('cong-tradicional');
  db.prepare("UPDATE pedidos SET dia = '2000-01-01' WHERE id = ?").run(ontem.id);
  atualizarPedido(db, ontem.id, { status: 'cancelado' });
  assert.equal(estoqueDe('pao-de-queijo'), 3);
  assert.equal(estoqueDe('cong-tradicional'), congelado + 1);
  db.prepare("UPDATE produtos SET estoque = NULL WHERE id = 'pao-de-queijo'").run();
});

test('a virada do dia não reativa o que foi desligado no empório', async () => {
  await chamar('PATCH', '/api/admin/produtos/queijo-meia-cura', { disponivel_hoje: false });
  await chamar('PATCH', '/api/admin/produtos/pao-de-queijo', { disponivel_hoje: false });
  gravarAjustes(db, { diaAtual: '2000-01-01' });
  const { dados } = await chamar('GET', '/api/catalogo');
  assert.equal(dados.produtos.find((p) => p.id === 'queijo-meia-cura').disponivel_hoje, 0);
  assert.equal(dados.produtos.find((p) => p.id === 'pao-de-queijo').disponivel_hoje, 1);
});

test('gráfico por hora não perde pedidos de madrugada ou de noite', () => {
  const banco = abrirBanco(':memory:');
  const agora = Date.parse('2026-12-19T23:00:00-03:00');
  for (const hora of ['01:30', '22:15']) {
    criarPedido(banco, { canal: 'balcao', itens: [{ produtoId: 'latte', quantidade: 1 }] }, { origem: 'painel', agora: Date.parse(`2026-12-19T${hora}:00-03:00`) });
  }
  const e = estatisticas(banco, 'hoje', agora);
  assert.equal(e.porHora.reduce((s, h) => s + h.pedidos, 0), 2);
  assert.equal(e.porHora.reduce((s, h) => s + h.valor, 0), 0, 'nada foi pago ainda');
});

test('pausar o site barra o pedido imediato, mas não a encomenda nem o balcão', () => {
  gravarAjustes(db, { pausado: true });
  assert.throws(() => noSite(), { codigo: 409 });
  assert.throws(() => naMesa(5), { codigo: 409 });
  const balcao = criarPedido(db, { canal: 'balcao', itens: [{ produtoId: 'latte', quantidade: 1 }] }, { origem: 'painel' });
  assert.equal(balcao.status, 'novo');
  const agora = Date.parse('2026-12-21T09:00:00-03:00');
  const encomenda = criarPedido(db, {
    canal: 'retirada', cliente: { nome: 'Teste', fone: '37922220000' }, pagamento: 'pix',
    agendadoPara: '2026-12-22T10:00', itens: [{ produtoId: 'latte', quantidade: 1 }],
  }, { origem: 'site', agora });
  assert.equal(encomenda.agendado_para, '2026-12-22T10:00');
  gravarAjustes(db, { pausado: false });
});

test('nome de Host desconhecido é recusado (DNS rebinding)', async () => {
  const r = await chamar('POST', '/api/admin/login', { senha: 'senha-de-teste' }, { Host: 'malicioso.example', Origin: 'http://malicioso.example' });
  assert.equal(r.status, 421);
});

test('Origin estranha recebe 403, sem erro interno', async () => {
  assert.equal((await chamar('POST', '/api/admin/logout', {}, { Origin: 'null' })).status, 403);
});

test('tempo real: pedido inexistente não ocupa vaga e logout corta o painel', async () => {
  assert.equal((await chamar('GET', `/api/pedidos/${'0'.repeat(32)}/eventos`)).status, 404);
  const fluxo = await chamar('GET', '/api/admin/eventos');
  assert.equal(fluxo.status, 200);
  const fim = new Promise((ok) => fluxo.fluxo.on('end', () => ok('cortado')));
  fluxo.fluxo.resume();
  await chamar('POST', '/api/admin/logout', {});
  assert.equal(await Promise.race([fim, new Promise((ok) => setTimeout(() => ok('aberto'), 2000).unref())]), 'cortado');
});
