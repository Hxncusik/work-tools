/* ЧистыйРасчёт — цена уборки и чек-лист. Модель доступна в Node. */

var CLEAN_TYPES = {
  maintain: { baseRate: 90, hoursPer100m2: 1.4, label: 'Поддерживающая уборка' },
  general: { baseRate: 160, hoursPer100m2: 2.6, label: 'Генеральная уборка' },
  repair: { baseRate: 230, hoursPer100m2: 4.2, label: 'Уборка после ремонта' },
  moving: { baseRate: 180, hoursPer100m2: 3.0, label: 'Уборка при переезде / продаже' }
};

var DIRT_MULTIPLIERS = { normal: 1, heavy: 1.25, extreme: 1.5 };
var FURNITURE_MULTIPLIERS = { empty: 0.9, normal: 1, cluttered: 1.2 };

function num(v) { var n = parseFloat(v); return isFinite(n) && n > 0 ? n : 0; }
function isOn(v) { return v === true || v === 'on' || v === 'true'; }
function round100(v) { return Math.round(v * 100) / 100; }

function calculate(inp) {
  var area = num(inp.area);
  var base = area * num(inp.baseRate);

  var multipliers = [DIRT_MULTIPLIERS[inp.dirtLevel] || 1, FURNITURE_MULTIPLIERS[inp.furnitureLevel] || 1];
  if (isOn(inp.ecoChemistry)) multipliers.push(1.10);
  if (isOn(inp.hasPets)) multipliers.push(1.10);

  var afterMultipliers = base;
  multipliers.forEach(function (m) { afterMultipliers *= m; });
  var multiplierAdjust = afterMultipliers - base;

  var lines = [];
  function add(label, amount) { if (amount > 0) lines.push({ label: label, amount: round100(amount) }); }

  add('Базовая уборка: ' + area + ' м² × ' + num(inp.baseRate) + ' ₽', base);
  add('Сложность, загрязнённость, эко-химия и животные', multiplierAdjust);

  var extraBathrooms = Math.max(0, Math.floor(num(inp.bathrooms)) - 1);
  add('Санузлы сверх первого: ' + extraBathrooms, extraBathrooms * num(inp.bathroomPrice));
  add('Окна: ' + num(inp.windows), num(inp.windows) * num(inp.windowPrice));
  add('Балконы: ' + num(inp.balconies), num(inp.balconies) * num(inp.balconyPrice));
  if (isOn(inp.kitchenDegrease)) add('Обезжиривание кухни', num(inp.kitchenPrice));
  if (isOn(inp.fridgeInside)) add('Холодильник изнутри', num(inp.fridgePrice));
  if (isOn(inp.ovenInside)) add('Духовка изнутри', num(inp.ovenPrice));
  add('Химчистка мебели: ' + num(inp.sofas) + ' мест', num(inp.sofas) * num(inp.sofaPrice));

  var subtotal = lines.reduce(function (s, l) { return s + l.amount; }, 0);
  var discountAmount = subtotal * num(inp.discountPct) / 100;
  var afterDiscount = subtotal - discountAmount;

  var urgentFee = isOn(inp.urgent) ? afterDiscount * 0.20 : 0;
  if (urgentFee > 0) {
    lines.push({ label: 'Срочный выезд сегодня (+20%)', amount: round100(urgentFee) });
  }
  if (discountAmount > 0) {
    lines.push({ label: 'Скидка постоянному клиенту', amount: -round100(discountAmount) });
  }

  var beforeMin = afterDiscount + urgentFee;
  var minTopUp = 0;
  if (beforeMin > 0 && beforeMin < num(inp.minOrder)) {
    minTopUp = num(inp.minOrder) - beforeMin;
    lines.push({ label: 'Доплата до минимального заказа', amount: round100(minTopUp) });
  }
  var total = beforeMin + minTopUp;

  /* Длительность: норма по типу уборки × множители сложности + допы */
  var norm = (CLEAN_TYPES[inp.cleanType] || CLEAN_TYPES.general).hoursPer100m2;
  var hours = (area / 100) * norm * (DIRT_MULTIPLIERS[inp.dirtLevel] || 1) * (FURNITURE_MULTIPLIERS[inp.furnitureLevel] || 1);
  hours += num(inp.windows) * 0.2 + num(inp.balconies) * 0.5 + num(inp.sofas) * 0.5;
  if (isOn(inp.kitchenDegrease)) hours += 0.5;
  if (isOn(inp.fridgeInside)) hours += 0.25;
  if (isOn(inp.ovenInside)) hours += 0.4;
  hours += extraBathrooms * 0.4;
  hours = Math.max(hours, 0.5);
  var team = Math.min(3, Math.max(1, Math.ceil(hours / 2.5)));

  return {
    lines: lines, total: round100(total), subtotal: round100(subtotal),
    discountAmount: round100(discountAmount), urgentFee: round100(urgentFee),
    minTopUp: round100(minTopUp),
    baseAmount: round100(base), multiplierAdjust: round100(multiplierAdjust),
    perM2: area > 0 ? round100(total / area) : 0,
    hours: round100(hours), team: team,
    checklist: buildChecklist(inp)
  };
}

