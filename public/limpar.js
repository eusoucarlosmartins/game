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

// Aviso de carregamento: sem ele, um arquivo que não chega deixa a tela do jogo
// montada pela metade, sem opções e sem explicação.
(function () {
  if (window.__limpando) return;
  var pronto = false, falhou = false, caixa = null, KEY = 'jogos-tentou:' + location.pathname;
  function tentou(v) { try { if (v === undefined) return sessionStorage.getItem(KEY); if (v) sessionStorage.setItem(KEY, v); else sessionStorage.removeItem(KEY); } catch (e) { return '1'; } }
  function principal(el) { return el && el.tagName === 'SCRIPT' && el.type === 'module' && !/modulepreload-polyfill/.test(el.src); }
  function avisa(texto, botao) {
    if (pronto || !document.body) return;
    if (!caixa) {
      caixa = document.createElement('div'); caixa.id = 'carregando'; caixa.setAttribute('role', 'status');
      caixa.style.cssText = 'position:fixed;left:16px;right:16px;bottom:calc(16px + env(safe-area-inset-bottom));z-index:99999;margin:auto;max-width:420px;box-sizing:border-box;padding:14px 16px;border-radius:14px;background:#111827;color:#fff;font:600 16px/1.35 system-ui,sans-serif;text-align:center;box-shadow:0 8px 30px #0008';
      document.body.appendChild(caixa);
    }
    caixa.textContent = texto;
    if (!botao) return;
    var b = document.createElement('button'); b.type = 'button'; b.textContent = 'Tentar de novo';
    b.style.cssText = 'display:block;width:100%;min-height:48px;margin-top:12px;border:0;border-radius:10px;background:#fff;color:#111827;font:700 16px system-ui,sans-serif';
    b.onclick = function () { tentou(''); location.replace(location.pathname + (navigator.onLine === false ? '' : '?limpar=1')); }; // sem internet, não apaga o que já está guardado
    caixa.appendChild(b);
  }
  // O Safari guarda até a falha: recarregar sozinho não pede o arquivo de novo. Busca cada um à força antes.
  function renova() {
    var fs = [].map.call(document.querySelectorAll('script[src*="assets/"],link[href*="assets/"]'), function (el) { return fetch(el.src || el.href, { cache: 'reload' }).catch(function () {}); });
    return Promise.race([Promise.all(fs), new Promise(function (r) { setTimeout(r, 12000); })]);
  }
  function falha() {
    if (pronto || falhou) return; falhou = true;
    if (!tentou() && navigator.onLine !== false) { tentou('1'); avisa('Um arquivo do jogo não chegou. Tentando de novo…'); setTimeout(function () { renova().then(function () { location.reload(); }); }, 1000); return; }
    avisa(navigator.onLine === false ? 'Sem internet. Conecte e tente de novo.' : 'O jogo não carregou por completo. Seu progresso está guardado.', true);
  }
  // 'load' e 'error' de arquivos não sobem até a janela: por isso o true (captura)
  document.addEventListener('load', function (e) { if (principal(e.target) && !falhou) { pronto = true; tentou(''); if (caixa) caixa.remove(); } }, true);
  document.addEventListener('error', function (e) { if (principal(e.target)) falha(); }, true);
  // o arquivo chegou, mas o código parou na abertura: recarregar não resolve, então avisa direto
  window.addEventListener('error', function (e) { if (!pronto && !falhou && e.error) { falhou = true; avisa('O jogo parou ao abrir. Seu progresso está guardado.', true); } });
  setTimeout(function () { if (!falhou) avisa('Carregando o jogo…'); }, 1500);
  setTimeout(function () { if (!falhou) avisa('A internet está lenta. O jogo ainda está carregando…', true); }, 15000);
})();
