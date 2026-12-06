(async function () {
  let data;
  try { data = await api('/api/student/timetable'); } catch (e) { return; }
  const results = document.getElementById('results');
  if (!results || !data.slots.length) return;

  const box = document.createElement('section');
  box.className = 'card no-print';
  box.style.marginTop = '1rem';
  const details = document.createElement('details');
  details.open = true;
  const summary = document.createElement('summary');
  summary.textContent = '📅 My timetable · ' + data.class_name;
  details.append(summary, buildTimetable(data, s => [s.subject_name, s.teacher_name]));
  box.append(details);
  results.before(box);
})();