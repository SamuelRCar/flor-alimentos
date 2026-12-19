// Gera histórico fictício para o painel ter o que mostrar na apresentação.
// Tudo entra com demo = 1 e pode ser apagado em Ajustes.
import { randomBytes } from 'node:crypto';
import { transacao, lerAjustes } from './db.js';
import { diaLocal, inicioDoDia, situacao } from './horarios.js';
import { inserirItens, proximoNumero } from './pedidos.js';

const DIA = 86400000;
const NOMES = ['Ana Paula', 'Carlos Eduardo', 'Mariana', 'João Vitor', 'Fernanda', 'Rafael', 'Camila', 'Lucas',
  'Beatriz', 'Pedro Henrique', 'Juliana R.', 'Marcos', 'Larissa', 'Gustavo', 'Patrícia', 'Thiago', 'Renata',
  'Diego', 'Aline', 'Bruno', 'Sônia', 'Vanessa', 'Rodrigo', 'Letícia'];
const BAIRROS = ['Centro', 'São Vicente', 'Nossa Senhora Aparecida', 'Boa Vista', 'Santa Terezinha'];
const PESO_CATEGORIA = {
  quitandas: 30, trenzim: 14, salgados: 9, pizzas: 4, doces: 8, 'cafes-quentes': 20, 'cafes-gelados': 6,
  coados: 3, sucos: 7, bebidas: 8, outras: 4, congelados: 4, queijos: 2, 'cafes-casa': 1, cestas: 0.4,
};
const PESO_HORA = { 6: 5, 7: 11, 8: 13, 9: 10, 10: 6, 11: 5, 12: 7, 13: 6, 14: 7, 15: 11, 16: 13, 17: 10, 18: 3 };

