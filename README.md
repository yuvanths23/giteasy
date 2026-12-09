<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="img/giteasy-dark.jpeg" />
    <img src="img/giteasy-light.jpeg" alt="Git-easy" width="420" />
  </picture>
</p>

# Git-easy: GitHub without the Git commands

A simple, guided web app for your team's extension Git workflow:

**sign in with GitHub → choose a repository → start a new feature *or* continue on an existing branch → upload each folder into its own row → review & save → ask teammates for review**

Inside a repository, a left menu works like a small project-management tool: **Overview** (a board of features: In progress, In review, Done), **Start a new feature**, **Upload new files**, **Update existing files** (replace files a branch already has, folder by folder or one file at a time), **Branches & history** (every branch with who saved last and when, plus a full timeline), **Reviews**, **Help** (the user guide, plus questions and Git words explained), and *My features*. **Riyu**, the built-in guide, is always one click away from the round button at the bottom right.

**New users:** read the [user guide](docs/USER_GUIDE.md), a step-by-step walkthrough with screenshots of how to upload an extension. The same guide is in the app under **User guide** in the left menu.

Nobody needs to clone the repository or type a Git command. Git stays the single source of truth, and pull request review is never bypassed.

## Quick start

```bash
npm install
npm run dev
```

Open http://localhost:5173 and click **Try the demo workspace**. Demo mode uses built-in sample repositories in memory, so you can try the whole flow without connecting GitHub:

- `acme/sdp-extensions`: an SDP extensions repository that already has a folder structure (widget / docs / deluge-callback), a feature in review and a teammate's branch.
- `acme/customer-portal`: has no folder structure yet, so you'll see the set-up step.

Demo mode is on by default whenever GitHub OAuth is not configured. Demo data resets when the server restarts.

## Connect GitHub

1. On GitHub, go to **Settings → Developer settings → OAuth Apps → New OAuth App**.
   - Homepage URL: `http://localhost:5173`
   - Authorization callback URL: `http://localhost:5173/api/auth/github/callback`
