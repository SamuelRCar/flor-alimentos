# Flor Alimentos: site de pedidos e painel

Protótipo da Nexo para a Flor Alimentos (Campos Altos/MG): cafeteria, quitandas e empório.

## Como rodar

Precisa do [Node.js](https://nodejs.org) 24 ou mais novo. Não há nada para instalar (`npm install` não é necessário).

```powershell
npm start
```

| O quê | Endereço |
|---|---|
| Site do cliente | http://localhost:3000 |
| Painel | http://localhost:3000/painel |
| Pedido pela mesa | copie o link na aba **Mesas** do painel (leva o código da mesa) |

Senha do painel no computador local: `flor1234`.

Na primeira vez, o sistema cria um **histórico de demonstração** (75 dias de pedidos fictícios) para o painel não abrir vazio.

Se o PowerShell disser que `node` ou `npm` não existe, use o caminho completo:

```powershell
& "C:\Program Files\nodejs\node.exe" src/server.js
```

### Outros comandos

| Comando | Faz |
|---|---|
| `npm run rede` | Libera na rede Wi-Fi, para testar no celular. Mostra o endereço e gera uma senha nova |
| `npm run zerar` | Apaga os dados e começa de novo |
| `npm test` | Roda os testes |

Variáveis opcionais: `PORT`, `HOST`, `DADOS` (pasta do banco), `ADMIN_SENHA` (senha do painel) e
`HOSTS` (domínios aceitos na hospedagem, ex.: `flor.com.br`).

## Mostrar para a cliente (roteiro de 5 minutos)

1. Abra o site no celular e monte um pedido de entrega.
2. No computador, deixe o painel aberto na aba **Cozinha**: o pedido aparece com som.
3. Toque em **Começar** e **Pronto**: o celular do cliente atualiza sozinho.
4. No **Balcão**, receba o pagamento e abra o **Caixa do dia**.
5. Em **Hoje**, marque um item como acabou: ele some do site na hora.
6. Em **Mesas**, mostre o QR da mesa (rodando com `npm run rede`) e peça pelo celular.
7. Cozinha lotada? O botão **Site no ar**, no menu do painel, pausa os pedidos.
8. Termine na **Visão geral**: faturamento, ticket médio e gráficos.

## Pastas

```
src/       servidor, banco, regras de pedido, estatísticas
public/    site (js/site), painel (js/painel), estilos e imagens
test/      testes da API e das regras
docs/      plano, design, dados coletados e pendências
referencias/  fotos do cardápio impresso
```

## Antes de usar de verdade

Veja [docs/PENDENCIAS.md](docs/PENDENCIAS.md). Em resumo: confirmar preços e dados com a
Juliana, trocar as fotos, apagar a demonstração, definir senha forte e hospedar com HTTPS.
