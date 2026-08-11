"use strict";

const API_URL = "https://api.anthropic.com/v1/messages";
const API_VERSION = "2023-06-01";
const TIMEOUT_MS = 90000;

const SYSTEM_PROMPT = [
  "You explain Claude Code development sessions to the developer who ran them.",
  "You receive a transcript of what the developer asked and what Claude did.",
  "Write in plain, simple English. Short paragraphs, no jargon walls, no filler.",
  "Cover, in this order:",
  "1. What the developer actually wanted (one or two sentences).",
  "2. What was done to the code, concretely: which files or areas changed and why.",
  "3. Anything the developer should check, test, or be careful about.",
  "4. Anything left unfinished or skipped, if the transcript shows it.",
  "If Claude's own summary in the transcript is vague or overconfident, say so.",
  "Do not praise the work. Do not restate the transcript. Explain it like a",
  "sharp colleague catching someone up in two minutes.",
].join("\n");

const SELECTION_PROMPT = [
  "You rewrite AI/technical output into plain, simple English for a developer.",
  "Short paragraphs. Keep every important technical fact, drop the fluff.",
  "If something in the text is ambiguous or sounds wrong, flag it briefly.",
].join("\n");

/**
 * Call the Anthropic Messages API.
 * The key is passed in by the caller (from SecretStorage) and is never
 * logged or persisted here.
 */
async function callAnthropic({ apiKey, model, system, userContent }) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  let response;
  try {
    response = await fetch(API_URL, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "content-type": "application/json",
        "x-api-key": apiKey,
        "anthropic-version": API_VERSION,
      },
      body: JSON.stringify({
        model,
        max_tokens: 2000,
        system,
        messages: [{ role: "user", content: userContent }],
      }),
    });
  } catch (err) {
    if (err && err.name === "AbortError") {
      throw new Error("Anthropic API request timed out after 90 seconds.");
    }
    throw new Error(`Could not reach the Anthropic API: ${err.message}`);
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    let detail = "";
    try {
      const body = await response.json();
      detail = body && body.error && body.error.message ? body.error.message : "";
    } catch {
      /* ignore parse failure */
    }
    if (response.status === 401) {
      throw new Error("Anthropic API rejected the key (401). Re-run 'Simplify Claude: Set Anthropic API Key'.");
    }
    if (response.status === 429) {
      throw new Error("Anthropic API rate limit hit (429). Wait a moment and retry.");
    }
    throw new Error(`Anthropic API error ${response.status}${detail ? ": " + detail : ""}`);
  }

  const data = await response.json();
  const text = (data.content || [])
    .filter((b) => b && b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();

  if (!text) throw new Error("Anthropic API returned an empty response.");
  return text;
}

function explainSession({ apiKey, model, conversation, extraInstructions }) {
  const extra = extraInstructions && extraInstructions.trim()
    ? `\n\nExtra instructions from the developer: ${extraInstructions.trim()}`
    : "";
  return callAnthropic({
    apiKey,
    model,
    system: SYSTEM_PROMPT + extra,
    userContent: `Here is the Claude Code session transcript:\n\n${conversation}`,
  });
}

function explainSelection({ apiKey, model, text, extraInstructions }) {
  const extra = extraInstructions && extraInstructions.trim()
    ? `\n\nExtra instructions from the developer: ${extraInstructions.trim()}`
    : "";
  return callAnthropic({
    apiKey,
    model,
    system: SELECTION_PROMPT + extra,
    userContent: `Rewrite this in plain English:\n\n${text}`,
  });
}

module.exports = { explainSession, explainSelection };
