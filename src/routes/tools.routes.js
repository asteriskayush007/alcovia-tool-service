
import express from "express";

import { listStudents } from "../tools/listStudents.js";
import { getRoadmap } from "../tools/getRoadmap.js";

import { listSessions } from "../tools/listSessions.js";
import { getProgress } from "../tools/getProgress.js";
import { searchFaqs } from "../tools/searchFaqs.js";
import { rescheduleSession } from "../tools/rescheduleSession.js";
import { escalateToCoach } from "../tools/escalateToCoach.js";
import { logFeedback } from "../tools/logFeedback.js";
import { TOOL_CATALOG } from "../tools/toolCatalog.js";

const router = express.Router();

// GET /tools
router.get("/", (req, res) => {
  return res.status(200).json({
    ok: true,
    data: {
      tools: TOOL_CATALOG
    }
  });
});

const tools = {
  list_students: listStudents,
  get_roadmap: getRoadmap,
  list_sessions: listSessions,
  get_progress: getProgress,
  search_faqs: searchFaqs,
  reschedule_session: rescheduleSession,
  escalate_to_coach: escalateToCoach,
  log_feedback: logFeedback
};

// POST /tools/:toolName
router.post("/:toolName", (req, res) => {
  const { toolName } = req.params;

  const tool = tools[toolName];

  if (!tool) {
    return res.status(404).json({
      ok: false,
      error: {
        code: "not_found",
        message: "Tool not found."
      }
    });
  }

  if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)) {
    return res.status(400).json({
      ok: false,
      error: {
        code: "invalid_request",
        message: "Request body must be a JSON object."
      }
    });
  }

  const { caller_id, role, args } = req.body;

  const result = tool(caller_id, role, args === undefined ? {} : args);

  if (!result.ok) {
    const statusCodes = {
      forbidden: 403,
      not_found: 404,
      invalid_request: 400,
      needs_clarification: 409
    };

    return res
      .status(statusCodes[result.error.code] ?? 400)
      .json(result);
  }

  return res.status(200).json(result);
});

export default router;
