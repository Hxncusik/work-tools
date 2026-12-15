/* MPProfit — калькулятор юнит-экономики маркетплейсов.
   Чистые расчёты отделены от DOM: функцию можно тестировать в Node. */

var FIELD_IDS = [
  'productCost', 'packagingCost', 'inboundCost', 'price', 'commissionPct',
  'paymentPct', 'outboundLogistics', 'storageCost', 'fulfillmentCost',
  'adPct', 'returnRatePct', 'returnLoss', 'taxMethod', 'taxRatePct',
  'targetMarginPct', 'monthlyUnits', 'monthlyFixedCosts', 'platform', 'scenarioName'
];

var PLATFORM_PRESETS = {
  wb:     { commissionPct: 17, paymentPct: 1.5 },
  ozon:   { commissionPct: 14, paymentPct: 1.5 },
  yandex: { commissionPct: 12, paymentPct: 1.5 }
};

/* Примеры — ориентиры для быстрого старта, пользователь правит под свою нишу. */
var EXAMPLES = {
  cosmetics: {
    productCost: 420, packagingCost: 30, inboundCost: 18, price: 1490,
    commissionPct: 18, paymentPct: 1.5, outboundLogistics: 65, storageCost: 8,
    fulfillmentCost: 25, adPct: 8, returnRatePct: 12, returnLoss: 80,
    taxMethod: 'revenue', taxRatePct: 6, targetMarginPct: 20, platform: 'wb'
  },
  fashion: {
    productCost: 1400, packagingCost: 40, inboundCost: 30, price: 2990,
    commissionPct: 20, paymentPct: 1.5, outboundLogistics: 85, storageCost: 12,
    fulfillmentCost: 35, adPct: 12, returnRatePct: 25, returnLoss: 120,
    taxMethod: 'revenue', taxRatePct: 6, targetMarginPct: 20, platform: 'wb'
  },
  electronics: {
    productCost: 8500, packagingCost: 120, inboundCost: 100, price: 14990,
    commissionPct: 12, paymentPct: 1.5, outboundLogistics: 180, storageCost: 40,
    fulfillmentCost: 60, adPct: 6, returnRatePct: 5, returnLoss: 300,
    taxMethod: 'revenue', taxRatePct: 6, targetMarginPct: 15, platform: 'ozon'
  }
};

function num(value) {
  var n = parseFloat(value);
  return isFinite(n) && n > 0 ? n : 0;
}

/**
 * Основная модель.
 * price: цена продажи; процентные расходы берутся от цены.
 * returnRate — доля возвратов среди всех заказов; убыток на возврат
 * распределяется на выкупленные единицы: r / (1 - r) * loss.
 */
