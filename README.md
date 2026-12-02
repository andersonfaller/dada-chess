# Dada Chess

Xadrez contra o **Stockfish** dentro de uma colagem dadaísta que nunca fica parada.

Nenhuma palavra na tela: o tabuleiro é uma "colagem segundo as leis do acaso" (à la Hans Arp),
as peças são objetos achados (botões, plaquinhas enferrujadas, papel rasgado, fatias de madeira,
tampinhas de garrafa) e o resto da tela é preenchido por recortes de jornal com tipografia
"grega" ilegível, olhos em retícula, rotorrelevos de Duchamp, uma roda de bicicleta, engrenagens
à Picabia, linhas vermelhas, fita crepe e um metrônomo com um olho (Man Ray) que bate enquanto o
Stockfish pensa. Cada lance faz a colagem inteira tremer, e ela se recompõe aos poucos, por acaso.
Toda a arte é gerada proceduralmente a cada visita — nunca há duas colagens iguais.

## Como jogar

Sirva a pasta por HTTP (o motor roda num Web Worker com WebAssembly, que não funciona via `file://`):

```sh
python3 -m http.server 8000
# abra http://localhost:8000
```

Qualquer servidor estático serve (GitHub Pages, Netlify, `npx serve` …). Não há etapa de build.

Mova as peças clicando (origem → destino) ou arrastando. Na promoção, as quatro peças aparecem
em leque sobre a casa: toque na escolhida.

### Controles (só símbolos)

| Objeto | O que faz |
| --- | --- |
| Disco de papel com seta circular vermelha | Nova partida (a colagem é reembaralhada) |
| Botão de costura com o rei (vermelho = brancas, preto = pretas) | Troca a sua cor e começa de novo; o tabuleiro gira |
| Dado | Dificuldade de 1 a 6 pontos. Clique sobe; botão direito, roda do mouse ou setas descem/sobem |
| Corneta de gramofone | Liga/desliga o som (um X vermelho costurado = mudo) |
| Foto com cantoneiras | Tela cheia (as cantoneiras se viram para dentro para sair) |
| Metrônomo com olho | Não é botão: balança enquanto o Stockfish pensa |

Sinais no tabuleiro: pontos de carvão = casas possíveis; laço de lápis vermelho = captura;
linha vermelha = último lance; mancha de tinta vermelha = xeque. Peças capturadas voam para
fora do tabuleiro e passam a fazer parte da colagem. No xeque-mate o rei tomba, as peças
vencedoras pulam e chove confete (ou cinzas, se você perdeu).

### Dificuldade

| Dado | Stockfish |
| --- | --- |
| 1 | Skill 0, profundidade 1 — e 30 % dos lances entregues ao puro acaso |
| 2 | Skill 3, profundidade 2 — 10 % de acaso |
| 3 | Skill 6, profundidade 5 |
| 4 | Skill 10, profundidade 8 |
| 5 | Skill 15, profundidade 12 |
| 6 | Força total, 1,6 s por lance |

Cor, dificuldade, som e a partida em andamento ficam salvos no navegador.

## Detalhes

- Layout responsivo: o tabuleiro ocupa o maior quadrado possível; os controles ficam na faixa
  ao lado (paisagem) ou abaixo (retrato), e a arte preenche todo o resto. Redimensionar ou girar
  o aparelho refaz a colagem sem perder a partida.
- Tudo é pintado uma vez em `<canvas>` e depois convertido em imagens estáticas; a animação
  só mexe em `transform`, com camadas de composição ativadas apenas enquanto algo se move.
- Respeita `prefers-reduced-motion`. Os controles são botões acessíveis por teclado, com
  rótulos para leitores de tela (invisíveis), e os lances são anunciados numa região `aria-live`.
- Instalável como app (manifest com `display: fullscreen`).

## Estrutura

```
index.html            página única
css/style.css
js/main.js            layout, partida, motor, confete
js/board.js           tabuleiro, peças, entrada, animações dos lances
js/art.js             a colagem ao redor (e o olho, o metrônomo, a mão…)
js/controls.js        controles simbólicos
js/pieces.js          peças: glifos carimbados sobre materiais
js/paint.js           papéis, jornal, rasgos, tinta, retícula
js/anim.js            molas e tweens num único requestAnimationFrame
js/engine.js          Stockfish no Worker
js/sound.js           sons sintetizados (WebAudio)
vendor/               Stockfish 18 lite (WASM) e chess.js
```

## Créditos e licenças

- [Stockfish.js](https://github.com/nmrugg/stockfish.js) 18 lite single-thread — GPLv3
  (`vendor/stockfish/COPYING.txt`).
- [chess.js](https://github.com/jhlywa/chess.js) 1.4 — BSD-2-Clause (`vendor/chess/LICENSE`).
- Toda a arte, as peças e os sons são gerados por código neste repositório.
