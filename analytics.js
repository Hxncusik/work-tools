/* Лёгкая аналитика без внешних сервисов.
   - Складывает события в window.dataLayer: подключённый счётчик (например, Яндекс.Метрика
     или GA4) сможет их подхватить без изменения кода инструментов.
   - Дополнительно ведёт локальные счётчики завершённых действий в localStorage,
     чтобы на главной странице было видно, что инструменты реально доводят до результата. */
(function () {
  var KEY = 'work-tools-completed-v1';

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
})();
