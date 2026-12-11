// Notas — sugestões de temas. Cada tema tem o assunto e o que significa
// o número mais baixo (lo) e o mais alto (hi). Edite à vontade.
(function (root) {
  'use strict';

  const THEMES = [
    // gosto e vontade
    { t: 'Comidas de festa infantil', lo: 'deixava no prato', hi: 'brigaria pelo último' },
    { t: 'Lugares para passar as férias', lo: 'voltaria no primeiro dia', hi: 'nunca mais voltaria' },
    { t: 'Coisas para fazer num domingo chuvoso', lo: 'tédio total', hi: 'domingo perfeito' },
    { t: 'Profissões que você toparia ter', lo: 'nem pagando bem', hi: 'começaria amanhã' },
    { t: 'Coberturas de pizza', lo: 'tira e joga fora', hi: 'pede dobrado' },
    { t: 'Bichos para ter em casa', lo: 'nem a pau', hi: 'adotaria agora' },
    { t: 'Presentes para ganhar de amigo secreto', lo: 'troca na primeira chance', hi: 'melhor amigo secreto da vida' },
    { t: 'Superpoderes para usar no trânsito', lo: 'não ajuda em nada', hi: 'nunca mais me atraso' },
    { t: 'Jeitos de comemorar uma vitória', lo: 'nem sorriria', hi: 'carnaval fora de época' },
    { t: 'Coisas para levar numa viagem de carro longa', lo: 'só ocupa espaço', hi: 'sem isso eu não vou' },
    { t: 'Bebidas para um dia de calor', lo: 'piora o calor', hi: 'salvação' },
    { t: 'Coisas para comprar se ganhasse na loteria', lo: 'nem passaria pela cabeça', hi: 'primeira compra' },
    { t: 'Sobremesas', lo: 'dispenso', hi: 'pediria duas' },
    { t: 'Trilhas sonoras para lavar louça', lo: 'largaria a esponja', hi: 'lavaria a casa inteira' },
    { t: 'Lanches de madrugada', lo: 'melhor dormir com fome', hi: 'vale acordar para isso' },

    // medo, nojo e incômodo
    { t: 'Barulhos no meio da noite', lo: 'viro para o lado e durmo', hi: 'acordo a casa inteira' },
    { t: 'Coisas para encontrar dentro do sapato', lo: 'tiro e calço de novo', hi: 'queimo o sapato' },
    { t: 'Situações constrangedoras', lo: 'nem lembro amanhã', hi: 'lembro até hoje' },
    { t: 'Tarefas domésticas', lo: 'faço cantando', hi: 'pago para alguém fazer' },
    { t: 'Coisas que acontecem numa reunião de trabalho', lo: 'normal', hi: 'pedido de demissão' },
    { t: 'Lugares para ficar preso no elevador', lo: 'tranquilo', hi: 'pânico' },
    { t: 'Coisas que um vizinho pode fazer', lo: 'nem percebo', hi: 'chamo o síndico' },
    { t: 'Erros no grupo da família', lo: 'ninguém viu', hi: 'apaga para todos já' },
    { t: 'Criaturas para encontrar numa trilha', lo: 'tiro foto', hi: 'volto correndo' },
    { t: 'Coisas para acontecer na fila do banco', lo: 'nem levanto o olho', hi: 'vira notícia' },

    // fama e popularidade
    { t: 'Cantores e bandas', lo: 'nunca ouvi falar', hi: 'até minha avó conhece' },
    { t: 'Desenhos animados', lo: 'ninguém lembra', hi: 'marcou gerações' },
    { t: 'Times e seleções', lo: 'quem?', hi: 'todo mundo conhece' },
    { t: 'Personagens de novela', lo: 'figurante', hi: 'parou o país' },
    { t: 'Marcas de comida', lo: 'só a família do dono compra', hi: 'tem em qualquer mercado' },
    { t: 'Cidades do Brasil', lo: 'nunca ouvi falar', hi: 'todo mundo já visitou' },
    { t: 'Jogos de videogame', lo: 'ninguém jogou', hi: 'todo mundo já jogou' },
    { t: 'Memes', lo: 'só eu ri', hi: 'virou expressão' },
    { t: 'Aplicativos de celular', lo: 'baixei e apaguei', hi: 'abro mais que o WhatsApp' },
    { t: 'Brincadeiras de rua', lo: 'nunca brinquei', hi: 'brinquei a infância inteira' },

    // tamanho, peso, valor
    { t: 'Coisas que cabem no bolso', lo: 'some no bolso', hi: 'rasga a calça' },
    { t: 'Coisas caras', lo: 'trocado', hi: 'vende o carro' },
    { t: 'Animais pela velocidade', lo: 'lerdo', hi: 'nem dá para ver passando' },
    { t: 'Coisas barulhentas', lo: 'silêncio', hi: 'estoura o tímpano' },
    { t: 'Coisas quentes', lo: 'morno', hi: 'derrete metal' },
    { t: 'Coisas antigas', lo: 'saiu ontem', hi: 'do tempo dos dinossauros' },
    { t: 'Coisas que duram muito', lo: 'acaba num piscar', hi: 'dura para sempre' },
    { t: 'Coisas que dão trabalho para montar', lo: 'tira da caixa e pronto', hi: 'precisa de engenheiro' },
    { t: 'Coisas que grudam', lo: 'nem gruda', hi: 'nunca mais solta' },
    { t: 'Coisas macias', lo: 'pedra', hi: 'nuvem' },

    // pessoas e relações
    { t: 'Qualidades num colega de quarto', lo: 'tanto faz', hi: 'indispensável' },
    { t: 'Coisas para dizer num primeiro encontro', lo: 'acaba o encontro', hi: 'garante o segundo' },
    { t: 'Jeitos de pedir desculpa', lo: 'piora tudo', hi: 'perdoado na hora' },
    { t: 'Motivos para chegar atrasado', lo: 'ninguém acredita', hi: 'perdoado com abraço' },
    { t: 'Coisas para ouvir de um chefe', lo: 'arruína a semana', hi: 'melhor dia do ano' },
    { t: 'Talentos para mostrar numa festa', lo: 'esvazia a festa', hi: 'vira a atração da noite' },
    { t: 'Companhias para uma ilha deserta', lo: 'prefiro ficar sozinho', hi: 'sobrevivemos fácil' },
    { t: 'Conselhos de avó', lo: 'nunca segui', hi: 'sigo até hoje' },
    { t: 'Mensagens para receber às 3 da manhã', lo: 'desligo o celular', hi: 'valeu a pena acordar' },
    { t: 'Coisas que fazem um amigo de verdade', lo: 'qualquer um faz', hi: 'só amigo de verdade' },

    // imaginação
    { t: 'Coisas que um alienígena estranharia na Terra', lo: 'nem repararia', hi: 'iria embora na hora' },
    { t: 'Armas para uma guerra de travesseiros', lo: 'cosquinha', hi: 'nocaute garantido' },
    { t: 'Ingredientes para uma poção mágica', lo: 'poção sem graça', hi: 'poção lendária' },
    { t: 'Nomes para um barco', lo: 'afunda de vergonha', hi: 'barco mais famoso do porto' },
    { t: 'Coisas para achar no sótão de uma casa velha', lo: 'só poeira', hi: 'muda a minha vida' },
    { t: 'Planos para fugir de uma prisão de desenho animado', lo: 'pego no primeiro minuto', hi: 'fuga perfeita' },
    { t: 'Coisas que um robô doméstico deveria saber fazer', lo: 'nem precisa', hi: 'só compro se fizer' },
    { t: 'Trabalhos de um dragão aposentado', lo: 'péssima ideia', hi: 'nasceu para isso' },
    { t: 'Coisas para gritar ao saltar de paraquedas', lo: 'vergonhoso', hi: 'épico' },
    { t: 'Lugares para esconder um tesouro', lo: 'acham em 5 minutos', hi: 'ninguém nunca vai achar' },

    // ponto de vista
    { t: 'Ponto de vista de um cachorro: melhores momentos do dia', lo: 'tanto faz', hi: 'abano o rabo inteiro' },
    { t: 'Ponto de vista de um bebê: coisas assustadoras', lo: 'durmo', hi: 'choro a noite toda' },
    { t: 'Ponto de vista de um professor: desculpas para não fazer a lição', lo: 'ninguém cai', hi: 'até eu acreditei' },
    { t: 'Ponto de vista de um pirata: tesouros valiosos', lo: 'joga no mar', hi: 'mata por isso' },
    { t: 'Ponto de vista de uma planta: coisas boas da vida', lo: 'murcho', hi: 'floresço' },
    { t: 'Ponto de vista de um gato: lugares para dormir', lo: 'nem pensar', hi: 'meu trono' },
    { t: 'Ponto de vista de um vovô: invenções modernas', lo: 'coisa do demônio', hi: 'maravilha do mundo' },
    { t: 'Ponto de vista de um adolescente: coisas vergonhosas', lo: 'de boa', hi: 'quero sumir' },
    { t: 'Ponto de vista de um super-herói: ameaças', lo: 'resolvo de pijama', hi: 'preciso da equipe toda' },
    { t: 'Ponto de vista de um chef: crimes na cozinha', lo: 'perdoável', hi: 'chamem a polícia' },
    { t: 'Ponto de vista de um turista: atrações da sua cidade', lo: 'nem desço do ônibus', hi: 'volto todo ano' },
    { t: 'Ponto de vista de um fantasma: jeitos de assustar alguém', lo: 'ninguém nota', hi: 'muda de casa' },
    { t: 'Ponto de vista de uma criança de 5 anos: comidas', lo: 'cospe no prato', hi: 'pede de novo' },

    // dia a dia
    { t: 'Coisas que você faz assim que acorda', lo: 'deixo para depois', hi: 'antes de abrir o olho' },
    { t: 'Itens da mochila', lo: 'peso morto', hi: 'não saio sem' },
    { t: 'Coisas para fazer na fila do mercado', lo: 'passa o tempo devagar', hi: 'nem vi a fila andar' },
    { t: 'Desculpas para não ir a uma festa', lo: 'ninguém acredita', hi: 'irrecusável' },
    { t: 'Jeitos de gastar 50 reais', lo: 'jogado fora', hi: 'melhor investimento' },
    { t: 'Barulhos de casa', lo: 'nem escuto', hi: 'não durmo' },
    { t: 'Coisas que você esquece de levar', lo: 'nunca esqueço', hi: 'esqueço sempre' },
    { t: 'Lugares para tirar um cochilo', lo: 'impossível dormir', hi: 'apago em segundos' },
    { t: 'Coisas para fazer com uma hora livre', lo: 'desperdício', hi: 'hora perfeita' },
    { t: 'Itens da cozinha', lo: 'nunca uso', hi: 'uso todo dia' },

    // diversão e cultura
    { t: 'Filmes para ver numa sexta à noite', lo: 'durmo no começo', hi: 'vejo duas vezes' },
    { t: 'Músicas para cantar no karaokê', lo: 'esvazia a sala', hi: 'todo mundo canta junto' },
    { t: 'Jogos de tabuleiro e cartas', lo: 'fica na estante', hi: 'joga toda semana' },
    { t: 'Fantasias de Carnaval', lo: 'ninguém repara', hi: 'para o bloco' },
    { t: 'Esportes para assistir', lo: 'troco de canal', hi: 'grito com a TV' },
    { t: 'Séries para maratonar', lo: 'parei no primeiro episódio', hi: 'acabei num fim de semana' },
    { t: 'Brinquedos de parque de diversões', lo: 'para criança pequena', hi: 'sai pálido' },
    { t: 'Personagens para ter como vizinho', lo: 'mudo de prédio', hi: 'vizinho dos sonhos' },

    // natureza e mundo
    { t: 'Animais pelo tamanho', lo: 'cabe na mão', hi: 'não cabe no prédio' },
    { t: 'Lugares do mundo para conhecer', lo: 'dispenso', hi: 'sonho da vida' },
    { t: 'Climas para um fim de semana', lo: 'fico em casa', hi: 'dia perfeito' },
    { t: 'Coisas que dá para ver no céu', lo: 'nem olho para cima', hi: 'paro tudo para ver' },
    { t: 'Frutas', lo: 'deixo apodrecer', hi: 'como a caixa inteira' },
  ];

  const api = { THEMES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.NOTAS_THEMES = THEMES;
})(typeof window !== 'undefined' ? window : globalThis);
