// Catálogo inicial, transcrito das fotos do cardápio (referencias/).
// Valores em centavos. Depois da primeira execução, quem manda é o banco:
// edite pelo painel, ou apague data/ para recarregar este arquivo.

const un = (preco) => [{ id: 'un', nome: '', preco }];
const tam = (...pares) => pares.map(([nome, preco], i) => ({ id: `v${i + 1}`, nome, preco }));
const escolha = (id, nome, opcoes) => ({ id, nome, opcoes });

export const CATEGORIAS = [
  // id, nome, subtitulo, area, estacao, imagem
  ['quitandas', 'Quitandas', 'Aprecie sem moderação', 'cardapio', 'balcao', 'pao-de-queijo'],
  ['trenzim', 'Trenzim Diferente', 'Saboreie com tranquilidade', 'cardapio', 'cozinha', 'sanduiche'],
  ['salgados', 'Salgados', 'Feitos aqui na Flor', 'cardapio', 'cozinha', 'quitandas'],
  ['pizzas', 'Pizzas', 'Individual ou bandeja com 4 minis', 'cardapio', 'cozinha', 'pizzas'],
  ['doces', 'Bolos e Rosquinhas', 'Gostinho de casa de vó', 'cardapio', 'balcao', 'bolo-fatia'],
  ['cafes-quentes', 'Cafés Quentes', 'Clássicos da casa', 'cardapio', 'cozinha', 'cappuccino'],
  ['cafes-gelados', 'Cafés Gelados', 'Curta a experiência', 'cardapio', 'cozinha', 'frape'],
  ['coados', 'Métodos Coados', 'Sinta a transformação do café', 'cardapio', 'cozinha', 'cappuccino'],
  ['sucos', 'Sucos', 'Naturais e prontos', 'cardapio', 'cozinha', 'sucos'],
  ['bebidas', 'Refrigerantes', 'Sempre refrescante', 'cardapio', 'balcao', 'refrigerante'],
  ['outras', 'Outras Bebidas', 'Pra seu momento ficar ainda melhor', 'cardapio', 'balcao', 'soda'],
  ['congelados', 'Congelados', 'Da nossa fábrica para o seu forno', 'loja', 'balcao', 'congelado'],
  ['queijos', 'Queijos', 'Sabores que reúnem', 'loja', 'balcao', 'pdq-aberto'],
  ['cafes-casa', 'Café para levar', 'Para coar em casa', 'loja', 'balcao', 'cappuccino'],
  ['cestas', 'Cestas e Encomendas', 'Personalizamos do seu jeito', 'loja', 'balcao', 'bolo-inteiro'],
].map(([id, nome, subtitulo, area, estacao, imagem], ordem) => ({ id, nome, subtitulo, area, estacao, imagem, ordem }));

export const ADICIONAIS = [
  ['presunto', 'Presunto', 200, 1],
  ['mucarela', 'Muçarela', 200, 1],
  ['requeijao', 'Requeijão', 200, 1],
  ['frango', 'Frango', 200, 1],
  ['calabresa', 'Calabresa', 200, 1],
  ['bacon', 'Bacon', 200, 1],
  ['carne-seca', 'Carne seca', 300, 1],
  ['a-confirmar', 'Adicional a confirmar', 300, 0], // nome ilegível na foto
].map(([id, nome, preco, ativo], ordem) => ({ id, nome, preco, ativo, ordem }));

const pao = escolha('pao', 'Qual pão?', ['Pão de queijo', 'Pão francês']);

