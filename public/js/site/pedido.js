// Acompanhamento do pedido em tempo real.
import { h, icone, dinheiro, api, trocar, vazio, horaCurta, copiar } from '../shared/dom.js';
import { estado } from './estado.js';
import { cabecalhoPagina, linkZap } from './comum.js';

const PAGAMENTOS = { pix: 'Pix', cartao: 'Cartão', dinheiro: 'Dinheiro' };

function etapas(p) {
  const lista = [['novo', 'Recebido'], ['preparo', 'Preparando'], ['pronto', 'Pronto']];
  if (p.canal === 'entrega') lista.push(['saiu', 'A caminho'], ['concluido', 'Entregue']);
  else if (p.canal === 'retirada') lista.push(['concluido', 'Retirado']);
  else lista.push(['concluido', 'Servido']);
  const atual = lista.findIndex(([s]) => s === p.status);
  return h('ol', { class: 'etapas' }, lista.map(([s, nome], i) => h('li', {
    class: i < atual || p.status === 'concluido' ? 'feita' : i === atual ? 'atual' : '',
    'aria-current': i === atual ? 'step' : null,
  }, h('span', { class: 'etapas__marca' }, i <= atual ? icone('certo') : null), h('span', null, nome))));
}

const FRASES = {
  novo: 'Recebemos seu pedido. Já vamos começar.',
  preparo: 'Seu pedido está sendo preparado.',
  pronto: 'Seu pedido está pronto!',
  saiu: 'Saiu para entrega.',
  concluido: 'Pedido concluído. Bom apetite!',
  cancelado: 'Este pedido foi cancelado. Fale com a gente se tiver dúvida.',
};

function mensagemZap(p) {
  const linhas = p.itens.map((i) => {
    const extra = [i.variante, ...i.escolhas.map((e) => e.valor), ...i.adicionais.map((a) => `+ ${a.nome}`), i.observacao].filter(Boolean).join(', ');
    return `${i.quantidade}x ${i.nome}${extra ? ` (${extra})` : ''}`;
  });
  const e = p.endereco;
  return [
    `Olá! Fiz o pedido nº ${p.numero} pelo site${p.nome ? `, em nome de ${p.nome}` : ''}.`,
    '', ...linhas, '',
    `Total: ${dinheiro(p.total)}`,
    e ? `Entrega: ${e.rua}, ${e.numero} - ${e.bairro}` : p.canal === 'mesa' ? `Mesa ${p.mesa}` : 'Vou retirar na loja',
    p.pagamento ? `Pagamento: ${PAGAMENTOS[p.pagamento]}${p.troco_para ? ` (troco para ${dinheiro(p.troco_para)})` : ''}` : '',
  ].filter((l, i, t) => l !== '' || t[i - 1] !== '').join('\n');
}

export function pedido(token) {
  const pagina = h('div', { class: 'pedido' }, cabecalhoPagina('Seu pedido'), h('p', { class: 'carregando' }, 'Carregando...'));
  const novo = new URLSearchParams(location.search).has('novo');
  let fonte = null;

  async function carregar() {
    let p;
    try {
      p = await api('GET', `/api/pedidos/${token}`);
    } catch (erro) {
      return trocar(pagina, cabecalhoPagina('Seu pedido'), vazio('alerta', erro.message, null, h('a', { class: 'botao', href: '/cardapio' }, 'Voltar ao cardápio')));
    }
    const { loja } = estado.catalogo;
    trocar(pagina,
      cabecalhoPagina(`Pedido nº ${p.numero}`, `Feito às ${horaCurta(p.criado_em)}`),
      h('div', { class: 'pedido__corpo' },
        h('section', { class: 'quadro', 'aria-live': 'polite' },
          novo && p.status === 'novo' && h('p', { class: 'selo selo--ok' }, icone('certo'), 'Pedido enviado'),
          h('p', { class: 'pedido__frase' }, p.status === 'novo' && p.agendado_para ? 'Sua encomenda está anotada.' : FRASES[p.status]),
          p.agendado_para && h('p', null, `Encomenda para ${new Date(`${p.agendado_para}:00-03:00`).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' })}`),
          p.status !== 'cancelado' && etapas(p),
          ['novo', 'preparo'].includes(p.status) && !p.agendado_para && estado.catalogo.loja.esperaMin
            && h('p', null, `Hoje os pedidos ficam prontos em cerca de ${estado.catalogo.loja.esperaMin} min.`),
          h('p', { class: 'ajuda' }, 'Esta página atualiza sozinha.')),
        p.pagamento === 'pix' && !p.pago && h('section', { class: 'quadro' },
          h('h2', null, 'Pague com Pix'),
          loja.chavePix
            ? [h('p', { class: 'chave' }, loja.chavePix),
              h('button', { class: 'botao botao--linha', type: 'button', onClick: () => copiar(loja.chavePix) }, icone('copiar'), 'Copiar chave')]
            : h('p', null, 'A chave Pix da Flor ainda não foi cadastrada neste protótipo. Combine o pagamento pelo WhatsApp.')),
        h('section', { class: 'quadro' },
          h('h2', null, 'Resumo'),
          h('ul', { class: 'recibo' }, p.itens.map((i) => h('li', null,
            h('span', null, `${i.quantidade}x ${i.nome}`,
              h('small', null, [i.variante, ...i.escolhas.map((e) => e.valor), ...i.adicionais.map((a) => `+ ${a.nome}`), i.observacao].filter(Boolean).join(' · '))),
            h('strong', null, dinheiro(i.total))))),
          h('div', { class: 'resumo' }, h('dl', null,
            p.taxa ? h('div', null, h('dt', null, 'Entrega'), h('dd', null, dinheiro(p.taxa))) : null,
            p.desconto ? h('div', null, h('dt', null, 'Desconto'), h('dd', null, `- ${dinheiro(p.desconto)}`)) : null,
            h('div', { class: 'resumo__total' }, h('dt', null, 'Total'), h('dd', null, dinheiro(p.total))))),
          !['concluido', 'cancelado'].includes(p.status) && linkZap(mensagemZap(p), 'Enviar também pelo WhatsApp'),
          h('a', { class: 'ligacao ligacao--centro', href: '/cardapio' }, 'Fazer outro pedido'))));
  }

  carregar().then(() => {
    if (!pagina.isConnected) return;
    fonte = new EventSource(`/api/pedidos/${token}/eventos`);
    fonte.addEventListener('pedido', carregar);
  });
  // fecha a conexão ao sair da página
  pagina.sair = () => fonte?.close();
  return pagina;
}