function buildChecklist(inp) {
  var items = [];
  function zone(title) { items.push({ zone: true, label: title }); }
  function item(label) { items.push({ zone: false, label: label }); }

  zone('Все зоны');
  item('Проветрить помещение, собрать крупный мусор');
  item('Пропылесосить полы и мягкую мебель');
  item('Влажная уборка полов');
  item('Протереть видимые поверхности, ручки и выключатели');
  item('Вымыть зеркала и стеклянные поверхности');
  item('Вынести мусор, заменить пакеты');

  var type = inp.cleanType || 'general';
  if (type === 'maintain') {
    zone('Поддерживающая уборка');
    item('Смена полотенец в санузле (если предоставлены)');
    item('Аккуратно расставить вещи по местам');
  }
  if (type === 'general' || type === 'moving' || type === 'repair') {
    zone(type === 'repair' ? 'Специфика послеремонтной уборки' : 'Дополнительно при генеральной уборке');
    item('Отмыть строительную пыль со стен, подоконников и плинтусов');
    item('Убрать следы краски, клея и герметика там, где это допустимо');
    item('Помыть батареи и вентиляционные решётки');
    item('Снять и постирать съёмные чехлы, если входит в заказ');
  }

  zone('Кухня');
  item('Фасады и фартук: обезжирить и протереть');
  item('Варочная поверхность и раковина');
  item('Внешние поверхности техники');
  if (isOn(inp.kitchenDegrease)) item('Глубокое обезжиривание кухни');
  if (isOn(inp.fridgeInside)) item('Холодильник изнутри, убрать просроченное по согласованию');
  if (isOn(inp.ovenInside)) item('Духовка изнутри');

  zone('Санузлы');
  item('Плитка и швы: очистка без агрессивного воздействия на покрытие');
  item('Сантехника, смесители, зеркала');
  item('Пол и плинтусы, сливные отверстия');

  if (num(inp.windows) > 0) {
    zone('Окна и балконы');
    item('Стёкла и рамы со стороны помещения' + (num(inp.balconies) > 0 ? ', балконы' : ''));
    item('Подоконники и москитные сетки при доступе');
  }

  if (num(inp.sofas) > 0) {
    zone('Химчистка мебели');
    item('Локальная обработка пятен, затем общая чистка ' + num(inp.sofas) + ' мест');
    item('Проверить высыхание и предупредить клиента о времени полного высыхания');
  }

  zone('Приёмка');
  item('Фото «до/после» при наличии согласия клиента');
  item('Отметить повреждения или неудовлетворительные следы, обнаруженные в процессе');

  return items;
}

