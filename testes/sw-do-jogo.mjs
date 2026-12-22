// O que o sw.js do jogo (docs/jogo) tem de diferente do da 0.4.2 desde a 0.4.5: o nome do cache e, na instalação, cada
// arquivo pedido à rede. As falas mudaram sem mudar de nome, e o GitHub Pages deixa o navegador usar a cópia por 10 min:
// sem isso, quem usou o jogo pouco antes da troca guardaria a voz velha dentro do cache novo. Desde a 0.4.6, se um
// arquivo não vier e o aparelho já tiver uma versão funcionando, a nova não entra: a anterior segue completa, com as falas.
export function swDoJogo(da042) {
  const trocas = [
    ["'ilha-farol-0.4.2'", "'ilha-farol-0.4.6'"],
    ["self.addEventListener('install', ev => {", '// ao instalar, pede cada arquivo à rede: o áudio mudou sem mudar de nome, e a cópia de até 10 min do navegador traria a voz velha\n'
      + "const daRede = lista => lista.map(u => new Request(u, { cache: 'reload' }));\n\nself.addEventListener('install', ev => {"],
    ['c.addAll(ARQUIVOS)', 'c.addAll(daRede(ARQUIVOS))'],
    ["c.addAll(Object.values(mapa).map(f => './img/' + f))", "c.addAll(daRede(Object.values(mapa).map(f => './img/' + f)))"],
    ["c.addAll([...new Set(Object.values(falas).map(a => './audio/' + a.f))])", "c.addAll(daRede([...new Set(Object.values(falas).map(a => './audio/' + a.f))]))"],
    ["\n    } catch (e) { /* sem mapa, as imagens entram no cache quando forem usadas */ }", ''],
    ['\n    // as falas gravadas também, para a voz funcionar sem internet\n    try {', '\n      // as falas gravadas também, para a voz funcionar sem internet'],
    ['} catch (e) { /* sem falas, cada uma entra no cache na primeira vez que tocar */ }', '} catch (e) {\n'
      + '      // faltou um arquivo. Com uma versão já funcionando no aparelho, a nova não entra: a anterior segue completa e ele\n'
      + '      // tenta de novo na próxima abertura. Em aparelho novo, entra assim mesmo e guarda cada arquivo quando for usado.\n'
      + '      if (self.registration.active) throw e;\n    }'],
  ];
  return trocas.reduce((t, [de, para]) => {
    if (t.split(de).length !== 2) throw new Error('o sw.js da 0.4.2 não tem uma vez só: ' + de);
    return t.replace(de, () => para);
  }, da042);
}

// O que o app.js tem de diferente do da 0.4.2 desde a 0.4.6: só o som (o conserto para o Android que esteve no endereço
// de teste como 0.4.4, mais três acertos). Tira dos dois arquivos os trechos do som e a linha da versão: o resto tem de
// ser igual, letra por letra. O que está dentro dos trechos este recorte não vê: disso cuida o APP_DA_VERSAO, a
// impressão digital do app.js inteiro. Mudou uma letra, o teste pede para conferir e trocar o valor de propósito.
export const APP_DA_VERSAO = 'edb82e5b0c7e2518c95fce6de790e7e538b880542e25fdf635ceca97de86006f';
export function semOSom(app) {
  const trechos = [
    ["const VERSAO = '", "';"],
    [/\/\/ Um (?:só )?elemento de áudio para (?:todas )?as falas/, '\nlet audioAtual = null;'],
    ['seguranca = setTimeout(fim, (gravada.d || 5) * 1000 / ritmo + 3000);', '}).catch(() => { if (!feito) sintetizar(f, vol, fim); });'],
    ['\nlet ctxSom = null;', '\nconst SOM = {'],
    ['speechSynthesis.onvoiceschanged = carregarVozes; }', "  if ('serviceWorker' in navigator"],
  ];
  return trechos.reduce((t, [de, ate]) => {
    const ini = typeof de === 'string' ? t.indexOf(de) : t.search(de);
    const fim = ini < 0 ? -1 : t.indexOf(ate, ini);
    if (fim < 0) throw new Error('não achei no app.js o trecho que começa em: ' + de);
    return t.slice(0, ini) + '[som]' + t.slice(fim);
  }, app);
}
