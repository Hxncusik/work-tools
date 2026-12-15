/* УрокАбонемент — расписание и абонемент репетитора. Модель доступна в Node. */

var WEEKDAYS_RU = { 1: 'Пн', 2: 'Вт', 3: 'Ср', 4: 'Чт', 5: 'Пт', 6: 'Сб', 7: 'Вс' };

function num(v) { var n = parseFloat(v); return isFinite(n) && n > 0 ? n : 0; }
function round2(v) { return Math.round(v * 100) / 100; }
function pad2(n) { return (n < 10 ? '0' : '') + n; }

function parseISODateUTC(iso) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  if (!m) return null;
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

function formatISODateUTC(d) {
  return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
}

function weekdayMonBased(d) {
  var day = d.getUTCDay(); /* 0 = воскресенье */
  return day === 0 ? 7 : day;
}

function generateSchedule(startISO, weekdays, count, holidays) {
  var start = parseISODateUTC(startISO);
  var wanted = {};
  (weekdays || []).forEach(function (w) { wanted[Number(w)] = true; });
  var total = Math.max(0, Math.floor(num(count)));
  var toSkip = Math.max(0, Math.floor(num(holidays)));
  var result = [];
  if (!start || total === 0 || !Object.keys(wanted).length) return result;

  var skipped = 0;
  var cursor = new Date(start.getTime());
  var guard = 0;
  while (result.length < total && guard < 366 * 3) {
    if (wanted[weekdayMonBased(cursor)]) {
      if (skipped < toSkip) {
        skipped += 1;
      } else {
        var wd = weekdayMonBased(cursor);
        result.push({ date: formatISODateUTC(cursor), weekday: wd, weekdayLabel: WEEKDAYS_RU[wd] || '' });
      }
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
    guard += 1;
  }
  return result;
}

function calculate(inp) {
  var count = Math.max(0, Math.floor(num(inp.lessonsCount)));
  var lessonPrice = num(inp.lessonPrice);
  var discountAmount = round2(count * lessonPrice * num(inp.discountPct) / 100);
  var lessonsNet = round2(count * lessonPrice - discountAmount);
  var travelPerLesson = inp.format === 'offline' ? num(inp.travelPerLesson) : 0;
  var travelTotal = round2(travelPerLesson * count);
  var total = round2(lessonsNet + travelTotal);
  var perLesson = count > 0 ? round2(total / count) : 0;

  var schedule = generateSchedule(inp.startDate, inp.weekdays || [], count, inp.holidaysCount)
    .map(function (s, i) {
      return {
        index: i + 1, date: s.date, weekday: s.weekday, weekdayLabel: s.weekdayLabel,
        cumulative: round2(perLesson * (i + 1))
      };
    });

  var monthly = [];
  schedule.forEach(function (s) {
    var key = String(s.date).slice(0, 7);
    var row = null;
    for (var i = 0; i < monthly.length; i++) if (monthly[i].month === key) row = monthly[i];
    if (!row) { row = { month: key, lessons: 0, amount: 0 }; monthly.push(row); }
    row.lessons += 1;
    row.amount = round2(row.amount + perLesson);
  });

  return {
    lessonsCount: count,
    lessonPrice: lessonPrice,
    discountAmount: discountAmount,
    lessonsNet: lessonsNet,
    travelPerLesson: travelPerLesson,
    travelTotal: travelTotal,
    total: total,
    perLesson: perLesson,
    schedule: schedule,
    monthly: monthly,
    firstDate: schedule.length ? schedule[0].date : '',
    lastDate: schedule.length ? schedule[schedule.length - 1].date : ''
  };
}

function findNextLesson(schedule, referenceISO) {
  if (!referenceISO) return null;
  for (var i = 0; i < schedule.length; i++) {
    if (schedule[i].date >= referenceISO) return schedule[i];
  }
  return null;
}

function splitLines(text) {
  return String(text || '').split(/\r?\n/).map(function (s) { return s.trim(); });
}

var moneyFmt = new Intl.NumberFormat('ru-RU', { style: 'currency', currency: 'RUB', maximumFractionDigits: 0 });
function fmtMoney(v) { return isFinite(v) ? moneyFmt.format(v) : '—'; }
function fmtDateRu(iso) {
  if (!iso) return '—';
  var p = String(iso).split('-');
  return p.length === 3 ? p[2] + '.' + p[1] + '.' + p[0] : iso;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { calculate: calculate, generateSchedule: generateSchedule, splitLines: splitLines, findNextLesson: findNextLesson };
}

/* ---------- DOM ---------- */
if (typeof document !== 'undefined') {
  var FIELD_IDS = [
    'studentName', 'subject', 'lessonPrice', 'lessonMinutes', 'lessonsCount',
    'discountPct', 'startDate', 'holidaysCount', 'format', 'travelPerLesson', 'topics'
  ];
  var els = {};
  FIELD_IDS.forEach(function (id) { els[id] = document.getElementById(id); });
  var weekdayBoxes = Array.prototype.slice.call(document.querySelectorAll('.weekday'));
  var lastResult = null;
  var lastInput = null;

  function selectedWeekdays() {
    return weekdayBoxes.filter(function (b) { return b.checked; }).map(function (b) { return Number(b.value); });
  }

  function readInput() {
    var inp = {};
    FIELD_IDS.forEach(function (id) { if (els[id]) inp[id] = els[id].value; });
    inp.weekdays = selectedWeekdays();
    return inp;
  }

  function recalc() {
    lastInput = readInput();
    lastResult = calculate(lastInput);

    document.getElementById('grandTotal').textContent = fmtMoney(lastResult.total);
    document.getElementById('perLessonValue').textContent = lastResult.lessonsCount > 0
      ? '≈ ' + fmtMoney(lastResult.perLesson) + ' за урок' : 'Укажи количество занятий';
    document.getElementById('lessonsValue').textContent = String(lastResult.lessonsCount);
    document.getElementById('periodValue').textContent = lastResult.firstDate
      ? fmtDateRu(lastResult.firstDate) + ' — ' + fmtDateRu(lastResult.lastDate) : '—';
    document.getElementById('formatValue').textContent = lastInput.format === 'offline' ? 'Очно' : 'Онлайн';

    var topics = splitLines(lastInput.topics);
    var body = document.getElementById('scheduleBody');
    body.innerHTML = '';
    if (!lastResult.schedule.length) {
      body.innerHTML = '<tr><td colspan="4">Выбери хотя бы один день недели и дату начала.</td></tr>';
    } else {
      var nextLesson = findNextLesson(lastResult.schedule, todayISO());
      lastResult.schedule.forEach(function (s) {
        var topic = topics[s.index - 1] || '—';
        var tr = document.createElement('tr');
        var isNext = nextLesson && s.date === nextLesson.date;
        if (isNext) tr.className = 'next-lesson';
        tr.innerHTML = '<td>' + s.index + '</td><td>' + fmtDateRu(s.date) + ' (' + s.weekdayLabel + ')' +
          (isNext ? ' · ближайший' : '') + '</td>' +
          '<td></td><td class="money">' + fmtMoney(s.cumulative) + '</td>';
        tr.children[2].textContent = topic;
        body.appendChild(tr);
      });
    }

    var monthlyBody = document.getElementById('monthlyBody');
    monthlyBody.innerHTML = '';
    if (!lastResult.monthly.length) {
      monthlyBody.innerHTML = '<tr><td>Нет данных</td></tr>';
    } else {
      lastResult.monthly.forEach(function (m) {
        var parts = m.month.split('-');
        var label = parts[1] + '.' + parts[0] + ' · ' + m.lessons + ' ур.';
        var tr = document.createElement('tr');
        tr.innerHTML = '<td></td><td class="money">' + fmtMoney(m.amount) + '</td>';
        tr.children[0].textContent = label;
        monthlyBody.appendChild(tr);
      });
    }
  }

  function setStatus(t) { document.getElementById('formStatus').textContent = t; }

  function summaryText() {
    var inp = lastInput, r = lastResult;
    var topics = splitLines(inp.topics);
    var lines = [];
    lines.push('АБОНЕМЕНТ — ' + (inp.subject || '') + (inp.studentName ? ' · ' + inp.studentName : ''));
    lines.push('Всего: ' + fmtMoney(r.total) + ' за ' + r.lessonsCount + ' занятий (' + fmtMoney(r.perLesson) + '/урок, ' +
      (inp.lessonMinutes || '—') + ' мин, формат: ' + (inp.format === 'offline' ? 'очно' : 'онлайн') + ')');
    if (r.discountAmount > 0) lines.push('Скидка за пакет: −' + fmtMoney(r.discountAmount));
    lines.push('');
    lines.push('РАСПИСАНИЕ');
    r.schedule.forEach(function (s) {
      lines.push(s.index + '. ' + fmtDateRu(s.date) + ' (' + s.weekdayLabel + ')' + (topics[s.index - 1] ? ' — ' + topics[s.index - 1] : ''));
    });
    lines.push('');
    lines.push('ОПЛАТА ПО МЕСЯЦАМ');
    r.monthly.forEach(function (m) { lines.push(m.month + ': ' + fmtMoney(m.amount)); });
    return lines.join('\n');
  }

  function todayISO() {
    var n = new Date();
    return n.getFullYear() + '-' + pad2(n.getMonth() + 1) + '-' + pad2(n.getDate());
  }

  function init() {
    if (!els.startDate.value) els.startDate.value = todayISO();
    if (window.workToolsShare) {
      var sharedState = window.workToolsShare.stateFromHash();
      if (sharedState) {
        Object.keys(sharedState).forEach(function (k) {
          if (k === 'weekdays') return;
          if (els[k]) els[k].value = sharedState[k];
        });
        if (Array.isArray(sharedState.weekdays)) {
          weekdayBoxes.forEach(function (b) {
            b.checked = sharedState.weekdays.indexOf(Number(b.value)) !== -1;
          });
        }
      }
    }
    FIELD_IDS.forEach(function (id) {
      if (els[id]) {
        els[id].addEventListener('input', recalc);
        els[id].addEventListener('change', recalc);
      }
    });
    weekdayBoxes.forEach(function (b) { b.addEventListener('change', recalc); });

    document.getElementById('shareBtn').addEventListener('click', function () {
      recalc();
      if (!window.workToolsShare) return;
      window.workToolsShare.copyShareLink(lastInput).then(function () {
        setStatus('Ссылка на это расписание скопирована — отправь её ученику или родителю.');
      }, function () { setStatus('Не удалось скопировать ссылку автоматически.'); });
    });

    document.getElementById('copyBtn').addEventListener('click', function () {
      recalc();
      if (navigator.clipboard) {
        navigator.clipboard.writeText(summaryText()).then(function () {
          setStatus('План абонемента скопирован.');
        }, function () { setStatus('Не удалось скопировать автоматически.'); });
      }
    });
    document.getElementById('printBtn').addEventListener('click', function () { window.print(); });

    recalc();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
}
