// Folha de contato: todos os pictogramas do índice com a palavra e a categoria, para conferir de olho.
const indice = await (await fetch('/ilha/simbolos/indice.json')).json();
const folha = document.getElementById('folha');
for (const s of indice) {
  const f = document.createElement('figure');
  const i = document.createElement('img'); i.src = '/ilha/simbolos/' + s.arquivo; i.alt = s.palavra;
  const c = document.createElement('figcaption');
  const b = document.createElement('b'); b.textContent = s.palavra;
  c.append(b, s.categoria + ' ' + s.arasaac);
  f.append(i, c); folha.append(f);
}
