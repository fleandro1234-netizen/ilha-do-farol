# Exemplo em 3D (descartável)

Uma cena só da Ilha do Farol em 3D, para avaliar se o jogo deve seguir por esse caminho. Não faz parte do jogo: pode
ser apagada inteira sem mexer em mais nada. O jogo de verdade fica em `../jogo/`.

- `index.html`, `estilo.css`: a tela e os botões. `cena.js`: câmera, toque, passeio do Lume e movimento parado.
  `pecas.js`: a ilha, o farol, as conchas e o Lume, feitos por código a partir das figuras de `../jogo/img/`.
  `aviso.js`: mostra "o 3D não abriu" e a volta ao jogo quando o aparelho não desenha 3D.
- Nada é guardado no aparelho, nada é enviado, nenhum endereço de fora é chamado.
- Medir no aparelho: abrir com `?medir=1` no fim do endereço (mostra os quadros por segundo).
- Calma: a câmera só se mexe quando alguém pede; nada pisca rápido; "Parar o movimento" para tudo; quem pede menos
  movimento nas configurações do aparelho já abre com a cena parada.

## three.js

`lib/three-0.186.1.min.js` é o three.js 0.186.1 (licença MIT em `lib/LICENCA-three.txt`) só com as peças usadas aqui,
montado com `bun build entrada.js --minify --format=esm --target=browser`. O `entrada.js` reexporta de `three` os nomes
importados em `cena.js` e `pecas.js`, e `mergeGeometries` de `three/addons/utils/BufferGeometryUtils.js`.
Pacote do npm conferido: `sha512-blFeqb49wRCSGUGj7gtpfnSGHy2lwDk94RhUmS1c/hTby70kvChbWpkJ4Pm1390LqzzvTmzgXKHPEafJwCb8jA==`.

Fonte Lexend: licença OFL em `fontes/OFL.txt`.
