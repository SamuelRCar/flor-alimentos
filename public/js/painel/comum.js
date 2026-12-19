// Peças usadas por várias telas do painel.
import { h, icone, dinheiro, centavos, api, avisar, janela, confirmar, campo, horaCurta, dataCurta, trocar } from '../shared/dom.js';

export const PAGAMENTOS = { pix: 'Pix', cartao: 'Cartão', dinheiro: 'Dinheiro' };
export const CANAIS = { balcao: 'Balcão', mesa: 'Mesa', entrega: 'Entrega', retirada: 'Retirada' };
export const NOMES_STATUS = { novo: 'Novo', preparo: 'Preparando', pronto: 'Pronto', saiu: 'A caminho', concluido: 'Concluído', cancelado: 'Cancelado' };

export const temCozinha = (p) => p.itens.some((i) => i.estacao === 'cozinha');
export const nomeCanal = (p) => (p.canal === 'mesa' ? `Mesa ${p.mesa}` : CANAIS[p.canal]);
export const hojeLocal = () => new Date(Date.now() - 3 * 3600000).toISOString().slice(0, 10);
export const ehFuturo = (p) => Boolean(p.agendado_para) && p.agendado_para.slice(0, 10) > hojeLocal();
export const quandoAgendado = (p) => new Date(`${p.agendado_para}:00-03:00`).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
export const detalhesItem = (i) => [i.variante, ...i.escolhas.map((e) => e.valor), ...i.adicionais.map((a) => `+ ${a.nome}`)].filter(Boolean).join(' · ');

export function proximoPasso(p) {
  if (p.status === 'novo') return temCozinha(p) ? ['preparo', 'Começar preparo'] : ['pronto', 'Marcar pronto'];
  if (p.status === 'preparo') return ['pronto', 'Marcar pronto'];
  if (p.status === 'pronto') return p.canal === 'entrega' ? ['saiu', 'Saiu para entrega'] : ['concluido', p.canal === 'mesa' ? 'Servido' : 'Entregue'];
  if (p.status === 'saiu') return ['concluido', 'Entregue'];
  return null;
}

export async function mudarPedido(id, mudanca) {
  try {
    await api('PATCH', `/api/admin/pedidos/${id}`, mudanca);
    return true;
  } catch (erro) {
    avisar(erro.message, 'erro');
    return false;
  }
}

/** "há 7 min" que se atualiza sozinho. `atraso` marca quando passa de 10/20 min. */
export function tempoDesde(ms, { atraso = false } = {}) {
  const el = h('span', { class: 'tempo', 'data-desde': ms, 'data-atraso': atraso });
  pintarTempo(el);
  return el;
}
function pintarTempo(el) {
  const min = Math.max(0, Math.round((Date.now() - Number(el.dataset.desde)) / 60000));
  el.textContent = min < 1 ? 'agora' : min < 60 ? `há ${min} min` : min < 1440 ? `há ${Math.floor(min / 60)} h ${min % 60} min` : `em ${dataCurta(Number(el.dataset.desde))}`;
  if (el.dataset.atraso === 'true') {
    el.classList.toggle('tempo--atencao', min >= 10 && min < 20);
    el.classList.toggle('tempo--atrasado', min >= 20);
  }
}
setInterval(() => document.querySelectorAll('.tempo[data-desde]').forEach(pintarTempo), 20000);

export function seloStatus(p) {
  const classe = { novo: 'selo', preparo: 'selo', pronto: 'selo selo--ok', saiu: 'selo selo--neutro', concluido: 'selo selo--neutro', cancelado: 'selo selo--erro' }[p.status];
  return h('span', { class: classe }, NOMES_STATUS[p.status]);
}

export const zapCliente = (p, mensagem) =>
  `https://wa.me/${p.cliente_fone.length <= 11 ? '55' : ''}${p.cliente_fone}?text=${encodeURIComponent(mensagem)}`;

