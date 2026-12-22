# Ilha do Farol

Roteiro de um jogo terapêutico para crianças autistas de 4 a 10 anos. A criança ajuda um polvinho a reacender o farol de uma ilha; cada lugar da ilha treina uma habilidade que a terapia já usa, e cada sessão termina com uma missão para fazer fora da tela, com um adulto.

**Leitura online:** https://fleandro1234-netizen.github.io/ilha-do-farol/

Situação: roteiro na versão 2. O app em uso é a **Ilha do Farol V2** (pasta `ilha/`), em https://ilha-do-farol.pages.dev/: uma ilha de ferramentas que o adulto liga para cada criança (Eu Preciso, Minha Rotina, Meu Tempo, Meu Tesouro, Minha Voz, Como Estou, Minhas Histórias, Passo a Passo e Minhas Escolhas). O protótipo de homologação 0.4.2 (os oito lugares da ilha) ficou na etiqueta `ilha-0.4.2`; o endereço antigo, https://fleandro1234-netizen.github.io/ilha-do-farol/jogo/, serve esse jogo com a voz regravada e o conserto do som (0.4.6). O app ainda não foi testado com crianças; as práticas citadas têm evidência, o app ainda não.

## Ilha do Farol V2 (`ilha/`)

App web instalável, sem servidor de dados e sem conta: tudo fica no aparelho (IndexedDB) e funciona sem internet depois da primeira abertura. Módulos ES sem etapa de build, publicados no Cloudflare Pages.

- Testes: `npm test` (regras, sem tela) e o robô de aceite em `testes/aceite/` (no navegador, servidor local na porta 8830).
- Publicar: `pwsh ferramentas/publicar.ps1` confere (testes, varredura de segurança, `ilha/` sem mudança solta); com `-Subir`, sobe a pasta `ilha/`.
- Falas gravadas: `node ferramentas/catalogo_falas.mjs` gera o catálogo (as frases fixas e as de fábrica das ferramentas) para a esteira de voz, que grava em `ilha/audio/`. Frase mudada pelo adulto cai na voz do aparelho ou na gravação que o adulto fizer no editor.

## Endereço antigo (`docs/jogo/`)

Desde 11/12/2026 serve de novo o jogo com sessão guiada (de 03/12 a 11/12 foi uma página de aviso). É a 0.4.2 com as falas regravadas em 21/12/2026 (0.4.5, que muda só a voz e o jeito de guardar os arquivos novos no aparelho: o `sw.js` pede cada um à rede) e, desde a 0.4.6 (22/12/2026), com o conserto do som: onde o volume do elemento de áudio funciona (Android e computador), a voz e os efeitos tocam só por elementos de áudio, sem o Web Audio; no iPad há um elemento de reserva para quando o Web Audio para. Se a internet cair no meio da atualização, a cópia guardada para uso sem internet continua sendo a anterior, completa. As versões 0.4.3 e 0.4.4 foram os testes desse conserto, no endereço de teste.

## Como atualizar

A fonte única é `fonte/roteiro.html`. Depois de editar:

```
python gerar_site.py
```

O script gera `docs/index.html` (servido pelo GitHub Pages) e atualiza a cópia da Área de Trabalho. Ele recusa gerar se encontrar travessão no texto.

## Jogo com sessão guiada (`docs/jogo/`, versão 0.4.6; a 0.4.2 tem a etiqueta `ilha-0.4.2`)

Aplicativo web instalável, sem servidor e sem conta: tudo fica no aparelho (localStorage) e funciona sem internet depois da primeira abertura (`sw.js`).

- `arte.js`: desenho provisório em SVG.
- `app.js`: motor da sessão, escada de ajuda, registro e área do adulto.
- `lugares.js`: os oito lugares da ilha, cada um com as próprias telas e tarefas.
- Fotos das Histórias Minhas ficam no IndexedDB do aparelho, nunca no localStorage.
- `img/arte.json`: mapa das imagens definitivas (geradas por IA). Quando uma chave existe, a imagem entra no lugar do desenho provisório.
- `audio/falas.json`: mapa das falas gravadas, `{ chave: { f, t, q, d } }`. A chave sai do texto e de quem fala (`chaveFala` em `app.js`), então frase nova ou alterada cai na voz do aparelho em vez de tocar um áudio errado. Os MP3 ficam em `audio/v/`.
- Voz: uma só para todas as falas, criada no ElevenLabs a partir da voz de uma pessoa real, com autorização dela (clone instantâneo, modelo `eleven_multilingual_v2`). A lista completa sai na área do adulto, aba Aparelho, com a coluna de gravada ou não.
- Para regravar depois de mudar um texto: `node extrair_falas.js`, `python gravar_eleven.py tudo` e `python gravar_eleven.py publicar` (scripts em `vozes/`; a chave da API fica fora do repositório).
- Ao mudar arquivos do jogo, subir a versão em `VERSAO` (`app.js`) e em `CACHE` (`sw.js`).
- Teste local: `python -m http.server 8830 --directory docs` e abrir `http://localhost:8830/jogo/`.

## Arte (`arte/`)

Toda a arte vem de IA de imagem e passa por `arte/processar.py`. A ficha de cada peça está em `arte/lote.json`, o resultado de cada geração em `arte/gerados.json`, e o passo a passo em `arte/LEIA-ME.md`. Os originais ficam em `arte-fonte/`, fora do git.