2. In `backend/.env` (copy it from `backend/.env.example` if you don't have one), fill in:
   ```env
   GITHUB_CLIENT_ID=...
   GITHUB_CLIENT_SECRET=...
   SESSION_SECRET=<long random string>
   ```
3. Restart `npm run dev`. **Continue with GitHub** is now enabled.

Users sign in on github.com itself. The app never sees a Git password.

Team rules are configured in `backend/.env`:

| Variable | Default | Meaning |
|---|---|---|
| `DEFAULT_BASE_BRANCH` | `release` | Recommended starting branch for new features |
| `BRANCH_PREFIX` | `feature-` | New feature branches are named `<prefix><name>` |
| `PROTECTED_BRANCHES` | `main,master,release` | The app refuses to save to these branches. Changes reach them through review |
| `GITHUB_SCOPES` | `repo read:user` | Use `public_repo read:user` if you only work with public repos |
| `ALLOWED_GITHUB_USERS` | (empty: anyone) | Comma-separated GitHub usernames allowed to sign in. Others are turned away and their token is cancelled. Sign-ins and sign-outs are written to the server log as `[auth] signed in: <login>` |

## Riyu, the built-in guide

Riyu opens from the round button at the bottom right. Users ask in their own words ("I uploaded the wrong file", "how do I send it to my manager?").

- **Predefined answers:** about 60 questions and answers written for non-technical users. A typed question is matched to them with fuzzy, rarity-weighted keyword matching, entirely in the browser: no AI service, no API key, no cost. Answers suggest follow-up questions and offer buttons that take the user to the right screen. Riyu also suggests questions for the page the user is on.
- **Browse all questions:** the list icon in Riyu's header (or the link under the suggestions) shows every question, grouped by subject, with a filter box.
- **Live answers:** "who made the last change?", "how are my features doing?" and "any open reviews?" are answered from GitHub for the current repository or branch.

The questions and answers live in `shared/src/sha.ts`. To add one, add a topic to `SHA_TOPICS` and put its id in a `SHA_CATEGORIES` group.

## No database (stateless)

The server stores nothing:

| What | Where it lives |
|---|---|
| Sign-in | An HttpOnly cookie encrypted and authenticated with AES-256-GCM (`SESSION_SECRET`). It holds the GitHub token, which the browser can neither read nor change. Restarts don't sign anyone out, and any number of server instances can serve the same user. |
| Feature branches ("workspaces") | Read live from the repository's `feature-*` branches. A feature is identified by repository + branch name in the URL. |
| Starting branch of a feature | From the URL, otherwise the base of the branch's pull request, otherwise `DEFAULT_BASE_BRANCH`. |
| Project of a feature | From the URL, otherwise worked out from the files the branch changed. |
| Folder structure | The repository file `.extflow.json` (shared with the team), or this browser's local storage if the user prefers. |
| Activity | GitHub's events API for the signed-in user. |
| Reviewers | The repository's collaborators, from GitHub. |
| "Continue where you left off" | The browser's local storage (a convenience only). |

Sign-out clears the cookie and also revokes the GitHub token.

## Folder structure (`.extflow.json`)

A structure says which folders every project has. Each folder gets its own upload box:

```json
{
  "version": 1,
  "name": "SDP extension",
  "layout": "projects",
  "projectsRoot": "extensions",
  "folders": [
    { "id": "widget", "label": "Extension widget", "path": "widget" },
    { "id": "docs", "label": "Docs", "path": "docs" },
    { "id": "deluge", "label": "Deluge callback", "path": "deluge-callback" }
  ]
}
```

- `layout: "projects"` means the repository holds many projects, each at `projectsRoot/<project>/<folder>`. `"single"` means the repository is one project.
- Presets: **SDP extension**, **Web app / service**, and **Define my own**. Teams can name any folders, so this is not SDP-only.
- When a repository has no structure, the app asks for one, either while starting a feature or on the feature page. Choosing "Save it in the repository" commits `.extflow.json` to the feature branch, and it reaches `release` with that feature's review.
- The **file browser** is always available for putting files anywhere.

## Uploading

- Every box has **Choose folder** and **Choose files** buttons and also accepts drag & drop.
- If you choose or drop one folder, its contents go into the box's folder: picking `my-widget/` fills `extensions/<project>/widget/`.
- `.zip` files are unpacked automatically. `__MACOSX`, `.DS_Store`, `node_modules` and `.git` are skipped.
- "Replace the whole folder" also removes files that are not in the new upload.
- Files identical to the branch are skipped (they are compared by git blob SHA). Secrets, keys and `.env` files are blocked. Build output, logs and temp files are flagged and left unticked.

## Features

| Plan item | Status |
|---|---|
| GitHub OAuth sign-in (no passwords), stateless encrypted session | ✅ |
| Repository selection → repository home (my features / everyone's) | ✅ |
| Guided new feature: starting branch (with explanation) → folder structure → project → name | ✅ |
| Per-folder upload boxes (widget, docs, Deluge callback, or custom), folder pickers, zip unpacking | ✅ |
| File browser for any location, new folders, deletions | ✅ |
| Review with line-by-line diff and image before/after; include or exclude each file | ✅ |
| Save (commit & push) in one step with a simple "what did you change?" form | ✅ |
| Stale-branch detection (a teammate saved meanwhile), with uploads kept | ✅ |
| Ask for review: pull request with a **reviewer picker** (repository collaborators), add reviewers later, review status, "changes requested" guidance | ✅ |
| History and ahead/behind the starting branch | ✅ |
| Activity, read live from GitHub | ✅ |
| Project-style workspace: left menu, feature board, upload to an existing branch | ✅ |
| Branches & history: last save per branch (who, when), full commit timeline | ✅ |
| Riyu, the in-app guide: built-in answers and live answers | ✅ |
| User guide with screenshots (in the app and in docs/USER_GUIDE.md) | ✅ |
| Plain-language explanations of Git terms throughout; light, dark and system theme; mobile layout | ✅ |
| RBAC, more providers | Roadmap |

## How saving works

The app never clones the repository. It uses GitHub's Git Data API, which makes "save" a single step:

1. Read the feature branch head and check it still matches what you loaded.
2. Upload each new or changed file as a blob.
3. Create a tree on top of the current branch tree, including any deletions.
4. Create a commit with that tree.
5. Fast-forward the branch to the new commit (`force: false`).

## Security

- OAuth with a `state` check. The state is kept in a short-lived encrypted cookie.
- Session cookies are `HttpOnly`, `SameSite=Lax`, and `Secure` in production. State-changing requests must carry a custom header (CSRF protection).
- Helmet sets a strict Content-Security-Policy. API calls are rate-limited.
- The server re-validates every path and every folder structure: no `..`, no absolute paths, nothing under `.git/`. It enforces size limits (25 MB per file, 100 MB per save), refuses blocked files and protected branches, and only saves to the feature branch named in the URL.
- Error messages are mapped to safe user-facing text. Request bodies and tokens are never logged.

## Production

```bash
npm run build    # builds frontend/dist and backend/dist
npm start        # Express serves the API and the built frontend on PORT (default 4000)
```

Set `NODE_ENV=production`, `APP_URL=https://your-domain` and a real `SESSION_SECRET` (the same value on every instance). Set `TRUST_PROXY=1` behind a TLS-terminating proxy. Update the OAuth callback URL to `https://your-domain/api/auth/github/callback`.

### Deploy on Render

This app needs a running Node server (a domain alone is not enough), because the server holds the OAuth secret and talks to GitHub for users. `render.yaml` sets this up:

1. Push this repository to GitHub.
2. On Render: **New → Blueprint**, then pick the repository. When asked, fill in `APP_URL`, `GITHUB_CLIENT_ID` and `GITHUB_CLIENT_SECRET`. `SESSION_SECRET` is generated for you.
3. Create a **separate GitHub OAuth App for production**:
   - Homepage: `https://your-domain`
   - Callback: `https://your-domain/api/auth/github/callback`
4. Custom domain: in Render go to **Settings → Custom Domains** and add it. Create the DNS record Render shows you (a CNAME to `<service>.onrender.com`). Set `APP_URL` to exactly that domain.
5. Optional: set `DEMO_MODE=true` to show the demo workspace in production as well.

Render's free plan sleeps when idle, so the first request after a pause takes about 30 seconds.

## Project structure

```
backend/            Node + Express API (no database)
  src/routes/         auth, repos (repos, branches, tree, people, activity), features (create, files, save, history, review)
  src/providers/      GitProvider interface, GitHub implementation, demo (in-memory) implementation
  src/services/       stateless encrypted session cookie, crypto helpers
  src/middleware/     auth, CSRF, error mapping
frontend/           React + Vite + Tailwind UI
  src/pages/          login, home (repositories), repository, new feature wizard, activity, help
  src/pages/workspace/  feature page, upload boxes, structure setup, project chooser, file browser, review, reviewers
shared/src/         rules shared by client and server (branch names, paths, file safety, folder structures)
tests/              unit tests (rules, structures) + end-to-end API tests (incl. statelessness and reviewers)
```

`npm test` runs the test suite. `npm run typecheck` type-checks both apps.
