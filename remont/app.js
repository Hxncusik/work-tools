/* РемонтСмета — модель сметы. Чистые расчёты доступны в Node. */

var REPAIR_TYPES = {
  cosmetic: { prepRate: 300, complexity: 1 },
  capital: { prepRate: 850, complexity: 1.35 },
  newbuild: { prepRate: 550, complexity: 1.15 }
};

var FLOOR_FINISHES = {
  laminat: { label: 'Ламинат', matPrice: 650, workRate: 850 },
  plitka: { label: 'Плитка на полу', matPrice: 1200, workRate: 1350 },
  linoleum: { label: 'Линолеум', matPrice: 480, workRate: 650 },
  parket: { label: 'Паркетная доска', matPrice: 1850, workRate: 1500 }
};

var WALL_FINISHES = {
  paint: { label: 'Покраска стен', matPrice: 260, workRate: 650 },
  oboi: { label: 'Обои на стенах', matPrice: 620, workRate: 850 },
  plaster: { label: 'Штукатурка + покраска стен', matPrice: 920, workRate: 1650 },
  tile: { label: 'Плитка на стенах', matPrice: 1350, workRate: 1500 }
};

var CEIL_FINISHES = {
  paint: { label: 'Покраска потолка', matPrice: 260, workRate: 550 },
  stretch: { label: 'Натяжной потолок (под ключ)', matPrice: 780, workRate: 0 },
  gkl: { label: 'ГКЛ + покраска потолка', matPrice: 1050, workRate: 1250 }
};

function num(v) { var n = parseFloat(v); return isFinite(n) && n > 0 ? n : 0; }
function round2(v) { return Math.round(v * 100) / 100; }
function line(label, total) { return { label: label, total: Math.round(total * 100) / 100 }; }
function sumLines(lines) { return lines.reduce(function (s, l) { return s + l.total; }, 0); }

