// Mesas: ocupação, comanda, transferência e fechamento de conta.
import { h, icone, dinheiro, api, avisar, janela, confirmar, trocar, horaCurta, copiar } from '../shared/dom.js';
import { detalhesItem, seloStatus, tempoDesde, receber, imprimir, cancelarPedido } from './comum.js';
import { novoPedido } from './novo-pedido.js';
import { svgQr } from '../shared/qr.js';

const linkDaMesa = (m) => `${location.origin}/cardapio?mesa=${m.numero}&c=${m.codigo}`;
// um QR apontando para "localhost" não abre no celular do cliente
const soNesteComputador = () => ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const AVISO_LOCAL = 'Aberto por "localhost", o QR não funciona no celular. Rode "npm run rede" e abra o painel pelo endereço que aparecer.';

/** Folha A4 com o QR de todas as mesas, para recortar e colar. */
function imprimirQrs(lista) {
  let folha = document.getElementById('folha-qr');
  if (!folha) document.body.append(folha = h('div', { id: 'folha-qr' }));
  trocar(folha, lista.map((m) => h('figure', null,
    h('img', { src: '/img/logo.png', alt: '' }),
    h('strong', null, `Mesa ${m.numero}`),
    svgQr(linkDaMesa(m), `QR da mesa ${m.numero}`),
    h('figcaption', null, 'Aponte a câmera do celular para pedir'))));
  document.body.classList.add('imprimindo-qr');
  addEventListener('afterprint', () => document.body.classList.remove('imprimindo-qr'), { once: true });
  folha.querySelector('img').decode().catch(() => {}).then(() => print());
}

