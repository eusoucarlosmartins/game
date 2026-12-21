// limpar.js — ?limpar=1 na página apaga o cache e o service worker deste
// aparelho (os saves continuam). Fica num arquivo separado (e não dentro do
// HTML) para a política de segurança só permitir scripts do próprio site.
if (/[?&]limpar=1/.test(location.search)) {
  window.__limpando = true;
  Promise.all([
    'serviceWorker' in navigator ? navigator.serviceWorker.getRegistrations().then(function (rs) { return Promise.all(rs.map(function (r) { return r.unregister(); })); }) : null,
    'caches' in window ? caches.keys().then(function (ks) { return Promise.all(ks.map(function (k) { return caches.delete(k); })); }) : null,
  ]).catch(function () {}).then(function () { location.replace(location.pathname); });
}
