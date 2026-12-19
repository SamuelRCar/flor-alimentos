// Cardápio e empório: criar, editar, pausar e controlar estoque.
import { h, icone, dinheiro, centavos, api, avisar, janela, confirmar, campo, trocar, vazio } from '../shared/dom.js';
import { botaoIcone } from './comum.js';
import { cartaoPedido } from './balcao.js';

const paraCampo = (c) => (c / 100).toFixed(2).replace('.', ',');
const normal = (s) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

function editarProduto(dados, produto, area, aoSalvar) {
  const categorias = dados.categorias.filter((c) => c.area === area);
  const j = janela({ titulo: produto ? 'Editar produto' : 'Novo produto' });
  const f = {
    nome: produto?.nome ?? '',
    descricao: produto?.descricao ?? '',
    categoria_id: produto?.categoria_id ?? categorias[0].id,
    destaque: Boolean(produto?.destaque),
    ativo: produto ? Boolean(produto.ativo) : true,
    preco_exemplo: Boolean(produto?.preco_exemplo),
    aceita_adicionais: Boolean(produto?.aceita_adicionais),
    estoque: produto?.estoque ?? '',
  };
  const variantes = (produto?.variantes ?? [{ id: 'un', nome: '', preco: 0 }]).map((v) => ({ ...v, texto: v.preco ? paraCampo(v.preco) : '' }));
  const precos = h('div', { class: 'pilha' });

  function desenharPrecos() {
    trocar(precos,
      variantes.map((v, i) => h('div', { class: 'preco-linha' },
        variantes.length > 1 && campo('Tamanho', { maxlength: 30, value: v.nome, placeholder: 'Ex.: 300ml', onInput: (e) => { v.nome = e.target.value; } }),
        campo(variantes.length > 1 ? 'Preço' : 'Preço (R$)', { inputmode: 'decimal', value: v.texto, placeholder: '0,00', onInput: (e) => { v.texto = e.target.value; } }),
        variantes.length > 1 && botaoIcone('lixo', 'Remover tamanho', () => { variantes.splice(i, 1); desenharPrecos(); }))),
      variantes.length < 8 && h('button', { class: 'ligacao', type: 'button', onClick: () => { variantes.push({ nome: '', texto: '' }); desenharPrecos(); } }, 'Adicionar outro tamanho'));
  }

  const marcar = (rotulo, chave) => h('label', { class: 'marcar' },
    h('input', { type: 'checkbox', checked: f[chave], onChange: (e) => { f[chave] = e.target.checked; } }), rotulo);
  const ligar = (chave) => (e) => { f[chave] = e.target.value; };

  j.corpo.append(
    campo('Nome', { maxlength: 80, value: f.nome, onInput: ligar('nome') }),
    campo('Descrição', { tag: 'textarea', maxlength: 200, rows: 2, value: f.descricao, onInput: ligar('descricao') }, '(opcional)'),
    campo('Categoria', { tag: 'select', value: f.categoria_id, opcoes: categorias.map((c) => [c.id, c.nome]), onChange: ligar('categoria_id') }),
    precos,
    campo('Estoque', { type: 'number', min: 0, max: 9999, value: f.estoque, onInput: ligar('estoque') }, area === 'loja' ? '(vazio = sem controle)' : '(vazio = sem limite; zera todo dia)'),
    h('div', { class: 'pilha' },
      marcar('Visível para o cliente', 'ativo'),
      marcar('Destacar na página inicial', 'destaque'),
      area === 'cardapio' && marcar('Aceita adicionais', 'aceita_adicionais'),
      area === 'loja' && marcar('Preço ilustrativo (mostra aviso no site)', 'preco_exemplo')));

  const salvar = h('button', { class: 'botao', type: 'button' }, 'Salvar');
  salvar.addEventListener('click', async () => {
    const lista = variantes.map((v) => ({ id: v.id, nome: variantes.length > 1 ? v.nome : '', preco: centavos(v.texto) }));
    if (lista.some((v) => !v.preco)) return avisar('Preencha um preço maior que zero.', 'erro');
    salvar.disabled = true;
    const corpo = { ...f, variantes: lista, estoque: f.estoque === '' ? null : Math.round(Number(f.estoque)) };
    try {
      if (produto) await api('PATCH', `/api/admin/produtos/${produto.id}`, corpo);
      else await api('POST', '/api/admin/produtos', corpo);
      j.fechar();
      avisar('Produto salvo.');
      aoSalvar();
    } catch (erro) {
      avisar(erro.message, 'erro');
      salvar.disabled = false;
    }
  });
  j.pe.append(
    produto && h('button', {
      class: 'botao botao--linha', type: 'button',
      onClick: async () => {
        if (!(await confirmar('Excluir produto?', `"${produto.nome}" sai do cardápio para sempre. Os pedidos antigos continuam no histórico. Para só esconder, desmarque "Visível".`, 'Excluir', true))) return;
        try {
          await api('DELETE', `/api/admin/produtos/${produto.id}`);
          j.fechar();
          aoSalvar();
        } catch (erro) { avisar(erro.message, 'erro'); }
      },
    }, icone('lixo'), 'Excluir') || '',
    salvar);
  desenharPrecos();
}

