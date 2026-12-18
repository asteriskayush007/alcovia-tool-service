export const TOOL_CATALOG = [
  {
    name: "list_students",
    description:
      "List all students the authenticated caller is authorized to access (their own profile for teen, linked children for parent, assigned students for coach), optionally filtered by a partial name match. Returns student_id, name, grade, coach_id, and status without private contact details.",
    input_schema: {
      type: "object",
      properties: {
        name: {
          type: "string",
          description:
            "Optional case-insensitive partial or full name filter."
        }
      },
      required: [],
      additionalProperties: false
    }
  },
  {
    name: "get_roadmap",
    description:
      "Retrieve a student's personal roadmap goals and milestones with due dates and statuses. Enforces student-level authorization. Returns not_found if the student has no roadmap in the dataset.",
    input_schema: {
      type: "object",
      properties: {
        student_id: {
          type: "string",
          description: "Target student ID (e.g. ST001)."
        }
      },
      required: ["student_id"],
      additionalProperties: false
    }
  },
  {
    name: "list_sessions",
    description:
      "List mentor sessions for an authorized student, sorted earliest-first, with family-safe fields only (internal notes are omitted). Optionally filter by 'upcoming' or 'past' relative to the current dataset clock.",
    input_schema: {
      type: "object",
      properties: {
        student_id: {
          type: "string",
          description: "Target student ID (e.g. ST001)."
        },
        status: {
          type: "string",
          enum: ["upcoming", "past"],
          description:
            "Optional time-window filter relative to current time ('upcoming' or 'past'). Omit to return all sessions."
        }
      },
      required: ["student_id"],
      additionalProperties: false
    }
  },
  {
    name: "get_progress",
    description:
      "Fetch dated progress log entries for an authorized student, sorted earliest-first. Supports inclusive optional 'from' and 'to' date bounds in YYYY-MM-DD or DD/MM/YYYY format. Returns invalid_request if 'from' is later than 'to' or dates are invalid.",
    input_schema: {
      type: "object",
      properties: {
        student_id: {
          type: "string",
          description: "Target student ID (e.g. ST012)."
        },
        from: {
          type: "string",
          description:
            "Optional inclusive start date (YYYY-MM-DD or DD/MM/YYYY)."
        },
        to: {
          type: "string",
          description:
            "Optional inclusive end date (YYYY-MM-DD or DD/MM/YYYY)."
        }
      },
      required: ["student_id"],
      additionalProperties: false
    }
  },
  {
    name: "search_faqs",
    description:
      "Search Alcovia program FAQs using natural-language keywords, ranked by relevance with the most recently updated policy preferred. Internal-only FAQs are restricted to coaches and excluded for teens and parents.",
    input_schema: {
      type: "object",
      properties: {
        query: {
          type: "string",
          description:
            "Non-empty search query or keywords (e.g. 'how long is a mentor session')."
        }
      },
      required: ["query"],
      additionalProperties: false
    }
  },
  {
    name: "reschedule_session",
    description:
      "Reschedule a future 'scheduled' session for an authorized student to a new future ISO-8601 date-time with timezone. Refuses cancelled/completed/past sessions, sessions with less than 12 hours' notice, dates in the past or during winter break (Dec 30 to Jan 3 IST), and more than 3 reschedules per student per month. Logs successful updates to actions_log.jsonl.",
    input_schema: {
      type: "object",
      properties: {
        session_id: {
          type: "string",
          description: "ID of the scheduled session to move (e.g. S005)."
        },
        new_datetime: {
          type: "string",
          format: "date-time",
          description:
            "New future ISO-8601 date-time including timezone offset (e.g. 2026-12-28T17:30:00+05:30)."
        }
      },
      required: ["session_id", "new_datetime"],
      additionalProperties: false
    }
  },
  {
    name: "escalate_to_coach",
    description:
      "Create an escalation task assigned to the student's dataset-verified coach on behalf of an authorized caller. Any caller-supplied coach_id is ignored. Logs successful escalations to actions_log.jsonl.",
    input_schema: {
      type: "object",
      properties: {
        student_id: {
          type: "string",
          description: "Target student ID (e.g. ST009)."
        },
        reason: {
          type: "string",
          description:
            "Short reason label (e.g. 'mentor_change', 'schedule_conflict', 'support')."
        },
        summary: {
          type: "string",
          description:
            "Clear summary of the request or concern for the assigned coach."
        }
      },
      required: ["student_id", "reason", "summary"],
      additionalProperties: false
    }
  },
  {
    name: "log_feedback",
    description:
      "Record programme or session feedback for an authorized student. Rejects empty or overly long (>2000 chars) feedback. Logs successful submissions to actions_log.jsonl.",
    input_schema: {
      type: "object",
      properties: {
        student_id: {
          type: "string",
          description: "Target student ID (e.g. ST010)."
        },
        text: {
          type: "string",
          description: "Non-empty feedback text (1 to 2000 characters)."
        }
      },
      required: ["student_id", "text"],
      additionalProperties: false
    }
  }
];
