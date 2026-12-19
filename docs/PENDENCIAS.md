# Pendências

## Perguntar para a Juliana

- [ ] Nome do adicional de R$ 3,00 que o reflexo cobriu na foto (está desligado no sistema)
- [ ] Volume do Chocolate Cremoso
- [ ] Rosquinha de nata: são 6 por R$ 2,00 mesmo?
- [ ] Quais itens aceitam adicionais (hoje: só o Trenzim Diferente)
- [ ] Taxa e área de entrega
- [ ] Endereço completo
- [ ] Horário fora de dezembro e se domingo fecha
- [ ] Sabores do suco Prats
- [ ] **Preços e produtos do empório** (os atuais são inventados, com aviso de "preço ilustrativo")
- [ ] Chave Pix
- [ ] Sanduíche de pão de queijo com mortadela e torta gelada: entram no cardápio? Por quanto?

## Testar com o celular

- [ ] **Escanear um QR de mesa** (rodar 
pm run rede, abrir o painel pelo endereço de rede, ir em Mesas). O gerador é próprio e passou nos testes, mas não foi lido por uma câmera de verdade
- [ ] Imprimir uma comanda na impressora do balcão

## Melhorar o material

- [ ] Fotos de verdade dos produtos (as atuais são recortes das fotos do cardápio plastificado)
- [ ] Logo em arquivo original (a atual foi recortada de uma foto)

## Antes de colocar no ar

- [ ] Hospedagem com HTTPS e domínio
- [ ] Senha forte no painel (`ADMIN_SENHA`)
- [ ] Apagar os pedidos de demonstração e desligar o "modo demonstração" em Ajustes
- [ ] Backup automático do arquivo de banco (`data/`)
- [ ] Revisar o texto de privacidade com o nome e o CNPJ corretos

## Proteções do site (conferir se os números servem)

Sem pagamento online, um pedido falso não custa nada a quem faz. Por isso o site tem freios,
que o painel não tem:

- Pedido de mesa só com o código do QR da mesa (dá para trocar em Mesas)
- Até 10 unidades de um item com estoque contado, por pedido
- Até 50 unidades num pedido de mesa e 200 nos outros
- Até 12 pedidos novos esperando na mesma mesa ou telefone, e 20 pedidos a cada 10 minutos por aparelho ou rede

Antes de abrir para o público vale pensar em confirmar o telefone ou cobrar adiantado nas encomendas grandes.

## Ficou fora do protótipo (orçar à parte)

- Pagamento online (Pix automático, cartão no site)
- Nota fiscal
- Envio automático de mensagem pelo WhatsApp (API oficial)
- Impressora térmica ligada direto (hoje imprime pelo navegador, em 80 mm)
- Usuários separados para balcão, cozinha e dona
