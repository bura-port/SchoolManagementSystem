const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// Every subject gets its own soft colour
function subjectColor(name) {
  let h = 0;
  for (const ch of String(name)) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return 'hsl(' + h + ', 70%, 90%)';
}

// data: { periods: [{ period, label }], slots: [{ day, period, subject_name, ... }] }
// lines(slot) gives the text lines to show inside a lesson
function buildTimetable(data, lines) {
  const wrap = document.createElement('div');
  wrap.className = 'tt-wrap';

  const bySlot = new Map(data.slots.map(s => [s.day + '|' + s.period, s]));
  const showSaturday = data.slots.some(s => s.day === 6);
  const days = showSaturday ? 6 : 5;
  const rows = data.periods.filter(p => p.label || data.slots.some(s => s.period === p.period));
  if (!rows.length) {
    wrap.textContent = 'No lessons have been set yet.';
    return wrap;
  }

  const table = document.createElement('table');
  table.className = 'tt-grid';
  const head = document.createElement('tr');
  const first = document.createElement('th');
  first.textContent = 'Period';
  head.append(first);
  for (let d = 0; d < days; d++) {
    const th = document.createElement('th');
    th.textContent = DAY_NAMES[d];
    head.append(th);
  }
  table.append(head);

  rows.forEach(p => {
    const tr = document.createElement('tr');
    const label = document.createElement('td');
    label.className = 'tt-period';
    label.textContent = p.label ? 'P' + p.period + ' · ' + p.label : 'Period ' + p.period;
    tr.append(label);

    for (let d = 1; d <= days; d++) {
      const td = document.createElement('td');
      const slot = bySlot.get(d + '|' + p.period);
      if (slot) {
        const box = document.createElement('div');
        box.className = 'tt-lesson';
        box.style.background = subjectColor(slot.subject_name);
        lines(slot).filter(Boolean).forEach((text, i) => {
          const line = document.createElement(i === 0 ? 'strong' : 'span');
          line.textContent = text;
          box.append(line);
          if (i > 0) box.append(document.createElement('br'));
        });
        td.append(box);
      } else {
        td.className = 'tt-empty';
        td.textContent = '—';
      }
      tr.append(td);
    }
    table.append(tr);
  });
  wrap.append(table);
  return wrap;
}