// Regras de pedido. Preço, estoque e disponibilidade são sempre decididos aqui,
// nunca no navegador.
import { randomBytes } from 'node:crypto';
import { transacao, lerAjustes, gravarAjustes } from './db.js';
import { diaLocal, horaLocal, diaDaSemana, situacao } from './horarios.js';

export class Erro extends Error {
  constructor(mensagem, codigo = 400) {
    super(mensagem);
    this.codigo = codigo;
  }
}

export const STATUS = ['novo', 'preparo', 'pronto', 'saiu', 'concluido', 'cancelado'];
export const PAGAMENTOS = ['pix', 'cartao', 'dinheiro'];
const CANAIS_SITE = ['entrega', 'retirada', 'mesa'];
const CANAIS_PAINEL = ['entrega', 'retirada', 'mesa', 'balcao'];

// Freios para o site público: sem pagamento online, um pedido falso não custa nada
// a quem faz, então ele não pode conseguir zerar o estoque nem lotar a cozinha.
const LIMITE_UNIDADES = { mesa: 50, outros: 200 };
const LIMITE_ITEM_COM_ESTOQUE = 10;
const LIMITE_NA_FILA = 12;

/** Código secreto de cada mesa: vai no QR e prova que o cliente está no salão. */
export function codigoMesa(db, numero, { trocarAgora = false } = {}) {
  const codigos = lerAjustes(db).codigosMesas ?? {};
  if (!codigos[numero] || trocarAgora) {
    codigos[numero] = randomBytes(4).toString('hex');
    gravarAjustes(db, { codigosMesas: codigos });
  }
  return codigos[numero];
}

export function texto(valor, max, nome, obrigatorio = false) {
  if (valor === undefined || valor === null || valor === '') {
    if (obrigatorio) throw new Erro(`Informe ${nome}.`);
    return '';
  }
  if (typeof valor !== 'string') throw new Erro(`Campo inválido: ${nome}.`);
  // remove caracteres de controle, mantém quebras de linha
  const limpo = valor.replace(/[\u0000-\u0009\u000B-\u001F\u007F]/g, '').trim();
  if (obrigatorio && !limpo) throw new Erro(`Informe ${nome}.`);
  if (limpo.length > max) throw new Erro(`${nome} passou de ${max} caracteres.`);
  return limpo;
}

export function inteiro(valor, min, max, nome) {
  if (!Number.isInteger(valor) || valor < min || valor > max) throw new Erro(`Valor inválido: ${nome}.`);
  return valor;
}

function montarItem(db, pedido, adicionaisAtivos) {
  if (!pedido || typeof pedido !== 'object') throw new Erro('Item inválido.');
  const p = db.prepare(`SELECT p.*, c.area, c.estacao FROM produtos p
    JOIN categorias c ON c.id = p.categoria_id WHERE p.id = ?`).get(String(pedido.produtoId ?? ''));
  if (!p || !p.ativo) throw new Erro('Um dos produtos não está mais no cardápio.', 409);
  if (!p.disponivel_hoje || p.estoque === 0) throw new Erro(`Acabou por hoje: ${p.nome}.`, 409);

  const quantidade = inteiro(pedido.quantidade, 1, 99, 'quantidade');
  const variantes = JSON.parse(p.variantes);
  const variante = variantes.length === 1 && !pedido.varianteId
    ? variantes[0]
    : variantes.find((v) => v.id === pedido.varianteId);
  if (!variante) throw new Erro(`Escolha o tamanho de ${p.nome}.`);

  const escolhas = JSON.parse(p.escolhas).map((grupo) => {
    const valor = pedido.escolhas?.[grupo.id];
    if (!grupo.opcoes.includes(valor)) throw new Erro(`${p.nome}: responda "${grupo.nome}".`);
    return { grupo: grupo.nome, valor };
  });

  const pedidos = Array.isArray(pedido.adicionais) ? pedido.adicionais : [];
  if (pedidos.length && !p.aceita_adicionais) throw new Erro(`${p.nome} não aceita adicionais.`);
  const adicionais = [...new Set(pedidos)].map((id) => {
    const a = adicionaisAtivos.get(id);
    if (!a) throw new Erro('Um dos adicionais não está disponível.', 409);
    return { id: a.id, nome: a.nome, preco: a.preco };
  });

  const precoUnit = variante.preco + adicionais.reduce((s, a) => s + a.preco, 0);
  return {
    produto_id: p.id,
    categoria_id: p.categoria_id,
    area: p.area,
    estacao: p.estacao,
    nome: p.nome,
    variante: variante.nome,
    escolhas,
    adicionais,
    observacao: texto(pedido.observacao, 140, 'observação do item'),
    quantidade,
    preco_unit: precoUnit,
    total: precoUnit * quantidade,
    controlaEstoque: p.estoque !== null,
  };
}

