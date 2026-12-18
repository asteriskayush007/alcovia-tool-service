import { getData } from "../services/dataService.js";
import { authorizeStudentAccess } from "../services/authorization.js";

export function listSessions(callerId, role, args) {
  // Validate arguments
  if (!args || typeof args !== "object" || Array.isArray(args)) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: "Arguments must be an object."
      }
    };
  }

  const { student_id, status } = args;

  if (typeof student_id !== "string" || !student_id.trim()) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: "student_id is required."
      }
    };
  }

  if (
    status !== undefined &&
    !["upcoming", "past"].includes(status)
  ) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: "status must be upcoming or past."
      }
    };
  }

  // Authorization check
  const access = authorizeStudentAccess(callerId, role, student_id);

  if (!access.ok) return access;

  const data = getData();
  const now = new Date(data.meta.now).getTime();

  // Filter sessions for authorized student
  let sessions = data.sessions.filter(
    session =>
      session.student_id.toUpperCase() === student_id.trim().toUpperCase()
  );

  // Upcoming/past based on fixed meta.now
  if (status === "upcoming") {
    sessions = sessions.filter(
      session => new Date(session.start).getTime() >= now
    );
  }

  if (status === "past") {
    sessions = sessions.filter(
      session => new Date(session.start).getTime() < now
    );
  }

  // Earliest session first
  sessions.sort(
    (a, b) => new Date(a.start).getTime() - new Date(b.start).getTime()
  );

  // Only expose family-safe fields
  const safeSessions = sessions.map(session => ({
    session_id: session.session_id,
    student_id: session.student_id,
    type: session.type,
    mentor_name: session.mentor_name,
    start: session.start,
    duration_min: session.duration_min,
    status: session.status,
    summary: session.summary_for_family || null
  }));

  return {
    ok: true,
    data: {
      sessions: safeSessions
    }
  };
}