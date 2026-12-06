(async function () {
  const box = document.getElementById('timetable');
  try {
    const data = await api('/api/teacher/timetable');
    box.replaceChildren();
    if (!data.slots.length) {
      box.textContent = 'Management has not set your timetable yet.';
      return;
    }
    box.append(buildTimetable(data, s => [s.subject_name, s.class_name]));
  } catch (err) {
    box.textContent = '';
    document.getElementById('error').textContent = err.message;
  }
})();