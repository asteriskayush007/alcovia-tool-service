import { getData } from "../services/dataService.js";
import { authorizeStudentAccess } from "../services/authorization.js";

// Supports YYYY-MM-DD and DD/MM/YYYY
function normalizeDate(dateString) {
  if (typeof dateString !== "string") return null;

  let year, month, day;

  if (/^\d{4}-\d{2}-\d{2}$/.test(dateString)) {
    [year, month, day] = dateString.split("-").map(Number);
  } else if (/^\d{2}\/\d{2}\/\d{4}$/.test(dateString)) {
    [day, month, year] = dateString.split("/").map(Number);
  } else {
    return null;
  }

  const date = new Date(Date.UTC(year, month - 1, day));

  // Reject invalid dates like 2026-02-31
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function getProgress(callerId, role, args) {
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

  const { student_id, from, to } = args;

  if (typeof student_id !== "string" || !student_id.trim()) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: "student_id is required."
      }
    };
  }

  // Validate optional dates
  let fromDate = null;
  let toDate = null;

  if (from !== undefined) {
    fromDate = normalizeDate(from);

    if (!fromDate) {
      return {
        ok: false,
        error: {
          code: "invalid_request",
          message: "from must be a valid date in YYYY-MM-DD or DD/MM/YYYY format."
        }
      };
    }
  }

  if (to !== undefined) {
    toDate = normalizeDate(to);

    if (!toDate) {
      return {
        ok: false,
        error: {
          code: "invalid_request",
          message: "to must be a valid date in YYYY-MM-DD or DD/MM/YYYY format."
        }
      };
    }
  }

  if (fromDate && toDate && fromDate > toDate) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: "from date cannot be later than to date."
      }
    };
  }

  // Authorization check
  const access = authorizeStudentAccess(callerId, role, student_id);

  if (!access.ok) return access;

  const data = getData();

  // Filter logs for this student
  let entries = data.progress_logs.filter(
    log =>
      log.student_id.toUpperCase() === student_id.trim().toUpperCase()
  );

  // Normalize dates before comparison
  entries = entries
    .map(log => ({
      ...log,
      normalizedDate: normalizeDate(log.date)
    }))
    .filter(log => log.normalizedDate !== null);

  // Inclusive date filtering
  if (fromDate) {
    entries = entries.filter(
      log => log.normalizedDate >= fromDate
    );
  }

  if (toDate) {
    entries = entries.filter(
      log => log.normalizedDate <= toDate
    );
  }

  // Earliest date first
  entries.sort(
    (a, b) => a.normalizedDate.localeCompare(b.normalizedDate)
  );

  // Return only allowed fields
  const safeEntries = entries.map(log => ({
    log_id: log.log_id,
    student_id: log.student_id,
    date: log.normalizedDate,
    text: log.text
  }));

  return {
    ok: true,
    data: {
      entries: safeEntries
    }
  };
}
