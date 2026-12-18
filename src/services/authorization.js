
import { getData } from "./dataService.js";

const VALID_ROLES = ["teen", "parent", "coach"];

// Caller ki identity verify karo
export function getCallerAccess(callerId, role) {
  const data = getData();

  // Role validation
  if (!VALID_ROLES.includes(role)) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: "Role must be teen, parent or coach."
      }
    };
  }

  // Caller ID validation
  if (
    typeof callerId !== "string" ||
    !callerId.trim()
  ) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: "A valid caller_id is required."
      }
    };
  }

  const id = callerId.trim();

  // Teen access
  if (role === "teen") {
    const student = data.students.find(
      item => item.student_id === id
    );

    if (!student) {
      return {
        ok: false,
        error: {
          code: "forbidden",
          message: "Invalid teen identity."
        }
      };
    }

    return {
      ok: true,
      studentIds: [id]
    };
  }

  // Parent access
  if (role === "parent") {
    const parent = data.parents.find(
      item => item.parent_id === id
    );

    if (!parent) {
      return {
        ok: false,
        error: {
          code: "forbidden",
          message: "Invalid parent identity."
        }
      };
    }

    // Both sides of the relationship must agree
    const studentIds = parent.student_ids.filter(studentId => {
      const student = data.students.find(
        item => item.student_id === studentId
      );

      return student?.parent_ids?.includes(id);
    });

    return {
      ok: true,
      studentIds
    };
  }

  // Coach access
  if (role === "coach") {
    const coach = data.coaches.find(
      item => item.coach_id === id
    );

    if (!coach) {
      return {
        ok: false,
        error: {
          code: "forbidden",
          message: "Invalid coach identity."
        }
      };
    }

    // Verify coach assignment from both records
    const studentIds = coach.student_ids.filter(studentId => {
      const student = data.students.find(
        item => item.student_id === studentId
      );

      return student?.coach_id === id;
    });

    return {
      ok: true,
      studentIds
    };
  }
}

// Verify whether caller can access a specific student
export function authorizeStudentAccess(
  callerId,
  role,
  studentId
) {
  if (
    typeof studentId !== "string" ||
    !studentId.trim()
  ) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: "A valid student_id is required."
      }
    };
  }

  const data = getData();

  const student = data.students.find(
    item => item.student_id === studentId.trim()
  );

  if (!student) {
    return {
      ok: false,
      error: {
        code: "not_found",
        message: "Student not found."
      }
    };
  }

  const access = getCallerAccess(callerId, role);

  if (!access.ok) {
    return access;
  }

  if (!access.studentIds.includes(student.student_id)) {
    return {
      ok: false,
      error: {
        code: "forbidden",
        message: "You are not authorized to access this student."
      }
    };
  }

  return {
    ok: true,
    student
  };
}