// [categoria, id, nome, descricao, variantes, extras]
const LISTA = [
  ['quitandas', 'pao-de-queijo', 'Pão de Queijo Tradicional', '', un(160), { destaque: 1, imagem: 'pao-de-queijo' }],
  ['quitandas', 'biscoito-palito', 'Biscoito de Queijo Palito', 'Queijo minas e parmesão', un(130)],
  ['quitandas', 'biscoito-meia-lua', 'Biscoito de Queijo Meia Lua', 'Queijo minas', un(70)],
  ['quitandas', 'pdq-frango', 'Pão de Queijo com Frango e Requeijão', 'Recheado', un(250)],
  ['quitandas', 'pdq-calabresa', 'Pão de Queijo com Calabresa', 'Recheado', un(250)],
  ['quitandas', 'pdq-almondega', 'Pão de Queijo com Almôndegas', 'Recheado', un(350)],
  ['quitandas', 'pdq-carne-seca', 'Pão de Queijo com Carne Seca', 'Recheado', un(300)],
  ['quitandas', 'pdq-goiabada', 'Pão de Queijo com Goiabada', 'Recheado', un(250), { imagem: 'pdq-aberto' }],

  ['trenzim', 'crosta-crocante', 'Pão com Crosta Crocante', 'Crosta crocante de requeijão', un(900), { escolhas: [pao] }],
  ['trenzim', 'queijo-quente', 'Queijo Quente Assado', 'Queijo minas derretido e crocante', un(900), { escolhas: [pao] }],
  ['trenzim', 'misto-tradicional', 'Misto Quente Tradicional', 'Pão de forma, presunto, muçarela, orégano e requeijão', un(1000)],
  ['trenzim', 'misto-flor', 'Misto Quente Flor', 'Pão de forma, tomate, orégano, presunto, queijo, frango e requeijão', un(1350), { destaque: 1 }],
  ['trenzim', 'misto-duplo', 'Misto Quente Duplo Flor', '2 camadas de recheio: tomate, orégano, presunto, queijo, frango e requeijão', un(1800)],
  ['trenzim', 'omelete-simples', 'Omelete Simples', '2 ovos batidos', un(1000)],
  ['trenzim', 'omelete-flor', 'Omelete Flor', '3 ovos, presunto, muçarela e orégano', un(1350)],
  ['trenzim', 'omelete-especial', 'Omelete Especial Flor', '3 ovos, presunto, muçarela, orégano, tomate e frango', un(1650)],
  ['trenzim', 'ovos-mexidos', 'Ovos Mexidos', '3 ovos e tomate, com bacon ou frango', un(1550), { escolhas: [escolha('com', 'Com o quê?', ['Bacon', 'Frango'])] }],
  ['trenzim', 'sanduiche-natural', 'Sanduíche Natural Flor', 'Recheado com patê de frango', un(1200), { escolhas: [escolha('pao', 'Qual pão?', ['Pão de cebola', 'Pão de queijo', 'Pão de forma'])] }],
  ['trenzim', 'frances-chapa', 'Pão Francês na Chapa', 'Com manteiga', un(400)],
  ['trenzim', 'queijo-racleteira', 'Queijo Assado na Racleteira', 'Com toque de melado de cana ou mel', un(500), { escolhas: [escolha('calda', 'Melado ou mel?', ['Melado de cana', 'Mel'])] }],
  ['trenzim', 'pdq-da-casa', 'Pão de Queijo da Casa', '120g, recheado na hora', un(1200), { destaque: 1, imagem: 'sanduiche', escolhas: [escolha('recheio', 'Qual recheio?', ['Carne seca', 'Muçarela', 'Queijo minas'])] }],

  ['salgados', 'torta-frango', 'Torta de Frango', 'Fatia', un(1300), { destaque: 1 }],
  ['salgados', 'torta-palmito', 'Torta de Palmito', 'Fatia', un(1300)],
  ['salgados', 'torta-pao-forma', 'Torta de Pão de Forma', 'Presunto e queijo, fatia', un(800)],
  ['salgados', 'salgados-diversos', 'Salgados Diversos', 'Consulte os sabores do dia', un(950)],
  ['salgados', 'empada', 'Empada Pequena', '', un(300)],

  ...[
    ['pizza-abacaxi', 'Abacaxi com Bacon', 1700, 2100],
    ['pizza-calabresa', 'Calabresa', 1700, null],
    ['pizza-frango', 'Frango', 1700, 2100],
    ['pizza-palmito', 'Palmito', 1700, 2100],
    ['pizza-presunto', 'Presunto', 1700, 2100],
    ['pizza-marguerita', 'Marguerita', 1700, 2100],
    ['pizza-carne-seca', 'Carne Seca com Queijo Coalho', 1900, 2400],
  ].map(([id, sabor, ind, mini]) => ['pizzas', id, `Pizza de ${sabor}`, '',
    mini ? tam(['Individual', ind], ['Mini (bandeja com 4)', mini]) : tam(['Individual', ind])]),

  ['doces', 'fatia-bolo', 'Fatia de Bolo', '', tam(['Com cobertura', 800], ['Sem cobertura', 600]), { destaque: 1, imagem: 'bolo-fatia' }],
  ['doces', 'rosquinha-queijo', 'Rosquinha de Queijo', '3 unidades', un(500), { imagem: 'rosquinhas' }],
  ['doces', 'rosquinha-coco', 'Rosquinha de Coco', '3 unidades', un(600)],
  ['doces', 'rosquinha-nata', 'Rosquinha de Nata', '6 unidades', un(200)],

  ['cafes-quentes', 'espresso', 'Café Espresso', '', tam(['Simples 30ml', 650], ['Duplo', 900])],
  ['cafes-quentes', 'carioca', 'Carioca', '50ml', un(700)],
  ['cafes-quentes', 'americano', 'Americano', '100ml', un(750)],
  ['cafes-quentes', 'macchiato', 'Macchiato', '80ml', un(800)],
  ['cafes-quentes', 'latte', 'Latte', '160ml', un(1200)],
  ['cafes-quentes', 'flat-white', 'Flat White', '160ml', un(1100)],
  ['cafes-quentes', 'cappuccino-italiano', 'Cappuccino Italiano', '210ml', un(1400)],
  ['cafes-quentes', 'cappuccino-brasileiro', 'Cappuccino Brasileiro', '210ml', un(1400)],
  ['cafes-quentes', 'cappuccino-tradicional', 'Cappuccino Tradicional', '', un(1400)],
  ['cafes-quentes', 'gota-energia', 'Gota de Energia', 'Espresso quente com whey', un(1600)],
  ['cafes-quentes', 'doce-carinho', 'Doce Carinho', 'Café com chantilly, 60ml', un(1100)],
  ['cafes-quentes', 'flor-chocolate', 'Flor de Chocolate', 'Cappuccino com Nutella, 210ml', un(1500)],
  ['cafes-quentes', 'flor-cerrado', 'Flor do Cerrado', 'Cappuccino com doce de leite, 280ml', un(1500), { destaque: 1, imagem: 'cappuccino' }],
  ['cafes-quentes', 'flor-belga', 'Flor Belga', 'Mocha com chocolate belga, 280ml', un(1400)],
  ['cafes-quentes', 'por-do-sol', 'Pôr do Sol Mineiro', 'Mocha caramelo, 280ml', un(1400)],
  ['cafes-quentes', 'chocolate-cremoso', 'Flor Quente de Chocolate', 'Chocolate cremoso', un(1300)],
  ['cafes-quentes', 'achocolatado-vovo', 'Achocolatado da Vovó', 'Chocolate quente tradicional, 280ml', un(1100)],
  ['cafes-quentes', 'babychino', 'Babychino', 'Espuma de leite com chocolate e granulado', un(800)],

  ['cafes-gelados', 'nevada-oreo', 'Flor Nevada Óreo', 'Frapê especial de Óreo', tam(['240ml', 1500], ['320ml', 1800]), { destaque: 1, imagem: 'frape' }],
  ['cafes-gelados', 'nevada-cappuccino', 'Flor Nevada Cappuccino', 'Frapê de cappuccino', tam(['240ml', 1500], ['320ml', 1800])],
  ['cafes-gelados', 'affogato', 'Flor Delicada', 'Affogato', un(2000)],
  ['cafes-gelados', 'iced-coffee', 'Café da Tarde na Varanda', 'Iced coffee, 320ml', un(1300)],
  ['cafes-gelados', 'chocobom', 'Abraço Gelado', 'Frapê Chocobom', tam(['240ml', 1500], ['320ml', 1800])],
  ['cafes-gelados', 'gota-gelada', 'Gota de Energia Refrescante', 'Espresso gelado com whey', un(1800)],
  ['cafes-gelados', 'espresso-tonica', 'Espresso Tônica', 'Espresso e água tônica', un(1600)],

  ['coados', 'prensa', 'Prensa Francesa', '', tam(['150ml', 800], ['300ml', 1300])],
  ['coados', 'v60', 'V60', '', tam(['Simples', 1100], ['Com mel', 1400])],
  ['coados', 'clever', 'Clever', 'Imersão com leveza', tam(['Simples', 800], ['Duplo', 1300])],

  ['sucos', 'laranja', 'Suco Natural de Laranja', '', tam(['300ml', 1200], ['Jarra 500ml', 1400], ['Jarra 1L', 2700]), { imagem: 'sucos' }],
  ['sucos', 'suco-verde', 'Suco Verde', '300ml', un(1600)],
  ['sucos', 'limonada', 'Limonada Suíça', '300ml', un(1000), { imagem: 'limonada' }],
  ['sucos', 'maracuja', 'Suco Natural de Maracujá', '300ml', un(1000)],
  ['sucos', 'kapo', 'Kapo Del Valle', '200ml', un(300)],
  ['sucos', 'del-valle', 'Del Valle', '', tam(['Lata 290ml', 490], ['1L', 990])],
  ['sucos', 'prats', 'Suco Prats', 'Consulte os sabores', tam(['300ml', 800], ['900ml', 1650])],
  ['sucos', 'prats-uva', 'Suco Prats Uva', '300ml', un(900)],

  ['bebidas', 'coca', 'Coca-Cola', '', tam(['Mini 200ml', 300], ['Lata 220ml', 350], ['Lata 310ml', 450], ['600ml', 600], ['2L', 1300])],
  ['bebidas', 'coca-zero', 'Coca-Cola Zero Açúcar', '1L', un(850)],
  ['bebidas', 'coca-cafe', 'Coca-Cola com Café', '220ml', un(350)],
  ['bebidas', 'fanta', 'Fanta', '', tam(['Lata 220ml', 350], ['Lata 310ml', 450], ['1L', 700], ['2L', 1000])],
  ['bebidas', 'sprite', 'Sprite', '', tam(['Lata 220ml', 350], ['Lemon Fresh 510ml', 500], ['2L', 1300])],
  ['bebidas', 'mate-couro', 'Mate Couro', '250ml', un(250)],
  ['bebidas', 'mineiro', 'Guaraná Mineiro', '2L', un(950)],

  ['outras', 'agua', 'Água Mineral', '', tam(['Sem gás', 250], ['Com gás', 300])],
  ['outras', 'agua-coco', 'Água de Coco', '', tam(['220ml', 350], ['1L', 1500])],
  ['outras', 'chocomil', 'Chocomil', '200ml', un(200)],
  ['outras', 'todynho', 'Todynho', '200ml', un(400)],
  ['outras', 'monster', 'Energético Monster', '', un(1100)],
  ['outras', 'powerade', 'Powerade', '', un(560)],
  ['outras', 'tonica', 'Schweppes Tônica', '', un(400)],
  ['outras', 'soda-italiana', 'Soda Italiana', '300ml', un(1300), { imagem: 'soda' }],

  // Loja (empório): preços ILUSTRATIVOS até a Flor enviar a tabela.
  ['congelados', 'cong-tradicional', 'Pão de Queijo Congelado Tradicional', 'Pacote de 1 kg, direto para o forno', un(3200), { exemplo: 1, estoque: 24, destaque: 1, imagem: 'congelado' }],
  ['congelados', 'cong-recheado', 'Pão de Queijo Congelado Recheado', 'Pacote de 1 kg', un(3800), { exemplo: 1, estoque: 12, escolhas: [escolha('sabor', 'Qual sabor?', ['Frango e requeijão', 'Calabresa', 'Goiabada'])] }],
  ['congelados', 'cong-biscoito', 'Biscoito de Queijo Congelado', 'Pacote de 500 g', un(1900), { exemplo: 1, estoque: 10 }],
  ['queijos', 'queijo-meia-cura', 'Queijo Minas Meia Cura', 'Peça de aproximadamente 1 kg', un(4800), { exemplo: 1, estoque: 8, destaque: 1 }],
  ['queijos', 'queijo-fresco', 'Queijo Minas Frescal', 'Peça de aproximadamente 500 g', un(2400), { exemplo: 1, estoque: 6 }],
  ['cafes-casa', 'cafe-250', 'Café Especial Torrado', 'Pacote de 250 g', tam(['Moído', 2800], ['Em grãos', 2800]), { exemplo: 1, estoque: 15 }],
  ['cestas', 'cesta-cafe', 'Cesta de Café da Manhã', 'Montamos com o que você escolher', un(12000), { exemplo: 1, destaque: 1, imagem: 'paes' }],
  ['cestas', 'box-flor', 'Box Presente Flor', 'Quitandas, café e um mimo', un(6500), { exemplo: 1, imagem: 'quitandas' }],
  ['cestas', 'bolo-inteiro', 'Bolo Inteiro', 'Sob encomenda', un(4500), { exemplo: 1, imagem: 'bolo-inteiro' }],
  ['cestas', 'torta-gelada', 'Torta Gelada de Pão de Forma', 'Inteira, sob encomenda', un(8500), { exemplo: 1, imagem: 'bolo-limao' }],
];