export function mesas(raiz) {
  const grade = h('ul', { class: 'mesas' });
  const resumo = h('p', { class: 'resumo-topo' });
  let lista = [];
  let aberta = null;

  async function atualizar() {
    lista = await api('GET', '/api/admin/mesas');
    desenhar();
    if (aberta?.el.open) preencher(aberta, aberta.numero);
  }

  function desenhar() {
    const ocupadas = lista.filter((m) => m.pedidos.length);
    resumo.textContent = `${ocupadas.length} de ${lista.length} ocupadas · em aberto: ${dinheiro(ocupadas.reduce((s, m) => s + m.total, 0))}`;
    trocar(grade, lista.map((m) => {
      const ocupada = m.pedidos.length > 0;
      const pronto = m.pedidos.some((p) => p.status === 'pronto');
      const esperando = m.pedidos.some((p) => ['novo', 'preparo'].includes(p.status));
      return h('li', null, h('button', { class: `mesa${ocupada ? ' mesa--ocupada' : ''}${pronto ? ' mesa--pronta' : ''}`, type: 'button', onClick: () => abrir(m.numero) },
        h('span', { class: 'mesa__numero' }, m.numero),
        ocupada ? [h('strong', null, dinheiro(m.total)), tempoDesde(m.desde),
          h('span', { class: pronto ? 'selo selo--ok' : esperando ? 'selo' : 'selo selo--neutro' }, pronto ? 'Pedido pronto' : esperando ? 'Na cozinha' : 'Servida')]
          : h('span', { class: 'mesa__livre' }, 'Livre')));
    }));
  }

  function abrir(numero) {
    const j = janela({ titulo: `Mesa ${numero}` });
    j.numero = numero;
    aberta = j;
    preencher(j, numero);
  }

  function preencher(j, numero) {
    const m = lista.find((x) => x.numero === numero);
    if (!m) return;
    const link = linkDaMesa(m);
    const ocupada = m.pedidos.length > 0;
    trocar(j.corpo,
      ocupada ? m.pedidos.map((p) => h('section', { class: 'comanda-mesa' },
        h('header', null, h('strong', null, `Pedido nº ${p.numero} · ${horaCurta(p.criado_em)}`), seloStatus(p)),
        h('ul', { class: 'pedido-cartao__itens' }, p.itens.map((i) => h('li', null,
          h('span', null, h('b', null, `${i.quantidade}x `), i.nome, (detalhesItem(i) || i.observacao) && h('small', null, [detalhesItem(i), i.observacao].filter(Boolean).join(' · '))),
          h('span', { class: 'numero' }, dinheiro(i.total))))),
        p.observacao && h('p', { class: 'observacao' }, p.observacao),
        h('button', { class: 'ligacao', type: 'button', onClick: () => cancelarPedido(p, atualizar) }, 'Cancelar este pedido')))
        : h('p', null, 'Mesa livre. Lance o primeiro pedido ou mostre o link abaixo para o cliente pedir pelo celular.'),
      ocupada && h('p', { class: 'valor-grande' }, dinheiro(m.total)),
      h('div', { class: 'link-mesa' },
        h('span', null, 'QR code e link da mesa'),
        h('div', { class: 'link-mesa__qr' }, svgQr(link, `QR da mesa ${numero}`)),
        soNesteComputador() && h('p', { class: 'ajuda' }, AVISO_LOCAL),
        h('code', null, link),
        h('button', { class: 'botao botao--linha botao--p', type: 'button', onClick: () => copiar(link) }, icone('copiar'), 'Copiar'),
        h('button', {
          class: 'ligacao', type: 'button',
          onClick: async () => {
            if (!(await confirmar('Trocar o código da mesa?', 'O link e o QR code antigos param de funcionar. Faça isso se alguém estiver pedindo de fora.', 'Trocar código'))) return;
            try {
              await api('POST', `/api/admin/mesas/${numero}/codigo`, {});
              avisar('Código trocado. Gere o QR code de novo.');
              atualizar();
            } catch (erro) { avisar(erro.message, 'erro'); }
          },
        }, 'Trocar código')),
      ocupada && h('label', { class: 'campo' }, h('span', null, 'Mudar de mesa'),
        h('select', {
          onChange: async (e) => {
            const para = Number(e.target.value);
            if (!para) return;
            try {
              await api('POST', `/api/admin/mesas/${numero}/transferir`, { para });
              j.fechar();
              avisar(`Conta levada para a mesa ${para}.`);
              atualizar();
            } catch (erro) { avisar(erro.message, 'erro'); }
          },
        }, h('option', { value: '' }, 'Escolher mesa de destino'),
        lista.filter((x) => x.numero !== numero).map((x) => h('option', { value: x.numero }, `Mesa ${x.numero}${x.pedidos.length ? ' (ocupada: junta as contas)' : ''}`)))));

    trocar(j.pe,
      h('button', { class: 'botao botao--linha', type: 'button', onClick: () => { j.fechar(); novoPedido({ mesa: numero, aoTerminar: atualizar }); } }, icone('mais'), 'Lançar itens'),
      ocupada && h('button', { class: 'botao botao--linha', type: 'button', onClick: () => imprimir(`Conta · Mesa ${numero}`, m.pedidos) }, icone('imprimir'), 'Conta'),
      ocupada && h('button', { class: 'botao', type: 'button', onClick: () => fechar(j, m) }, 'Fechar conta'));
  }

  async function fechar(j, m) {
    const naCozinha = m.pedidos.some((p) => ['novo', 'preparo'].includes(p.status));
    if (naCozinha && !(await confirmar('Ainda tem pedido na cozinha', 'Fechar a conta mesmo assim? Os pedidos saem da fila de preparo.', 'Fechar mesmo assim'))) return;
    receber({
      titulo: `Fechar mesa ${m.numero}`,
      total: m.total,
      desconto: false,
      aoReceber: async ({ pagamento }) => {
        try {
          await api('POST', `/api/admin/mesas/${m.numero}/fechar`, { pagamento, pedidos: m.pedidos.map((p) => p.id) });
        } catch (erro) {
          avisar(erro.message, 'erro');
          if (erro.codigo !== 409) return false;
          atualizar(); // a conta mudou: mostra de novo antes de cobrar
          return 'mudou';
        }
        j.fechar();
        atualizar();
        return true;
      },
    });
  }

  raiz.append(
    h('header', { class: 'tela__topo' },
      h('div', null, h('h1', null, 'Mesas'), resumo),
      h('button', {
        class: 'botao botao--linha', type: 'button',
        onClick: async () => {
          if (soNesteComputador() && !(await confirmar('Este QR não vai abrir no celular', AVISO_LOCAL, 'Imprimir mesmo assim'))) return;
          imprimirQrs(lista);
        },
      }, icone('imprimir'), 'Imprimir QR das mesas')),
    grade);
  return { atualizar };
}

export { janela };
