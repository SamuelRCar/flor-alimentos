# Flor Alimentos · Plano do protótipo

Cliente: Flor Alimentos (Juliana), Campos Altos/MG. Feito pela Nexo.
Situação: protótipo para apresentar. Contrato ainda não assinado.

## Objetivo

Um site onde o cliente pede pelo celular e um painel onde a equipe recebe,
prepara, cobra e acompanha os números. Visual seguindo o cardápio impresso.

## Decisões

| Tema | Decisão | Motivo |
|---|---|---|
| Tecnologia | Node (sem nenhuma dependência) + SQLite embutido + HTML/CSS/JS puro | Roda sem instalar pacote, fácil de outra pessoa ajustar |
| Tempo real | Server-Sent Events | Pedido aparece na cozinha e no balcão sem atualizar a página |
| Preços | Calculados sempre no servidor | O navegador do cliente nunca define quanto custa |
| Valores | Guardados em centavos (inteiro) | Evita erro de arredondamento |
| Visual | Marrom, amarelo e creme do cardápio; Lobster Two + Libre Franklin | Mesma linha que a Flor já usa |
| Padrão Nexo | Mesmo fluxo do site do açaí (barra inferior, janela do produto, carrinho com entrega/retirada, envio pelo WhatsApp) | É o padrão já usado com outro cliente |

## Site do cliente

1. **Início**: marca, slogan, aberto/fechado, destaques do dia, atalhos, encomendas.
2. **Cardápio**: busca, categorias, produtos com tamanhos, escolhas, adicionais e observação.
3. **Loja** (empório): congelados, queijos, cafés, cestas. Itens de exemplo marcados.
4. **Carrinho**: entrega, retirada ou mesa; dados; pagamento; envio.
5. **Meu pedido**: acompanhar o andamento em tempo real.
6. **A Flor**: horários, endereço, WhatsApp, Instagram, privacidade.
7. **Mesa**: `?mesa=3` abre o cardápio já ligado à mesa.

## Painel administrativo

1. **Visão geral**: faturamento, ticket médio, pedidos, gráficos, mais vendidos.
2. **Balcão**: todos os pedidos, pagamento, novo pedido manual, impressão.
3. **Cozinha**: só o que precisa preparar, sem valores.
4. **Mesas**: livres/ocupadas, comanda, lançar itens, fechar conta.
5. **Hoje**: o que tem e o que acabou, com quantidade opcional.
6. **Cardápio**: criar, editar, pausar produtos e preços.
7. **Empório**: produtos, estoque e pedidos da loja.
8. **Ajustes**: horários, horário especial, taxa de entrega, mesas, dados de demonstração.

## Etapas

- [x] 1. Base: identidade, imagens, banco, catálogo, regras de pedido
- [x] 2. API, login, tempo real e testes
- [x] 3. Site do cliente
- [x] 4. Painel administrativo
- [x] 5. Testes no navegador (celular e computador)
- [x] 6. Revisão de segurança, design e acessibilidade (Opus: 10 achados, todos corrigidos)
- [ ] 7. Rodadas de melhoria: busca e caixa do dia, QR das mesas, pausar o site, tempo de espera
- [ ] 8. Documentação e entrega

## Onde usar o Opus

Só onde um segundo olhar mais forte paga o custo (gasta mais do limite):

1. **Revisão de segurança e regras de negócio** (depois da etapa 5): um único
   revisor Opus, só leitura, em `src/`. É onde um erro custa dinheiro ou expõe dados.
2. Antes de ir para produção (fora do protótipo): arquitetura de hospedagem,
   pagamento online e backup.

O resto (telas, textos, ajustes) segue no modelo atual, um agente só.

## Como saber que funcionou

- Testes automáticos (`npm test`) passando.
- Um pedido feito no site aparece na cozinha e no balcão, é pago e entra no faturamento.
- Telas conferidas em 390px e 1366px, sem erro no console.
- Item marcado como esgotado não pode ser pedido, nem forçando a API.

## Fora do escopo do protótipo

Pagamento online real, emissão de nota fiscal, integração automática com a API do
WhatsApp, impressora térmica dedicada, publicação em servidor e domínio.
