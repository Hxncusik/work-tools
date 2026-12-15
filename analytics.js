/* Лёгкая аналитика без внешних сервисов.
   - Складывает события в window.dataLayer: подключённый счётчик (например, Яндекс.Метрика
     или GA4) сможет их подхватить без изменения кода инструментов.
   - Дополнительно ведёт локальные счётчики завершённых действий в localStorage,
     чтобы на главной странице было видно, что инструменты реально доводят до результата. */
(function () {
  var KEY = 'work-tools-completed-v1';

  function getMetricaId() {
    var cfg = window.WORK_TOOLS_CONFIG || {};
    var id = parseInt(cfg.yandexMetricaId, 10);
    return id > 0 ? id : 0;
  }

  /* Подключает Яндекс.Метрику, только если в config.js указан номер счётчика. */
  (function initMetrica() {
    var id = getMetricaId();
    if (!id) return;
    window.ym = window.ym || function () {
      (window.ym.a = window.ym.a || []).push(arguments);
    };
    window.ym.l = Date.now();
    var script = document.createElement('script');
    script.async = true;
    script.src = 'https://mc.yandex.ru/metrika/tag.js?id=' + id;
    document.head.appendChild(script);
    window.ym(id, 'init', {
      clickmap: true,
      trackLinks: true,
      accurateTrackBounce: true,
      webvisor: false
    });
  })();

  function loadCounters() {
    try {
      var parsed = JSON.parse(localStorage.getItem(KEY) || '{}');
      if (parsed && typeof parsed === 'object') return parsed;
    } catch (e) { /* ignore */ }
    return {};
  }

  function track(name, details) {
    var payload = { event: name, path: window.location.pathname, ts: new Date().toISOString() };
    if (details) {
      Object.keys(details).forEach(function (k) { payload[k] = details[k]; });
    }
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push(payload);

    var metricaId = getMetricaId();
    if (metricaId && window.ym) {
      try { window.ym(metricaId, 'reachGoal', name); } catch (e) { /* ignore */ }
    }

    var counters = loadCounters();
    counters.events = counters.events || {};
    counters.events[name] = (counters.events[name] || 0) + 1;
    counters.lastEvent = name;
    counters.lastAt = payload.ts;
    try { localStorage.setItem(KEY, JSON.stringify(counters)); } catch (e) { /* ignore */ }
  }

  window.workToolsTrack = track;
  window.workToolsGetCounters = loadCounters;

  document.addEventListener('click', function (event) {
    var target = event.target;
    var btn = target && target.closest ? target.closest('button') : null;
    if (!btn) return;

    var explicit = btn.getAttribute('data-track');
    var text = (btn.textContent || '').toLowerCase();
    var looksCompleted = /(копир|печат|pdf|сохранить|экспорт)/.test(text);
    if (!explicit && !looksCompleted) return;

    track(explicit || 'completed_action', {
      label: (btn.textContent || '').trim().slice(0, 80),
      buttonId: btn.id || ''
    });
  });

  /* Поделиться расчётом ссылкой: состояние формы кодируется в hash страницы (#s=…).
     Получатель открывает ссылку и видит тот же расчёт. Данные на сервер не отправляются. */
  function encodeState(obj) {
    try {
      var bytes = new TextEncoder().encode(JSON.stringify(obj || {}));
      var bin = '';
      bytes.forEach(function (b) { bin += String.fromCharCode(b); });
      return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    } catch (e) { return ''; }
  }

  function decodeState(str) {
    try {
      var b64 = String(str || '').replace(/-/g, '+').replace(/_/g, '/');
      while (b64.length % 4) b64 += '=';
      var bin = atob(b64);
      var bytes = Uint8Array.from(bin, function (c) { return c.charCodeAt(0); });
      return JSON.parse(new TextDecoder().decode(bytes));
    } catch (e) { return null; }
  }

  function stateFromHash() {
    var match = /[#&]s=([^&]+)/.exec(window.location.hash || '');
    return match ? decodeState(match[1]) : null;
  }

  function setHashState(obj) {
    var encoded = encodeState(obj);
    if (encoded) window.history.replaceState(null, '', '#s=' + encoded);
    return encoded;
  }

  function copyShareLink(obj) {
    setHashState(obj);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(window.location.href);
    }
    return Promise.resolve();
  }

  window.workToolsShare = {
    encodeState: encodeState,
    decodeState: decodeState,
    stateFromHash: stateFromHash,
    setHashState: setHashState,
    copyShareLink: copyShareLink
  };
})();
