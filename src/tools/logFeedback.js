import { getActionState, getData } from "../services/dataService.js";
import { authorizeStudentAccess } from "../services/authorization.js";
import { appendActionLog } from "../services/actionLogService.js";

const MAX_FEEDBACK_LENGTH = 2000;

export function logFeedback(callerId, role, args = {}) {
  if (!args || typeof args !== "object" || Array.isArray(args)) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: "Arguments must be a valid object."
      }
    };
  }

  const { student_id: studentId, text } = args;

  if (typeof studentId !== "string" || !studentId.trim()) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: "A valid student_id is required."
      }
    };
  }

  if (typeof text !== "string" || !text.trim()) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: "Feedback text cannot be empty."
      }
    };
  }

  const trimmedText = text.trim();
  if (trimmedText.length > MAX_FEEDBACK_LENGTH) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: `Feedback text must be at most ${MAX_FEEDBACK_LENGTH} characters.`
      }
    };
  }

  const access = authorizeStudentAccess(callerId, role, studentId);
  if (!access.ok) {
    return access;
  }

  const data = getData();
  const student = access.student;
  const actionState = getActionState();

  actionState.feedbackCounter += 1;
  const feedbackId = `FB-${String(actionState.feedbackCounter).padStart(4, "0")}`;

  const feedbackRecord = {
    feedback_id: feedbackId,
    student_id: student.student_id
  };

  actionState.feedbacks.push({
    ...feedbackRecord,
    text: trimmedText,
    created_at: data.meta.now
  });

  appendActionLog({
    timestamp: data.meta.now,
    tool: "log_feedback",
    caller_id: callerId.trim(),
    role,
    student_id: student.student_id,
    feedback_id: feedbackId,
    text: trimmedText
  });

  return {
    ok: true,
    data: {
      feedback: feedbackRecord
    }
  };
}