function buildClientReport(result, checkedLabels) {
  var checked = checkedLabels || [];
  var tasks = result.checklist.filter(function (it) { return !it.zone; });
  var done = tasks.filter(function (it) { return checked.indexOf(it.label) !== -1; });
  var pending = tasks.filter(function (it) { return checked.indexOf(it.label) === -1; });
  var lines = ['ОТЧЁТ ПО УБОРКЕ', 'Выполнено пунктов чек-листа: ' + done.length + ' из ' + tasks.length, ''];
  done.forEach(function (it) { lines.push('✓ ' + it.label); });
  if (pending.length) {
    lines.push('', 'Пока не отмечено выполненным:');
    pending.forEach(function (it) { lines.push('• ' + it.label); });
    lines.push('', 'Если по какому-то пункту есть замечание — напишите, разберём в рамках заказа.');
  } else if (tasks.length) {
    lines.push('', 'Все пункты отмечены выполненными. Хорошего дня!');
  }
  return lines.join('\n');
}

var moneyFmt = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 });
function fmtMoney(v) { return isFinite(v) ? moneyFmt.format(v) : '—'; }

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { calculate: calculate, buildChecklist: buildChecklist, buildClientReport: buildClientReport, CLEAN_TYPES: CLEAN_TYPES };
}

