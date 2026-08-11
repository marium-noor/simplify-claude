"use strict";

// vscode is only available inside the extension host. Load it lazily so the
// pure rendering functions below (renderBody, escapeHtml) can be unit-tested.
let vscode = null;
function vs() {
  if (!vscode) vscode = require("vscode");
  return vscode;
}

let currentPanel = null;

/** Escape text for safe insertion into HTML. */
function escapeHtml(s) {
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Minimal, safe Markdown-ish rendering: headings, bold, code, lists,
 * and preformatted blocks (so the ASCII tables Claude Code emits stay
 * aligned). Everything is escaped first, so no HTML injection.
 */
function renderBody(markdown) {
  const escaped = escapeHtml(markdown);
  const lines = escaped.split("\n");
  const out = [];
  let inList = false;
  let inPre = false;

  const closeList = () => {
    if (inList) {
      out.push("</ul>");
      inList = false;
    }
  };

  for (const line of lines) {
    // Fenced code block toggle
    if (line.trim().startsWith("```")) {
      if (inPre) {
        out.push("</pre>");
        inPre = false;
      } else {
        closeList();
        out.push("<pre>");
        inPre = true;
      }
      continue;
    }
    if (inPre) {
      out.push(line);
      continue;
    }

    // Preserve box-drawing / ASCII-table lines verbatim in a <pre>-like row
    if (/[│┌┐└┘├┤┬┴┼─]/.test(line)) {
      closeList();
      out.push(`<pre class="ascii">${line}</pre>`);
      continue;
    }

    const heading = line.match(/^(#{1,4})\s+(.*)$/);
    if (heading) {
      closeList();
      const level = heading[1].length + 1; // h2..h5
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      continue;
    }

    const bullet = line.match(/^\s*[-*]\s+(.*)$/);
    if (bullet) {
      if (!inList) {
        out.push("<ul>");
        inList = true;
      }
      out.push(`<li>${inline(bullet[1])}</li>`);
      continue;
    }

    closeList();
    if (line.trim() === "") {
      out.push("");
    } else {
      out.push(`<p>${inline(line)}</p>`);
    }
  }
  closeList();
  if (inPre) out.push("</pre>");
  return out.join("\n");
}

function inline(text) {
  return text
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");
}

function html(title, body, meta) {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<style>
  body { font-family: var(--vscode-font-family); color: var(--vscode-foreground); padding: 16px 22px; line-height: 1.55; }
  h1 { font-size: 1.35em; margin: 0 0 4px; }
  h2,h3,h4,h5 { margin: 1.2em 0 .4em; line-height: 1.3; }
  .meta { color: var(--vscode-descriptionForeground); font-size: .85em; margin-bottom: 1.2em; }
  ul { padding-left: 1.3em; }
  li { margin: .2em 0; }
  code { background: var(--vscode-textCodeBlock-background); padding: 1px 5px; border-radius: 3px; font-family: var(--vscode-editor-font-family); }
  pre { background: var(--vscode-textCodeBlock-background); padding: 10px 12px; border-radius: 6px; overflow-x: auto; font-family: var(--vscode-editor-font-family); white-space: pre; margin: .3em 0; }
  pre.ascii { padding: 0 12px; background: transparent; margin: 0; }
  strong { color: var(--vscode-foreground); }
</style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  <div class="meta">${escapeHtml(meta)}</div>
  ${body}
</body>
</html>`;
}

/** Create or reuse the side panel and show the summary. */
function show(context, title, markdown, meta) {
  if (!currentPanel) {
    currentPanel = vs().window.createWebviewPanel(
      "simplifyClaudeResult",
      "Simplify Claude",
      { viewColumn: vs().ViewColumn.Beside, preserveFocus: false },
      { enableScripts: false, retainContextWhenHidden: true }
    );
    currentPanel.onDidDispose(() => {
      currentPanel = null;
    }, null, context.subscriptions);
  }
  currentPanel.title = title;
  currentPanel.webview.html = html(title, renderBody(markdown), meta);
  currentPanel.reveal(vs().ViewColumn.Beside);
}

module.exports = { show, renderBody, escapeHtml };
