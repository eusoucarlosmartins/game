// zoom.js — no iPhone o Safari amplia a PÁGINA (pinça ou dois toques rápidos) mesmo
// quando ela pede para não ampliar, e aí os botões somem para fora da tela.
// Aqui: 1) impede; 2) se ampliar mesmo assim, volta sozinho; 3) se nem assim, mostra um botão.
// A pinça no mapa dos jogos continua funcionando: ela usa os dedos, não o zoom da página.
(function () {
  // :where não pesa: qualquer regra de toque que o jogo já tenha continua valendo
  var css = document.createElement('style');
  css.textContent = ':where(html, body, body *) { touch-action: pan-x pan-y; }';
  document.head.appendChild(css);

  function stop(e) { if (e.cancelable) e.preventDefault(); }
  ['gesturestart', 'gesturechange', 'gestureend', 'dblclick'].forEach(function (t) { document.addEventListener(t, stop, { passive: false, capture: true }); });
  document.addEventListener('touchmove', function (e) { if (e.touches.length > 1) stop(e); }, { passive: false, capture: true });

  var vv = window.visualViewport, meta = document.querySelector('meta[name=viewport]');
  if (!vv || !meta) return;
  var normal = meta.getAttribute('content'), timer = 0, tries = 0, button = null;
  function typing() { var a = document.activeElement; return Boolean(a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)); }
  function big() { return vv.scale > 1.02; }

  function check() {
    clearTimeout(timer);
    if (!big()) { tries = 0; if (button) { button.remove(); button = null; } return; }
    if (button) place();
    timer = setTimeout(back, 250); // espera os dedos pararem
  }
  function back() {
    if (!big() || typing()) return;
    if (tries++ > 3) { show(); return; }
    // mudar os limites da página obriga o Safari a refazer a escala
    meta.setAttribute('content', 'width=device-width, initial-scale=1.0, minimum-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover');
    setTimeout(function () { meta.setAttribute('content', normal); window.scrollTo(0, 0); window.dispatchEvent(new Event('resize')); timer = setTimeout(check, 200); }, 80);
  }
  function show() {
    if (button) return;
    button = document.createElement('button');
    button.type = 'button';
    button.id = 'voltarZoom';
    button.textContent = '🔍 Tela ampliada: toque para voltar ao normal';
    button.style.cssText = 'position:fixed;z-index:99999;left:0;top:0;transform-origin:0 0;padding:12px 16px;border:0;border-radius:14px;background:#2563eb;color:#fff;font:700 15px system-ui;box-shadow:0 4px 16px rgba(0,0,0,.4)';
    // abrir de novo com outro endereço começa sem ampliação; o jogo salva ao sair
    button.onclick = function () { location.replace(location.pathname + '?z=' + Date.now()); };
    document.body.appendChild(button);
    place();
  }
  /** Mantém o botão dentro do pedaço visível da tela, no tamanho normal. */
  function place() { button.style.transform = 'translate(' + (vv.offsetLeft + 12 / vv.scale) + 'px,' + (vv.offsetTop + 90 / vv.scale) + 'px) scale(' + 1 / vv.scale + ')'; }

  vv.addEventListener('resize', check);
  vv.addEventListener('scroll', check);
  document.addEventListener('focusout', function () { setTimeout(check, 300); });
  window.addEventListener('pageshow', check);
})();
