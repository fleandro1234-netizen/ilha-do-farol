/* Aviso de "não abriu". Script antigo de propósito (sem módulo): roda também no navegador que não entende o cena.js. */
(function () {
  var pronto = false;
  function mostrar() {
    if (pronto) return;
    document.getElementById('sem3d').hidden = false;
    document.getElementById('palco').className = 'falhou';
  }
  window.ilha3d = {
    pronta: function () {
      pronto = true;
      document.getElementById('sem3d').hidden = true;
      document.getElementById('palco').className = '';
    },
    falhou: function () { pronto = false; mostrar(); }
  };
  window.addEventListener('error', function () { mostrar(); }, true);
  if (!('noModule' in document.createElement('script'))) mostrar();
  /* internet lenta: 25 segundos sem abrir já é motivo para oferecer a volta (se abrir depois, o aviso sai sozinho) */
  setTimeout(mostrar, 25000);
})();
