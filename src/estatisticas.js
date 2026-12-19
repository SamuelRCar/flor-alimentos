import { diaLocal, inicioDoDia } from './horarios.js';

const DIA = 86400000;
export const PERIODOS = { hoje: 1, '7d': 7, '30d': 30, '90d': 90 };

// Hora e dia da semana no horário de Brasília (UTC-3).
const HORA = "CAST(strftime('%H', criado_em / 1000 - 10800, 'unixepoch') AS INTEGER)";
const SEMANA = "CAST(strftime('%w', criado_em / 1000 - 10800, 'unixepoch') AS INTEGER)";

function resumo(db, de, ate) {
  const r = db.prepare(`SELECT
      COALESCE(SUM(CASE WHEN pago_em IS NOT NULL THEN total END), 0) AS faturamento,
      COUNT(CASE WHEN status <> 'cancelado' THEN 1 END) AS pedidos,
      COUNT(pago_em) AS pagos,
      COALESCE(SUM(CASE WHEN pago_em IS NULL AND status <> 'cancelado' THEN total END), 0) AS aReceber,
      COUNT(CASE WHEN status = 'cancelado' THEN 1 END) AS cancelados,
      COUNT(DISTINCT NULLIF(cliente_fone, '')) AS clientes,
      AVG(CASE WHEN pronto_em IS NOT NULL AND pronto_em > criado_em THEN pronto_em - criado_em END) AS preparoMs
    FROM pedidos WHERE criado_em >= ? AND criado_em < ?`).get(de, ate);
  const itens = db.prepare(`SELECT COALESCE(SUM(i.quantidade), 0) AS n FROM itens i
    JOIN pedidos p ON p.id = i.pedido_id
    WHERE p.criado_em >= ? AND p.criado_em < ? AND p.status <> 'cancelado'`).get(de, ate).n;
  return {
    ...r,
    itens,
    ticket: r.pagos ? Math.round(r.faturamento / r.pagos) : 0,
    preparoMin: r.preparoMs ? Math.round(r.preparoMs / 60000) : null,
  };
}

