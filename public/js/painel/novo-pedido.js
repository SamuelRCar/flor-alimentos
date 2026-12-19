// Lançar pedido pelo balcão ou pela mesa.
import { h, icone, dinheiro, api, avisar, janela, campo, trocar } from '../shared/dom.js';
import { carregarCatalogo, estado, esgotado, menorPreco, temEscolha, detalhar } from '../site/estado.js';
import { abrirProduto } from '../site/produto.js';
import { receber, mudarPedido } from './comum.js';

const normal = (s) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

export async function novoPedido({ mesa = null, aoTerminar } = {}) {
  let catalogo;
  try {
    catalogo = await carregarCatalogo();
  } catch (erro) {
    return avisar(erro.message, 'erro');
  }
  const j = janela({ titulo: mesa ? `Lançar na mesa ${mesa}` : 'Novo pedido', larga: true });
  const itens = [];
  const dados = { canal: mesa ? 'mesa' : 'balcao', mesa: mesa ?? 1, nome: '', fone: '', rua: '', numero: '', bairro: '', observacao: '' };
  let busca = '';
  let categoria = '';

  const lista = h('ul', { class: 'escolher__lista' });
  const resumo = h('ul', { class: 'escolher__resumo' });
  const total = h('strong', { class: 'escolher__total' });
  const extras = h('div', { class: 'pilha' });
  const lancar = h('button', { class: 'botao botao--linha', type: 'button', onClick: () => enviar(false) }, 'Lançar pedido');
  const lancarReceber = h('button', { class: 'botao', type: 'button', onClick: () => enviar(true) }, 'Lançar e receber');

  function incluir(item) {
    const igual = itens.find((i) => JSON.stringify({ ...i, quantidade: 0 }) === JSON.stringify({ ...item, quantidade: 0 }));
    if (igual) igual.quantidade += item.quantidade;
    else itens.push(item);
    desenharResumo();
  }
  function tocar(p) {
    if (temEscolha(p)) abrirProduto(p, { aoConfirmar: incluir });
    else incluir({ produtoId: p.id, varianteId: p.variantes[0].id, escolhas: {}, adicionais: [], observacao: '', quantidade: 1 });
  }

  function desenharLista() {
    const termo = normal(busca.trim());
    const achados = catalogo.produtos.filter((p) =>
      (termo ? normal(p.nome).includes(termo) : !categoria || p.categoria_id === categoria));
    trocar(lista, achados.map((p) => h('li', null, h('button', { type: 'button', disabled: esgotado(p), onClick: () => tocar(p) },
      h('span', null, p.nome, esgotado(p) && h('small', null, ' · acabou'), p.estoque > 0 && h('small', null, ` · restam ${p.estoque}`)),
      h('span', { class: 'preco' }, dinheiro(menorPreco(p)))))));
  }

  function desenharResumo() {
    const taxa = dados.canal === 'entrega' ? catalogo.loja.taxaEntrega : 0;
    const soma = itens.reduce((s, i) => s + detalhar(i).total, 0);
    trocar(resumo, itens.length ? itens.map((item, indice) => {
      const d = detalhar(item);
      return h('li', null,
        h('span', null, h('strong', null, d.produto.nome), h('small', null, [d.resumo, item.observacao].filter(Boolean).join(' · '))),
        h('span', { class: 'quantidade' },
          h('button', { class: 'botao-icone', type: 'button', 'aria-label': 'Diminuir', onClick: () => { if (--item.quantidade < 1) itens.splice(indice, 1); desenharResumo(); } }, icone('menos')),
          h('output', null, item.quantidade),
          h('button', { class: 'botao-icone', type: 'button', 'aria-label': 'Aumentar', onClick: () => { item.quantidade++; desenharResumo(); } }, icone('mais'))),
        h('span', { class: 'numero' }, dinheiro(d.total)));
    }) : h('li', { class: 'escolher__vazio' }, 'Toque nos produtos para montar o pedido.'));
    total.textContent = `${taxa ? `Com entrega (${dinheiro(taxa)}): ` : 'Total: '}${dinheiro(soma + (itens.length ? taxa : 0))}`;
    lancar.disabled = !itens.length;
    lancarReceber.disabled = !itens.length;
    lancarReceber.hidden = dados.canal === 'mesa';
  }

  const ligar = (chave) => (e) => { dados[chave] = e.target.value; };
  function desenharExtras() {
    trocar(extras,
      dados.canal === 'mesa' && campo('Mesa', { tag: 'select', value: dados.mesa, opcoes: Array.from({ length: catalogo.loja.mesas }, (_, i) => [i + 1, `Mesa ${i + 1}`]), onChange: (e) => { dados.mesa = Number(e.target.value); } }),
      h('div', { class: 'linha-campos' },
        campo('Nome do cliente', { maxlength: 60, value: dados.nome, onInput: ligar('nome') }),
        campo('WhatsApp', { maxlength: 20, type: 'tel', value: dados.fone, onInput: ligar('fone') })),
      dados.canal === 'entrega' && h('div', { class: 'linha-campos' },
        campo('Rua', { maxlength: 80, value: dados.rua, onInput: ligar('rua') }),
        campo('Número', { maxlength: 10, value: dados.numero, onInput: ligar('numero') }),
        campo('Bairro', { maxlength: 60, value: dados.bairro, onInput: ligar('bairro') })),
      campo('Observação', { maxlength: 300, value: dados.observacao, onInput: ligar('observacao') }));
  }

  async function enviar(comPagamento) {
    lancar.disabled = true;
    lancarReceber.disabled = true;
    try {
      const p = await api('POST', '/api/admin/pedidos', {
        canal: dados.canal,
        mesa: dados.canal === 'mesa' ? dados.mesa : undefined,
        cliente: { nome: dados.nome, fone: dados.fone },
        endereco: dados.canal === 'entrega' ? dados : undefined,
        observacao: dados.observacao,
        itens,
      });
      j.fechar();
      avisar(`Pedido nº ${p.numero} lançado.`);
      aoTerminar?.();
      if (comPagamento) {
        receber({
          titulo: `Receber pedido nº ${p.numero}`,
          total: p.total,
          aoReceber: async ({ pagamento, desconto }) => {
            const ok = await mudarPedido(p.id, { pagamento, desconto, pago: true });
            if (ok) aoTerminar?.();
            return ok;
          },
        });
      }
    } catch (erro) {
      avisar(erro.message, 'erro');
      desenharResumo();
    }
  }

  j.corpo.append(h('div', { class: 'escolher' },
    h('div', { class: 'pilha' },
      h('input', { class: 'entrada', type: 'search', placeholder: 'Buscar produto', 'aria-label': 'Buscar produto', onInput: (e) => { busca = e.target.value; desenharLista(); } }),
      campo('Categoria', { tag: 'select', opcoes: [['', 'Todas'], ...catalogo.categorias.map((c) => [c.id, c.nome])], onChange: (e) => { categoria = e.target.value; desenharLista(); } }),
      lista),
    h('div', { class: 'pilha' },
      mesa ? null : campo('Tipo', { tag: 'select', value: dados.canal, opcoes: [['balcao', 'Balcão'], ['mesa', 'Mesa'], ['retirada', 'Retirada'], ['entrega', 'Entrega']], onChange: (e) => { dados.canal = e.target.value; desenharExtras(); desenharResumo(); } }),
      resumo, total, extras)));
  j.pe.append(lancar, lancarReceber);
  desenharLista();
  desenharExtras();
  desenharResumo();
}

export { estado };
