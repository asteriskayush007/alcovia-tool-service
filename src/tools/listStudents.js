
import { getData } from "../services/dataService.js";
import { getCallerAccess } from "../services/authorization.js";

export function listStudents(callerId, role, args = {}) {
  // Validate arguments
  if (
    !args ||
    typeof args !== "object" ||
    Array.isArray(args)
  ) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: "Arguments must be a valid object."
      }
    };
  }

  if (
    args.name !== undefined &&
    typeof args.name !== "string"
  ) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: "Name must be a string."
      }
    };
  }

  const access = getCallerAccess(callerId, role);

  if (!access.ok) {
    return access;
  }

  const data = getData();

  // Sirf authorized students
  let students = data.students.filter(student =>
    access.studentIds.includes(student.student_id)
  );

  // Optional name search
  if (args.name !== undefined) {
    const searchName = args.name.trim().toLowerCase();

    if (!searchName) {
      return {
        ok: false,
        error: {
          code: "invalid_request",
          message: "Name cannot be empty."
        }
      };
    }

    students = students.filter(student =>
      student.name.trim().toLowerCase().includes(searchName)
    );
  }

  // Only return permitted fields
  const safeStudents = students.map(student => ({
    student_id: student.student_id,
    name: student.name.trim(),
    grade: student.grade,
    coach_id: student.coach_id,
    status: student.status
  }));

  return {
    ok: true,
    data: {
      students: safeStudents
    }
  };
}
