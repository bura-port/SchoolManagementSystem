
function yearNumber(name) {
  const text = String(name || '');
  const m = text.match(/\d{4}/) || text.match(/\d+/);
  return m ? parseInt(m[0], 10) : null;
}

// Can a student registered in the year "fromName" register for the year "toName"?
// Only for the NEXT year (current + 1), for example 2026/2027 then 2027/2028.
exports.canRegister = (fromName, toName) => {
  if (fromName === null || fromName === undefined) return true; // older student without a year
  const a = yearNumber(fromName);
  const b = yearNumber(toName);
  if (a === null || b === null) return fromName !== toName;
  return b === a + 1;
};