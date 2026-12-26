# Notas

Jogo cooperativo para jogar presencialmente, cada pessoa no seu celular.

1. Quem cria a sala escolhe a faixa das cartas (por exemplo, de 1 a 100) e passa o código para o pessoal.
2. Cada rodada sorteia um número diferente para cada pessoa. Segure a carta para espiar o seu.
3. Quem criou a sala escolhe um tema (sugestões do app, temas importados ou um escrito na hora).
4. Cada um fala algo do tema que "vale" o seu número. Por exemplo, no tema "Coisas pesadas", quem tem 95 diz "um caminhão".
5. Coloquem os celulares em fila na mesa, do menor para o maior, sem falar números.
6. Cada um toca em **Virar carta**, de uma ponta da fila até a outra. O número aparece grande e colorido, do azul (baixo) ao vermelho (alto).

O app não sabe onde cada celular está na mesa: quem confere a fila é o grupo. Se virarem um por vez seguindo a fila do menor para o maior, a lista "Ordem em que viraram" marca com ✕ todo número menor que o anterior.

## Temas próprios

Na tela inicial, toque em **Importar meus temas** e cole uma linha por tema:

```
Coisas pesadas | levinho | pesadíssimo
```

Também dá para abrir um arquivo `.txt`. Os temas ficam salvos só naquele celular.

Para converter um PDF de temas no formato "tema / rótulo baixo / rótulo alto / 1 / 100":

```
pip install pymupdf
python tools/pdf-para-temas.py temas.pdf > meus-temas.txt
```

## Como funciona

É um site 100% estático (serve no GitHub Pages). A partida não mora em nenhum celular específico: é um log de eventos que todos os aparelhos da sala guardam e trocam entre si pela [biblioteca de salas da Igoteca](https://github.com/igorcruzf/academia_boardgame_backend) (`vendor/salas.js`), usando o retransmissor da Igoteca e dois brokers MQTT públicos ao mesmo tempo. Por isso:

- **fechar a aba ou o navegador não tira ninguém do jogo**: abrindo o site de novo aparece "Voltar para a sala";
- entrar com o mesmo nome em outro celular pergunta "é você?" e continua de onde parou;
- quem organiza pode sair: a próxima pessoa que chegou assume;
- quem some por mais de um minuto fica "ausente" e o jogo não fica esperando por essa pessoa;
- na aba **Mesa**, dá para votar e tirar alguém: sai com os votos de metade da mesa (pelo menos 2). É por ela também que quem organiza encerra a rodada e volta para a espera.

As sugestões de tema saem dos temas do celular de quem organiza a rodada (inclusive os importados).

| Arquivo | O que faz |
|---|---|
| `game.js` | Regras, sorteio e o que cada celular pode ver |
| `vendor/salas.js` | Biblioteca de salas (cópia de `lib/dist/salas.js` do repositório do backend) |
| `app.js` | Telas |
| `/base.js`, `/mesa.js` e `/avatar.js` | Da [Igoteca](https://github.com/igorcruzf/igorcruzf.github.io), iguais para todos os jogos: a sala, os toques e a arrumação da tela; a aba **Mesa**; o avatar de cada pessoa |
| `themes.js` | Sugestões de tema (edite à vontade) |
| `tools/pdf-para-temas.py` | Converte um PDF de temas para importação |

## Rodar localmente

```
npm start    # http://localhost:3100
npm test     # regras do jogo
```

`/base.js`, `/mesa.js` e `/avatar.js` vêm da pasta `igorcruzf.github.io`, se ela estiver ao lado desta, ou do site.