function tabelaProdutos(dados, area, termo, atualizar) {
  const categorias = dados.categorias.filter((c) => c.area === area);
  const blocos = categorias.map((c) => {
    const itens = dados.produtos.filter((p) => p.categoria_id === c.id && (!termo || normal(p.nome).includes(termo)));
    if (!itens.length) return null;
    return h('section', { class: 'cartao' },
      h('header', { class: 'cartao__topo' }, h('h2', null, c.nome), h('span', null, `${itens.length} ${itens.length === 1 ? 'item' : 'itens'}`)),
      h('ul', { class: 'produtos' }, itens.map((p) => h('li', { class: p.ativo ? '' : 'produtos__oculto' },
        h('span', { class: 'produtos__nome' }, p.nome,
          h('small', null, [
            p.variantes.map((v) => `${v.nome ? `${v.nome} ` : ''}${dinheiro(v.preco)}`).join(' · '),
            p.estoque !== null ? `estoque ${p.estoque}` : '',
            p.preco_exemplo ? 'preço ilustrativo' : '',
            p.ativo ? '' : 'oculto',
          ].filter(Boolean).join(' · '))),
        h('button', {
          class: `interruptor${p.ativo ? ' interruptor--ligado' : ''}`, type: 'button', role: 'switch', 'aria-checked': String(Boolean(p.ativo)), 'aria-label': `${p.nome} visível`,
          onClick: async () => {
            try { await api('PATCH', `/api/admin/produtos/${p.id}`, { ativo: !p.ativo }); } catch (e) { avisar(e.message, 'erro'); }
            atualizar();
          },
        }, h('span', null, p.ativo ? 'No site' : 'Oculto')),
        botaoIcone('editar', `Editar ${p.nome}`, () => editarProduto(dados, p, area, atualizar))))));
  }).filter(Boolean);
  return blocos.length ? blocos : vazio('busca', 'Nenhum produto', null);
}

function adicionais(dados, atualizar) {
  return h('section', { class: 'cartao' },
    h('header', { class: 'cartao__topo' }, h('h2', null, 'Adicionais')),
    h('ul', { class: 'produtos' }, dados.adicionais.map((a) => {
      const salvar = async (mudanca) => {
        try {
          await api('PATCH', `/api/admin/adicionais/${a.id}`, mudanca);
          avisar('Adicional salvo.');
        } catch (e) { avisar(e.message, 'erro'); }
        atualizar();
      };
      return h('li', { class: a.ativo ? '' : 'produtos__oculto' },
        h('input', { class: 'entrada', 'aria-label': 'Nome do adicional', value: a.nome, maxlength: 40, onChange: (e) => salvar({ nome: e.target.value }) }),
        h('input', { class: 'entrada entrada--curta', 'aria-label': `Preço de ${a.nome}`, value: paraCampo(a.preco), inputmode: 'decimal', onChange: (e) => { const v = centavos(e.target.value); if (v !== null) salvar({ preco: v }); } }),
        h('button', { class: `interruptor${a.ativo ? ' interruptor--ligado' : ''}`, type: 'button', role: 'switch', 'aria-checked': String(Boolean(a.ativo)), 'aria-label': `${a.nome} ativo`, onClick: () => salvar({ ativo: !a.ativo }) },
          h('span', null, a.ativo ? 'No site' : 'Oculto')));
    })));
}

function tela(raiz, area, titulo, extra) {
  const lista = h('div', { class: 'pilha pilha--g' });
  const topo = h('div', { class: 'pilha pilha--g' });
  let dados = null;
  let termo = '';

  function desenhar() {
    if (!dados) return;
    trocar(lista, tabelaProdutos(dados, area, normal(termo.trim()), atualizar), area === 'cardapio' && !termo ? adicionais(dados, atualizar) : null);
  }
  async function atualizar() {
    dados = await api('GET', '/api/admin/cardapio');
    await extra?.(topo, atualizar);
    if (!lista.contains(document.activeElement) || document.activeElement.tagName !== 'INPUT') desenhar();
  }

  raiz.append(
    h('header', { class: 'tela__topo' },
      h('h1', null, titulo),
      h('div', { class: 'tela__acoes' },
        h('input', { class: 'entrada', type: 'search', placeholder: 'Buscar', 'aria-label': 'Buscar produto', onInput: (e) => { termo = e.target.value; desenhar(); } }),
        h('button', { class: 'botao', type: 'button', onClick: () => dados && editarProduto(dados, null, area, atualizar) }, icone('mais'), 'Novo produto'))),
    topo, lista);
  return { atualizar };
}

export const cardapio = (raiz) => tela(raiz, 'cardapio', 'Cardápio');

export const emporio = (raiz) => tela(raiz, 'loja', 'Empório', async (topo, atualizar) => {
  const pedidos = (await api('GET', '/api/admin/pedidos')).filter((p) =>
    p.itens.some((i) => i.area === 'loja') && p.status !== 'cancelado' && !(p.status === 'concluido' && p.pago_em));
  trocar(topo, h('section', null,
    h('h2', { class: 'subtitulo' }, 'Pedidos do empório em aberto', h('b', null, pedidos.length)),
    pedidos.length ? h('div', { class: 'grade-pedidos' }, pedidos.reverse().map((p) => cartaoPedido(p, atualizar)))
      : h('p', { class: 'ajuda' }, 'Nenhum pedido do empório em aberto.')),
  h('h2', { class: 'subtitulo' }, 'Produtos e estoque'));
});
