// Carrinho e finalização: como receber, dados, quando e pagamento.
import { h, icone, dinheiro, api, avisar, campo, vazio, trocar, centavos } from '../shared/dom.js';
import {
  estado, sacola, detalhar, mudarQuantidade, limparSacola, subtotal, foto, cliente, guardarCliente,
  registrarPedido, sairDaMesa, carregarCatalogo,
} from './estado.js';
import { abrirProduto } from './produto.js';
import { cabecalhoPagina, seloSituacao } from './comum.js';

const escolha = { canal: null, pagamento: 'pix', troco: '', observacao: '', agendar: false, quando: '' };
const ROTULOS = { pix: 'Pix', cartao: 'Cartão', dinheiro: 'Dinheiro' };
// fica fora da tela: o carrinho se redesenha sozinho e o botão novo não pode reenviar
let enviando = false;

function itemSacola(item, indice) {
  const d = detalhar(item);
  return h('li', { class: `linha-sacola${d.problema ? ' linha-sacola--problema' : ''}` },
    d.produto && h('img', { src: foto(d.produto), alt: '', loading: 'lazy' }),
    h('div', { class: 'linha-sacola__texto' },
      h('strong', null, d.produto?.nome ?? 'Produto indisponível'),
      d.resumo && h('span', null, d.resumo),
      item.observacao && h('span', null, `Obs.: ${item.observacao}`),
      d.problema && h('span', { class: 'selo selo--erro' }, d.problema),
      h('span', { class: 'linha-sacola__preco' }, dinheiro(d.total)),
      d.produto && h('button', { class: 'ligacao', type: 'button', onClick: () => abrirProduto(d.produto, { item, indice }) }, 'Editar')),
    h('div', { class: 'quantidade' },
      h('button', { class: 'botao-icone', type: 'button', 'aria-label': item.quantidade === 1 ? 'Remover item' : 'Diminuir', onClick: () => mudarQuantidade(indice, item.quantidade - 1) },
        icone(item.quantidade === 1 ? 'lixo' : 'menos')),
      h('output', null, item.quantidade),
      h('button', { class: 'botao-icone', type: 'button', 'aria-label': 'Aumentar', onClick: () => mudarQuantidade(indice, item.quantidade + 1) }, icone('mais'))));
}

function canaisDisponiveis() {
  const { situacao, loja } = estado.catalogo;
  const semEntrega = !situacao.entregaHoje && !loja.demonstracao && !escolha.agendar;
  return [
    estado.mesa && ['mesa', `Na mesa ${estado.mesa}`, 'Levamos até você', false],
    ['retirada', 'Retirar na loja', 'Sem taxa', false],
    ['entrega', 'Entrega', semEntrega ? 'Hoje não entregamos' : `Taxa ${dinheiro(loja.taxaEntrega)}`, semEntrega],
  ].filter(Boolean);
}

export function carrinho() {
  const pagina = h('div', { class: 'carrinho' });
  desenhar(pagina);
  return pagina;
}

