/* Mingram PWA install helper: install button (Android / desktop Chrome & Edge) and iOS Safari guide. */
(function () {
  var KEY = 'mg_install_dismissed';
  var ua = navigator.userAgent || '';
  var isStandalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
    || window.navigator.standalone === true;
  if (isStandalone) return;
  var isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var isIOSSafari = isIOS && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS|OPiOS/.test(ua);
  var zh = !/^en/i.test(navigator.language || 'zh');
  var T = zh ? {
    install: '安装 Mingram',
    later: '以后再说',
    iosTitle: '把 Mingram 添加到主屏幕',
    ios1: '点浏览器底部的「分享」按钮',
    ios2: '往下滑，选「添加到主屏幕」',
    ios3: '点右上角「添加」，桌面就有 Mingram 图标了',
    iosOther: '请用 Safari 浏览器打开 web.mingram.app，再按下面步骤添加',
    ok: '知道了',
  } : {
    install: 'Install Mingram',
    later: 'Not now',
    iosTitle: 'Add Mingram to Home Screen',
    ios1: 'Tap the Share button at the bottom',
    ios2: 'Scroll down and choose "Add to Home Screen"',
    ios3: 'Tap "Add" — Mingram is now on your home screen',
    iosOther: 'Open web.mingram.app in Safari, then follow these steps',
    ok: 'Got it',
  };

  function dismissed() {
    try { return Number(localStorage.getItem(KEY) || 0) > Date.now(); } catch (e) { return false; }
  }
  function dismiss(days) {
    try { localStorage.setItem(KEY, String(Date.now() + days * 864e5)); } catch (e) { /* ignore */ }
  }

  var css = '#mg-inst{position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:99999;display:flex;'
    + 'align-items:center;gap:8px;background:#C98B34;color:#fff;border-radius:999px;padding:6px 6px 6px 16px;'
    + 'box-shadow:0 6px 24px rgba(0,0,0,.25);font:500 14px/1.2 -apple-system,system-ui,sans-serif}'
    + '#mg-inst button{border:0;border-radius:999px;padding:8px 14px;font:inherit;cursor:pointer}'
    + '#mg-inst .go{background:#FFF3CF;color:#7A4719}#mg-inst .x{background:transparent;color:#fff;opacity:.8;padding:8px}'
    + '#mg-ios{position:fixed;inset:0;z-index:100000;background:rgba(0,0,0,.45);display:flex;align-items:flex-end;justify-content:center}'
    + '#mg-ios .card{background:#fff;color:#222;width:100%;max-width:420px;border-radius:18px 18px 0 0;padding:20px 20px 28px;'
    + 'font:15px/1.5 -apple-system,system-ui,sans-serif}'
    + '#mg-ios h3{margin:0 0 12px;font-size:17px}#mg-ios ol{margin:0;padding:0;list-style:none}'
    + '#mg-ios li{display:flex;align-items:center;gap:12px;margin:12px 0}'
    + '#mg-ios .n{flex:none;width:26px;height:26px;border-radius:50%;background:#C98B34;color:#fff;display:flex;'
    + 'align-items:center;justify-content:center;font-weight:600;font-size:13px}'
    + '#mg-ios svg{flex:none}#mg-ios .note{font-size:13px;color:#a05a00;margin-bottom:8px}'
    + '#mg-ios .ok{margin-top:14px;width:100%;border:0;border-radius:12px;background:#C98B34;color:#fff;padding:12px;font:inherit;font-weight:600}'
    + '#mg-ios .arrow{text-align:center;font-size:26px;color:#C98B34;margin-top:6px;animation:mgb 1s infinite alternate}'
    + '@keyframes mgb{to{transform:translateY(6px)}}';

  var SHARE = '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#007aff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
    + '<path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M6 11v9h12v-9"/></svg>';
  var ADD = '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#333" stroke-width="2" stroke-linecap="round">'
    + '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
  var LOGO = '<svg width="28" height="28" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#F6D27A"/><path d="M10 33C10 29 14 28 17 29C20 30 22 34 32 34C42 34 44 30 47 29C50 28 54 29 54 33C54 44 44 50 32 50C20 50 10 44 10 33Z" fill="#E9A93A" stroke="#B9781A" stroke-width="2"/><ellipse cx="32" cy="29" rx="9.5" ry="8.5" fill="#FFD866" stroke="#B9781A" stroke-width="2"/></svg>';

  function addStyle() {
    if (document.getElementById('mg-inst-css')) return;
    var st = document.createElement('style');
    st.id = 'mg-inst-css';
    st.textContent = css;
    document.head.appendChild(st);
  }

  function showButton(onInstall) {
    if (dismissed() || document.getElementById('mg-inst')) return;
    addStyle();
    var el = document.createElement('div');
    el.id = 'mg-inst';
    el.innerHTML = '<span>Mingram</span><button class="go">' + T.install + '</button>'
      + '<button class="x" aria-label="' + T.later + '">✕</button>';
    el.querySelector('.go').onclick = function () { onInstall(); };
    el.querySelector('.x').onclick = function () { dismiss(7); hideButton(); };
    document.body.appendChild(el);
  }
  function hideButton() {
    var el = document.getElementById('mg-inst');
    if (el) el.remove();
  }

  function showIOSGuide() {
    addStyle();
    if (document.getElementById('mg-ios')) return;
    var el = document.createElement('div');
    el.id = 'mg-ios';
    el.innerHTML = '<div class="card"><h3>' + T.iosTitle + '</h3>'
      + (isIOSSafari ? '' : '<div class="note">' + T.iosOther + '</div>')
      + '<ol><li><span class="n">1</span>' + SHARE + '<span>' + T.ios1 + '</span></li>'
      + '<li><span class="n">2</span>' + ADD + '<span>' + T.ios2 + '</span></li>'
      + '<li><span class="n">3</span>' + LOGO + '<span>' + T.ios3 + '</span></li></ol>'
      + '<button class="ok">' + T.ok + '</button>'
      + (isIOSSafari ? '<div class="arrow">⬇</div>' : '') + '</div>';
    el.onclick = function (e) { if (e.target === el) el.remove(); };
    el.querySelector('.ok').onclick = function () { el.remove(); };
    document.body.appendChild(el);
  }

  var deferred;
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferred = e;
    showButton(function () {
      if (!deferred) return;
      deferred.prompt();
      deferred.userChoice.then(function (c) {
        if (c && c.outcome === 'accepted') hideButton();
        else dismiss(3), hideButton();
        deferred = undefined;
      });
    });
  });
  window.addEventListener('appinstalled', function () { hideButton(); dismiss(3650); });

  // Allow the homepage to open the guide with web.mingram.app/#install
  window.mingramShowInstall = function () {
    if (deferred) deferred.prompt(); else if (isIOS) showIOSGuide();
  };

  if (isIOS) {
    var start = function () {
      if (location.hash === '#install') { showIOSGuide(); return; }
      setTimeout(function () {
        showButton(function () { hideButton(); dismiss(30); showIOSGuide(); });
      }, 4000);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
  }
}());
