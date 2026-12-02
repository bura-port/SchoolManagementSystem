api('/api/teacher/classes').then(data => {
  document.getElementById('semester').textContent = data.semester
    ? 'Current semester: ' + data.semester
    : 'No semester is open for marks yet. Ask management to set the current semester.';

  const box = document.getElementById('cards');
  if (!data.assignments.length) {
    box.textContent = 'Management has not assigned you to any class yet.';
    return;
  }
  data.assignments.forEach(a => {
    const card = document.createElement('a');
    card.className = 'card';
    card.href = '/pages/teacher/enter-marks.html?a=' + a.id;

    const title = document.createElement('h2');
    title.textContent = a.class_name + ' · ' + a.subject_name;

    const info = document.createElement('p');
    info.className = 'muted';
    info.textContent = a.students + ' students · Open marks';

    card.append(title, info);

    let text = '', kind = '';
    if (a.returned > 0) { text = '↩ Returned: please correct and resubmit'; kind = 'returned'; }
    else if (a.submitted > 0) { text = '⏳ Waiting for approval'; kind = 'submitted'; }
    else if (a.approved > 0) { text = '✅ Submission approved'; kind = 'approved'; }
    if (text) {
      const badge = document.createElement('span');
      badge.className = 'status ' + kind;
      badge.textContent = text;
      card.append(badge);
    }
    box.append(card);
  });
});