// gerador pseudoaleatório com semente: mesma base a cada execução
function sorteio(semente) {
  let s = semente >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ponderado(rnd, lista, peso) {
  const total = lista.reduce((s, x) => s + peso(x), 0);
  let alvo = rnd() * total;
  for (const x of lista) {
    alvo -= peso(x);
    if (alvo <= 0) return x;
  }
  return lista.at(-1);
}

export function gerarDemo(db, { dias = 75, agora = Date.now() } = {}) {
  const rnd = sorteio(2017);
  const um = (lista) => lista[Math.floor(rnd() * lista.length)];
  const produtos = db.prepare(`SELECT p.*, c.area, c.estacao FROM produtos p
    JOIN categorias c ON c.id = p.categoria_id WHERE p.ativo = 1`).all();
  const porCategoria = Map.groupBy(produtos, (p) => p.categoria_id);
  const categorias = [...porCategoria.keys()];
  const adicionais = db.prepare('SELECT * FROM adicionais WHERE ativo = 1').all();
  const ajustes = lerAjustes(db);

  const montarItens = () => {
    const linhas = 1 + Math.floor(rnd() * rnd() * 4);
    return Array.from({ length: linhas }, () => {
      const cat = ponderado(rnd, categorias, (c) => PESO_CATEGORIA[c] ?? 1);
      const lista = porCategoria.get(cat);
      const p = ponderado(rnd, lista, (x) => (x.destaque ? 4 : 1));
      const variante = um(JSON.parse(p.variantes));
      const escolhas = JSON.parse(p.escolhas).map((g) => ({ grupo: g.nome, valor: um(g.opcoes) }));
      const extra = p.aceita_adicionais && rnd() < 0.18 ? [um(adicionais)] : [];
      const quantidade = cat === 'quitandas' ? 1 + Math.floor(rnd() * 6) : rnd() < 0.82 ? 1 : 2;
      const preco = variante.preco + extra.reduce((s, a) => s + a.preco, 0);
      return {
        produto_id: p.id, categoria_id: cat, area: p.area, estacao: p.estacao, nome: p.nome,
        variante: variante.nome, escolhas, adicionais: extra.map(({ id, nome, preco: v }) => ({ id, nome, preco: v })),
        observacao: '', quantidade, preco_unit: preco, total: preco * quantidade,
      };
    });
  };

  const inserir = db.prepare(`INSERT INTO pedidos
    (token, numero, dia, criado_em, atualizado_em, preparo_em, pronto_em, concluido_em, canal, origem, mesa,
     cliente_nome, cliente_fone, endereco, observacao, pagamento, pago_em, status, subtotal, taxa, total, demo)
    VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1)`);

  const criar = (quando, { status = 'concluido', pago = true, canal, mesa, observacao = '' } = {}) => {
    canal ??= ponderado(rnd, ['balcao', 'mesa', 'entrega', 'retirada'],
      (c) => ({ balcao: 34, mesa: 32, entrega: 20, retirada: 14 })[c]);
    if (canal === 'mesa') mesa ??= 1 + Math.floor(rnd() * ajustes.mesas);
    const comContato = canal === 'entrega' || canal === 'retirada';
    const indice = Math.floor(rnd() * rnd() * NOMES.length);
    const itens = montarItens();
    const subtotal = itens.reduce((s, i) => s + i.total, 0);
    const taxa = canal === 'entrega' ? ajustes.taxaEntrega : 0;
    const dia = diaLocal(quando);
    const preparo = status === 'novo' ? null : quando + 60000;
    const pronto = ['pronto', 'saiu', 'concluido'].includes(status) ? quando + (5 + Math.floor(rnd() * 14)) * 60000 : null;
    const fim = status === 'concluido' ? Math.min(quando + 25 * 60000, agora) : null;
    const r = inserir.run(
      randomBytes(16).toString('hex'), proximoNumero(db, dia), dia, quando, fim ?? quando, preparo,
      pronto && Math.min(pronto, agora), fim, canal, canal === 'balcao' ? 'painel' : 'site', canal === 'mesa' ? mesa : null,
      comContato ? NOMES[indice] : '', comContato ? `37900000${String(100 + indice)}` : '',
      canal === 'entrega' ? JSON.stringify({ rua: 'Rua de Exemplo', numero: String(10 + indice * 7), bairro: um(BAIRROS), complemento: '', referencia: '' }) : null,
      observacao, pago ? ponderado(rnd, ['pix', 'cartao', 'dinheiro'], (p) => ({ pix: 46, cartao: 39, dinheiro: 15 })[p]) : (comContato ? 'pix' : null),
      pago && status !== 'cancelado' ? (fim ?? quando) : null, status, subtotal, taxa, subtotal + taxa,
    );
    inserirItens(db, Number(r.lastInsertRowid), itens);
  };

  transacao(db, () => {
    const hoje = inicioDoDia(diaLocal(agora));
    for (let atras = dias; atras >= 0; atras--) {
      const base = hoje - atras * DIA;
      const s = situacao(ajustes, base + 12 * 3600000);
      if (!s.hoje) continue;
      const [abre, fecha] = s.hoje.map((h) => Number(h.slice(0, 2)) + Number(h.slice(3)) / 60);
      const semana = new Date(base).getUTCDay();
      const crescimento = 1 + (dias - atras) / dias * 0.25;
      const volume = Math.round(([16, 24, 22, 25, 27, 36, 34][semana]) * crescimento * (0.82 + rnd() * 0.36));
      const horas = Object.keys(PESO_HORA).map(Number).filter((h) => h >= Math.floor(abre) && h < fecha);
      const marcas = Array.from({ length: volume }, () => base + (ponderado(rnd, horas, (h) => PESO_HORA[h]) + rnd()) * 3600000)
        .sort((a, b) => a - b);
      for (const quando of marcas) {
        if (quando > agora - 45 * 60000) continue;
        criar(Math.round(quando), rnd() < 0.025 ? { status: 'cancelado', pago: false } : {});
      }
    }
    // fila viva, para a cozinha, o balcão e as mesas terem movimento
    const atras = (min) => agora - min * 60000;
    criar(atras(31), { canal: 'mesa', mesa: 2, status: 'concluido', pago: false });
    criar(atras(19), { canal: 'entrega', status: 'preparo', pago: false });
    criar(atras(12), { canal: 'mesa', mesa: 5, status: 'preparo', pago: false, observacao: 'Sem cebola, por favor' });
    criar(atras(9), { canal: 'retirada', status: 'pronto', pago: true });
    criar(atras(4), { canal: 'mesa', mesa: 2, status: 'novo', pago: false });
    criar(atras(2), { canal: 'entrega', status: 'novo', pago: false });
  });
}

export function limparDemo(db) {
  const r = db.prepare('DELETE FROM pedidos WHERE demo = 1').run();
  return Number(r.changes);
}