/** Baixa o estoque; falha se não houver o suficiente (dentro da transação). */
function baixarEstoque(db, itens) {
  const porProduto = new Map();
  for (const i of itens) porProduto.set(i.produto_id, (porProduto.get(i.produto_id) ?? 0) + i.quantidade);
  const ler = db.prepare('SELECT nome, estoque FROM produtos WHERE id = ?');
  const gravar = db.prepare('UPDATE produtos SET estoque = estoque - ? WHERE id = ?');
  for (const [id, quantidade] of porProduto) {
    const p = ler.get(id);
    if (p.estoque === null) continue;
    if (p.estoque < quantidade) throw new Erro(`Só restam ${p.estoque} de ${p.nome}.`, 409);
    gravar.run(quantidade, id);
  }
}

function devolverEstoque(db, pedido, agora) {
  const itens = db.prepare('SELECT produto_id, area, quantidade FROM itens WHERE pedido_id = ?').all(pedido.id);
  const gravar = db.prepare('UPDATE produtos SET estoque = estoque + ? WHERE id = ? AND estoque IS NOT NULL');
  const deHoje = pedido.dia === diaLocal(agora);
  // o estoque do cardápio é por dia: sobra de ontem não entra na conta de hoje
  for (const i of itens) if (deHoje || i.area === 'loja') gravar.run(i.quantidade, i.produto_id);
}

function conferirLimites(db, itens, { canal, mesa, fone, agora }) {
  const chamar = 'Para quantidades maiores, fale com a gente pelo WhatsApp.';
  const unidades = itens.reduce((s, i) => s + i.quantidade, 0);
  if (unidades > (canal === 'mesa' ? LIMITE_UNIDADES.mesa : LIMITE_UNIDADES.outros)) throw new Erro(`Pedido grande demais. ${chamar}`);
  const porProduto = Map.groupBy(itens.filter((i) => i.controlaEstoque), (i) => i.produto_id);
  for (const lista of porProduto.values()) {
    if (lista.reduce((s, i) => s + i.quantidade, 0) > LIMITE_ITEM_COM_ESTOQUE) {
      throw new Erro(`Pelo site são até ${LIMITE_ITEM_COM_ESTOQUE} de ${lista[0].nome}. ${chamar}`);
    }
  }
  const [coluna, valor] = canal === 'mesa' ? ['mesa', mesa] : ['cliente_fone', fone];
  const naFila = db.prepare(`SELECT COUNT(*) AS n FROM pedidos
    WHERE ${coluna} = ? AND dia = ? AND status = 'novo' AND pago_em IS NULL AND origem = 'site'`).get(valor, diaLocal(agora)).n;
  if (naFila >= LIMITE_NA_FILA) throw new Erro('Já há vários pedidos seus esperando. Fale com a gente no balcão ou no WhatsApp.', 429);
}

export function proximoNumero(db, dia) {
  return db.prepare('SELECT COALESCE(MAX(numero), 0) + 1 AS n FROM pedidos WHERE dia = ?').get(dia).n;
}