export function desenhar(pagina) {
  const { loja, situacao } = estado.catalogo;
  if (!sacola().length) {
    return trocar(pagina, cabecalhoPagina('Carrinho'),
      vazio('sacola', 'Seu carrinho está vazio', 'Que tal um pão de queijo quentinho?',
        h('a', { class: 'botao', href: '/cardapio' }, 'Ver o cardápio')));
  }

  const canais = canaisDisponiveis();
  if (!canais.some((c) => c[0] === escolha.canal && !c[3])) escolha.canal = estado.mesa ? 'mesa' : 'retirada';
  const naMesa = escolha.canal === 'mesa';
  const taxa = escolha.canal === 'entrega' ? loja.taxaEntrega : 0;
  const sub = subtotal();
  const problemas = sacola().some((i) => detalhar(i).problema);
  const pausado = loja.pausado && !escolha.agendar;
  const fechado = !situacao.aberto && !loja.demonstracao && !escolha.agendar;

  const redesenhar = () => {
    const ativo = document.activeElement?.getAttribute('data-foco');
    desenhar(pagina);
    if (ativo) pagina.querySelector(`[data-foco="${ativo}"]`)?.focus();
  };
  const ligar = (alvo, chave) => (e) => { alvo[chave] = e.target.value; };
  const texto = (rotulo, chave, props = {}, extra) => campo(rotulo, { value: cliente[chave], onInput: ligar(cliente, chave), name: chave, ...props }, extra);

  const radio = (nome, valor, atual, titulo, detalhe, desligado, aoMudar) => h('label', { class: 'opcao' },
    h('input', { type: 'radio', name: nome, value: valor, checked: atual === valor, disabled: desligado, 'data-foco': `${nome}-${valor}`, onChange: aoMudar }),
    h('span', null, titulo, detalhe && h('small', null, detalhe)));

  const botao = h('button', { class: 'botao botao--amarelo botao--largo', type: 'submit', disabled: enviando || problemas || fechado || pausado },
    enviando ? 'Enviando...' : `Enviar pedido · ${dinheiro(sub + taxa)}`);

  async function enviar(e) {
    e.preventDefault();
    if (enviando) return;
    enviando = true;
    const trocoPara = escolha.pagamento === 'dinheiro' && escolha.troco ? centavos(escolha.troco) : null;
    botao.disabled = true;
    botao.textContent = 'Enviando...';
    try {
      const p = await api('POST', '/api/pedidos', {
        canal: escolha.canal,
        mesa: naMesa ? estado.mesa : undefined,
        codigo: naMesa ? estado.codigoMesa : undefined,
        cliente: { nome: cliente.nome, fone: naMesa ? '' : cliente.fone },
        endereco: escolha.canal === 'entrega' ? cliente : undefined,
        pagamento: naMesa ? null : escolha.pagamento,
        trocoPara: trocoPara || undefined,
        observacao: escolha.observacao,
        agendadoPara: escolha.agendar && !naMesa ? escolha.quando : undefined,
        itens: sacola(),
      });
      enviando = false;
      guardarCliente();
      registrarPedido(p);
      Object.assign(escolha, { troco: '', observacao: '', agendar: false, quando: '' });
      history.pushState(null, '', `/pedido/${p.token}?novo=1`);
      limparSacola();
      dispatchEvent(new PopStateEvent('popstate'));
    } catch (erro) {
      enviando = false;
      avisar(erro.message, 'erro');
      if (erro.codigo === 409) await carregarCatalogo().catch(() => {});
      redesenhar();
    }
  }

  const amanha = new Date(Date.now() - 3 * 3600000 + 86400000).toISOString().slice(0, 10);

  trocar(pagina,
    cabecalhoPagina('Carrinho'),
    h('form', { class: 'finalizar', onSubmit: enviar },
      h('div', { class: 'finalizar__coluna' },
        h('section', { class: 'quadro' },
          h('ul', { class: 'sacola' }, sacola().map(itemSacola)),
          h('a', { class: 'ligacao ligacao--centro', href: '/cardapio' }, 'Adicionar mais itens')),
        h('fieldset', { class: 'quadro' }, h('legend', null, 'Como você quer receber'),
          h('div', { class: 'opcoes' }, canais.map(([valor, titulo, detalhe, desligado]) =>
            radio('canal', valor, escolha.canal, titulo, detalhe, desligado, () => { escolha.canal = valor; redesenhar(); }))),
          naMesa && h('button', { class: 'ligacao', type: 'button', onClick: () => { sairDaMesa(); redesenhar(); } }, 'Não estou na mesa'),
          escolha.canal === 'entrega' && h('div', { class: 'pilha' },
            h('div', { class: 'linha-campos linha-campos--rua' },
              texto('Rua', 'rua', { required: true, maxlength: 80, autocomplete: 'address-line1' }),
              texto('Número', 'numero', { required: true, maxlength: 10, inputmode: 'numeric' })),
            texto('Bairro', 'bairro', { required: true, maxlength: 60, autocomplete: 'address-level3' }),
            texto('Complemento', 'complemento', { maxlength: 60 }, '(opcional)'),
            texto('Ponto de referência', 'referencia', { maxlength: 80 }, '(opcional)'))),
        !naMesa && h('fieldset', { class: 'quadro' }, h('legend', null, 'Para quando'),
          seloSituacao(),
          h('div', { class: 'opcoes' },
            radio('quando', 'agora', escolha.agendar ? 'depois' : 'agora', 'O quanto antes', null, false, () => { escolha.agendar = false; redesenhar(); }),
            radio('quando', 'depois', escolha.agendar ? 'depois' : 'agora', 'Encomenda', 'Escolher dia e hora', false, () => { escolha.agendar = true; redesenhar(); })),
          escolha.agendar && campo('Dia e hora', {
            type: 'datetime-local', required: true, value: escolha.quando || `${amanha}T09:00`, min: `${amanha}T00:00`,
            onInput: (e) => { escolha.quando = e.target.value; },
          }))),
      h('div', { class: 'finalizar__coluna' },
        h('fieldset', { class: 'quadro' }, h('legend', null, 'Seus dados'),
          texto(naMesa ? 'Seu nome' : 'Nome', 'nome', { required: !naMesa, maxlength: 60, autocomplete: 'name' }, naMesa ? '(opcional)' : undefined),
          !naMesa && texto('WhatsApp com DDD', 'fone', { required: true, maxlength: 20, type: 'tel', inputmode: 'tel', autocomplete: 'tel', placeholder: '(37) 90000-0000' }),
          campo('Observação do pedido', { tag: 'textarea', maxlength: 300, rows: 2, value: escolha.observacao, onInput: ligar(escolha, 'observacao') }, '(opcional)'),
          h('label', { class: 'marcar' },
            h('input', { type: 'checkbox', checked: cliente.lembrar, onChange: (e) => { cliente.lembrar = e.target.checked; guardarCliente(); } }),
            'Lembrar meus dados neste aparelho')),
        naMesa
          ? h('p', { class: 'quadro' }, 'O pagamento é feito no balcão, quando você for embora.')
          : h('fieldset', { class: 'quadro' }, h('legend', null, 'Pagamento'),
            h('div', { class: 'opcoes' }, Object.entries(ROTULOS).map(([valor, nome]) =>
              radio('pagamento', valor, escolha.pagamento, nome, null, false, () => { escolha.pagamento = valor; redesenhar(); }))),
            escolha.pagamento === 'pix' && h('p', { class: 'ajuda' }, 'A chave Pix aparece depois do envio.'),
            escolha.pagamento === 'cartao' && h('p', { class: 'ajuda' }, escolha.canal === 'entrega' ? 'Levamos a maquininha.' : 'Pague no balcão, na retirada.'),
            escolha.pagamento === 'dinheiro' && campo('Precisa de troco para quanto?', { inputmode: 'decimal', placeholder: 'Ex.: 50,00', value: escolha.troco, onInput: ligar(escolha, 'troco') }, '(opcional)')),
        h('div', { class: 'quadro resumo' },
          h('dl', null,
            h('div', null, h('dt', null, 'Subtotal'), h('dd', null, dinheiro(sub))),
            taxa ? h('div', null, h('dt', null, 'Entrega'), h('dd', null, dinheiro(taxa))) : null,
            h('div', { class: 'resumo__total' }, h('dt', null, 'Total'), h('dd', null, dinheiro(sub + taxa)))),
          problemas && h('p', { class: 'selo selo--erro' }, 'Ajuste os itens marcados para continuar'),
          fechado && h('p', { class: 'selo' }, 'Estamos fechados: escolha "Encomenda"'),
          pausado && h('p', { class: 'selo' }, naMesa ? 'Pedidos pausados: chame no balcão' : 'Pedidos pausados por um momento'),
          !pausado && !fechado && !escolha.agendar && loja.esperaMin && h('p', { class: 'ajuda' }, `Hoje os pedidos ficam prontos em cerca de ${loja.esperaMin} min.`),
          loja.demonstracao && !situacao.aberto && h('p', { class: 'ajuda' }, 'Modo demonstração: o pedido é aceito mesmo fora do horário.'),
          botao,
          h('p', { class: 'ajuda' }, 'Usamos seus dados só para atender o pedido. ', h('a', { href: '/flor#privacidade' }, 'Como cuidamos deles'))))));
}
