import { getActionState, getData } from "../services/dataService.js";
import { authorizeStudentAccess } from "../services/authorization.js";
import { appendActionLog } from "../services/actionLogService.js";

const MAX_REASON_LENGTH = 200;
const MAX_SUMMARY_LENGTH = 2000;

export function escalateToCoach(callerId, role, args = {}) {
  if (!args || typeof args !== "object" || Array.isArray(args)) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: "Arguments must be a valid object."
      }
    };
  }

  const { student_id: studentId, reason, summary } = args;

  if (typeof studentId !== "string" || !studentId.trim()) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: "A valid student_id is required."
      }
    };
  }

  if (typeof reason !== "string" || !reason.trim()) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: "A non-empty reason is required."
      }
    };
  }

  const trimmedReason = reason.trim();
  if (trimmedReason.length > MAX_REASON_LENGTH) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: `reason must be at most ${MAX_REASON_LENGTH} characters.`
      }
    };
  }

  if (typeof summary !== "string" || !summary.trim()) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: "A non-empty summary is required."
      }
    };
  }

  const trimmedSummary = summary.trim();
  if (trimmedSummary.length > MAX_SUMMARY_LENGTH) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: `summary must be at most ${MAX_SUMMARY_LENGTH} characters.`
      }
    };
  }

  const access = authorizeStudentAccess(callerId, role, studentId);
  if (!access.ok) {
    return access;
  }

  const data = getData();
  const student = access.student;

  // Always derive the assigned coach from the dataset; never trust a caller-supplied coach_id
  const coach = data.coaches.find(
    item =>
      item.coach_id === student.coach_id &&
      item.student_ids?.includes(student.student_id)
  );

  if (!coach) {
    return {
      ok: false,
      error: {
        code: "not_found",
        message: "No assigned coach found for this student."
      }
    };
  }

  const actionState = getActionState();
  actionState.taskCounter += 1;
  const taskId = `T-${String(actionState.taskCounter).padStart(4, "0")}`;

  const taskRecord = {
    task_id: taskId,
    student_id: student.student_id,
    coach_id: coach.coach_id,
    reason: trimmedReason
  };

  actionState.tasks.push({
    ...taskRecord,
    summary: trimmedSummary,
    created_at: data.meta.now
  });

  appendActionLog({
    timestamp: data.meta.now,
    tool: "escalate_to_coach",
    caller_id: callerId.trim(),
    role,
    student_id: student.student_id,
    task_id: taskId,
    coach_id: coach.coach_id,
    reason: trimmedReason,
    summary: trimmedSummary
  });

  return {
    ok: true,
    data: {
      task: taskRecord
    }
  };
}
