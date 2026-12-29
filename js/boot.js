// Loads the engine and world with real byte progress, then starts the game
(async () => {
  const ver = (document.currentScript && document.currentScript.src.split('?')[1]) || '';
  const $ = id => document.getElementById(id); const bar = $('bootBar'), pct = $('bootPct'), msg = $('bootMsg'); let got = 0, total = 1.05e7;
  window.bootTick = n => { got += n; const p = Math.min(.96, got / total); bar.style.transform = 'scaleX(' + p + ')'; pct.textContent = Math.round(p * 100) + ' %'; }; window.bootSay = t => { msg.textContent = t; };
  const js = (src, sz) => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = () => { bootTick(sz); ok(); }; s.onerror = () => no(new Error(src)); document.head.appendChild(s); });
  try {
    await js('vendor/three-r180.min.js', 749e3); for (const f of ['cars', 'physics', 'tuning', 'shaders', 'tunnel', 'world', 'city', 'post', 'carview', 'cabin', 'brakes', 'tyres', 'fx', 'audio', 'entities', 'help', 'photo', 'station', 'drag', 'jobs', 'places', 'map', 'force', 'game']) await js('js/' + f + '.js' + (ver ? '?' + ver : ''), 1e4); await startGame();
    bar.style.transform = 'scaleX(1)'; pct.textContent = '100 %'; $('boot').style.opacity = 0; setTimeout(() => $('boot').remove(), 700);
  } catch (e) { console.error(e); msg.textContent = /WebGL/i.test(e.message) ? 'Браузер не дал доступ к 3D-графике. Откройте игру в Chrome или Safari последней версии.' : 'Не удалось загрузить игру. Проверьте интернет и обновите страницу.'; pct.textContent = String(e.message || e).slice(0, 120); }
})();
