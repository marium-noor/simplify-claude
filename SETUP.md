# Simplify Claude — Complete Setup Guide

From zero to a working extension you can use after every Claude Code session. Follow top to bottom.

---

## Part 0 — What you need first

- **VS Code or Cursor** installed.
- **Node.js 18+** (only needed to build the `.vsix` yourself; if you use the pre-built `.vsix` I gave you, you can skip Node).
- **One API key**, either:
  - OpenAI key (starts with `sk-`) from https://platform.openai.com/api-keys, or
  - Anthropic key (starts with `sk-ant-`) from https://console.anthropic.com/
- A little bit of credit on that account. The default OpenAI model (gpt-4.1-nano) costs about $0.10 per 1M input tokens, so a normal session explanation is a fraction of a cent. Add $5 of credit and you will not think about it again for a long time.

---

## Part 1 — Install the extension

### Option A: use the pre-built file (fastest)

1. Open VS Code or Cursor.
2. Press `Ctrl+Shift+P` (Mac: `Cmd+Shift+P`) to open the Command Palette.
3. Type `Install from VSIX` and pick **Extensions: Install from VSIX...**.
4. Select `simplify-claude-0.2.0.vsix`.
5. Reload the window if it asks.

### Option B: build it yourself from source

1. Unzip `simplify-claude-source.zip` into a folder.
2. Open a terminal in that folder.
3. Run:
   ```
   npm install --no-save @vscode/vsce
   npx vsce package --allow-missing-repository
   ```
4. This produces `simplify-claude-0.2.0.vsix`. Install it using Option A above.

---

## Part 2 — Pick your provider and add your key

By default the extension uses **OpenAI** with the cheapest model. If that is fine, just add your OpenAI key.

1. Open Command Palette (`Ctrl+Shift+P`).
2. Run **Simplify Claude: Set OpenAI API Key**.
3. Paste your key (starts with `sk-`). It is stored in your OS keychain, encrypted, never in a settings file.

### To use Anthropic instead

1. Open Settings (`Ctrl+,`), search `simplifyClaude.provider`, set it to `anthropic`.
2. Run **Simplify Claude: Set Anthropic API Key** and paste your `sk-ant-...` key.

You can store both keys and flip the provider setting whenever you want.

---

## Part 3 — Optional settings

Open Settings (`Ctrl+,`) and search `Simplify Claude`:

- **Provider** — `openai` (default) or `anthropic`.
- **Openai Model** — default `gpt-4.1-nano` (cheapest). Step up to `gpt-5.6-luna` for richer explanations.
- **Anthropic Model** — default `claude-haiku-4-5`. Use a Sonnet model for deeper detail.
- **Max Transcript Chars** — default 60000. Lower it to save money on huge sessions; raise it if explanations feel like they are missing early context.
- **Extra Instructions** — free text added to every prompt. Examples: `explain in Roman Urdu`, `assume I know Next.js`, `be blunt about what might break`.

---

## Part 4 — Test it (do this once before trusting it)

The extension reads real Claude Code transcripts from `~/.claude/projects/`. To test:

1. Open a project folder in VS Code/Cursor where you have **already run at least one Claude Code session**. If you have not, run any small Claude Code task first (even "add a comment to this file"). That creates the transcript.
2. Open Command Palette → **Simplify Claude: Explain Last Session in Plain English**.
3. You should see a progress notification, then a new Markdown tab (with a rendered preview beside it) explaining the session in four parts: what you wanted, what changed, what to check, what is unfinished.

### Quick checks

- **No key set?** It will prompt you for one. Good.
- **Wrong workspace / no transcript match?** It warns and offers to use the most recent session across all projects. If you see that warning unexpectedly, it means the folder-name matching missed. Continue once to confirm it is reading the right session; if it grabs the wrong one, tell me and I will tighten the matcher.
- **Test the selection command:** paste any wall of AI text into an editor, select it, run **Simplify Claude: Explain Selected Text in Plain English**.

### If something fails

- `No Claude Code transcripts found` → you have never run Claude Code, or `~/.claude/projects` is elsewhere. Run a session first.
- `API rejected the key (401)` → wrong or expired key. Re-run the Set API Key command.
- `rate limit or quota hit (429)` → out of credit or too many requests. Add credit / wait.
- `request timed out` → network issue, retry.

---

## Part 5 — Daily use

After any Claude Code session, run **Simplify Claude: Explain Last Session in Plain English**. That is the whole workflow. Bind it to a shortcut if you use it often: Settings → Keyboard Shortcuts, search `simplifyClaude.explainLastSession`, assign a key.

---

## Part 6 — "Launch" (sharing it beyond your own machine)

You do not need a marketplace to use this. But if you want to:

### Share the file directly
Send anyone the `.vsix`. They install it with Part 1, Option A. This is the simplest "launch" and needs no accounts.

### Publish to the VS Code Marketplace
1. Make a publisher at https://marketplace.visualstudio.com/manage.
2. Create an Azure DevOps Personal Access Token (Marketplace → Manage scope).
3. In the project folder:
   ```
   npx vsce login <your-publisher-name>
   npx vsce publish
   ```
4. Update the `publisher` field in `package.json` to match your real publisher id first, or publish will reject it.

### Publish to Open VSX (for Cursor / VSCodium users)
Cursor pulls from Open VSX, not the Microsoft marketplace. To reach Cursor users:
1. Get an Open VSX account and token at https://open-vsx.org/.
2. Run:
   ```
   npx ovsx publish simplify-claude-0.2.0.vsix -p <your-openvsx-token>
   ```

---

## Security recap

- Keys live in the OS keychain via SecretStorage. Not in settings.json, not in plain text, not logged.
- Transcript text goes only to your chosen provider's official API. No middle server, no telemetry.
- File contents Claude read during the session (tool results) are stripped before sending. Only your messages, Claude's replies, and one-line tool notes leave your machine.
- Zero runtime npm dependencies, so no supply-chain risk.
