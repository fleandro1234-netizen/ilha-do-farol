// O que o sw.js do jogo (docs/jogo) tem de diferente do da 0.4.2 desde a 0.4.5: o nome do cache e, na instalação, cada
// arquivo pedido à rede. As falas mudaram sem mudar de nome, e o GitHub Pages deixa o navegador usar a cópia por 10 min:
// sem isso, quem usou o jogo pouco antes da troca guardaria a voz velha dentro do cache novo.
export function swDoJogo(da042) {
  const trocas = [
    ["'ilha-farol-0.4.2'", "'ilha-farol-0.4.5'"],
    ["self.addEventListener('install', ev => {", '// ao instalar, pede cada arquivo à rede: o áudio mudou sem mudar de nome, e a cópia de até 10 min do navegador traria a voz velha\n'
      + "const daRede = lista => lista.map(u => new Request(u, { cache: 'reload' }));\n\nself.addEventListener('install', ev => {"],
    ['c.addAll(ARQUIVOS)', 'c.addAll(daRede(ARQUIVOS))'],
    ["c.addAll(Object.values(mapa).map(f => './img/' + f))", "c.addAll(daRede(Object.values(mapa).map(f => './img/' + f)))"],
    ["c.addAll([...new Set(Object.values(falas).map(a => './audio/' + a.f))])", "c.addAll(daRede([...new Set(Object.values(falas).map(a => './audio/' + a.f))]))"],
  ];
  return trocas.reduce((t, [de, para]) => {
    if (t.split(de).length !== 2) throw new Error('o sw.js da 0.4.2 não tem uma vez só: ' + de);
    return t.replace(de, () => para);
  }, da042);
}
