
import { getData } from "../services/dataService.js";

import {
  authorizeStudentAccess
} from "../services/authorization.js";

export function getRoadmap(callerId, role, args = {}) {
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
    typeof args.student_id !== "string" ||
    !args.student_id.trim()
  ) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: "A valid student_id is required."
      }
    };
  }

  // Authorization check
  const access = authorizeStudentAccess(
    callerId,
    role,
    args.student_id
  );

  if (!access.ok) {
    return access;
  }

  const data = getData();

  // Find student's roadmap
  const roadmap = data.roadmaps.find(
    item => item.student_id === access.student.student_id
  );

  // Never guess a missing roadmap
  if (!roadmap) {
    return {
      ok: false,
      error: {
        code: "not_found",
        message: "No roadmap is available for this student."
      }
    };
  }

  return {
    ok: true,
    data: roadmap
  };
}
