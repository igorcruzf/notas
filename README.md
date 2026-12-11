# Notas

Jogo cooperativo para jogar presencialmente, cada pessoa no seu celular.

1. Quem cria a sala escolhe a faixa das cartas (por exemplo, de 1 a 100) e passa o código para o pessoal.
2. Cada rodada sorteia um número diferente para cada pessoa. Segure a carta para espiar o seu.
3. Quem criou a sala escolhe um tema (sugestões do app, temas importados ou um escrito na hora).
4. Cada um fala algo do tema que "vale" o seu número. Por exemplo, no tema "Coisas pesadas", quem tem 95 diz "um caminhão".
5. Coloquem os celulares em fila na mesa, do menor para o maior, sem falar números.
6. Cada um toca em **Virar carta**, de uma ponta da fila até a outra. O número aparece grande e colorido, do azul (baixo) ao vermelho (alto).

O app não sabe onde cada celular está na mesa: quem confere a fila é o grupo. Se virarem um por vez seguindo a fila, a lista "Ordem em que viraram" marca com ✕ todo número menor que o anterior.

## Temas próprios

Em **Criar sala > Importar meus temas**, cole uma linha por tema:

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

É um site 100% estático (serve no GitHub Pages). Quem cria a sala hospeda a partida no próprio navegador, e os outros celulares se conectam direto nele via WebRTC ([PeerJS](https://peerjs.com/), usando o servidor público de sinalização deles). Por isso **quem criou a sala precisa deixar a página aberta** durante o jogo. Se essa pessoa recarregar a página, a sala volta sozinha.

| Arquivo | O que faz |
|---|---|
| `game.js` | Regras, sorteio e o que cada celular pode ver |
| `net.js` | Conexão entre os celulares (a mesma do Sem eco) |
| `app.js` | Telas |
| `themes.js` | Sugestões de tema (edite à vontade) |
| `tools/pdf-para-temas.py` | Converte um PDF de temas para importação |

## Rodar localmente

```
npm start    # http://localhost:3100
npm test     # regras do jogo
```
