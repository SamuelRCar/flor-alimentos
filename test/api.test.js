import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { abrirBanco, gravarAjustes } from '../src/db.js';
import { criarApp } from '../src/app.js';
import { gerarDemo } from '../src/demo.js';
import { situacao } from '../src/horarios.js';
import { AJUSTES } from '../src/catalogo.js';

let db;
let servidor;
let base;
let cookie = '';

before(async () => {
  db = abrirBanco(':memory:');
  servidor = criarApp({ db, senha: 'senha-de-teste', pedidosPorIpEm10Min: 100 });
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
  base = `http://127.0.0.1:${servidor.address().port}`;
});
after(() => servidor.encerrar());

async function chamar(metodo, caminho, corpo, cabecalhos = {}) {
  const r = await fetch(base + caminho, {
    method: metodo,
    headers: { ...(corpo ? { 'Content-Type': 'application/json' } : {}), cookie, ...cabecalhos },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  const texto = await r.text();
  let dados = texto;
  try { dados = JSON.parse(texto); } catch { /* não é JSON */ }
  return { status: r.status, dados, cabecalhos: r.headers };
}

const pedido = (extra = {}) => ({
  canal: 'retirada',
  cliente: { nome: 'Teste', fone: '37999990000' },
  pagamento: 'pix',
  itens: [{ produtoId: 'pao-de-queijo', quantidade: 3 }],
  ...extra,
});

test('catálogo público traz cardápio e loja, sem produtos inativos', async () => {
  const { status, dados } = await chamar('GET', '/api/catalogo');
  assert.equal(status, 200);
  assert.ok(dados.produtos.length >= 95, `${dados.produtos.length} produtos`);
  assert.ok(dados.categorias.some((c) => c.area === 'loja'));
  assert.equal(dados.adicionais.some((a) => a.id === 'a-confirmar'), false);
});

test('o preço é calculado no servidor, ignorando o que o cliente mandar', async () => {
  const { status, dados } = await chamar('POST', '/api/pedidos', pedido({
    total: 1,
    itens: [{ produtoId: 'misto-flor', quantidade: 2, preco: 1, adicionais: ['bacon'] }],
  }));
  assert.equal(status, 201);
  assert.equal(dados.total, (1350 + 200) * 2);
  assert.match(dados.token, /^[a-f0-9]{32}$/);
});

test('entrega soma a taxa e exige endereço', async () => {
  const sem = await chamar('POST', '/api/pedidos', pedido({ canal: 'entrega' }));
  assert.equal(sem.status, 400);
  const com = await chamar('POST', '/api/pedidos', pedido({ canal: 'entrega', endereco: { rua: 'A', numero: '1', bairro: 'Centro' } }));
  assert.equal(com.status, 201);
  assert.equal(com.dados.taxa, 300);
  assert.equal(com.dados.total, 480 + 300);
});

test('variante e escolha obrigatórias são cobradas', async () => {
  const semTamanho = await chamar('POST', '/api/pedidos', pedido({ itens: [{ produtoId: 'nevada-oreo', quantidade: 1 }] }));
  assert.equal(semTamanho.status, 400);
  const semPao = await chamar('POST', '/api/pedidos', pedido({ itens: [{ produtoId: 'queijo-quente', quantidade: 1 }] }));
  assert.equal(semPao.status, 400);
  const ok = await chamar('POST', '/api/pedidos', pedido({ itens: [{ produtoId: 'queijo-quente', quantidade: 1, escolhas: { pao: 'Pão francês' } }] }));
  assert.equal(ok.status, 201);
});

test('quantidades e canais inválidos são recusados', async () => {
  for (const itens of [[], [{ produtoId: 'pao-de-queijo', quantidade: 0 }], [{ produtoId: 'pao-de-queijo', quantidade: -5 }],
    [{ produtoId: 'pao-de-queijo', quantidade: 1.5 }], [{ produtoId: 'nao-existe', quantidade: 1 }]]) {
    const r = await chamar('POST', '/api/pedidos', pedido({ itens }));
    assert.ok(r.status === 400 || r.status === 409, `${JSON.stringify(itens)} -> ${r.status}`);
  }
  assert.equal((await chamar('POST', '/api/pedidos', pedido({ canal: 'balcao' }))).status, 400);
  assert.equal((await chamar('POST', '/api/pedidos', pedido({ canal: 'mesa', mesa: 999 }))).status, 400);
});

test('painel exige login e recusa senha errada', async () => {
  assert.equal((await chamar('GET', '/api/admin/pedidos')).status, 401);
  assert.equal((await chamar('POST', '/api/admin/login', { senha: 'errada' })).status, 401);
  const ok = await chamar('POST', '/api/admin/login', { senha: 'senha-de-teste' });
  assert.equal(ok.status, 200);
  const set = ok.cabecalhos.get('set-cookie');
  assert.match(set, /HttpOnly/);
  assert.match(set, /SameSite=Strict/);
  cookie = set.split(';')[0];
  assert.equal((await chamar('GET', '/api/admin/pedidos')).status, 200);
});

test('escrita vinda de outra origem é bloqueada', async () => {
  const r = await chamar('POST', '/api/pedidos', pedido(), { Origin: 'https://malicioso.example' });
  assert.equal(r.status, 403);
});

test('estoque baixa no pedido, bloqueia o excesso e volta no cancelamento', async () => {
  await chamar('PATCH', '/api/admin/produtos/pao-de-queijo', { estoque: 4 });
  const primeiro = await chamar('POST', '/api/pedidos', pedido({ itens: [{ produtoId: 'pao-de-queijo', quantidade: 3 }] }));
  assert.equal(primeiro.status, 201);
  const demais = await chamar('POST', '/api/pedidos', pedido({ itens: [{ produtoId: 'pao-de-queijo', quantidade: 2 }] }));
  assert.equal(demais.status, 409);

  const lista = await chamar('GET', '/api/admin/pedidos');
  const alvo = lista.dados.find((p) => p.token === primeiro.dados.token);
  assert.equal((await chamar('PATCH', `/api/admin/pedidos/${alvo.id}`, { status: 'cancelado' })).status, 200);
  const cat = await chamar('GET', '/api/catalogo');
  assert.equal(cat.dados.produtos.find((p) => p.id === 'pao-de-queijo').estoque, 4);
  await chamar('PATCH', '/api/admin/produtos/pao-de-queijo', { estoque: null });
});

test('item marcado como esgotado não pode ser pedido nem forçando a API', async () => {
  await chamar('PATCH', '/api/admin/produtos/empada', { disponivel_hoje: false });
  const r = await chamar('POST', '/api/pedidos', pedido({ itens: [{ produtoId: 'empada', quantidade: 1 }] }));
  assert.equal(r.status, 409);
});

test('comanda da mesa soma os pedidos, transfere e fecha', async () => {
  const codigo = (await chamar('GET', '/api/admin/mesas')).dados[2].codigo;
  assert.equal((await chamar('POST', '/api/pedidos', pedido({ canal: 'mesa', mesa: 3, codigo, pagamento: null }))).status, 201);
  await chamar('POST', '/api/admin/pedidos', { canal: 'mesa', mesa: 3, itens: [{ produtoId: 'latte', quantidade: 1 }] });
  let mesas = (await chamar('GET', '/api/admin/mesas')).dados;
  assert.equal(mesas[2].total, 480 + 1200);
  assert.equal((await chamar('POST', '/api/admin/mesas/3/transferir', { para: 7 })).status, 200);
  const vistos = (await chamar('GET', '/api/admin/mesas')).dados[6].pedidos.map((p) => p.id);
  assert.equal((await chamar('POST', '/api/admin/mesas/7/fechar', { pedidos: vistos })).status, 400);
  assert.equal((await chamar('POST', '/api/admin/mesas/7/fechar', { pagamento: 'cartao', pedidos: vistos })).status, 200);
  mesas = (await chamar('GET', '/api/admin/mesas')).dados;
  assert.equal(mesas[6].total, 0);
});

test('pagamento entra no faturamento e no ticket médio', async () => {
  const antes = (await chamar('GET', '/api/admin/estatisticas?periodo=hoje')).dados.atual;
  const novo = await chamar('POST', '/api/admin/pedidos', { canal: 'balcao', itens: [{ produtoId: 'affogato', quantidade: 1 }] });
  assert.equal(novo.status, 201);
  assert.equal((await chamar('PATCH', `/api/admin/pedidos/${novo.dados.id}`, { pago: true })).status, 400);
  assert.equal((await chamar('PATCH', `/api/admin/pedidos/${novo.dados.id}`, { pago: true, pagamento: 'dinheiro' })).status, 200);
  const depois = (await chamar('GET', '/api/admin/estatisticas?periodo=hoje')).dados.atual;
  assert.equal(depois.faturamento - antes.faturamento, 2000);
  assert.equal(depois.ticket, Math.round(depois.faturamento / depois.pagos));
});

test('acompanhar pedido não expõe o telefone', async () => {
  const novo = await chamar('POST', '/api/pedidos', pedido());
  const r = await chamar('GET', `/api/pedidos/${novo.dados.token}`);
  assert.equal(r.status, 200);
  assert.equal(JSON.stringify(r.dados).includes('37999990000'), false);
  assert.equal((await chamar('GET', `/api/pedidos/${'0'.repeat(32)}`)).status, 404);
});

test('arquivos fora de public não são servidos', async () => {
  for (const caminho of ['/..%2fpackage.json', '/%2e%2e/src/app.js', '/..%5c..%5cpackage.json', '/js/..%2f..%2fpackage.json']) {
    const r = await chamar('GET', caminho);
    assert.notEqual(typeof r.dados === 'object' && r.dados.name, 'flor-alimentos', caminho);
    assert.equal(String(r.dados).includes('criarApp'), false, caminho);
  }
});

test('cabeçalhos de segurança presentes', async () => {
  const r = await chamar('GET', '/api/catalogo');
  assert.match(r.cabecalhos.get('content-security-policy'), /script-src 'self'/);
  assert.equal(r.cabecalhos.get('x-content-type-options'), 'nosniff');
});

test('fora do horário o pedido é recusado, mas a encomenda para quando a loja abre é aceita', async () => {
  // abre só no dia da semana de daqui a dois dias, das 06h às 18h
  const alvo = new Date(Date.now() + 2 * 86400000 - 3 * 3600000).toISOString().slice(0, 10);
  const semana = new Date(`${alvo}T12:00:00Z`).getUTCDay();
  const tabela = Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, d === semana ? ['06:00', '18:00'] : null]));
  gravarAjustes(db, { modoDemonstracao: false, horarios: { normal: tabela, entregaDias: [], especial: null } });
  assert.equal((await chamar('POST', '/api/pedidos', pedido())).status, 409);
  assert.equal((await chamar('POST', '/api/pedidos', pedido({ agendadoPara: `${alvo}T10:00` }))).status, 201);
  assert.equal((await chamar('POST', '/api/pedidos', pedido({ agendadoPara: `${alvo}T03:00` }))).status, 409, 'madrugada');
  const entrega = pedido({ canal: 'entrega', endereco: { rua: 'A', numero: '1', bairro: 'B' }, agendadoPara: `${alvo}T10:00` });
  assert.equal((await chamar('POST', '/api/pedidos', entrega)).status, 409, 'dia sem entrega');
  gravarAjustes(db, { modoDemonstracao: true, horarios: AJUSTES.horarios });
});
test('horário especial de dezembro abre domingo; fora dele, domingo fecha', () => {
  const domingoDezembro = Date.parse('2026-12-20T10:00:00-03:00');
  const domingoJaneiro = Date.parse('2027-01-10T10:00:00-03:00');
  assert.equal(situacao(AJUSTES, domingoDezembro).aberto, true);
  assert.equal(situacao(AJUSTES, domingoDezembro).entregaHoje, false);
  assert.equal(situacao(AJUSTES, domingoJaneiro).aberto, false);
});

test('dados de demonstração podem ser gerados e apagados sem tocar nos reais', async () => {
  const reais = db.prepare('SELECT COUNT(*) AS n FROM pedidos').get().n;
  gerarDemo(db);
  assert.ok(db.prepare('SELECT COUNT(*) AS n FROM pedidos WHERE demo = 1').get().n > 500);
  assert.equal((await chamar('POST', '/api/admin/demo', { acao: 'limpar' })).status, 200);
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM pedidos').get().n, reais);
});

test('muitas tentativas de senha são bloqueadas', async () => {
  let ultimo;
  for (let i = 0; i < 10; i++) ultimo = await chamar('POST', '/api/admin/login', { senha: 'x' });
  assert.equal(ultimo.status, 429);
});