function calculate(inp) {
  var price = num(inp.price);
  var pctRate = (num(inp.commissionPct) + num(inp.paymentPct) + num(inp.adPct)) / 100;
  var taxRate = inp.taxMethod === 'none' ? 0 : num(inp.taxRatePct) / 100;

  var fixed = num(inp.productCost) + num(inp.packagingCost) + num(inp.inboundCost) +
    num(inp.outboundLogistics) + num(inp.storageCost) + num(inp.fulfillmentCost);

  var r = Math.min(num(inp.returnRatePct) / 100, 0.9);
  var returnAllocated = r > 0 ? (r / (1 - r)) * num(inp.returnLoss) : 0;

  var costsBase = fixed + returnAllocated;
  var beforeTax = price * (1 - pctRate) - costsBase;

  var taxAmount;
  if (inp.taxMethod === 'profit') {
    taxAmount = Math.max(0, beforeTax) * taxRate;
  } else if (inp.taxMethod === 'revenue') {
    taxAmount = price * taxRate;
  } else {
    taxAmount = 0;
  }

  var profit = beforeTax - taxAmount;
  var margin = price > 0 ? (profit / price) * 100 : 0;

  var invested = num(inp.productCost) + num(inp.packagingCost) + num(inp.inboundCost);
  var roi = invested > 0 ? (profit / invested) * 100 : 0;

  /* Точка безубыточности: цена, при которой прибыль равна нулю. */
  var breakeven = null;
  if (inp.taxMethod === 'profit') {
    var denomP = 1 - pctRate;
    if (denomP > 0) breakeven = costsBase / denomP;
  } else {
    var denomR = 1 - pctRate - taxRate;
    if (denomR > 0) breakeven = costsBase / denomR;
  }

  /* Цена для целевой чистой маржи (прибыль / цена = target). */
  var recommended = null;
  var target = num(inp.targetMarginPct) / 100;
  if (inp.taxMethod === 'profit') {
    var denomTP = (1 - taxRate) * (1 - pctRate) - target;
    if (denomTP > 0) recommended = ((1 - taxRate) * costsBase) / denomTP;
  } else {
    var denomTR = 1 - pctRate - taxRate - target;
    if (denomTR > 0) recommended = costsBase / denomTR;
  }

  /* Максимальный ДРР (реклама, %), при котором ещё достигается целевая маржа. */
  var maxAdPct = null;
  if (price > 0) {
    var sellingPct = (num(inp.commissionPct) + num(inp.paymentPct)) / 100;
    var maxAd;
    if (inp.taxMethod === 'profit') {
      maxAd = 1 - sellingPct - costsBase / price - target / (1 - taxRate);
    } else {
      maxAd = 1 - sellingPct - taxRate - costsBase / price - target;
    }
    maxAdPct = Math.max(0, Math.min(100, maxAd * 100));
  }

  var monthlyUnits = num(inp.monthlyUnits);
  var monthlyProfit = monthlyUnits > 0 ? profit * monthlyUnits - num(inp.monthlyFixedCosts) : null;

  var breakdown = [
    { name: 'Себестоимость товара', value: num(inp.productCost) },
    { name: 'Упаковка', value: num(inp.packagingCost) },
    { name: 'Доставка до склада', value: num(inp.inboundCost) },
    { name: 'Комиссия площадки', value: price * num(inp.commissionPct) / 100 },
    { name: 'Платёжный эквайринг', value: price * num(inp.paymentPct) / 100 },
    { name: 'Логистика до покупателя', value: num(inp.outboundLogistics) },
    { name: 'Хранение', value: num(inp.storageCost) },
    { name: 'Обработка заказа', value: num(inp.fulfillmentCost) },
    { name: 'Реклама (ДРР)', value: price * num(inp.adPct) / 100 },
    { name: 'Возвраты (на единицу)', value: returnAllocated },
    { name: 'Налог', value: taxAmount }
  ];

  function profitAtPrice(p) {
    var bt = p * (1 - pctRate) - costsBase;
    var tax = inp.taxMethod === 'profit' ? Math.max(0, bt) * taxRate
      : inp.taxMethod === 'revenue' ? p * taxRate : 0;
    return bt - tax;
  }

  var sensitivity = [-20, -10, 0, 10, 20].map(function (delta) {
    var p = price * (1 + delta / 100);
    return { delta: delta, price: p, profit: profitAtPrice(p) };
  });

  return {
    price: price, profit: profit, margin: margin, roi: roi,
    breakeven: breakeven, recommended: recommended, maxAdPct: maxAdPct,
    monthlyUnits: monthlyUnits, monthlyProfit: monthlyProfit,
    taxAmount: taxAmount, returnAllocated: returnAllocated,
    breakdown: breakdown, sensitivity: sensitivity
  };
}

var moneyFmt = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 });
var moneyFmt2 = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', minimumFractionDigits: 0, maximumFractionDigits: 2 });
var pctFmt = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });

function fmtMoney(v) {
  if (v === null || v === undefined || !isFinite(v)) return '—';
  return moneyFmt.format(v);
}
function fmtPct(v) {
  if (v === null || v === undefined || !isFinite(v)) return '—';
  return pctFmt.format(v) + ' %';
}
function signedMoney(v) {
  if (!isFinite(v)) return '—';
  return (v > 0 ? '+ ' : v < 0 ? '− ' : '') + moneyFmt2.format(Math.abs(v));
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { calculate: calculate, EXAMPLES: EXAMPLES, PLATFORM_PRESETS: PLATFORM_PRESETS };
}

