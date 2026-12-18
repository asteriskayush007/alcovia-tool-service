import { getData } from "../services/dataService.js";
import { getCallerAccess } from "../services/authorization.js";

const STOP_WORDS = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "by",
  "can",
  "did",
  "do",
  "does",
  "for",
  "from",
  "get",
  "how",
  "i",
  "if",
  "in",
  "is",
  "it",
  "my",
  "of",
  "on",
  "or",
  "our",
  "that",
  "the",
  "their",
  "there",
  "this",
  "to",
  "was",
  "we",
  "were",
  "what",
  "when",
  "where",
  "which",
  "who",
  "why",
  "with",
  "you",
  "your"
]);

function normalizeText(text) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function singularize(token) {
  if (token.length > 3 && token.endsWith("s") && !token.endsWith("ss")) {
    return token.slice(0, -1);
  }
  return token;
}

function tokenize(text, removeStopWords = true) {
  const normalized = normalizeText(text);
  if (!normalized) return [];

  const rawTokens = normalized.split(" ").map(singularize);
  if (!removeStopWords) return rawTokens;

  const filtered = rawTokens.filter(token => !STOP_WORDS.has(token));
  return filtered.length > 0 ? filtered : rawTokens;
}

function tokenMatches(queryToken, targetTokens) {
  return targetTokens.some(target => {
    if (target === queryToken) return true;
    if (queryToken.length >= 4 && target.length >= 4) {
      return target.startsWith(queryToken) || queryToken.startsWith(target);
    }
    return false;
  });
}

function countMatchedTokens(queryTokens, targetTokens) {
  let count = 0;
  for (const token of queryTokens) {
    if (tokenMatches(token, targetTokens)) {
      count += 1;
    }
  }
  return count;
}

export function searchFaqs(callerId, role, args = {}) {
  if (!args || typeof args !== "object" || Array.isArray(args)) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: "Arguments must be a valid object."
      }
    };
  }

  if (typeof args.query !== "string" || !args.query.trim()) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: "A non-empty query string is required."
      }
    };
  }

  // Verify caller identity and role before returning any FAQs
  const access = getCallerAccess(callerId, role);
  if (!access.ok) {
    return access;
  }

  const normalizedQuery = normalizeText(args.query);
  if (!normalizedQuery) {
    return {
      ok: false,
      error: {
        code: "invalid_request",
        message: "Query must contain searchable text."
      }
    };
  }

  const queryTokens = [...new Set(tokenize(args.query, true))];
  const data = getData();

  // Only coaches may view internal FAQs; teens and parents see audience "all" only
  const allowedAudiences = role === "coach" ? ["all", "internal"] : ["all"];
  const visibleFaqs = data.faqs.filter(faq =>
    allowedAudiences.includes(faq.audience)
  );

  // Deduplicate identical questions by keeping the most recently updated FAQ
  const latestByQuestion = new Map();
  for (const faq of visibleFaqs) {
    const key = normalizeText(faq.question);
    const existing = latestByQuestion.get(key);
    if (!existing || faq.updated_at > existing.updated_at) {
      latestByQuestion.set(key, faq);
    }
  }

  const minRequiredMatches =
    queryTokens.length <= 1 ? 1 : Math.ceil(queryTokens.length * 0.5);

  const scored = [];
  for (const faq of latestByQuestion.values()) {
    const normQuestion = normalizeText(faq.question);
    const normAnswer = normalizeText(faq.answer);
    const questionTokens = tokenize(faq.question, true);
    const answerTokens = tokenize(faq.answer, true);
    const categoryTokens = tokenize(faq.category ?? "", true);
    const combinedTokens = [
      ...new Set([...questionTokens, ...answerTokens, ...categoryTokens])
    ];

    const matchedUniqueCount = countMatchedTokens(queryTokens, combinedTokens);
    const hasExactPhrase =
      normQuestion.includes(normalizedQuery) ||
      normAnswer.includes(normalizedQuery);

    if (!hasExactPhrase && matchedUniqueCount < minRequiredMatches) {
      continue;
    }

    let score = 0;
    if (normQuestion === normalizedQuery) {
      score += 100;
    } else if (normQuestion.includes(normalizedQuery)) {
      score += 50;
    }
    if (normAnswer.includes(normalizedQuery)) {
      score += 25;
    }

    const qMatches = countMatchedTokens(queryTokens, questionTokens);
    const aMatches = countMatchedTokens(queryTokens, answerTokens);
    const cMatches = countMatchedTokens(queryTokens, categoryTokens);

    score += qMatches * 10 + aMatches * 4 + cMatches * 3;
    score += (matchedUniqueCount / queryTokens.length) * 15;

    if (score > 0) {
      scored.push({ faq, score });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return b.faq.updated_at.localeCompare(a.faq.updated_at);
  });

  const results = scored.slice(0, 5).map(({ faq }) => ({
    faq_id: faq.faq_id,
    question: faq.question,
    answer: faq.answer,
    updated_at: faq.updated_at
  }));

  return {
    ok: true,
    data: {
      results
    }
  };
}
