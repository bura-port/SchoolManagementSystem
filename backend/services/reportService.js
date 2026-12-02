const studentModel = require('../models/student.model');
const termModel = require('../models/term.model');
const markModel = require('../models/mark.model');
const gradeService = require('./gradeService');

function createServiceError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

const reportService = {
  buildStudentTermReport(studentId, termId) {
    const student = studentModel.findById(Number(studentId));
    if (!student) {
      throw createServiceError(404, 'Student not found.');
    }

    const term = termModel.findById(Number(termId));
    if (!term) {
      throw createServiceError(404, 'Term not found.');
    }

    const rawMarks = markModel.findByStudentAndTerm(Number(studentId), Number(termId));

    const subjects = rawMarks.map((m) => ({
      subject_id: m.subject_id,
      subject_name: m.subject_name,
      subject_code: m.subject_code,
      score: m.score,
      letter_grade: gradeService.scoreToLetterGrade(m.score),
      passed: gradeService.isPassing(m.score),
      updated_at: m.updated_at,
    }));

    const averageScore = gradeService.calculateAverage(subjects.map((s) => s.score));
    const overallGrade = averageScore !== null
      ? gradeService.scoreToLetterGrade(averageScore)
      : 'N/A';

    return {
      student: {
        id: student.id,
        student_code: student.student_code,
        full_name: student.full_name,
        class_id: student.class_id,
        class_name: student.class_name,
      },
      term: {
        id: term.id,
        name: term.name,
        is_locked: Boolean(term.is_locked),
      },
      subjects,
      summary: {
        subject_count: subjects.length,
        average_score: averageScore,
        overall_grade: overallGrade,
      },
    };
  },
};

module.exports = reportService;