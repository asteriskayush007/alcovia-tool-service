import { getActionState, getData } from "../services/dataService.js";
import { authorizeStudentAccess, getCallerAccess } from "../services/authorization.js";
import { appendActionLog } from "../services/actionLogService.js";

const ISO_DATETIME_REGEX =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const MAX_RESCHEDULES_PER_MONTH = 3;

function parseStrictIsoDateTime(value) {
  if (typeof value !== "string") return null;

  const trimmed = value.trim();
  const match = ISO_DATETIME_REGEX.exec(trimmed);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] !== undefined ? Number(match[6]) : 0;
  const tz = match[7];

  if (month < 1 || month > 12 || hour > 23 || minute > 59 || second > 59) {
    return null;
  }

  // Verify calendar date does not roll over (e.g., Feb 30 or Apr 31)
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  if (tz !== "Z") {
    const tzHours = Number(tz.slice(1, 3));
    const tzMinutes = Number(tz.slice(4, 6));
    if (tzHours > 23 || tzMinutes > 59) {
      return null;
    }
  }

  const timestamp = Date.parse(trimmed);
  if (!Number.isFinite(timestamp)) return null;

  return {
    trimmed,
    timestamp
  };
}

function getIstDateParts(timestampMs) {
  const istDate = new Date(timestampMs + IST_OFFSET_MS);
  return {
    year: istDate.getUTCFullYear(),
    month: istDate.getUTCMonth() + 1,
    day: istDate.getUTCDate()
  };
}

function isWinterBreakIst(timestampMs) {
  const { month, day } = getIstDateParts(timestampMs);
  return (month === 12 && day >= 30) || (month === 1 && day <= 3);
}

export function rescheduleSession(callerId, role, args = {}) {
  if (!args || typeof args !== "object" || Array.isArray(args)) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: "Arguments must be a valid object."
      }
    };
  }

  const { session_id: sessionId, new_datetime: newDatetime } = args;

  if (typeof sessionId !== "string" || !sessionId.trim()) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: "A valid session_id is required."
      }
    };
  }

  const parsedNewDate = parseStrictIsoDateTime(newDatetime);
  if (!parsedNewDate) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message:
          "new_datetime must be a valid ISO-8601 date-time with timezone (e.g. 2026-12-28T17:30:00+05:30)."
      }
    };
  }

  // Verify caller identity before looking up or exposing session existence
  const callerAccess = getCallerAccess(callerId, role);
  if (!callerAccess.ok) {
    return callerAccess;
  }

  const data = getData();
  const normalizedSessionId = sessionId.trim().toUpperCase();
  const session = data.sessions.find(
    item => item.session_id.toUpperCase() === normalizedSessionId
  );

  if (!session) {
    return {
      ok: false,
      error: {
        code: "not_found",
        message: "Session not found."
      }
    };
  }

  const studentAccess = authorizeStudentAccess(
    callerId,
    role,
    session.student_id
  );
  if (!studentAccess.ok) {
    return studentAccess;
  }

  if (session.status !== "scheduled") {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: `Cannot reschedule a session with status '${session.status}'.`
      }
    };
  }

  const nowMs = Date.parse(data.meta.now);
  const currentStartMs = Date.parse(session.start);

  if (currentStartMs <= nowMs) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: "Past sessions cannot be rescheduled."
      }
    };
  }

  if (currentStartMs - nowMs < TWELVE_HOURS_MS) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: "Sessions require at least 12 hours' notice to reschedule."
      }
    };
  }

  if (parsedNewDate.timestamp <= nowMs) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: "New session date-time must be in the future."
      }
    };
  }

  if (isWinterBreakIst(parsedNewDate.timestamp)) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message:
          "Cannot reschedule into the winter break (30 December to 3 January)."
      }
    };
  }

  const actionState = getActionState();
  const { year, month } = getIstDateParts(nowMs);
  const monthKey = `${session.student_id}:${year}-${String(month).padStart(2, "0")}`;
  const usedReschedules = actionState.rescheduleCounts[monthKey] ?? 0;

  if (usedReschedules >= MAX_RESCHEDULES_PER_MONTH) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message:
          "Monthly reschedule limit (3 sessions per month) has been reached."
      }
    };
  }

  const previousStart = session.start;
  session.start = parsedNewDate.trimmed;
  actionState.rescheduleCounts[monthKey] = usedReschedules + 1;

  appendActionLog({
    timestamp: data.meta.now,
    tool: "reschedule_session",
    caller_id: callerId.trim(),
    role,
    student_id: session.student_id,
    session_id: session.session_id,
    previous_start: previousStart,
    new_start: session.start
  });

  return {
    ok: true,
    data: {
      session: {
        session_id: session.session_id,
        student_id: session.student_id,
        type: session.type,
        mentor_name: session.mentor_name,
        start: session.start,
        duration_min: session.duration_min,
        status: session.status,
        summary: session.summary_for_family || null
      }
    }
  };
}