/** Janela de recebimento: forma, desconto e troco. */
export function receber({ titulo, total, desconto = true, forma, aoReceber }) {
  const j = janela({ titulo });
  let pagamento = forma ?? 'pix';
  let abatimento = 0;
  let recebido = null;
  const valor = h('p', { class: 'valor-grande' });
  const troco = h('p', { class: 'troco', 'aria-live': 'polite' });
  const areaDinheiro = h('div', { class: 'pilha' },
    campo('Valor recebido', { inputmode: 'decimal', placeholder: 'Ex.: 50,00', onInput: (e) => { recebido = centavos(e.target.value); atualizar(); } }),
    troco);
  function atualizar() {
    const final = Math.max(0, total - abatimento);
    valor.textContent = dinheiro(final);
    areaDinheiro.hidden = pagamento !== 'dinheiro';
    troco.textContent = recebido === null ? '' : recebido >= final ? `Troco: ${dinheiro(recebido - final)}` : `Faltam ${dinheiro(final - recebido)}`;
  }
  j.corpo.append(
    valor,
    h('fieldset', null, h('legend', null, 'Forma de pagamento'),
      h('div', { class: 'opcoes' }, Object.entries(PAGAMENTOS).map(([id, nome]) => h('label', { class: 'opcao' },
        h('input', { type: 'radio', name: 'forma', checked: id === pagamento, onChange: () => { pagamento = id; atualizar(); } }), nome)))),
    areaDinheiro,
    ...(desconto ? [campo('Desconto em reais', { inputmode: 'decimal', placeholder: '0,00', onInput: (e) => { abatimento = Math.min(total, centavos(e.target.value) ?? 0); atualizar(); } }, '(opcional)')] : []));
  const botao = h('button', { class: 'botao', type: 'button' }, 'Confirmar pagamento');
  botao.addEventListener('click', async () => {
    botao.disabled = true;
    const resultado = await aoReceber({ pagamento, desconto: abatimento });
    if (!resultado) {
      botao.disabled = false;
      return;
    }
    j.fechar();
    if (resultado !== 'mudou') avisar('Pagamento registrado.');
  });
  j.pe.append(botao);
  atualizar();
}

export function receberPedido(p, aoTerminar) {
  receber({
    titulo: `Receber pedido nº ${p.numero}`,
    total: p.subtotal + p.taxa,
    forma: p.pagamento,
    aoReceber: async ({ pagamento, desconto }) => {
      const ok = await mudarPedido(p.id, { pagamento, desconto, pago: true });
      if (ok) aoTerminar?.();
      return ok;
    },
  });
}

export async function desfazerPagamento(p, aoTerminar) {
  if (!(await confirmar('Desfazer o pagamento?', `O pedido nº ${p.numero} volta para "a receber" e sai do faturamento.`, 'Desfazer'))) return;
  if (await mudarPedido(p.id, { pago: false })) aoTerminar?.();
}

export async function cancelarPedido(p, aoTerminar) {
  if (!(await confirmar('Cancelar pedido?', `O pedido nº ${p.numero} sai da fila e o estoque volta. Não dá para desfazer.`, 'Cancelar pedido', true))) return;
  if (await mudarPedido(p.id, { status: 'cancelado' })) aoTerminar?.();
}

/** Imprime uma via em 80 mm (funciona em impressora térmica comum). */
export function imprimir(titulo, pedidos, { valores = true } = {}) {
  let via = document.getElementById('impressao');
  if (!via) {
    via = h('div', { id: 'impressao' });
    document.body.append(via);
  }
  const p = pedidos[0];
  trocar(via,
    h('h1', null, 'Flor Alimentos'),
    h('p', null, titulo),
    h('p', null, `${dataCurta(p.criado_em)} ${horaCurta(p.criado_em)}`),
    p.cliente_nome && h('p', null, p.cliente_nome),
    p.cliente_fone && h('p', null, p.cliente_fone),
    p.endereco && h('p', null, `${p.endereco.rua}, ${p.endereco.numero} - ${p.endereco.bairro}${p.endereco.complemento ? `, ${p.endereco.complemento}` : ''}${p.endereco.referencia ? ` (${p.endereco.referencia})` : ''}`),
    h('hr'),
    pedidos.flatMap((x) => x.itens.map((i) => h('div', { class: 'via__item' },
      h('span', null, `${i.quantidade}x ${i.nome} ${detalhesItem(i)}`, i.observacao ? ` (${i.observacao})` : ''),
      valores && h('span', null, dinheiro(i.total))))),
    pedidos.map((x) => x.observacao && h('p', null, `Obs.: ${x.observacao}`)),
    h('hr'),
    valores && h('div', { class: 'via__item via__total' }, h('span', null, 'TOTAL'), h('span', null, dinheiro(pedidos.reduce((s, x) => s + x.total, 0)))),
    valores && p.pagamento && h('p', null, `${PAGAMENTOS[p.pagamento]}${p.troco_para ? `, troco para ${dinheiro(p.troco_para)}` : ''}${p.pago_em ? ' (pago)' : ' (a receber)'}`),
    h('p', null, 'Obrigado pela preferência!'));
  print();
}

export function botaoIcone(nome, rotulo, aoClicar) {
  return h('button', { class: 'botao-icone', type: 'button', title: rotulo, 'aria-label': rotulo, onClick: aoClicar }, icone(nome));
}
