# Publishing Simplify Claude to the VS Code Marketplace

Do this once. After that, shipping an update is two commands.

## Step 1 — Create a publisher

1. Go to https://marketplace.visualstudio.com/manage and sign in with a Microsoft account.
2. Click "Create publisher". Choose a publisher ID (lowercase, no spaces), e.g. `marium`.
3. Open `package.json` and set the `publisher` field to that exact ID. It currently says `"publisher": "marium"` — change it if your real ID differs.

## Step 2 — Get a Personal Access Token (PAT)

1. Go to https://dev.azure.com and sign in with the same Microsoft account.
2. Top-right → User settings → Personal access tokens → New Token.
3. Settings:
   - Organization: **All accessible organizations**
   - Expiration: your choice (90 days is fine)
   - Scopes: click "Custom defined", then find **Marketplace** and check **Manage**.
4. Create it and copy the token now. You cannot see it again.

## Step 3 — Fix required fields before publishing

The marketplace rejects a package missing these. Yours already has them, but confirm in `package.json`:
- `publisher` matches your real publisher ID
- `repository.url` points to a real public repo (create one on GitHub and put the extension source there; update the URL)
- `icon` exists (it does: media/icon.png)
- `README.md`, `CHANGELOG.md`, `LICENSE` present (they are)

If you don't have a GitHub repo yet, either make one and push the source, or remove the `repository` field from package.json (publishing works without it, you just get a warning).

## Step 4 — Log in and publish

From the project folder:

```
npm install --no-save @vscode/vsce
npx vsce login <your-publisher-id>
```

Paste the PAT when asked. Then:

```
npx vsce publish
```

This packages and uploads in one step. Within a few minutes the extension is live at:
`https://marketplace.visualstudio.com/items?itemName=<publisher-id>.simplify-claude`

## Step 5 — Shipping updates later

Bump the version and publish. vsce can bump for you:

```
npx vsce publish patch   # 0.3.0 -> 0.3.1
npx vsce publish minor   # 0.3.0 -> 0.4.0
```

Add a matching entry to CHANGELOG.md first.

## Cursor users (Open VSX)

Cursor installs from Open VSX, not the Microsoft marketplace. To reach Cursor users too:

1. Sign in at https://open-vsx.org/ with GitHub, create an access token.
2. Publish the file you already have:

```
npx ovsx publish simplify-claude-0.3.0.vsix -p <your-openvsx-token>
```

## If publish fails

- "Missing publisher name" → set `publisher` in package.json to match your PAT's publisher.
- "401 Unauthorized" → PAT lacks the Marketplace > Manage scope, or it expired. Make a new one.
- "Icon not found" → the `icon` path in package.json must point to a file inside the package (media/icon.png).
- "Cannot publish, repository field is missing" → add a real `repository.url` or remove the field.
