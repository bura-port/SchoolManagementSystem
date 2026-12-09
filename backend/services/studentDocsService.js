// Past-year documents a student must provide for a grade.
const { classNumber } = require('./classService');

const KINDS = {
  grade6_certificate: { label: 'Grade 6 certificate', multi: false },
  grade78_transcript: { label: 'Grade 7 and 8 transcript', multi: true },
  grade8_ministry_certificate: { label: 'Grade 8 certificate (Ministry)', multi: false },
  grade9_certificate: { label: 'Grade 9 certificate', multi: false },
  grade10_certificate: { label: 'Grade 10 certificate', multi: false },
  grade11_certificate: { label: 'Grade 11 certificate', multi: false }
};

// Grade being registered for -> documents of the past years
const REQUIRED_BY_GRADE = {
  9: ['grade6_certificate', 'grade78_transcript', 'grade8_ministry_certificate'],
  10: ['grade9_certificate'],
  11: ['grade10_certificate'],
  12: ['grade11_certificate']
};

const MAX_FILES_PER_KIND = 4;

function requiredKinds(className) {
  const n = classNumber(className);
  return (n !== null && REQUIRED_BY_GRADE[n]) || [];
}

function slotsFor(className) {
  return requiredKinds(className).map(kind => ({
    kind,
    label: KINDS[kind].label,
    multi: KINDS[kind].multi
  }));
}

// Checks the real file content, not only the extension.
function detectType(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (buf.subarray(0, 4).toString('latin1') === '%PDF') return 'application/pdf';
  if (buf.subarray(0, 4).toString('latin1') === 'RIFF' && buf.subarray(8, 12).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}

function safeName(name) {
  return (
    String(name || 'file')
      .replace(/^.*[\\/]/, '')
      .replace(/[^\w.\- ]+/g, '_')
      .slice(0, 80) || 'file'
  );
}

module.exports = {
  KINDS,
  MAX_FILES_PER_KIND,
  requiredKinds,
  slotsFor,
  detectType,
  safeName
};
