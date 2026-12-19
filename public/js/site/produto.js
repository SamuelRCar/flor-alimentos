// Janela do produto: tamanho, escolhas, adicionais, observação e quantidade.
import { h, icone, dinheiro, janela, avisar, campo } from '../shared/dom.js';
import { estado, adicionar, substituir, foto, esgotado, temEscolha, quantidadeNaSacola } from './estado.js';

/** Botão "+": põe direto no carrinho quando não há nada para escolher. */
export function adicionarRapido(produto) {
  if (temEscolha(produto)) return abrirProduto(produto);
  if (produto.estoque !== null && quantidadeNaSacola(produto.id) >= produto.estoque) {
    return avisar(`Só restam ${produto.estoque} de ${produto.nome}.`, 'erro');
  }
  adicionar({ produtoId: produto.id, varianteId: produto.variantes[0].id, quantidade: 1 });
  avisar(`${produto.nome} no carrinho.`);
}

// oConfirmar é usado pelo painel, que monta o pedido sem passar pelo carrinho.
export function abrirProduto(produto, { item, indice, aoConfirmar } = {}) {
  const editando = indice !== undefined;
  const escolha = {
    varianteId: item?.varianteId ?? produto.variantes[0].id,
    escolhas: { ...item?.escolhas },
    adicionais: new Set(item?.adicionais),
    observacao: item?.observacao ?? '',
    quantidade: item?.quantidade ?? 1,
  };
  const j = janela({ titulo: produto.nome });
  const fim = esgotado(produto);
  const imagem = produto.imagem && foto(produto); // foto da categoria não representa o produto

  const saida = h('output', { 'aria-live': 'polite' }, escolha.quantidade);
  const botao = h('button', { class: 'botao', type: 'button', disabled: fim, onClick: confirmar });

  function unitario() {
    const v = produto.variantes.find((x) => x.id === escolha.varianteId) ?? produto.variantes[0];
    return v.preco + [...escolha.adicionais].reduce((s, id) => s + (estado.catalogo.adicionaisPorId.get(id)?.preco ?? 0), 0);
  }
  function atualizar() {
    saida.textContent = escolha.quantidade;
    botao.textContent = fim ? 'Acabou por hoje' : `${editando ? 'Salvar' : 'Adicionar'} · ${dinheiro(unitario() * escolha.quantidade)}`;
  }
  function mudar(delta) {
    const maximo = produto.estoque ?? 99;
    escolha.quantidade = Math.max(1, Math.min(maximo, 99, escolha.quantidade + delta));
    atualizar();
  }

  function confirmar() {
    const faltando = produto.escolhas.find((g) => !escolha.escolhas[g.id]);
    if (faltando) {
      j.corpo.querySelector(`[data-grupo="${faltando.id}"] input`)?.focus();
      return avisar(`Responda: ${faltando.nome}`, 'erro');
    }
    const novo = {
      produtoId: produto.id,
      varianteId: escolha.varianteId,
      escolhas: escolha.escolhas,
      adicionais: [...escolha.adicionais],
      observacao: escolha.observacao.trim(),
      quantidade: escolha.quantidade,
    };
    j.fechar();
    if (aoConfirmar) return aoConfirmar(novo);
    if (editando) substituir(indice, novo);
    else adicionar(novo);
    avisar(editando ? 'Item atualizado.' : `${produto.nome} no carrinho.`);
  }

  j.corpo.append(...[
    imagem && h('img', { class: 'produto__foto', src: imagem, alt: '' }),
    (produto.descricao || produto.preco_exemplo || produto.estoque !== null) && h('div', { class: 'produto__sobre' },
      produto.descricao && h('p', null, produto.descricao),
      produto.preco_exemplo ? h('span', { class: 'selo' }, 'Preço ilustrativo') : null,
      produto.estoque > 0 && h('span', { class: 'selo selo--neutro' }, `Restam ${produto.estoque}`)),

    produto.variantes.length > 1 && h('fieldset', null, h('legend', null, 'Tamanho'),
      h('div', { class: 'opcoes' }, produto.variantes.map((v) => h('label', { class: 'opcao' },
        h('input', { type: 'radio', name: 'variante', checked: v.id === escolha.varianteId, onChange: () => { escolha.varianteId = v.id; atualizar(); } }),
        h('span', null, v.nome, h('small', null, dinheiro(v.preco))))))),

    ...produto.escolhas.map((g) => h('fieldset', { 'data-grupo': g.id }, h('legend', null, g.nome),
      h('div', { class: 'opcoes' }, g.opcoes.map((op) => h('label', { class: 'opcao' },
        h('input', { type: 'radio', name: `g-${g.id}`, checked: escolha.escolhas[g.id] === op, onChange: () => { escolha.escolhas[g.id] = op; } }),
        h('span', null, op)))))),

    produto.aceita_adicionais && estado.catalogo.adicionais.length ? h('fieldset', null, h('legend', null, 'Adicionais'),
      h('div', { class: 'opcoes' }, estado.catalogo.adicionais.map((a) => h('label', { class: 'opcao' },
        h('input', {
          type: 'checkbox', checked: escolha.adicionais.has(a.id),
          onChange: (e) => { if (e.target.checked) escolha.adicionais.add(a.id); else escolha.adicionais.delete(a.id); atualizar(); },
        }),
        h('span', null, a.nome, h('small', null, `+ ${dinheiro(a.preco)}`)))))) : null,

    campo('Observação', {
      tag: 'textarea', maxlength: 140, rows: 2, placeholder: 'Ex.: sem orégano', value: escolha.observacao,
      onInput: (e) => { escolha.observacao = e.target.value; },
    }, '(opcional)'),
  ].filter(Boolean));

  j.pe.append(
    h('div', { class: 'quantidade' },
      h('button', { class: 'botao-icone', type: 'button', 'aria-label': 'Diminuir quantidade', disabled: fim, onClick: () => mudar(-1) }, icone('menos')),
      saida,
      h('button', { class: 'botao-icone', type: 'button', 'aria-label': 'Aumentar quantidade', disabled: fim, onClick: () => mudar(1) }, icone('mais'))),
    botao);
  atualizar();
}
