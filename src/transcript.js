"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");

const PROJECTS_DIR = path.join(os.homedir(), ".claude", "projects");

/**
 * Claude Code stores each session as a JSONL file under
 * ~/.claude/projects/<encoded-project-path>/<session-id>.jsonl
 * The folder name is the project cwd with non-alphanumeric characters
 * replaced. We match by normalizing both sides to alphanumerics only,
 * so the exact encoding scheme (which has changed between versions)
 * does not matter.
 */
function normalizeForMatch(p) {
  return String(p).toLowerCase().replace(/[^a-z0-9]/g, "");
}

function listProjectDirs() {
  if (!fs.existsSync(PROJECTS_DIR)) return [];
  return fs
    .readdirSync(PROJECTS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => path.join(PROJECTS_DIR, d.name));
}

/**
 * Find the transcript directory for a workspace path.
 * Returns { dir, exactMatch } or null if nothing exists at all.
 */
function findProjectDir(workspacePath) {
  const dirs = listProjectDirs();
  if (dirs.length === 0) return null;

  if (workspacePath) {
    const target = normalizeForMatch(workspacePath);
    const exact = dirs.find((d) => normalizeForMatch(path.basename(d)) === target);
    if (exact) return { dir: exact, exactMatch: true };
    // Suffix match helps when the encoded name includes a drive prefix
    // or the workspace is a subfolder of the recorded cwd.
    const suffix = dirs.find((d) => {
      const n = normalizeForMatch(path.basename(d));
      return n.endsWith(target) || target.endsWith(n);
    });
    if (suffix) return { dir: suffix, exactMatch: true };
  }

  // Fall back to the most recently modified project directory.
  const newest = dirs
    .map((d) => ({ d, mtime: fs.statSync(d).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime)[0];
  return { dir: newest.d, exactMatch: false };
}

/** Most recently modified .jsonl file in a directory, or null. */
function latestSessionFile(projectDir) {
  const files = fs
    .readdirSync(projectDir)
    .filter((f) => f.endsWith(".jsonl"))
    .map((f) => {
      const full = path.join(projectDir, f);
      return { full, mtime: fs.statSync(full).mtimeMs };
    })
    .sort((a, b) => b.mtime - a.mtime);
  return files.length ? files[0].full : null;
}

/** Pull plain text out of a Claude message content field. */
function extractText(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";
  return content
    .filter((block) => block && block.type === "text" && typeof block.text === "string")
    .map((block) => block.text)
    .join("\n");
}

/** Short human label for a tool call so the model knows what happened. */
function describeToolUse(content) {
  if (!Array.isArray(content)) return [];
  return content
    .filter((block) => block && block.type === "tool_use")
    .map((block) => {
      const input = block.input || {};
      const target =
        input.file_path || input.path || input.command || input.pattern || "";
      const trimmed = String(target).slice(0, 120);
      return `[used tool: ${block.name}${trimmed ? " -> " + trimmed : ""}]`;
    });
}

/**
 * Parse a session JSONL into a compact conversation string.
 * Keeps user asks, assistant text, and one-line tool descriptions.
 * Skips tool results and other noise (they are huge and rarely needed
 * for a plain-English explanation).
 */
function parseSession(jsonlPath) {
  const raw = fs.readFileSync(jsonlPath, "utf8");
  const lines = raw.split("\n").filter((l) => l.trim().length > 0);
  const parts = [];

  for (const line of lines) {
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue; // tolerate partial/corrupt lines from a live session
    }
    const msg = entry && entry.message;
    if (!msg || !msg.role) continue;

    if (msg.role === "user") {
      const text = extractText(msg.content).trim();
      // Tool results also arrive as user-role entries; skip empty text.
      if (text && !text.startsWith("<")) {
        parts.push(`USER:\n${text}`);
      }
    } else if (msg.role === "assistant") {
      const text = extractText(msg.content).trim();
      const tools = describeToolUse(msg.content);
      const combined = [text, ...tools].filter(Boolean).join("\n");
      if (combined) parts.push(`CLAUDE:\n${combined}`);
    }
  }

  return parts.join("\n\n---\n\n");
}

/** Keep the most recent maxChars of the conversation, cutting on a boundary. */
function truncateFromStart(text, maxChars) {
  if (text.length <= maxChars) return text;
  const cut = text.slice(text.length - maxChars);
  const boundary = cut.indexOf("\n\n---\n\n");
  const kept = boundary >= 0 ? cut.slice(boundary + 7) : cut;
  return `[earlier part of the session omitted for length]\n\n${kept}`;
}

/**
 * Main entry: get the latest session conversation for a workspace.
 * Returns { conversation, sessionFile, exactMatch } or throws with a
 * user-readable message.
 */
function getLatestSession(workspacePath, maxChars) {
  const found = findProjectDir(workspacePath);
  if (!found) {
    throw new Error(
      "No Claude Code transcripts found (~/.claude/projects is missing or empty). Run a Claude Code session first."
    );
  }
  const sessionFile = latestSessionFile(found.dir);
  if (!sessionFile) {
    throw new Error(
      `No session files found in ${found.dir}. Run a Claude Code session first.`
    );
  }
  const conversation = truncateFromStart(parseSession(sessionFile), maxChars);
  if (!conversation.trim()) {
    throw new Error(`Latest session file ${sessionFile} contained no readable messages.`);
  }
  return { conversation, sessionFile, exactMatch: found.exactMatch };
}

module.exports = {
  getLatestSession,
  // exported for tests
  parseSession,
  truncateFromStart,
  normalizeForMatch,
};
