const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const t = require("../src/transcript");

// Build a fake session JSONL resembling Claude Code's format
const lines = [
  JSON.stringify({ type: "user", message: { role: "user", content: "Fix the login bug" } }),
  JSON.stringify({ type: "assistant", message: { role: "assistant", content: [
    { type: "text", text: "I'll investigate the auth flow." },
    { type: "tool_use", name: "Read", input: { file_path: "src/auth.ts" } }
  ]}}),
  JSON.stringify({ type: "user", message: { role: "user", content: [
    { type: "tool_result", content: "file contents here" }
  ]}}),
  "not-json-garbage-line",
  JSON.stringify({ type: "assistant", message: { role: "assistant", content: [
    { type: "text", text: "Fixed by refactoring the token validation middleware to leverage idempotent session hydration." }
  ]}})
];

const tmp = path.join(os.tmpdir(), "fake-session.jsonl");
fs.writeFileSync(tmp, lines.join("\n"));

const parsed = t.parseSession(tmp);
assert(parsed.includes("USER:\nFix the login bug"), "user message kept");
assert(parsed.includes("[used tool: Read -> src/auth.ts]"), "tool use summarized");
assert(parsed.includes("token validation middleware"), "assistant text kept");
assert(!parsed.includes("file contents here"), "tool results skipped");

// truncation keeps the end
const long = Array.from({length: 50}, (_, i) => `USER:\nmessage ${i}`).join("\n\n---\n\n");
const cut = t.truncateFromStart(long, 200);
assert(cut.startsWith("[earlier part of the session omitted"), "truncation marker present");
assert(cut.includes("message 49"), "latest message kept");
assert(!cut.includes("message 0\n"), "oldest dropped");

// path matching normalization
assert.strictEqual(t.normalizeForMatch("-Users-marium-my-app"), t.normalizeForMatch("/Users/marium/my.app").replace(/x/g,"x") === "usersmariummyapp" ? "usersmariummyapp" : t.normalizeForMatch("/Users/marium/my.app"));

console.log("All transcript tests passed.");