function calculate(inp) {
  var length = num(inp.length), width = num(inp.width), height = num(inp.height);
  var floorArea = length * width;
  var perimeter = 2 * (length + width);
  var grossWalls = perimeter * height;
  var netWalls = Math.max(0, grossWalls - num(inp.openings));
  var reserve = 1 + num(inp.reservePct) / 100;
  var complexity = (REPAIR_TYPES[inp.repairType] || REPAIR_TYPES.cosmetic).complexity;

  var works = [
    line('Подготовка основания и прочие работы', floorArea * num(inp.prepRate) * complexity),
    line('Отделка стен', netWalls * num(inp.wallWorkRate) * complexity),
    line('Отделка пола', floorArea * num(inp.floorWorkRate) * complexity),
    line('Отделка потолка', floorArea * num(inp.ceilWorkRate) * complexity)
  ].filter(function (l) { return l.total > 0; });

  var materials = [
    line('Напольное покрытие (' + ((FLOOR_FINISHES[inp.floorFinish] || {}).label || '') + ')', floorArea * reserve * num(inp.floorMatPrice)),
    line('Стеновое покрытие (' + ((WALL_FINISHES[inp.wallFinish] || {}).label || '') + ')', netWalls * reserve * num(inp.wallMatPrice)),
    line('Потолок (' + ((CEIL_FINISHES[inp.ceilFinish] || {}).label || '') + ')', floorArea * reserve * num(inp.ceilMatPrice))
  ].filter(function (l) { return l.total > 0; });

  var extras = [];
  if (num(inp.electroPoints) > 0) extras.push(line('Электрика: ' + num(inp.electroPoints) + ' точек', num(inp.electroPoints) * num(inp.electroPrice)));
  if (num(inp.plumbingPoints) > 0) extras.push(line('Сантехника: ' + num(inp.plumbingPoints) + ' точек', num(inp.plumbingPoints) * num(inp.plumbingPrice)));
  if (inp.dismantleEnabled === true || inp.dismantleEnabled === 'on') {
    extras.push(line('Демонтаж старых покрытий', floorArea * num(inp.dismantleRate)));
  }
  if (num(inp.garbageBags) > 0) extras.push(line('Вывоз мусора: ' + num(inp.garbageBags) + ' мешк.', num(inp.garbageBags) * num(inp.garbagePrice)));

  var worksTotal = sumLines(works);
  var materialsTotal = sumLines(materials);
  var extrasTotal = sumLines(extras);
  var gross = worksTotal + materialsTotal + extrasTotal;
  var discountAmount = gross * num(inp.discountPct) / 100;
  var afterDiscount = gross - discountAmount;
  var contingencyAmount = afterDiscount * num(inp.contingencyPct) / 100;
  var total = afterDiscount + contingencyAmount;

  /* График платежей: аванс + промежуточный этап + финальный расчёт = 100%. */
  var advancePct = Math.min(90, num(inp.advancePct));
  var finalPct = Math.min(num(inp.finalPct), Math.max(0, 100 - advancePct));
  var midPct = Math.max(0, 100 - advancePct - finalPct);
  var paymentStages = {
    advancePct: advancePct, midPct: midPct, finalPct: finalPct,
    advanceAmount: round2(total * advancePct / 100),
    midStageAmount: round2(total * midPct / 100),
    finalStageAmount: round2(total * finalPct / 100)
  };

  var quantities = [];

  var paintArea = 0;
  if (inp.wallFinish === 'paint' || inp.wallFinish === 'plaster') paintArea += netWalls;
  if (inp.ceilFinish === 'paint' || inp.ceilFinish === 'gkl') paintArea += floorArea;
  if (paintArea > 0) {
    quantities.push({ label: 'Краска (2 слоя, с запасом 15%)', value: Math.ceil(paintArea * 2 / 10 * 1.15 * 10) / 10, unit: 'л' });
  }

  if (inp.floorFinish === 'laminat') quantities.push({ label: 'Ламинат', value: Math.ceil(floorArea * reserve / 2.2), unit: 'пач.' });
  if (inp.floorFinish === 'parket') quantities.push({ label: 'Паркетная доска', value: Math.ceil(floorArea * reserve / 1.8), unit: 'пач.' });
  if (inp.floorFinish === 'linoleum') quantities.push({ label: 'Линолеум, ширина 3 м', value: Math.ceil(floorArea * reserve / 3 * 10) / 10, unit: 'п.м' });

  var tileArea = 0;
  if (inp.floorFinish === 'plitka') tileArea += floorArea;
  if (inp.wallFinish === 'tile') tileArea += netWalls;
  if (tileArea > 0) quantities.push({ label: 'Плитка (коробки по 1,44 м²)', value: Math.ceil(tileArea * reserve / 1.44), unit: 'кор.' });

  if (inp.wallFinish === 'oboi') quantities.push({ label: 'Обои (рулоны 0,53×10 м, с подгонкой)', value: Math.ceil(netWalls / (5.3 * 0.85)), unit: 'рул.' });
  if (inp.wallFinish === 'plaster') quantities.push({ label: 'Штукатурка, мешки 25 кг (ориентир)', value: Math.ceil(netWalls / 2), unit: 'меш.' });

  return {
    floorArea: floorArea, ceilingArea: floorArea, perimeter: perimeter,
    grossWalls: grossWalls, netWalls: netWalls,
    works: works, materials: materials, extras: extras,
    worksTotal: worksTotal, materialsTotal: materialsTotal, extrasTotal: extrasTotal,
    gross: gross, discountAmount: discountAmount, contingencyAmount: contingencyAmount,
    total: total, perM2: floorArea > 0 ? total / floorArea : 0, paymentStages: paymentStages,
    quantities: quantities
  };
}

var moneyFmt = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 });
var numFmt = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 1 });
function fmtMoney(v) { return isFinite(v) ? moneyFmt.format(v) : '—'; }

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { calculate: calculate, REPAIR_TYPES: REPAIR_TYPES, FLOOR_FINISHES: FLOOR_FINISHES, WALL_FINISHES: WALL_FINISHES, CEIL_FINISHES: CEIL_FINISHES };
}

