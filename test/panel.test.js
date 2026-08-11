const assert = require("assert");
const panel = require("../src/panel");

// XSS: script tags in the summary must be neutralized
const evil = "Here is a summary <script>alert('x')</script> and **bold** text.";
const rendered = panel.renderBody(evil);
assert(!rendered.includes("<script>"), "script tag must be escaped");
assert(rendered.includes("&lt;script&gt;"), "script shown as text");
assert(rendered.includes("<strong>bold</strong>"), "bold markdown works");

// ASCII table lines are preserved verbatim in pre.ascii
const table = "┌───────────────┬──────────────────────────┐\n│ Pilot (trial) │ $450 │";
const t = panel.renderBody(table);
assert(t.includes('pre class="ascii"'), "box-drawing line wrapped in pre.ascii");
assert(t.includes("$450"), "table content preserved");

// Headings and bullets
const md = "## You asked for three things\n\n- Drop prices\n- Delete dead code";
const h = panel.renderBody(md);
assert(h.includes("<h3>You asked for three things</h3>"), "heading rendered");
assert(h.includes("<li>Drop prices</li>"), "bullet rendered");

// escapeHtml quotes
assert.strictEqual(panel.escapeHtml('a"b\'c'), "a&quot;b&#39;c");

console.log("All panel tests passed.");