export const PRODUTOS = LISTA.map(([categoria, id, nome, descricao, variantes, extra = {}], ordem) => ({
  id,
  categoria_id: categoria,
  nome,
  descricao,
  variantes,
  escolhas: extra.escolhas ?? [],
  aceita_adicionais: categoria === 'trenzim' ? 1 : 0,
  imagem: extra.imagem ?? null,
  destaque: extra.destaque ?? 0,
  estoque: extra.estoque ?? null,
  preco_exemplo: extra.exemplo ?? 0,
  ordem,
}));

const faixa = (abre, fecha) => [abre, fecha];
const semana = (dias, horario) => Object.fromEntries(dias.map((d) => [d, horario]));

export const AJUSTES = {
  nome: 'Flor Alimentos',
  whatsapp: '5537998619478',
  instagram: 'floralimentos',
  endereco: 'Campos Altos/MG',
  chavePix: '',
  taxaEntrega: 300,
  mesas: 10,
  // Aceita pedido a qualquer hora, para a apresentação. Desligar em produção.
  modoDemonstracao: true,
  horarios: {
    // 0 = domingo. null = fechado.
    normal: { 0: null, ...semana([1, 2, 3, 4, 5], faixa('06:00', '18:00')), 6: faixa('06:00', '12:00') },
    entregaDias: [1, 2, 3, 4, 5, 6],
    especial: {
      nome: 'Dezembro: abertos todos os dias',
      de: '2026-12-01',
      ate: '2026-12-31',
      dias: { 0: faixa('08:00', '18:30'), ...semana([1, 2, 3, 4, 5], faixa('06:00', '18:30')), 6: faixa('07:00', '18:30') },
      entregaDias: [1, 2, 3, 4, 5],
    },
  },
};