/* ---------- DOM ---------- */
if (typeof document !== 'undefined') {
  var FIELD_IDS = [
    'objName', 'repairType', 'openings', 'length', 'width', 'height',
    'floorFinish', 'floorMatPrice', 'floorWorkRate',
    'wallFinish', 'wallMatPrice', 'wallWorkRate',
    'ceilFinish', 'ceilMatPrice', 'ceilWorkRate',
    'prepRate', 'dismantleRate', 'reservePct',
    'electroPoints', 'electroPrice', 'plumbingPoints', 'plumbingPrice',
    'garbageBags', 'garbagePrice', 'dismantleEnabled',
    'discountPct', 'contingencyPct', 'advancePct', 'finalPct'
  ];
  var STORAGE_KEY = 'remontsmeta-draft-v1';
  var els = {};
  FIELD_IDS.forEach(function (id) { els[id] = document.getElementById(id); });
  var lastResult = null;
  var lastInput = null;

  function readInput() {
    var inp = {};
    FIELD_IDS.forEach(function (id) {
      if (!els[id]) return;
      inp[id] = els[id].type === 'checkbox' ? els[id].checked : els[id].value;
    });
    return inp;
  }

  function renderLines(tbodyId, lines, emptyText) {
    var body = document.getElementById(tbodyId);
    body.innerHTML = '';
    if (!lines.length) {
      body.innerHTML = '<tr><td colspan="2">' + emptyText + '</td></tr>';
      return;
    }
    lines.forEach(function (l) {
      var tr = document.createElement('tr');
      tr.innerHTML = '<td>' + l.label + '</td><td>' + fmtMoney(l.total) + '</td>';
      body.appendChild(tr);
    });
  }

  function recalc(saveState) {
    lastInput = readInput();
    lastResult = calculate(lastInput);

    document.getElementById('grandTotal').textContent = fmtMoney(lastResult.total);
    document.getElementById('perM2Value').textContent = lastResult.floorArea > 0
      ? '≈ ' + fmtMoney(lastResult.perM2) + ' за м² площади'
      : 'Укажи размеры помещения';
    document.getElementById('areaFloor').textContent = numFmt.format(lastResult.floorArea) + ' м²';
    document.getElementById('areaWalls').textContent = numFmt.format(lastResult.netWalls) + ' м²';
    document.getElementById('areaPerimeter').textContent = numFmt.format(lastResult.perimeter) + ' м';

    renderLines('worksBody', lastResult.works, 'Нет работ');
    renderLines('materialsBody', lastResult.materials, 'Нет материалов');
    renderLines('extrasBody', lastResult.extras, 'Дополнительные работы не выбраны');

    document.getElementById('worksTotal').textContent = fmtMoney(lastResult.worksTotal);
    document.getElementById('materialsTotal').textContent = fmtMoney(lastResult.materialsTotal);
    document.getElementById('extrasTotal').textContent = fmtMoney(lastResult.extrasTotal);
    document.getElementById('discountValue').textContent = '− ' + fmtMoney(lastResult.discountAmount);
    document.getElementById('contingencyValue').textContent = '+ ' + fmtMoney(lastResult.contingencyAmount);

    var stages = lastResult.paymentStages;
    document.getElementById('advanceLabel').textContent = 'Аванс (' + stages.advancePct + '%)';
    document.getElementById('midStageLabel').textContent = 'Промежуточный этап (' + stages.midPct + '%)';
    document.getElementById('finalStageLabel').textContent = 'Финальный расчёт (' + stages.finalPct + '%)';
    document.getElementById('advanceValue').textContent = fmtMoney(stages.advanceAmount);
    document.getElementById('midStageValue').textContent = fmtMoney(stages.midStageAmount);
    document.getElementById('finalStageValue').textContent = fmtMoney(stages.finalStageAmount);

    if (saveState) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(lastInput)); } catch (e) { /* ignore */ }
    }

    var list = document.getElementById('qtyList');
    list.innerHTML = '';
    if (!lastResult.quantities.length) list.innerHTML = '<li>Расход не рассчитан для выбранной отделки</li>';
    lastResult.quantities.forEach(function (q) {
      var li = document.createElement('li');
      li.textContent = q.label + ': ' + numFmt.format(q.value) + ' ' + q.unit;
      list.appendChild(li);
    });
  }

  function setStatus(t) { document.getElementById('formStatus').textContent = t; }

  function summaryText() {
    var r = lastResult;
    var lines = [];
    lines.push('СМЕТА РЕМОНТА — ' + (els.objName.value || ''));
    lines.push('Площадь: ' + numFmt.format(r.floorArea) + ' м², стены: ' + numFmt.format(r.netWalls) + ' м²');
    lines.push('');
    lines.push('РАБОТЫ');
    r.works.forEach(function (l) { lines.push('• ' + l.label + ' — ' + moneyFmt.format(l.total)); });
    lines.push('Итого работы: ' + moneyFmt.format(r.worksTotal));
    lines.push('');
    lines.push('МАТЕРИАЛЫ');
    r.materials.forEach(function (l) { lines.push('• ' + l.label + ' — ' + moneyFmt.format(l.total)); });
    lines.push('Итого материалы: ' + moneyFmt.format(r.materialsTotal));
    if (r.extras.length) {
      lines.push('');
      lines.push('ДОПОЛНИТЕЛЬНО');
      r.extras.forEach(function (l) { lines.push('• ' + l.label + ' — ' + moneyFmt.format(l.total)); });
    }
    lines.push('');
    lines.push('Скидка: ' + moneyFmt.format(r.discountAmount) + ' · Непредвиденные: ' + moneyFmt.format(r.contingencyAmount));
    lines.push('Платежи: аванс ' + r.paymentStages.advancePct + '% — ' + moneyFmt.format(r.paymentStages.advanceAmount) +
      '; промежуточный этап ' + r.paymentStages.midPct + '% — ' + moneyFmt.format(r.paymentStages.midStageAmount) +
      '; финальный расчёт ' + r.paymentStages.finalPct + '% — ' + moneyFmt.format(r.paymentStages.finalStageAmount));
    lines.push('ИТОГО: ' + moneyFmt.format(r.total) + ' (' + fmtMoney(r.perM2) + ' / м²)');
    lines.push('');
    lines.push('Расход материалов:');
    r.quantities.forEach(function (q) { lines.push('• ' + q.label + ' — ' + numFmt.format(q.value) + ' ' + q.unit); });
    return lines.join('\n');
  }

  function applyFinish(group, selectEl, catalog, priceEl, workEl) {
    var item = catalog[selectEl.value];
    if (!item) return;
    priceEl.value = item.matPrice;
    workEl.value = item.workRate;
  }

  function init() {
    try {
      var saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        var data = JSON.parse(saved);
        Object.keys(data).forEach(function (k) {
          if (!els[k]) return;
          if (els[k].type === 'checkbox') els[k].checked = !!data[k];
          else els[k].value = data[k];
        });
      }
    } catch (e) { /* ignore */ }

    if (window.workToolsShare) {
      var sharedState = window.workToolsShare.stateFromHash();
      if (sharedState) {
        Object.keys(sharedState).forEach(function (k) {
          if (!els[k]) return;
          if (els[k].type === 'checkbox') els[k].checked = !!sharedState[k];
          else els[k].value = sharedState[k];
        });
      }
    }

    FIELD_IDS.forEach(function (id) {
      if (els[id]) els[id].addEventListener('input', function () { recalc(true); });
      if (els[id]) els[id].addEventListener('change', function () { recalc(true); });
    });

    els.repairType.addEventListener('change', function () {
      var rt = REPAIR_TYPES[els.repairType.value];
      if (rt) els.prepRate.value = rt.prepRate;
      recalc();
    });
    els.floorFinish.addEventListener('change', function () {
      applyFinish('floor', els.floorFinish, FLOOR_FINISHES, els.floorMatPrice, els.floorWorkRate); recalc();
    });
    els.wallFinish.addEventListener('change', function () {
      applyFinish('wall', els.wallFinish, WALL_FINISHES, els.wallMatPrice, els.wallWorkRate); recalc();
    });
    els.ceilFinish.addEventListener('change', function () {
      applyFinish('ceil', els.ceilFinish, CEIL_FINISHES, els.ceilMatPrice, els.ceilWorkRate); recalc();
    });

    document.getElementById('printBtn').addEventListener('click', function () { window.print(); });
    document.getElementById('shareBtn').addEventListener('click', function () {
      recalc(false);
      if (!window.workToolsShare) return;
      window.workToolsShare.copyShareLink(lastInput).then(function () {
        setStatus('Ссылка на эту смету скопирована — отправь её заказчику.');
      }, function () { setStatus('Не удалось скопировать ссылку автоматически.'); });
    });

    document.getElementById('copyBtn').addEventListener('click', function () {
      recalc();
      if (navigator.clipboard) {
        navigator.clipboard.writeText(summaryText()).then(function () {
          setStatus('Смета скопирована в буфер обмена.');
        }, function () { setStatus('Не удалось скопировать автоматически.'); });
      }
    });

    recalc();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}