export function estatisticas(db, periodo = '7d', agora = Date.now()) {
  const dias = PERIODOS[periodo] ?? PERIODOS['7d'];
  const de = inicioDoDia(diaLocal(agora)) - (dias - 1) * DIA;
  const ate = agora + 1;
  // período anterior de mesma duração, cortado no mesmo horário
  const anterior = resumo(db, de - dias * DIA, ate - dias * DIA);
  const faixa = [de, ate];
  const todos = (sql) => db.prepare(sql).all(...faixa);
  const NO_PERIODO = "criado_em >= ? AND criado_em < ? AND status <> 'cancelado'";

  const porDiaBruto = new Map(todos(`SELECT dia, COUNT(*) AS pedidos,
      COALESCE(SUM(CASE WHEN pago_em IS NOT NULL THEN total END), 0) AS valor
    FROM pedidos WHERE ${NO_PERIODO} GROUP BY dia`).map((l) => [l.dia, l]));
  const serie = Array.from({ length: dias }, (_, i) => {
    const dia = diaLocal(de + i * DIA);
    return { dia, pedidos: porDiaBruto.get(dia)?.pedidos ?? 0, valor: porDiaBruto.get(dia)?.valor ?? 0 };
  });

  // em todo lugar, "valor" é dinheiro recebido, igual ao faturamento
  const PAGO = 'COALESCE(SUM(CASE WHEN pago_em IS NOT NULL THEN total END), 0)';
  const horas = new Map(todos(`SELECT ${HORA} AS hora, COUNT(*) AS pedidos, ${PAGO} AS valor
    FROM pedidos WHERE ${NO_PERIODO} GROUP BY hora`).map((l) => [l.hora, l]));
  const primeira = Math.min(6, ...horas.keys());
  const ultima = Math.max(19, ...horas.keys());
  const porHora = Array.from({ length: ultima - primeira + 1 }, (_, i) => {
    const hora = primeira + i;
    return { hora, pedidos: horas.get(hora)?.pedidos ?? 0, valor: horas.get(hora)?.valor ?? 0 };
  });

  const semana = new Map(todos(`SELECT ${SEMANA} AS d, COUNT(*) AS pedidos, ${PAGO} AS valor
    FROM pedidos WHERE ${NO_PERIODO} GROUP BY d`).map((l) => [l.d, l]));
  const porSemana = Array.from({ length: 7 }, (_, d) => ({
    d, pedidos: semana.get(d)?.pedidos ?? 0, valor: semana.get(d)?.valor ?? 0,
  }));

  const porCanal = todos(`SELECT canal AS chave, COUNT(*) AS pedidos, ${PAGO} AS valor
    FROM pedidos WHERE ${NO_PERIODO} GROUP BY canal ORDER BY valor DESC`);
  const porPagamento = todos(`SELECT pagamento AS chave, COUNT(*) AS pedidos, SUM(total) AS valor
    FROM pedidos WHERE ${NO_PERIODO} AND pago_em IS NOT NULL GROUP BY pagamento ORDER BY valor DESC`);
  const porCategoria = todos(`SELECT c.nome AS chave, SUM(i.quantidade) AS itens, COALESCE(SUM(CASE WHEN p.pago_em IS NOT NULL THEN i.total END), 0) AS valor
    FROM itens i JOIN pedidos p ON p.id = i.pedido_id JOIN categorias c ON c.id = i.categoria_id
    WHERE p.criado_em >= ? AND p.criado_em < ? AND p.status <> 'cancelado'
    GROUP BY c.id ORDER BY valor DESC`);
  const maisVendidos = todos(`SELECT i.nome AS chave, SUM(i.quantidade) AS itens, COALESCE(SUM(CASE WHEN p.pago_em IS NOT NULL THEN i.total END), 0) AS valor
    FROM itens i JOIN pedidos p ON p.id = i.pedido_id
    WHERE p.criado_em >= ? AND p.criado_em < ? AND p.status <> 'cancelado'
    GROUP BY i.produto_id ORDER BY itens DESC, valor DESC LIMIT 10`);
  const topClientes = todos(`SELECT cliente_fone AS fone, MAX(cliente_nome) AS nome, COUNT(*) AS pedidos, ${PAGO} AS valor
    FROM pedidos WHERE ${NO_PERIODO} AND cliente_fone <> '' GROUP BY cliente_fone ORDER BY valor DESC LIMIT 8`);

  return {
    periodo, dias, de, ate,
    atual: resumo(db, de, ate),
    anterior,
    temDemo: Boolean(db.prepare('SELECT 1 AS x FROM pedidos WHERE demo = 1 LIMIT 1').get()),
    serie, porHora, porSemana, porCanal, porPagamento, porCategoria, maisVendidos, topClientes,
  };
}

const celula = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t]/.test(s)) s = `'${s}`; // evita fórmula ao abrir no Excel
  return /[";\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};
const reais = (c) => (c / 100).toFixed(2).replace('.', ',');

export function exportarCsv(db, periodo, agora = Date.now()) {
  const dias = PERIODOS[periodo] ?? PERIODOS['30d'];
  const de = inicioDoDia(diaLocal(agora)) - (dias - 1) * DIA;
  const linhas = db.prepare(`SELECT * FROM pedidos WHERE criado_em >= ? ORDER BY criado_em`).all(de);
  const cab = ['data', 'hora', 'numero', 'canal', 'mesa', 'cliente', 'status', 'pagamento', 'pago', 'subtotal', 'taxa', 'desconto', 'total', 'demonstracao'];
  const corpo = linhas.map((p) => [
    p.dia, new Date(p.criado_em - 10800000).toISOString().slice(11, 16), p.numero, p.canal, p.mesa,
    p.cliente_nome, p.status, p.pagamento, p.pago_em ? 'sim' : 'nao',
    reais(p.subtotal), reais(p.taxa), reais(p.desconto), reais(p.total), p.demo ? 'sim' : 'nao',
  ].map(celula).join(';'));
  return `\uFEFF${cab.join(';')}\n${corpo.join('\n')}\n`;
}