/* ---------- DOM ---------- */
if (typeof document !== 'undefined') {
  var FIELD_IDS = [
    'objectType', 'area', 'cleanType', 'baseRate', 'dirtLevel', 'furnitureLevel', 'frequency',
    'bathrooms', 'bathroomPrice', 'minOrder',
    'windows', 'windowPrice', 'balconies', 'balconyPrice', 'sofas', 'sofaPrice',
    'kitchenDegrease', 'fridgeInside', 'ovenInside', 'ecoChemistry', 'hasPets', 'urgent',
    'kitchenPrice', 'fridgePrice', 'ovenPrice', 'discountPct'
  ];
  var CHECKBOX_IDS = ['kitchenDegrease', 'fridgeInside', 'ovenInside', 'ecoChemistry', 'hasPets', 'urgent'];
  var els = {};
  FIELD_IDS.forEach(function (id) { els[id] = document.getElementById(id); });
  var lastResult = null;
  var lastInput = null;
  var CHECKED_KEY = 'chistyj-raschet-checked-v1';
  var checkedTasks = [];
  try {
    var parsedChecked = JSON.parse(localStorage.getItem(CHECKED_KEY) || '[]');
    if (Array.isArray(parsedChecked)) checkedTasks = parsedChecked;
  } catch (e) { /* ignore */ }

  function saveCheckedTasks() {
    try { localStorage.setItem(CHECKED_KEY, JSON.stringify(checkedTasks)); } catch (e) { /* ignore */ }
  }

  function updateChecklistProgress() {
    var total = 0;
    var done = 0;
    (lastResult ? lastResult.checklist : []).forEach(function (it) {
      if (!it.zone) {
        total += 1;
        if (checkedTasks.indexOf(it.label) !== -1) done += 1;
      }
    });
    document.getElementById('checklistProgress').textContent =
      'Выполнено: ' + done + ' из ' + total + (total > 0 && done === total ? ' — уборка завершена ✓' : '');
  }

  function readInput() {
    var inp = {};
    FIELD_IDS.forEach(function (id) {
      if (!els[id]) return;
      inp[id] = els[id].type === 'checkbox' ? els[id].checked : els[id].value;
    });
    return inp;
  }

  function renderLines() {
    var body = document.getElementById('linesBody');
    body.innerHTML = '';
    lastResult.lines.forEach(function (l) {
      var tr = document.createElement('tr');
      tr.innerHTML = '<td>' + l.label + '</td><td>' + (l.amount < 0 ? '− ' : '') + fmtMoney(Math.abs(l.amount)) + '</td>';
      body.appendChild(tr);
    });
    var totalTr = document.createElement('tr');
    totalTr.className = 'total-row';
    totalTr.innerHTML = '<td><strong>Итого</strong></td><td><strong>' + fmtMoney(lastResult.total) + '</strong></td>';
    body.appendChild(totalTr);
  }

  function renderChecklist() {
    var ul = document.getElementById('checklist');
    ul.innerHTML = '';
    lastResult.checklist.forEach(function (it) {
      var li = document.createElement('li');
      if (it.zone) {
        li.className = 'zone';
        li.textContent = it.label;
      } else {
        li.className = 'task' + (checkedTasks.indexOf(it.label) !== -1 ? ' done' : '');
        var cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = checkedTasks.indexOf(it.label) !== -1;
        cb.setAttribute('aria-label', it.label);
        cb.addEventListener('change', function () {
          if (cb.checked && checkedTasks.indexOf(it.label) === -1) checkedTasks.push(it.label);
          if (!cb.checked) checkedTasks = checkedTasks.filter(function (x) { return x !== it.label; });
          saveCheckedTasks();
          li.classList.toggle('done', cb.checked);
          updateChecklistProgress();
        });
        var span = document.createElement('span');
        span.textContent = it.label;
        li.appendChild(cb);
        li.appendChild(span);
      }
      ul.appendChild(li);
    });
    updateChecklistProgress();
  }

  function recalc() {
    lastInput = readInput();
    lastResult = calculate(lastInput);

    document.getElementById('grandTotal').textContent = fmtMoney(lastResult.total);
    document.getElementById('perM2Value').textContent = lastResult.perM2 > 0
      ? '≈ ' + fmtMoney(lastResult.perM2) + ' за м²' : 'Укажи площадь';
    document.getElementById('durationValue').textContent = lastResult.hours.toFixed(1).replace('.', ',') + ' ч';
    document.getElementById('teamValue').textContent = lastResult.team + ' чел.';
    document.getElementById('rateValue').textContent = fmtMoney(lastResult.perM2) + '/м²';

    renderLines();
    renderChecklist();
  }

  function setStatus(t) { document.getElementById('formStatus').textContent = t; }

  function summaryText() {
    var r = lastResult;
    var lines = ['РАСЧЁТ УБОРКИ — ' + fmtMoney(r.total) + ' (' + fmtMoney(r.perM2) + '/м²)', 'Длительность ≈ ' + r.hours + ' ч, клинеров: ' + r.team, ''];
    r.lines.forEach(function (l) { lines.push('• ' + l.label + ' — ' + fmtMoney(l.amount)); });
    lines.push('', 'ЧЕК-ЛИСТ');
    r.checklist.forEach(function (it) { lines.push(it.zone ? '\n' + it.label : '☐ ' + it.label); });
    return lines.join('\n');
  }

  function init() {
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
      if (els[id]) {
        els[id].addEventListener('input', recalc);
        els[id].addEventListener('change', recalc);
      }
    });

    els.frequency.addEventListener('change', function () {
      var discounts = { once: 0, biweekly: 10, weekly: 20, monthly: 5 };
      if (els.discountPct) els.discountPct.value = discounts[els.frequency.value] || 0;
      recalc();
    });

    els.cleanType.addEventListener('change', function () {
      var ct = CLEAN_TYPES[els.cleanType.value];
      if (ct) els.baseRate.value = ct.baseRate;
      recalc();
    });

    document.getElementById('shareBtn').addEventListener('click', function () {
      recalc();
      if (!window.workToolsShare) return;
      window.workToolsShare.copyShareLink(lastInput).then(function () {
        setStatus('Ссылка на этот расчёт скопирована — отправь её клиенту.');
      }, function () { setStatus('Не удалось скопировать ссылку автоматически.'); });
    });

    document.getElementById('copyBtn').addEventListener('click', function () {
      recalc();
      if (navigator.clipboard) {
        navigator.clipboard.writeText(summaryText()).then(function () {
          setStatus('Расчёт и чек-лист скопированы.');
        }, function () { setStatus('Не удалось скопировать автоматически.'); });
      }
    });
    document.getElementById('reportBtn').addEventListener('click', function () {
      recalc();
      if (navigator.clipboard) {
        navigator.clipboard.writeText(buildClientReport(lastResult, checkedTasks)).then(function () {
          setStatus('Отчёт клиенту скопирован.');
        }, function () { setStatus('Не удалось скопировать автоматически.'); });
      }
    });
    document.getElementById('printBtn').addEventListener('click', function () { window.print(); });

    recalc();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}
