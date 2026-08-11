"use strict";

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

function withExtra(base, extraInstructions) {
  return extraInstructions && extraInstructions.trim()
    ? `${base}\n\nExtra instructions from the developer: ${extraInstructions.trim()}`
    : base;
}

function fetchWithTimeout(url, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  return fetch(url, { ...options, signal: controller.signal })
    .catch((err) => {
      if (err && err.name === "AbortError") {
        throw new Error("API request timed out after 90 seconds.");
      }
      throw new Error(`Could not reach the API: ${err.message}`);
    })
    .finally(() => clearTimeout(timer));
}

// ------------------------------- Anthropic -------------------------------

async function callAnthropic({ apiKey, model, system, userContent }) {
  const response = await fetchWithTimeout("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 2000,
      system,
      messages: [{ role: "user", content: userContent }],
    }),
  });

  if (!response.ok) {
    throw await providerError("Anthropic", response, "Set Anthropic API Key");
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

// -------------------------------- OpenAI ---------------------------------

async function callOpenAI({ apiKey, model, system, userContent }) {
  const response = await fetchWithTimeout("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      max_tokens: 2000,
      messages: [
        { role: "system", content: system },
        { role: "user", content: userContent },
      ],
    }),
  });

  if (!response.ok) {
    throw await providerError("OpenAI", response, "Set OpenAI API Key");
  }
  const data = await response.json();
  const text =
    data.choices &&
    data.choices[0] &&
    data.choices[0].message &&
    typeof data.choices[0].message.content === "string"
      ? data.choices[0].message.content.trim()
      : "";
  if (!text) throw new Error("OpenAI API returned an empty response.");
  return text;
}

async function providerError(name, response, keyCommand) {
  let detail = "";
  try {
    const body = await response.json();
    detail = body && body.error && body.error.message ? body.error.message : "";
  } catch {
    /* ignore */
  }
  if (response.status === 401) {
    return new Error(`${name} API rejected the key (401). Re-run 'Simplify Claude: ${keyCommand}'.`);
  }
  if (response.status === 429) {
    return new Error(`${name} API rate limit or quota hit (429). Wait a moment and retry.`);
  }
  return new Error(`${name} API error ${response.status}${detail ? ": " + detail : ""}`);
}

// ------------------------------ Dispatch ---------------------------------

function call({ provider, apiKey, model, system, userContent }) {
  if (provider === "openai") {
    return callOpenAI({ apiKey, model, system, userContent });
  }
  return callAnthropic({ apiKey, model, system, userContent });
}

function explainSession({ provider, apiKey, model, conversation, extraInstructions }) {
  return call({
    provider,
    apiKey,
    model,
    system: withExtra(SYSTEM_PROMPT, extraInstructions),
    userContent: `Here is the Claude Code session transcript:\n\n${conversation}`,
  });
}

function explainSelection({ provider, apiKey, model, text, extraInstructions }) {
  return call({
    provider,
    apiKey,
    model,
    system: withExtra(SELECTION_PROMPT, extraInstructions),
    userContent: `Rewrite this in plain English:\n\n${text}`,
  });
}

module.exports = { explainSession, explainSelection };
