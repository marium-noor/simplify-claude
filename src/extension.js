"use strict";

const vscode = require("vscode");
const transcript = require("./transcript");
const providers = require("./providers");
const panel = require("./panel");

const SECRET_ANTHROPIC = "simplifyClaude.anthropicApiKey";
const SECRET_OPENAI = "simplifyClaude.openaiApiKey";
const FIRST_RUN_FLAG = "simplifyClaude.hasOnboarded";

// ---------- Config ----------

function getConfig() {
  const cfg = vscode.workspace.getConfiguration("simplifyClaude");
  const provider = cfg.get("provider", "openai");
  const model =
    provider === "openai"
      ? cfg.get("openaiModel", "gpt-4.1-nano")
      : cfg.get("anthropicModel", "claude-haiku-4-5");
  return {
    provider,
    model,
    maxTranscriptChars: cfg.get("maxTranscriptChars", 60000),
    extraInstructions: cfg.get("extraInstructions", ""),
    showStatusBarButton: cfg.get("showStatusBarButton", true),
  };
}

function providerMeta(provider) {
  return provider === "openai"
    ? { secretName: SECRET_OPENAI, label: "OpenAI", prefix: "sk-" }
    : { secretName: SECRET_ANTHROPIC, label: "Anthropic", prefix: "sk-ant-" };
}

// ---------- Key handling (SecretStorage only) ----------

async function promptForKey(context, meta) {
  const key = await vscode.window.showInputBox({
    title: `${meta.label} API Key`,
    prompt: "Stored encrypted in your OS keychain via SecretStorage. Never written to settings or plain-text files.",
    password: true,
    ignoreFocusOut: true,
    validateInput: (v) =>
      v && v.trim().startsWith(meta.prefix) ? null : `${meta.label} keys start with ${meta.prefix}`,
  });
  if (!key) return false;
  await context.secrets.store(meta.secretName, key.trim());
  vscode.window.showInformationMessage(`Simplify Claude: ${meta.label} key saved securely.`);
  return true;
}

/** Guided setup: pick provider, then enter its key. */
async function runSetup(context) {
  const pick = await vscode.window.showQuickPick(
    [
      { label: "OpenAI", description: "Cheapest (gpt-4.1-nano). Recommended.", value: "openai" },
      { label: "Anthropic", description: "claude-haiku-4-5", value: "anthropic" },
    ],
    { title: "Simplify Claude: choose your AI provider", ignoreFocusOut: true }
  );
  if (!pick) return false;
  await vscode.workspace
    .getConfiguration("simplifyClaude")
    .update("provider", pick.value, vscode.ConfigurationTarget.Global);
  return promptForKey(context, providerMeta(pick.value));
}

async function clearKeys(context) {
  await context.secrets.delete(SECRET_ANTHROPIC);
  await context.secrets.delete(SECRET_OPENAI);
  vscode.window.showInformationMessage("Simplify Claude: all stored API keys removed.");
}

async function ensureKey(context, provider) {
  const meta = providerMeta(provider);
  let key = await context.secrets.get(meta.secretName);
  if (!key) {
    const ok = await promptForKey(context, meta);
    if (!ok) return null;
    key = await context.secrets.get(meta.secretName);
  }
  return key;
}

// ---------- Commands ----------

async function explainLastSession(context) {
  const cfg = getConfig();
  const apiKey = await ensureKey(context, cfg.provider);
  if (!apiKey) return;

  const workspacePath =
    vscode.workspace.workspaceFolders && vscode.workspace.workspaceFolders.length
      ? vscode.workspace.workspaceFolders[0].uri.fsPath
      : null;

  let session;
  try {
    session = transcript.getLatestSession(workspacePath, cfg.maxTranscriptChars);
  } catch (err) {
    vscode.window.showErrorMessage(`Simplify Claude: ${err.message}`);
    return;
  }

  if (!session.exactMatch) {
    const proceed = await vscode.window.showWarningMessage(
      "Could not match this workspace to a Claude Code project. Use the most recent session across all projects instead?",
      "Continue",
      "Cancel"
    );
    if (proceed !== "Continue") return;
  }

  await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title: "Simplify Claude: reading and explaining your last session..." },
    async () => {
      try {
        const result = await providers.explainSession({
          provider: cfg.provider,
          apiKey,
          model: cfg.model,
          conversation: session.conversation,
          extraInstructions: cfg.extraInstructions,
        });
        panel.show(
          context,
          "Your last Claude Code session",
          result,
          `${cfg.provider} · ${cfg.model}`
        );
      } catch (err) {
        vscode.window.showErrorMessage(`Simplify Claude: ${err.message}`);
      }
    }
  );
}

async function explainSelection(context) {
  const editor = vscode.window.activeTextEditor;
  const selected = editor ? editor.document.getText(editor.selection) : "";
  if (!selected.trim()) {
    vscode.window.showErrorMessage("Simplify Claude: select some text first.");
    return;
  }
  const cfg = getConfig();
  const apiKey = await ensureKey(context, cfg.provider);
  if (!apiKey) return;

  await vscode.window.withProgress(
    { location: vscode.ProgressLocation.Notification, title: "Simplify Claude: rewriting in plain English..." },
    async () => {
      try {
        const result = await providers.explainSelection({
          provider: cfg.provider,
          apiKey,
          model: cfg.model,
          text: selected.slice(0, 60000),
          extraInstructions: cfg.extraInstructions,
        });
        panel.show(context, "Plain English version", result, `${cfg.provider} · ${cfg.model}`);
      } catch (err) {
        vscode.window.showErrorMessage(`Simplify Claude: ${err.message}`);
      }
    }
  );
}

// ---------- Status bar ----------

function createStatusBarItem(context) {
  const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  item.text = "$(sparkle) Simplify session";
  item.tooltip = "Simplify Claude: turn your last Claude Code session into plain English";
  item.command = "simplifyClaude.explainLastSession";
  if (getConfig().showStatusBarButton) item.show();

  context.subscriptions.push(
    vscode.workspace.onDidChangeConfiguration((e) => {
      if (e.affectsConfiguration("simplifyClaude.showStatusBarButton")) {
        getConfig().showStatusBarButton ? item.show() : item.hide();
      }
    })
  );
  return item;
}

// ---------- First-run onboarding ----------

async function maybeOnboard(context) {
  if (context.globalState.get(FIRST_RUN_FLAG)) return;
  await context.globalState.update(FIRST_RUN_FLAG, true);
  const choice = await vscode.window.showInformationMessage(
    "Simplify Claude is installed. Look for the 'Simplify session' button at the bottom-right status bar. Set up your provider and key to start.",
    "Set up now",
    "Later"
  );
  if (choice === "Set up now") await runSetup(context);
}

// ---------- Activation ----------

function activate(context) {
  const statusItem = createStatusBarItem(context);
  context.subscriptions.push(
    statusItem,
    vscode.commands.registerCommand("simplifyClaude.explainLastSession", () => explainLastSession(context)),
    vscode.commands.registerCommand("simplifyClaude.explainSelection", () => explainSelection(context)),
    vscode.commands.registerCommand("simplifyClaude.setup", () => runSetup(context)),
    vscode.commands.registerCommand("simplifyClaude.clearKeys", () => clearKeys(context))
  );
  maybeOnboard(context);
}

function deactivate() {}

module.exports = { activate, deactivate };