/* ---------- DOM-слой (только в браузере) ---------- */
if (typeof document !== 'undefined') {
  var els = {};
  FIELD_IDS.forEach(function (id) { els[id] = document.getElementById(id); });

  var storageKey = 'mpprofit-current-v1';
  var scenariosKey = 'mpprofit-scenarios-v1';
  var lastResult = null;
  var lastInput = null;

  function readInput() {
    var inp = {};
    FIELD_IDS.forEach(function (id) {
      if (els[id]) inp[id] = els[id].value;
    });
    return inp;
  }

  function writeInput(inp) {
    Object.keys(inp).forEach(function (k) {
      if (els[k]) els[k].value = inp[k];
    });
  }

  function verdictFor(result) {
    if (!isFinite(result.profit)) return 'Проверь входные данные';
    if (result.profit < 0) return 'Товар убыточен по текущей цене. Подними цену или снизь расходы.';
    if (result.margin < 5) return 'Прибыль есть, но запас прочности маленький — любое изменение тарифов съест маржу.';
    if (result.margin < 15) return 'Рабочая, но скромная маржа. Проверь рекламу и возвраты — там обычно теряется прибыль.';
    if (result.margin < 30) return 'Здоровая юнит-экономика. Можно масштабировать рекламу и тестировать рост цены.';
    return 'Очень сильная маржа. Проверь, не завышен ли ДРР в расчёте и не упущена ли статья расходов.';
  }

  function renderBreakdown(result) {
    var host = document.getElementById('breakdown');
    host.innerHTML = '';
    result.breakdown.forEach(function (row) {
      var share = result.price > 0 ? Math.max(0, (row.value / result.price) * 100) : 0;
      var div = document.createElement('div');
      div.className = 'breakdown-row';
      div.innerHTML =
        '<span class="name">' + row.name + '</span>' +
        '<span class="val">' + fmtMoney(row.value) + '</span>' +
        '<span class="bar"><i style="width:' + Math.min(share, 100).toFixed(1) + '%"></i></span>';
      host.appendChild(div);
    });

    var profitDiv = document.createElement('div');
    profitDiv.className = 'breakdown-row';
    var profitShare = result.price > 0 ? Math.max(0, (result.profit / result.price) * 100) : 0;
    profitDiv.innerHTML =
      '<span class="name"><strong>Чистая прибыль</strong></span>' +
      '<span class="val ' + (result.profit >= 0 ? 'positive' : 'negative') + '">' + signedMoney(result.profit) + '</span>' +
      '<span class="bar profit"><i style="width:' + Math.min(profitShare, 100).toFixed(1) + '%"></i></span>';
    host.appendChild(profitDiv);
  }

  function renderSensitivity(result) {
    var host = document.getElementById('sensitivity');
    host.innerHTML = '';
    var maxAbs = result.sensitivity.reduce(function (m, s) {
      return Math.max(m, Math.abs(s.profit));
    }, 0) || 1;

    result.sensitivity.forEach(function (s) {
      var row = document.createElement('div');
      row.className = 'sens-row';
      var label = (s.delta > 0 ? '+' : '') + s.delta + ' %';
      var width = (Math.abs(s.profit) / maxAbs) * 100;
      row.innerHTML =
        '<span>' + label + '</span>' +
        '<span class="bar' + (s.profit >= 0 ? '' : ' negative') + '"><i style="width:' + width.toFixed(1) + '%"></i></span>' +
        '<span class="val ' + (s.profit >= 0 ? 'positive' : 'negative') + '">' + signedMoney(s.profit) + '</span>';
      host.appendChild(row);
    });
  }

  function recalc(saveState) {
    lastInput = readInput();
    lastResult = calculate(lastInput);

    var profitEl = document.getElementById('profitValue');
    profitEl.textContent = signedMoney(lastResult.profit);
    profitEl.className = 'profit-value ' + (lastResult.profit >= 0 ? 'positive' : 'negative');

    document.getElementById('profitVerdict').textContent = verdictFor(lastResult);

    var marginEl = document.getElementById('marginValue');
    marginEl.textContent = fmtPct(lastResult.margin);
    marginEl.className = 'stat-value ' + (lastResult.margin >= 0 ? 'positive' : 'negative');

    var roiEl = document.getElementById('roiValue');
    roiEl.textContent = fmtPct(lastResult.roi);
    roiEl.className = 'stat-value ' + (lastResult.roi >= 0 ? 'positive' : 'negative');

    document.getElementById('breakevenValue').textContent = fmtMoney(lastResult.breakeven);
    document.getElementById('recommendedValue').textContent = fmtMoney(lastResult.recommended);
    document.getElementById('maxAdValue').textContent = fmtPct(lastResult.maxAdPct);
    var monthlyEl = document.getElementById('monthlyValue');
    monthlyEl.textContent = lastResult.monthlyProfit === null ? '—' : signedMoney(lastResult.monthlyProfit);
    monthlyEl.className = 'stat-value ' + (lastResult.monthlyProfit !== null && lastResult.monthlyProfit >= 0 ? 'positive' : 'negative');
    document.getElementById('profit100Value').textContent = signedMoney(lastResult.profit * 100);

    renderBreakdown(lastResult);
    renderSensitivity(lastResult);

    if (saveState) {
      try { localStorage.setItem(storageKey, JSON.stringify(lastInput)); } catch (e) { /* ignore */ }
    }
  }

  function setStatus(text) {
    var el = document.getElementById('formStatus');
    if (el) el.textContent = text;
  }

  function loadScenarios() {
    try {
      var raw = localStorage.getItem(scenariosKey);
      var parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) { return []; }
  }

  function saveScenarios(list) {
    try { localStorage.setItem(scenariosKey, JSON.stringify(list)); } catch (e) { /* ignore */ }
  }

  function renderScenarios() {
    var body = document.getElementById('scenarioBody');
    var list = loadScenarios();
    body.innerHTML = '';

    if (!list.length) {
      body.innerHTML = '<tr><td colspan="7" class="empty">Пока нет сохранённых сценариев. Нажми «Сохранить сценарий» после расчёта.</td></tr>';
      return;
    }

    list.forEach(function (item, index) {
      var r = item.result;
      var tr = document.createElement('tr');
      tr.innerHTML =
        '<td><strong>' + escapeHtml(item.name) + '</strong></td>' +
        '<td>' + fmtMoney(r.price) + '</td>' +
        '<td class="' + (r.profit >= 0 ? 'positive' : 'negative') + '">' + signedMoney(r.profit) + '</td>' +
        '<td>' + fmtPct(r.margin) + '</td>' +
        '<td>' + fmtPct(r.roi) + '</td>' +
        '<td>' + fmtMoney(r.breakeven) + '</td>' +
        '<td><div class="row-actions">' +
          '<button type="button" class="small-btn" data-load="' + index + '">Загрузить</button>' +
          '<button type="button" class="small-btn" data-delete="' + index + '">Удалить</button>' +
        '</div></td>';
      body.appendChild(tr);
    });

    body.querySelectorAll('[data-load]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var item = loadScenarios()[Number(btn.getAttribute('data-load'))];
        if (item) { writeInput(item.input); recalc(false); setStatus('Сценарий «' + item.name + '» загружен.'); }
      });
    });
    body.querySelectorAll('[data-delete]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var list2 = loadScenarios();
        list2.splice(Number(btn.getAttribute('data-delete')), 1);
        saveScenarios(list2);
        renderScenarios();
      });
    });
  }

  function escapeHtml(s) {
    return String(s || '').replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function downloadCsv() {
    var list = loadScenarios();
    var lines = ['scenario;price_rub;profit_per_unit_rub;margin_pct;roi_pct;breakeven_rub;recommended_rub'];
    list.forEach(function (item) {
      var r = item.result;
      lines.push([
        '"' + String(item.name).replace(/"/g, '""') + '"',
        r.price.toFixed(2), r.profit.toFixed(2), r.margin.toFixed(2), r.roi.toFixed(2),
        r.breakeven === null ? '' : r.breakeven.toFixed(2),
        r.recommended === null ? '' : r.recommended.toFixed(2)
      ].join(';'));
    });
    var blob = new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'mpprofit-scenarios.csv';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  function init() {
    /* Восстановление последнего состояния */
    try {
      var saved = localStorage.getItem(storageKey);
      if (saved) writeInput(JSON.parse(saved));
    } catch (e) { /* ignore */ }

    if (window.workToolsShare) {
      var sharedState = window.workToolsShare.stateFromHash();
      if (sharedState) writeInput(sharedState);
    }

    FIELD_IDS.forEach(function (id) {
      if (els[id]) els[id].addEventListener('input', function () { recalc(true); });
    });

    els.platform.addEventListener('change', function () {
      var preset = PLATFORM_PRESETS[els.platform.value];
      if (preset) {
        els.commissionPct.value = preset.commissionPct;
        els.paymentPct.value = preset.paymentPct;
        recalc(true);
      }
    });

    document.querySelectorAll('[data-example]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var ex = EXAMPLES[btn.getAttribute('data-example')];
        if (!ex) return;
        writeInput(ex);
        if (!els.scenarioName.value) {
          els.scenarioName.value = btn.textContent + ' — пример';
        }
        recalc(true);
        setStatus('Загружен пример. Подставь свои тарифы под свою категорию.');
      });
    });

    document.getElementById('resetBtn').addEventListener('click', function () {
      writeInput(EXAMPLES.cosmetics);
      els.scenarioName.value = '';
      recalc(true);
      setStatus('Сброшено к примеру «Косметика».');
    });

    document.getElementById('saveScenarioBtn').addEventListener('click', function () {
      recalc(false);
      var name = (els.scenarioName.value || '').trim() ||
        ('Товар ' + (loadScenarios().length + 1) + ' · ' + new Date().toLocaleString('ru-RU'));
      var list = loadScenarios();
      list.push({
        name: name,
        input: lastInput,
        result: {
          price: lastResult.price, profit: lastResult.profit, margin: lastResult.margin,
          roi: lastResult.roi, breakeven: lastResult.breakeven, recommended: lastResult.recommended
        }
      });
      saveScenarios(list);
      renderScenarios();
      setStatus('Сценарий «' + name + '» сохранён.');
    });

    document.getElementById('shareBtn').addEventListener('click', function () {
      recalc(false);
      if (!window.workToolsShare) return;
      window.workToolsShare.copyShareLink(lastInput).then(function () {
        setStatus('Ссылка на этот расчёт скопирована — отправь её партнёру или клиенту.');
      }, function () { setStatus('Не удалось скопировать ссылку автоматически.'); });
    });

    document.getElementById('copyBtn').addEventListener('click', function () {
      recalc(false);
      var text =
        'MPProfit — юнит-экономика\n' +
        'Сценарий: ' + ((els.scenarioName.value || 'без названия').trim() || 'без названия') + '\n' +
        'Цена продажи: ' + fmtMoney(lastResult.price) + '\n' +
        'Чистая прибыль с 1 ед.: ' + signedMoney(lastResult.profit) + '\n' +
        'Маржа: ' + fmtPct(lastResult.margin) + ' · ROI: ' + fmtPct(lastResult.roi) + '\n' +
        'Точка безубыточности: ' + fmtMoney(lastResult.breakeven) + '\n' +
        'Цена для целевой маржи: ' + fmtMoney(lastResult.recommended) + '\n' +
        'Прибыль со 100 ед.: ' + signedMoney(lastResult.profit * 100) + '\n' +
        'Макс. ДРР при целевой марже: ' + fmtPct(lastResult.maxAdPct) + '\n' +
        'Прогноз прибыли в месяц: ' + (lastResult.monthlyProfit === null ? '—' : signedMoney(lastResult.monthlyProfit));
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(function () {
          setStatus('Итог скопирован в буфер обмена.');
        }, function () { setStatus('Не удалось скопировать автоматически.'); });
      }
    });

    document.getElementById('exportCsvBtn').addEventListener('click', downloadCsv);

    recalc(false);
    renderScenarios();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
}
