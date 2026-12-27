// limpar.js — ?limpar=1 na página apaga o cache e o service worker deste
// aparelho (os saves continuam). Fica num arquivo separado (e não dentro do
// HTML) para a política de segurança só permitir scripts do próprio site.
var jogosBase = document.currentScript.src.replace(/limpar\.js.*$/, '');
if (/[?&]limpar=1/.test(location.search)) {
  window.__limpando = true;
  Promise.all([
    'serviceWorker' in navigator ? navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister(); })); }) : null,
    'caches' in window ? caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); }) : null,
  ]).catch(function () {}).then(function () {
    // renova também as páginas que o próprio navegador guarda por alguns minutos
    return Promise.all(['', 'trafego/', 'futebol/', 'fabrica/', 'tampinha/', 'taco/', 'freada/', 'chupao/', 'tempestade/'].map(function (p) { return fetch(jogosBase + p, { cache: 'reload' }).catch(function () {}); }));
  }).then(function () { location.replace(location.pathname); });
} else if ('serviceWorker' in navigator) {
  // Aba que ficou aberta (no celular pode ser por dias): ao voltar para ela, procura versão nova.
  var jogosVisto = Date.now();
  document.addEventListener('visibilitychange', function () {
    if (document.hidden || Date.now() - jogosVisto < 300000) return;
    jogosVisto = Date.now();
    navigator.serviceWorker.getRegistration().then(function (r) { if (r) return r.update(); }).catch(function () {});
  });
}
