
const db = require('../config/database');
const markModel = require('../models/mark.model');
const gradeService = require('./gradeService');

function createServiceError(statusCode, message) {
  const err = new Error(message);
  err.statusCode = statusCode;
  return err;
}

const reportService = {
  async buildStudentTermReport(studentId, semesterId) {
    studentId = Number(studentId);
    semesterId = Number(semesterId);

    // Validate the student ID and semester ID.
    if (
      !Number.isInteger(studentId) ||
      studentId <= 0 ||
      !Number.isInteger(semesterId) ||
      semesterId <= 0
    ) {
      throw createServiceError(400, 'Invalid student or semester ID.');
    }

    // Get semester information first.
    const semester = await db.get(
      `SELECT
         s.id,
         s.name,
         s.is_current,
         s.academic_year_id,
         y.name AS year_name

       FROM semesters s

       JOIN academic_years y
         ON y.id = s.academic_year_id

       WHERE s.id = ?`,
      [semesterId]
    );

    if (!semester) {
      throw createServiceError(404, 'Semester not found.');
    }

    // Get student information using the enrollment
    // that matches this semester's academic year.
    const student = await db.get(
      `SELECT
         st.user_id AS id,
         u.login_id,
         st.full_name,
         e.class_id,
         c.name AS class_name

       FROM students st

       JOIN users u
         ON u.id = st.user_id

       JOIN enrollments e
         ON e.student_id = st.user_id
        AND e.academic_year_id = ?

       JOIN classes c
         ON c.id = e.class_id

       WHERE st.user_id = ?
         AND u.role = 'student'`,
      [semester.academic_year_id, studentId]
    );

    if (!student) {
      throw createServiceError(
        404,
        'Student enrollment not found for this academic year.'
      );
    }

    // Get approved component marks.
    const rawMarks = await markModel.findByStudentAndTerm(
      studentId,
      semesterId
    );

    const subjects = rawMarks.map(mark => {
      const complete = mark.complete;
      const total = mark.total;

      return {
        subject_id: mark.subject_id,
        subject_name: mark.subject_name,

        assignment_score: mark.assignment_score,
        mid_score: mark.mid_score,
        final_score: mark.final_score,

        complete,
        total,

        letter_grade: complete
          ? gradeService.gradeFor(total)
          : null,

        passed: complete
          ? total >= 50
          : null,

        updated_at: mark.updated_at
      };
    });

    // Only complete subjects contribute to the average.
    const completedSubjects = subjects.filter(
      subject => subject.complete
    );

    const averageScore = completedSubjects.length
      ? Math.round(
          completedSubjects.reduce(
            (sum, subject) => sum + subject.total,
            0
          ) / completedSubjects.length * 100
        ) / 100
      : null;

    const overallGrade = averageScore !== null
      ? gradeService.gradeFor(averageScore)
      : 'N/A';

    return {
      student: {
        id: student.id,
        login_id: student.login_id,
        full_name: student.full_name,
        class_id: student.class_id,
        class_name: student.class_name
      },

      semester: {
        id: semester.id,
        name: semester.name,
        academic_year_id: semester.academic_year_id,
        academic_year: semester.year_name,
        is_current: Boolean(semester.is_current)
      },

      subjects,

      summary: {
        subject_count: subjects.length,
        completed_subject_count: completedSubjects.length,
        incomplete_subject_count:
          subjects.length - completedSubjects.length,
        average_score: averageScore,
        overall_grade: overallGrade
      }
    };
  }
};

module.exports = reportService;