export function criarPedido(db, entrada, { origem = 'site', agora = Date.now() } = {}) {
  if (!entrada || typeof entrada !== 'object') throw new Erro('Pedido inválido.');
  const painel = origem === 'painel';
  const ajustes = lerAjustes(db);
  const canal = entrada.canal;
  if (!(painel ? CANAIS_PAINEL : CANAIS_SITE).includes(canal)) throw new Erro('Escolha como quer receber.');

  const cliente = entrada.cliente ?? {};
  const precisaContato = !painel && canal !== 'mesa';
  const nome = texto(cliente.nome, 60, 'seu nome', precisaContato);
  const fone = texto(cliente.fone, 20, 'seu WhatsApp', precisaContato).replace(/\D/g, '');
  if (precisaContato && (fone.length < 10 || fone.length > 13)) throw new Erro('WhatsApp inválido. Use o DDD.');

  const mesa = canal === 'mesa' ? inteiro(entrada.mesa, 1, ajustes.mesas, 'número da mesa') : null;
  if (mesa && !painel && entrada.codigo !== codigoMesa(db, mesa)) {
    throw new Erro('Esse link de mesa não vale mais. Leia o QR code da mesa de novo ou peça no balcão.', 403);
  }

  let endereco = null;
  if (canal === 'entrega') {
    const e = entrada.endereco ?? {};
    endereco = {
      rua: texto(e.rua, 80, 'a rua', true),
      numero: texto(e.numero, 10, 'o número', true),
      bairro: texto(e.bairro, 60, 'o bairro', true),
      complemento: texto(e.complemento, 60, 'o complemento'),
      referencia: texto(e.referencia, 80, 'o ponto de referência'),
    };
  }

  let agendado = null;
  if (entrada.agendadoPara) {
    agendado = texto(entrada.agendadoPara, 16, 'a data da encomenda');
    const quando = Date.parse(`${agendado}:00-03:00`);
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(agendado) || Number.isNaN(quando)) throw new Erro('Data da encomenda inválida.');
    if (quando < agora) throw new Erro('A encomenda precisa ser para uma data futura.');
    if (quando > agora + 90 * 86400000) throw new Erro('Aceitamos encomendas com até 90 dias de antecedência.');
    if (!painel) {
      // a data marcada precisa cair num horário em que a loja funciona
      const nesseDia = situacao(ajustes, quando);
      const faixa = nesseDia.tabela[diaDaSemana(quando)];
      const hora = horaLocal(quando);
      if (!faixa || hora < faixa[0] || hora > faixa[1]) throw new Erro('Nesse dia e horário a Flor está fechada. Escolha outro.', 409);
      if (canal === 'entrega' && !nesseDia.entregaHoje) throw new Erro('Nesse dia não temos entrega. Escolha retirada ou outra data.', 409);
    }
  }

  if (!painel && !agendado && ajustes.pausado) {
    throw new Erro('Os pedidos pelo site estão pausados por um momento. Chame no balcão ou no WhatsApp.', 409);
  }
  if (!painel && !agendado && !ajustes.modoDemonstracao) {
    const s = situacao(ajustes, agora);
    if (!s.aberto) throw new Erro('A Flor está fechada agora. Você pode agendar como encomenda.', 409);
    if (canal === 'entrega' && !s.entregaHoje) throw new Erro('Hoje não temos entrega. Escolha retirada.', 409);
  }

  let pagamento = entrada.pagamento ?? null;
  if (pagamento !== null && !PAGAMENTOS.includes(pagamento)) throw new Erro('Forma de pagamento inválida.');
  if (!painel && canal !== 'mesa' && !pagamento) throw new Erro('Escolha a forma de pagamento.');
  const trocoPara = pagamento === 'dinheiro' && entrada.trocoPara
    ? inteiro(entrada.trocoPara, 1, 1000000, 'troco')
    : null;

  if (!Array.isArray(entrada.itens) || !entrada.itens.length) throw new Erro('O carrinho está vazio.');
  if (entrada.itens.length > 60) throw new Erro('Pedido grande demais. Fale com a gente pelo WhatsApp.');
  const observacao = texto(entrada.observacao, 300, 'observação do pedido');

  return transacao(db, () => {
    const adicionais = new Map(db.prepare('SELECT * FROM adicionais WHERE ativo = 1').all().map((a) => [a.id, a]));
    const itens = entrada.itens.map((i) => montarItem(db, i, adicionais));
    if (!painel) conferirLimites(db, itens, { canal, mesa, fone, agora });
    baixarEstoque(db, itens);

    const subtotal = itens.reduce((s, i) => s + i.total, 0);
    const taxa = canal === 'entrega' ? ajustes.taxaEntrega : 0;
    const desconto = painel && entrada.desconto ? inteiro(entrada.desconto, 0, subtotal, 'desconto') : 0;
    const total = subtotal + taxa - desconto;
    if (trocoPara !== null && trocoPara < total) throw new Erro('O troco precisa ser para um valor maior que o total.');

    const dia = diaLocal(agora);
    const token = randomBytes(16).toString('hex');
    const { lastInsertRowid } = db.prepare(`INSERT INTO pedidos
      (token, numero, dia, criado_em, atualizado_em, canal, origem, mesa, cliente_nome, cliente_fone,
       endereco, observacao, agendado_para, pagamento, troco_para, status, subtotal, taxa, desconto, total)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
      .run(token, proximoNumero(db, dia), dia, agora, agora, canal, origem, mesa, nome, fone,
        endereco ? JSON.stringify(endereco) : null, observacao, agendado, pagamento, trocoPara,
        'novo', subtotal, taxa, desconto, total);

    inserirItens(db, Number(lastInsertRowid), itens);
    return obterPedido(db, Number(lastInsertRowid));
  });
}

export function inserirItens(db, pedidoId, itens) {
  const sql = db.prepare(`INSERT INTO itens
    (pedido_id, produto_id, categoria_id, area, estacao, nome, variante, escolhas, adicionais, observacao, quantidade, preco_unit, total)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`);
  for (const i of itens) {
    sql.run(pedidoId, i.produto_id, i.categoria_id, i.area, i.estacao, i.nome, i.variante,
      JSON.stringify(i.escolhas), JSON.stringify(i.adicionais), i.observacao, i.quantidade, i.preco_unit, i.total);
  }
}

function hidratar(db, pedidos) {
  if (!pedidos.length) return [];
  const marcas = pedidos.map(() => '?').join(',');
  const itens = db.prepare(`SELECT * FROM itens WHERE pedido_id IN (${marcas}) ORDER BY id`)
    .all(...pedidos.map((p) => p.id));
  const porPedido = Map.groupBy(itens, (i) => i.pedido_id);
  return pedidos.map((p) => ({
    ...p,
    endereco: p.endereco ? JSON.parse(p.endereco) : null,
    itens: (porPedido.get(p.id) ?? []).map((i) => ({
      ...i,
      escolhas: JSON.parse(i.escolhas),
      adicionais: JSON.parse(i.adicionais),
    })),
  }));
}

export function obterPedido(db, id) {
  const p = db.prepare('SELECT * FROM pedidos WHERE id = ?').get(id);
  return p ? hidratar(db, [p])[0] : null;
}

export function obterPorToken(db, token) {
  const p = db.prepare('SELECT * FROM pedidos WHERE token = ?').get(String(token));
  return p ? hidratar(db, [p])[0] : null;
}

/** Pedidos do dia mais tudo que ainda está em aberto (inclusive encomendas). */
export function listarPedidos(db, { dia, agora = Date.now() } = {}) {
  const alvo = dia ?? diaLocal(agora);
  const linhas = dia
    ? db.prepare('SELECT * FROM pedidos WHERE dia = ? ORDER BY criado_em DESC LIMIT 500').all(alvo)
    : db.prepare(`SELECT * FROM pedidos
        WHERE dia = ? OR status NOT IN ('concluido','cancelado') OR (pago_em IS NULL AND status <> 'cancelado')
        ORDER BY criado_em DESC LIMIT 500`).all(alvo);
  return hidratar(db, linhas);
}

export function atualizarPedido(db, id, mudanca, { agora = Date.now() } = {}) {
  return transacao(db, () => {
    const p = db.prepare('SELECT * FROM pedidos WHERE id = ?').get(id);
    if (!p) throw new Erro('Pedido não encontrado.', 404);
    if (p.status === 'cancelado') throw new Erro('Pedido cancelado não pode ser alterado.', 409);

    const campos = { atualizado_em: agora };
    if (mudanca.status !== undefined) {
      if (!STATUS.includes(mudanca.status)) throw new Erro('Status inválido.');
      if (p.status === 'concluido' && !['concluido', 'cancelado'].includes(mudanca.status)) {
        throw new Erro('Esse pedido já foi concluído.', 409);
      }
      campos.status = mudanca.status;
      if (mudanca.status === 'preparo') campos.preparo_em = p.preparo_em ?? agora;
      if (mudanca.status === 'pronto') campos.pronto_em = agora;
      if (mudanca.status === 'concluido') campos.concluido_em = agora;
      if (mudanca.status === 'cancelado') {
        if (p.pago_em) throw new Erro('Estorne o pagamento antes de cancelar.', 409);
        devolverEstoque(db, p, agora);
      }
    }
    if (mudanca.pagamento !== undefined) {
      if (!PAGAMENTOS.includes(mudanca.pagamento)) throw new Erro('Forma de pagamento inválida.');
      if (p.pago_em && mudanca.pagamento !== p.pagamento && mudanca.pago !== false) {
        throw new Erro('Pedido já pago. Desfaça o pagamento antes de trocar a forma.', 409);
      }
      campos.pagamento = mudanca.pagamento;
    }
    if (mudanca.desconto !== undefined) {
      if (p.pago_em) throw new Erro('Pedido já pago.', 409);
      campos.desconto = inteiro(mudanca.desconto, 0, p.subtotal + p.taxa, 'desconto');
      campos.total = p.subtotal + p.taxa - campos.desconto;
    }
    if (mudanca.pago !== undefined) {
      if (mudanca.pago && !(campos.pagamento ?? p.pagamento)) throw new Erro('Informe a forma de pagamento.');
      campos.pago_em = mudanca.pago ? (p.pago_em ?? agora) : null;
    }

    const nomes = Object.keys(campos);
    db.prepare(`UPDATE pedidos SET ${nomes.map((n) => `${n} = ?`).join(', ')} WHERE id = ?`)
      .run(...nomes.map((n) => campos[n]), id);
    return obterPedido(db, id);
  });
}

const ABERTOS_NA_MESA = "canal = 'mesa' AND pago_em IS NULL AND status <> 'cancelado'";

export function mesas(db) {
  const { mesas: quantidade } = lerAjustes(db);
  const abertos = hidratar(db, db.prepare(`SELECT * FROM pedidos WHERE ${ABERTOS_NA_MESA} ORDER BY criado_em`).all());
  const porMesa = Map.groupBy(abertos, (p) => p.mesa);
  const total = Math.max(quantidade, ...abertos.map((p) => p.mesa));
  return Array.from({ length: total }, (_, i) => {
    const pedidos = porMesa.get(i + 1) ?? [];
    return {
      numero: i + 1,
      pedidos,
      total: pedidos.reduce((s, p) => s + p.total, 0),
      codigo: codigoMesa(db, i + 1),
      desde: pedidos[0]?.criado_em ?? null,
    };
  });
}

/** `vistos` são os pedidos que apareciam na tela de quem está cobrando. */
export function fecharMesa(db, mesa, pagamento, vistos, { agora = Date.now() } = {}) {
  if (!PAGAMENTOS.includes(pagamento)) throw new Erro('Informe a forma de pagamento.');
  return transacao(db, () => {
    const abertos = db.prepare(`SELECT id FROM pedidos WHERE mesa = ? AND ${ABERTOS_NA_MESA}`).all(mesa).map((p) => p.id);
    if (!abertos.length) throw new Erro('Essa mesa não tem conta aberta.', 409);
    if (!Array.isArray(vistos) || vistos.length !== abertos.length || !abertos.every((id) => vistos.includes(id))) {
      throw new Erro('A conta da mesa mudou. Confira os itens antes de fechar.', 409);
    }
    const r = db.prepare(`UPDATE pedidos SET pagamento = ?, pago_em = ?, status = 'concluido',
      concluido_em = ?, atualizado_em = ? WHERE mesa = ? AND ${ABERTOS_NA_MESA}`)
      .run(pagamento, agora, agora, agora, mesa);
    return { pedidos: Number(r.changes) };
  });
}

export function transferirMesa(db, de, para, { agora = Date.now() } = {}) {
  const { mesas: quantidade } = lerAjustes(db);
  inteiro(para, 1, quantidade, 'mesa de destino');
  const r = db.prepare(`UPDATE pedidos SET mesa = ?, atualizado_em = ? WHERE mesa = ? AND ${ABERTOS_NA_MESA}`)
    .run(para, agora, de);
  if (!r.changes) throw new Erro('Essa mesa não tem conta aberta.', 409);
  return { pedidos: Number(r.changes) };
}
