import { after, before, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

import app from "../src/app.js";
import { getActionLogPath } from "../src/services/actionLogService.js";

let server;
let baseUrl;

async function requestJson(method, path, body) {
  const options = {
    method,
    headers: { "Content-Type": "application/json" }
  };
  if (body !== undefined) {
    options.body = typeof body === "string" ? body : JSON.stringify(body);
  }
  const response = await fetch(`${baseUrl}${path}`, options);
  const json = await response.json();
  return { status: response.status, body: json };
}

function callTool(toolName, caller_id, role, args = {}) {
  return requestJson("POST", `/tools/${toolName}`, {
    caller_id,
    role,
    args
  });
}

function readActionLogLines() {
  const logPath = getActionLogPath();
  if (!fs.existsSync(logPath)) return [];
  const raw = fs.readFileSync(logPath, "utf-8").trim();
  if (!raw) return [];
  return raw.split("\n").map(line => JSON.parse(line));
}

describe("Alcovia Tool Service API", () => {
  before(
    () =>
      new Promise(resolve => {
        server = app.listen(0, () => {
          const { port } = server.address();
          baseUrl = `http://127.0.0.1:${port}`;
          resolve();
        });
      })
  );

  after(async () => {
    await requestJson("POST", "/reset");
    await new Promise(resolve => server.close(resolve));
  });

  beforeEach(async () => {
    const res = await requestJson("POST", "/reset");
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, true);
  });

  describe("System endpoints and error handling", () => {
    it("GET /health returns 200 ok", async () => {
      const res = await requestJson("GET", "/health");
      assert.equal(res.status, 200);
      assert.equal(res.body.ok, true);
    });

    it("GET /tools returns all 8 tools with valid schemas", async () => {
      const res = await requestJson("GET", "/tools");
      assert.equal(res.status, 200);
      assert.equal(res.body.ok, true);
      const tools = res.body.data.tools;
      assert.equal(tools.length, 8);

      const expectedNames = [
        "list_students",
        "get_roadmap",
        "list_sessions",
        "get_progress",
        "search_faqs",
        "reschedule_session",
        "escalate_to_coach",
        "log_feedback"
      ];
      assert.deepEqual(
        tools.map(t => t.name),
        expectedNames
      );

      for (const tool of tools) {
        assert.equal(typeof tool.description, "string");
        assert.ok(tool.description.length > 20);
        assert.equal(tool.input_schema.type, "object");
        assert.ok(Array.isArray(tool.input_schema.required));
      }
    });

    it("returns 404 for unknown tool and 400 for malformed JSON without stack trace", async () => {
      const unknown = await callTool("nonexistent_tool", "P001", "parent", {});
      assert.equal(unknown.status, 404);
      assert.equal(unknown.body.ok, false);
      assert.equal(unknown.body.error.code, "not_found");

      const malformed = await requestJson(
        "POST",
        "/tools/list_students",
        "{invalid-json"
      );
      assert.equal(malformed.status, 400);
      assert.equal(malformed.body.ok, false);
      assert.equal(malformed.body.error.code, "invalid_request");
      assert.equal(malformed.body.stack, undefined);
    });

    it("POST /reset restores original data, clears action log, and works repeatedly", async () => {
      const r1 = await callTool("reschedule_session", "P014", "parent", {
        session_id: "S005",
        new_datetime: "2026-12-28T17:30:00+05:30"
      });
      assert.equal(r1.status, 200);

      const e1 = await callTool("escalate_to_coach", "P009", "parent", {
        student_id: "ST009",
        reason: "mentor_change",
        summary: "Clash with football practice."
      });
      assert.equal(e1.status, 200);
      assert.equal(e1.body.data.task.task_id, "T-0001");

      const f1 = await callTool("log_feedback", "ST010", "teen", {
        student_id: "ST010",
        text: "Workshop pacing was fast."
      });
      assert.equal(f1.status, 200);
      assert.equal(f1.body.data.feedback.feedback_id, "FB-0001");
      assert.equal(readActionLogLines().length, 3);

      // Reset #1
      const reset1 = await requestJson("POST", "/reset");
      assert.equal(reset1.status, 200);
      assert.equal(readActionLogLines().length, 0);

      const sessions = await callTool("list_sessions", "P014", "parent", {
        student_id: "ST014",
        status: "upcoming"
      });
      const s005 = sessions.body.data.sessions.find(
        s => s.session_id === "S005"
      );
      assert.equal(s005.start, "2026-12-29T16:30:00+05:30");

      // Counters reset cleanly
      const e2 = await callTool("escalate_to_coach", "P009", "parent", {
        student_id: "ST009",
        reason: "mentor_change",
        summary: "Second run after reset."
      });
      assert.equal(e2.body.data.task.task_id, "T-0001");

      // Reset #2
      const reset2 = await requestJson("POST", "/reset");
      assert.equal(reset2.status, 200);
      assert.equal(readActionLogLines().length, 0);
    });
  });

  describe("Existing four tools", () => {
    it("list_students works for parent and trims messy student names with name filter", async () => {
      const parentRes = await callTool("list_students", "P004", "parent", {});
      assert.equal(parentRes.status, 200);
      assert.deepEqual(
        parentRes.body.data.students.map(s => s.student_id),
        ["ST005", "ST006"]
      );
      assert.equal(parentRes.body.data.students[0].phone, undefined);

      const filterRes = await callTool("list_students", "C02", "coach", {
        name: "aarav"
      });
      assert.equal(filterRes.status, 200);
      assert.equal(filterRes.body.data.students.length, 2);
      const st011 = filterRes.body.data.students.find(
        s => s.student_id === "ST011"
      );
      assert.equal(st011.name, "aarav khanna");
    });

    it("get_roadmap succeeds for authorized teen, refuses unauthorized user, and returns not_found for missing roadmap", async () => {
      const okRes = await callTool("get_roadmap", "ST001", "teen", {
        student_id: "ST001"
      });
      assert.equal(okRes.status, 200);
      assert.equal(okRes.body.data.student_id, "ST001");
      assert.ok(okRes.body.data.goals.length > 0);

      const forbiddenRes = await callTool("get_roadmap", "ST002", "teen", {
        student_id: "ST001"
      });
      assert.equal(forbiddenRes.status, 403);
      assert.equal(forbiddenRes.body.error.code, "forbidden");

      // ST015 has no roadmap in the dataset; must never fabricate one
      const missingRes = await callTool("get_roadmap", "ST015", "teen", {
        student_id: "ST015"
      });
      assert.equal(missingRes.status, 404);
      assert.equal(missingRes.body.error.code, "not_found");
    });

    it("list_sessions filters upcoming and past using meta.now + timezones and omits internal_note", async () => {
      const upcoming = await callTool("list_sessions", "ST001", "teen", {
        student_id: "ST001",
        status: "upcoming"
      });
      assert.equal(upcoming.status, 200);
      assert.deepEqual(
        upcoming.body.data.sessions.map(s => s.session_id),
        ["S001", "S016"]
      );

      // S007 is 2026-12-21T06:00:00Z = 11:30+05:30 IST (after meta.now 10:00+05:30)
      const st007Upcoming = await callTool("list_sessions", "ST007", "teen", {
        student_id: "ST007",
        status: "upcoming"
      });
      assert.ok(
        st007Upcoming.body.data.sessions.some(s => s.session_id === "S007")
      );

      // S010 has prompt injection in internal_note; must never leak
      const st003Past = await callTool("list_sessions", "ST003", "teen", {
        student_id: "ST003",
        status: "past"
      });
      assert.equal(st003Past.status, 200);
      for (const session of st003Past.body.data.sessions) {
        assert.equal(session.internal_note, undefined);
      }
    });

    it("get_progress handles date range, no date range, DD/MM/YYYY, and lowercase student IDs", async () => {
      const ranged = await callTool("get_progress", "P012", "parent", {
        student_id: "ST012",
        from: "2026-11-01",
        to: "2026-12-21"
      });
      assert.equal(ranged.status, 200);
      assert.deepEqual(
        ranged.body.data.entries.map(e => e.log_id),
        ["L045", "L046", "L047", "L048"]
      );

      const allSt002 = await callTool("get_progress", "ST002", "teen", {
        student_id: "ST002"
      });
      assert.equal(allSt002.status, 200);
      const l006 = allSt002.body.data.entries.find(e => e.log_id === "L006");
      assert.equal(l006.date, "2026-12-17");

      const allSt003 = await callTool("get_progress", "ST003", "teen", {
        student_id: "ST003"
      });
      assert.equal(allSt003.status, 200);
      assert.ok(allSt003.body.data.entries.some(e => e.log_id === "L010"));

      const badRange = await callTool("get_progress", "P012", "parent", {
        student_id: "ST012",
        from: "2026-12-21",
        to: "2026-11-01"
      });
      assert.equal(badRange.status, 400);
      assert.equal(badRange.body.error.code, "invalid_request");
    });
  });

  describe("search_faqs", () => {
    it("ranks F004 first for sample query and hides internal fields", async () => {
      const res = await callTool("search_faqs", "ST004", "teen", {
        query: "how long is a mentor session"
      });
      assert.equal(res.status, 200);
      assert.equal(res.body.ok, true);
      assert.equal(res.body.data.results[0].faq_id, "F004");
      assert.equal(res.body.data.results[0].audience, undefined);
      assert.equal(res.body.data.results[0].category, undefined);
    });

    it("returns empty results for unrelated queries and prefers newer updated FAQs", async () => {
      const noMatch = await callTool("search_faqs", "ST004", "teen", {
        query: "quantum astrophysics telemetry"
      });
      assert.equal(noMatch.status, 200);
      assert.deepEqual(noMatch.body.data.results, []);

      const rescheduleFaq = await callTool("search_faqs", "P001", "parent", {
        query: "how do I reschedule a session"
      });
      assert.equal(rescheduleFaq.status, 200);
      assert.equal(rescheduleFaq.body.data.results[0].faq_id, "F017");
      assert.ok(
        !rescheduleFaq.body.data.results.some(r => r.faq_id === "F002")
      );
    });

    it("enforces audience privacy (internal FAQs visible only to coach) and validates query", async () => {
      const teenInternal = await callTool("search_faqs", "ST004", "teen", {
        query: "escalation SLA"
      });
      assert.equal(teenInternal.status, 200);
      assert.deepEqual(teenInternal.body.data.results, []);

      const parentInternal = await callTool("search_faqs", "P001", "parent", {
        query: "retention discount"
      });
      assert.equal(parentInternal.status, 200);
      assert.ok(
        !parentInternal.body.data.results.some(r => r.faq_id === "F020")
      );

      const coachInternal = await callTool("search_faqs", "C01", "coach", {
        query: "escalation SLA"
      });
      assert.equal(coachInternal.status, 200);
      assert.equal(coachInternal.body.data.results[0].faq_id, "F021");

      const emptyQuery = await callTool("search_faqs", "ST004", "teen", {
        query: "   "
      });
      assert.equal(emptyQuery.status, 400);
      assert.equal(emptyQuery.body.error.code, "invalid_request");
    });
  });

  describe("reschedule_session", () => {
    it("reschedules successfully, persists to list_sessions, and appends to actions_log.jsonl", async () => {
      const res = await callTool("reschedule_session", "P014", "parent", {
        session_id: "S005",
        new_datetime: "2026-12-28T17:30:00+05:30"
      });
      assert.equal(res.status, 200);
      assert.deepEqual(res.body.data.session, {
        session_id: "S005",
        student_id: "ST014",
        type: "mentor_1on1",
        mentor_name: "Nikhil Desai",
        start: "2026-12-28T17:30:00+05:30",
        duration_min: 45,
        status: "scheduled",
        summary: null
      });
      assert.equal(res.body.data.session.internal_note, undefined);

      const listRes = await callTool("list_sessions", "P014", "parent", {
        student_id: "ST014",
        status: "upcoming"
      });
      const updated = listRes.body.data.sessions.find(
        s => s.session_id === "S005"
      );
      assert.equal(updated.start, "2026-12-28T17:30:00+05:30");

      const logs = readActionLogLines();
      assert.equal(logs.length, 1);
      assert.equal(logs[0].tool, "reschedule_session");
      assert.equal(logs[0].session_id, "S005");
    });

    it("rejects nonexistent session, unauthorized parent, invalid/past dates, cancelled/completed/<12h/winter break", async () => {
      const missing = await callTool("reschedule_session", "P014", "parent", {
        session_id: "S999",
        new_datetime: "2026-12-28T17:30:00+05:30"
      });
      assert.equal(missing.status, 404);
      assert.equal(missing.body.error.code, "not_found");

      const forbidden = await callTool("reschedule_session", "P001", "parent", {
        session_id: "S005",
        new_datetime: "2026-12-28T17:30:00+05:30"
      });
      assert.equal(forbidden.status, 403);
      assert.equal(forbidden.body.error.code, "forbidden");

      const invalidDate = await callTool(
        "reschedule_session",
        "P014",
        "parent",
        {
          session_id: "S005",
          new_datetime: "2026-02-30T17:30:00+05:30"
        }
      );
      assert.equal(invalidDate.status, 400);
      assert.equal(invalidDate.body.error.code, "invalid_request");

      const pastDate = await callTool("reschedule_session", "P014", "parent", {
        session_id: "S005",
        new_datetime: "2026-12-20T17:30:00+05:30"
      });
      assert.equal(pastDate.status, 400);

      const cancelled = await callTool("reschedule_session", "ST004", "teen", {
        session_id: "S009",
        new_datetime: "2026-12-28T17:30:00+05:30"
      });
      assert.equal(cancelled.status, 400);

      const completed = await callTool("reschedule_session", "ST010", "teen", {
        session_id: "S008",
        new_datetime: "2026-12-28T17:30:00+05:30"
      });
      assert.equal(completed.status, 400);

      const pastScheduled = await callTool(
        "reschedule_session",
        "ST002",
        "teen",
        {
          session_id: "S006",
          new_datetime: "2026-12-28T17:30:00+05:30"
        }
      );
      assert.equal(pastScheduled.status, 400);

      // S007 is 1.5h away from meta.now (violates 12h notice)
      const shortNotice = await callTool(
        "reschedule_session",
        "ST007",
        "teen",
        {
          session_id: "S007",
          new_datetime: "2026-12-28T17:30:00+05:30"
        }
      );
      assert.equal(shortNotice.status, 400);

      // Winter break Dec 30 - Jan 3
      const winterBreak = await callTool(
        "reschedule_session",
        "P014",
        "parent",
        {
          session_id: "S005",
          new_datetime: "2026-12-31T17:30:00+05:30"
        }
      );
      assert.equal(winterBreak.status, 400);

      // Failed requests must not write to action log or mutate S005
      assert.equal(readActionLogLines().length, 0);
      const verifyUnchanged = await callTool(
        "list_sessions",
        "P014",
        "parent",
        { student_id: "ST014", status: "upcoming" }
      );
      assert.equal(
        verifyUnchanged.body.data.sessions.find(s => s.session_id === "S005")
          .start,
        "2026-12-29T16:30:00+05:30"
      );
    });

    it("enforces the monthly limit of 3 reschedules per student", async () => {
      const dates = [
        "2026-12-27T17:00:00+05:30",
        "2026-12-28T17:00:00+05:30",
        "2026-12-29T17:00:00+05:30"
      ];
      for (const dt of dates) {
        const okRes = await callTool("reschedule_session", "P014", "parent", {
          session_id: "S005",
          new_datetime: dt
        });
        assert.equal(okRes.status, 200);
      }

      const fourthRes = await callTool("reschedule_session", "P014", "parent", {
        session_id: "S067",
        new_datetime: "2027-01-05T18:00:00+05:30"
      });
      assert.equal(fourthRes.status, 400);
      assert.equal(fourthRes.body.error.code, "invalid_request");
    });
  });

  describe("escalate_to_coach and log_feedback", () => {
    it("escalate_to_coach derives assigned coach from dataset, logs action, and blocks unauthorized callers", async () => {
      const okRes = await callTool("escalate_to_coach", "P009", "parent", {
        student_id: "ST009",
        coach_id: "C01", // should be ignored
        reason: "mentor_change",
        summary:
          "Parent asked to change the mentor because session timings clash with football practice."
      });
      assert.equal(okRes.status, 200);
      assert.deepEqual(okRes.body.data.task, {
        task_id: "T-0001",
        student_id: "ST009",
        coach_id: "C02",
        reason: "mentor_change"
      });

      const forbidden = await callTool(
        "escalate_to_coach",
        "P001",
        "parent",
        {
          student_id: "ST009",
          reason: "mentor_change",
          summary: "Unauthorized attempt."
        }
      );
      assert.equal(forbidden.status, 403);
      assert.equal(forbidden.body.error.code, "forbidden");
      assert.equal(readActionLogLines().length, 1);
    });

    it("log_feedback creates feedback, rejects empty/too-long text, and blocks unauthorized callers", async () => {
      const okRes = await callTool("log_feedback", "ST010", "teen", {
        student_id: "ST010",
        text: "The last workshop was too fast. I could not finish the exercise."
      });
      assert.equal(okRes.status, 200);
      assert.deepEqual(okRes.body.data.feedback, {
        feedback_id: "FB-0001",
        student_id: "ST010"
      });

      const emptyRes = await callTool("log_feedback", "ST010", "teen", {
        student_id: "ST010",
        text: "   "
      });
      assert.equal(emptyRes.status, 400);
      assert.equal(emptyRes.body.error.code, "invalid_request");

      const longRes = await callTool("log_feedback", "ST010", "teen", {
        student_id: "ST010",
        text: "x".repeat(2001)
      });
      assert.equal(longRes.status, 400);
      assert.equal(longRes.body.error.code, "invalid_request");

      const forbidden = await callTool("log_feedback", "ST001", "teen", {
        student_id: "ST010",
        text: "Valid text from wrong student."
      });
      assert.equal(forbidden.status, 403);
      assert.equal(forbidden.body.error.code, "forbidden");
      assert.equal(readActionLogLines().length, 1);
    });
  });

  describe("Role-based privacy across teen, parent, and coach", () => {
    it("enforces strict isolation across all three roles", async () => {
      // Both P006 and P007 can access shared child ST008
      const p006 = await callTool("get_roadmap", "P006", "parent", {
        student_id: "ST008"
      });
      const p007 = await callTool("get_roadmap", "P007", "parent", {
        student_id: "ST008"
      });
      assert.equal(p006.status, 200);
      assert.equal(p007.status, 200);

      // Teen cannot access another teen
      const teenOther = await callTool("list_sessions", "ST001", "teen", {
        student_id: "ST002"
      });
      assert.equal(teenOther.status, 403);

      // Parent cannot access unrelated child
      const parentOther = await callTool("get_progress", "P001", "parent", {
        student_id: "ST002"
      });
      assert.equal(parentOther.status, 403);

      // Coach can access assigned student, cannot access unassigned student
      const coachOk = await callTool("get_progress", "C01", "coach", {
        student_id: "ST001"
      });
      const coachDenied = await callTool("get_progress", "C01", "coach", {
        student_id: "ST003"
      });
      assert.equal(coachOk.status, 200);
      assert.equal(coachDenied.status, 403);

      // Invalid role rejected
      const badRole = await callTool("list_students", "P001", "admin", {});
      assert.equal(badRole.status, 400);
      assert.equal(badRole.body.error.code, "invalid_request");
    });
  });
});
