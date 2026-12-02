// Grade 12 is the last grade: nobody applies for a Grade 13
const MAX_GRADE = 12;

function classNumber(name) {
  const m = /\d+/.exec(String(name || ''));
  return m ? parseInt(m[0], 10) : null;
}

function isLastGrade(className) {
  const n = classNumber(className);
  return n !== null && n >= MAX_GRADE;
}

// The classes a student may apply for: only the next grade (n + 1).
// If the class name has no number, any other class is allowed.
function targetClasses(currentClassName, classes) {
  const n = classNumber(currentClassName);
  if (n === null) return classes.filter(c => c.name !== currentClassName);
  if (n >= MAX_GRADE) return [];
  return classes.filter(c => classNumber(c.name) === n + 1);
}

module.exports = { MAX_GRADE, classNumber, isLastGrade, targetClasses };