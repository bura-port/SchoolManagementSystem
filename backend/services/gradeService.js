// Each row is [lowest score, grade]. The first row the score reaches wins.
// Change the numbers or letters here if your school's scale is different.
const SCALE = [
  [90, 'A+'],
  [85, 'A'],
  [80, 'B+'],
  [75, 'B'],
  [70, 'C+'],
  [65, 'C'],
  [50, 'D']
];

exports.gradeFor = (score) => {
  for (const [min, grade] of SCALE) {
    if (score >= min) return grade;
  }
  return 'F';
};