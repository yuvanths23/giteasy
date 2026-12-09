/**
 * Riyu: the in-app guide. This file is the whole knowledge base: a fixed set of
 * questions and answers that the browser matches instantly (no AI, no server,
 * no cost). To teach Riyu something new, add a topic to SHA_TOPICS and put its
 * id in a SHA_CATEGORIES group so it shows up in "Browse all questions".
 *
 * Answers use a tiny markdown subset: **bold**, `code`, "- " bullets,
 * "1. " numbered steps and blank lines between paragraphs.
 */

/** Places Riyu can take the user. Resolved by the browser for the current repository. */
export type ShaAction = 'home' | 'overview' | 'new' | 'upload' | 'update' | 'branches' | 'reviews' | 'activity' | 'guide'

export const SHA_ACTION_LABELS: Record<ShaAction, string> = {
  home: 'Choose a repository',
  overview: 'Open the overview',
  new: 'Start a new feature',
  upload: 'Upload new files',
  update: 'Update existing files',
  branches: 'See branches & history',
  reviews: 'See reviews',
  activity: 'My activity',
  guide: 'Open the help page',
}

/** Where the user is, so Riyu can suggest the right questions. */
export type ShaPage =
  | 'login'
  | 'home'
  | 'overview'
  | 'new'
  | 'upload-picker'
  | 'branches'
  | 'branch'
  | 'reviews'
  | 'feature-upload'
  | 'feature-review'
  | 'feature-pr'
  | 'feature-history'
  | 'activity'
  | 'guide'

export interface ShaTopic {
  id: string
  /** the question, as a user would ask it */
  title: string
  /** words and short phrases that point to this topic */
  keywords: string[]
  answer: string
  actions?: ShaAction[]
  /** follow-up topic ids offered as chips */
  next?: string[]
  /** pages where this topic is suggested up front */
  pages?: ShaPage[]
}

export const SHA_TOPICS: ShaTopic[] = [
  // ---- Getting started ------------------------------------------------------------
  {
    id: 'what-is-this',
    title: 'What is Git-easy?',
    keywords: ['what is this', 'git-easy', 'giteasy', 'this site', 'this tool', 'this app', 'purpose', 'what does it do', 'what can you do'],
    answer:
      'Git-easy lets you put your work into a GitHub repository **without typing any Git commands**.\n\nThe journey is always the same:\n1. **Choose a repository**: the shared place where your team keeps the code.\n2. **Start a feature**: you get your own private copy (a *branch*) to work in.\n3. **Upload your folders**: widget, docs, Deluge callback, or whatever your project uses.\n4. **Review & save**: check what changed, then save it.\n5. **Ask for review**: a teammate checks it before it reaches everyone.\n\nYou can’t break anything for others. Your work only joins the main code after someone approves it.',
    actions: ['home'],
    next: ['first-time', 'what-is-branch', 'safe'],
    pages: ['login', 'home'],
  },
  {
    id: 'first-time',
    title: 'It’s my first time. Where do I start?',
    keywords: ['help', 'confused', 'dont understand', 'understand anything', 'overwhelmed', 'explain everything', 'no idea', 'first time', 'start', 'begin', 'beginner', 'new here', 'getting started', 'where do i start', 'how to use', 'how do i use', 'tutorial', 'guide me', 'help me start', 'onboarding'],
    answer:
      'Welcome! Here’s the shortest path:\n1. **Pick your repository** under **Repositories** at the top of the left menu.\n2. Click **Start a new feature**. Pick where it starts (usually `release`), pick the project and give it a name.\n3. On the **Upload** step, click **Choose folder** next to each folder and pick it from your computer.\n4. Click **Review & save**, look over the changes, write one line about what you did, and save.\n5. Open **Ask for review** and pick a teammate.\n\nThat’s it. I’ll be right here if anything looks confusing.',
    actions: ['home', 'new'],
    next: ['what-is-branch', 'upload-folder', 'ask-review'],
    pages: ['home', 'overview'],
  },
  {
    id: 'sign-in',
    title: 'How do I sign in?',
    keywords: ['sign in', 'signin', 'log in', 'login', 'logon', 'account', 'password', 'credentials', 'username'],
    answer:
      'Click **Continue with GitHub**. GitHub opens its own page where you sign in and click **Authorize**. Then you come straight back here.\n\n- Git-easy **never sees your password**. GitHub handles it.\n- You only need a GitHub account that has access to your team’s repository.\n- No account yet? Create one free at github.com, then ask your team lead to add you to the repository.',
    next: ['signin-disabled', 'org-access', 'no-repos'],
    pages: ['login'],
  },
  {
    id: 'signin-disabled',
    title: 'Why is “Continue with GitHub” greyed out?',
    keywords: ['greyed', 'grayed', 'disabled', 'cannot click', 'cant click', 'button not working', 'oauth', 'client id', 'client secret', 'not configured', 'switched on'],
    answer:
      'That means **this server hasn’t been connected to GitHub yet**. It’s a one-time job for whoever runs the site, not for you.\n\nThey create a GitHub **OAuth App** and put its Client ID and secret into the server settings (`GITHUB_CLIENT_ID`, `GITHUB_CLIENT_SECRET`). The sign-in page shows the exact steps.\n\nMeanwhile, you can explore with **Try the demo workspace**, if it’s shown.',
    next: ['sign-in', 'demo'],
    pages: ['login'],
  },
  {
    id: 'org-access',
    title: 'GitHub says my organization needs to approve the app',
    keywords: ['organization', 'organisation', 'org', 'request access', 'approve the app', 'third party', 'third-party', 'oauth policy', 'company account'],
    answer:
      'Some companies block outside apps on GitHub until an owner approves them. It happens **once for the whole organization**.\n1. On GitHub’s authorize page, click **Request** next to your organization.\n2. An organization owner approves **Git-easy** under *Organization settings → Third-party access*.\n3. Sign in again. Your organization’s repositories will now show up.',
    next: ['no-repos', 'sign-in'],
  },
  {
    id: 'no-repos',
    title: 'I can’t see my repository',
    keywords: ['cant see', 'can’t see', 'cannot see', 'missing repository', 'repo not showing', 'no repositories', 'not listed', 'where is my repo', 'repository missing', 'find repo', 'empty list'],
    answer:
      'A few common reasons:\n- **No access yet.** Ask your team lead to add you to the repository on GitHub (Settings → Collaborators, or a team).\n- **It belongs to an organization** that hasn’t approved Git-easy yet. Ask me “organization approval”.\n- **It’s further down.** In **Repositories** at the top of the left menu, click **Show all**, or type part of its name in the box above the list.\n\nAfter access is granted, refresh the page or sign out and back in.',
    actions: ['home'],
    next: ['org-access', 'read-only'],
    pages: ['home'],
  },
  {
    id: 'switch-repo',
    title: 'How do I switch to another repository?',
    keywords: ['switch repository', 'change repository', 'other repository', 'another repository', 'different repository', 'wrong repository'],
    answer:
      'Open **Repositories** at the top of the left menu (or press **Ctrl K**) and click the one you want. If the list is long, type part of its name in the box above it, and click the star next to a repository to pin it to the top. Your work in the first repository stays safe in its branches.',
    actions: ['home'],
    next: ['no-repos'],
  },
  {
    id: 'demo',
    title: 'What is demo mode?',
    keywords: ['demo', 'sample', 'try', 'practice', 'test drive', 'playground', 'fake'],
    answer:
      'Demo mode uses **sample repositories that live in memory**. Nothing is sent to GitHub, so it’s a safe place to practise the whole flow. Everything resets when the server restarts.',
    next: ['first-time'],
    pages: ['login'],
  },

  // ---- Core ideas -----------------------------------------------------------------------
  {
    id: 'what-is-branch',
    title: 'What is a branch?',
    keywords: ['branch', 'branches', 'what is a branch', 'copy', 'feature branch'],
    answer:
      'A **branch** is your own copy of the project to work in.\n\nThink of a shared document: instead of editing the original, you make a copy, change it, and ask someone to check it before the changes go into the original. In Git-easy, every new feature gets its own branch named like `feature-ticket-sync`.\n\nNobody else is affected by your branch until it’s reviewed and merged.',
    actions: ['branches'],
    next: ['why-base', 'what-is-pr', 'safe'],
  },
  {
    id: 'why-base',
    title: 'Why do I choose a starting branch?',
    keywords: ['base', 'base branch', 'starting branch', 'start from', 'release', 'main', 'master', 'which branch', 'starting point', 'recommended'],
    answer:
      'Your feature starts as an **exact copy of the starting branch**, so you build on the latest approved code. When you’re done, your changes go **back into that same branch** after review.\n\nMost teams use `release` (marked **recommended**). Only pick another one if your team lead told you to.',
    next: ['what-is-branch', 'behind'],
    pages: ['new'],
  },
  {
    id: 'what-is-commit',
    title: 'What does “save” (commit) mean?',
    keywords: ['what is a commit', 'after save', 'happens save', 'happens after', 'commit', 'commits', 'save', 'saving', 'saved', 'snapshot', 'push'],
    answer:
      'Saving creates a **commit**: a snapshot of your files with a short note about what changed, your name and the time.\n\nIn Git-easy, saving also **pushes** to GitHub straight away, so your work is safe online. You can save as many times as you like. Each save shows up in the branch’s **history**.',
    actions: ['branches'],
    next: ['history', 'commit-message', 'undo'],
  },
  {
    id: 'what-is-pr',
    title: 'What is a pull request / review?',
    keywords: ['pull request', 'pr', 'pull', 'merge request', 'what is review', 'review request', 'approval'],
    answer:
      'A **pull request** (we call it *Ask for review*) is how you say: “My feature is ready. Please check it and add it to `release`.”\n\nA teammate looks at your changes, can comment or ask for changes, and finally **approves**. After that, your work is merged into the starting branch for everyone.',
    actions: ['reviews'],
    next: ['ask-review', 'changes-requested', 'after-approval'],
  },
  {
    id: 'what-is-merge',
    title: 'What does “merge” mean?',
    keywords: ['merge', 'merged', 'merging', 'combine', 'join'],
    answer:
      '**Merging** adds your branch’s changes into the starting branch (like `release`), so they become part of the main code everyone uses.\n\nIt happens **after a review is approved**, usually by your reviewer or team lead on GitHub. Git-easy never skips the review.',
    next: ['after-approval', 'what-is-pr'],
  },
  {
    id: 'what-is-repo',
    title: 'What is a repository?',
    keywords: ['repository', 'repo', 'repos', 'project folder', 'codebase'],
    answer:
      'A **repository** is the shared folder where your team’s project lives on GitHub, together with its complete history of changes. You pick one first, and everything else happens inside it.',
    actions: ['home'],
    next: ['what-is-branch'],
  },
  {
    id: 'what-is-project',
    title: 'What is a “project” here?',
    keywords: ['project', 'projects', 'extension', 'which project', 'project folder', 'new project'],
    answer:
      'Many repositories hold **several extensions**, each in its own folder, e.g. `extensions/ticket-sync/`. That folder is the **project**.\n\nWhen you start a feature, pick the project you’re working on, or type a new name to create one. Your uploads then go into the right place automatically.',
    next: ['structure', 'upload-folder'],
    pages: ['new'],
  },
  {
    id: 'structure',
    title: 'What is the folder structure?',
    keywords: ['structure', 'folder structure', 'layout', 'widget', 'docs', 'deluge', 'callback', 'extflow', 'folders', 'define folders', 'custom folders'],
    answer:
      'The **folder structure** says which folders every project has. For SDP extensions that’s **Extension widget**, **Docs** and **Deluge callback**. Each one gets its own upload row, so files always land in the right place.\n\nIt isn’t only for SDP. Pick *Web app* or **Define my own** and name any folders you like. It’s saved in the repository (`.extflow.json`), so the whole team shares it.',
    next: ['change-structure', 'upload-folder'],
    pages: ['new', 'overview'],
  },
  {
    id: 'change-structure',
    title: 'Can I change the folders later?',
    keywords: ['change structure', 'edit structure', 'add folder', 'rename folder', 'change folders', 'modify structure'],
    answer:
      'Yes. The structure is just the file `.extflow.json` in the repository. You can edit it with the **file browser** (on the upload page choose *Put files somewhere else*), save it, and it’s reviewed like any other change.\n\nIf you only want a different layout on your own computer, choose **Only on this browser** when setting it up.',
    next: ['structure'],
  },
  {
    id: 'safe',
    title: 'Can I break something?',
    keywords: ['break', 'broke', 'damage', 'safe', 'scared', 'afraid', 'worried', 'risk', 'dangerous', 'panic', 'nervous', 'mess up', 'ruin'],
    answer:
      'Breathe, you’re safe. 😊\n- You always work in **your own branch**. Others don’t see it until it’s reviewed.\n- `release`, `main` and `master` are **protected**: Git-easy refuses to save to them directly.\n- Every save is kept in **history**, so nothing is ever truly lost.\n- A teammate **reviews** your work before it reaches everyone.\n\nIf something looks wrong, tell me what happened and we’ll fix it together.',
    next: ['undo', 'wrong-file', 'protected'],
    pages: ['new', 'feature-upload', 'feature-review'],
  },

  // ---- Choosing the path ------------------------------------------------------------------
  {
    id: 'new-or-existing',
    title: 'Should I start a new feature, upload new files or update existing ones?',
    keywords: ['update existing', 'existing extension', 'update my extension', 'update extension', 'modify existing', 'new or existing', 'same branch', 'existing branch', 'continue', 'continue work', 'new feature or', 'which option', 'already have a branch', 'add more', 'again'],
    answer:
      '- **Start a new feature** when you begin a *new* piece of work. You get a fresh branch.\n- **Upload new files** when you want to *add* files to a branch you already have.\n- **Update existing files** when the files are *already on the branch* and you have newer versions, e.g. fixing something a reviewer asked for. Pick the folder, then replace the whole folder or single files.\n\nIf you already asked for review, keep working on the **same branch**. The review updates automatically.',
    actions: ['new', 'upload', 'update'],
    next: ['changes-requested', 'find-my-work'],
    pages: ['overview', 'upload-picker'],
  },
  {
    id: 'start-feature',
    title: 'How do I start a new feature?',
    keywords: ['start feature', 'new feature', 'create branch', 'create feature', 'new branch', 'make branch', 'start new'],
    answer:
      'Click **Start a new feature** (top of the overview or in the left menu). You’ll answer a few quick questions:\n1. **Where should your work start?** Keep `release` unless told otherwise.\n2. **Which project?** Pick one or type a new name.\n3. **Name it.** A few words like “ticket sync retry button”.\n\nGit-easy then creates your branch (e.g. `feature-ticket-sync-retry-button`) and takes you to the upload page.',
    actions: ['new'],
    next: ['why-base', 'naming', 'upload-folder'],
    pages: ['overview', 'new'],
  },
  {
    id: 'naming',
    title: 'How should I name my feature?',
    keywords: ['name', 'naming', 'feature name', 'branch name', 'already exists', 'rename', 'invalid name'],
    answer:
      'Use a few plain words about the work, like **“asset tracker export”**. Git-easy turns it into a safe branch name (`feature-asset-tracker-export`) for you.\n\nIf it says the name **already exists**, someone (maybe you!) already has that branch. Either open it from **Upload new files** or **Update existing files**, or add a word to make it unique.\n\nBranches can’t be renamed here. If needed, start a new feature with the right name.',
    actions: ['upload'],
    next: ['new-or-existing'],
    pages: ['new'],
  },
  {
    id: 'find-my-work',
    title: 'Where is the work I did earlier?',
    keywords: ['previous upload', 'my upload', 'earlier upload', 'where is my work', 'my work', 'find my branch', 'lost', 'my feature', 'earlier work', 'yesterday', 'my branches', 'continue where'],
    answer:
      'Your work lives in your branch on GitHub, so it’s never only on this computer.\n- The **overview** board shows *your* features (In progress, In review, Done).\n- **Upload new files** and **Update existing files** list every branch you can continue.\n- **My features** in the left menu lists the ones you are still working on.',
    actions: ['overview', 'upload'],
    next: ['history'],
  },

  // ---- Uploading --------------------------------------------------------------------------------
  {
    id: 'upload-folder',
    title: 'How do I upload my folder?',
    keywords: ['upload', 'upload folder', 'add files', 'add folder', 'put files', 'drop', 'drag', 'choose folder', 'select folder', 'how to upload'],
    answer:
      'On the **Upload** step there’s one row per folder (e.g. Extension widget, Docs, Deluge callback):\n1. Click **Choose folder** on the row.\n2. Pick the folder from your computer. Its *contents* go into that row’s place.\n3. The row turns **green** with a tick when files are ready.\n\nYou can also **drag a folder onto the row**. You only need the folders you changed. Nothing is saved until you review it.',
    actions: ['upload'],
    next: ['zip', 'single-files', 'replace-folder', 'review-save'],
    pages: ['feature-upload', 'upload-picker'],
  },
  {
    id: 'zip',
    title: 'Can I upload a .zip?',
    keywords: ['zip', 'zipped', 'archive', 'compressed', 'unzip', 'extract'],
    answer:
      'Yes. Drop or choose a `.zip` and Git-easy **unpacks it for you**. If the zip contains a single folder, its contents go straight into the row’s place. Junk like `__MACOSX` and `.DS_Store` is skipped.',
    next: ['upload-folder'],
    pages: ['feature-upload'],
  },
  {
    id: 'single-files',
    title: 'Can I upload just one or two files?',
    keywords: ['single file', 'one file', 'few files', 'choose files', 'individual files', 'just one'],
    answer:
      'Sure. Click **Files** on the row instead of *Choose folder*, and pick the files. They’re placed directly inside that folder.\n\nTo put a file somewhere else entirely, use **Put files somewhere else** (the file browser).',
    next: ['upload-folder', 'file-browser'],
  },
  {
    id: 'file-browser',
    title: 'How do I put a file in a different place?',
    keywords: ['file browser', 'somewhere else', 'other folder', 'different place', 'different folder', 'root', 'any location', 'new folder', 'browse files'],
    answer:
      'Below the folder rows, click **Put files somewhere else**. That opens the **file browser**, where you can open any folder, create new folders, upload files there, or delete files.',
    next: ['delete-file'],
  },
  {
    id: 'replace-folder',
    title: 'What does “Replace the whole folder” do?',
    keywords: ['replace whole folder', 'replace folder', 'mirror', 'remove old files', 'sync folder', 'old files', 'stale files'],
    answer:
      'Normally an upload **adds and updates** files but keeps any files you didn’t include.\n\nTick **Replace the whole folder** *before* choosing your folder, and files that are **not** in your upload are removed too, so the folder ends up exactly like yours. You’ll still see every removal in the review before saving.',
    next: ['review-save', 'delete-file'],
    pages: ['feature-upload'],
  },
  {
    id: 'update-existing',
    title: 'My upload made a new folder instead of replacing my files',
    keywords: ['new folder', 'instead of replacing', 'not replacing', 'replace existing', 'update existing file', 'same file', 'same name', 'overwrite', 'wrong folder', 'went into', 'created folder', 'extensions folder', 'duplicate folder', 'subfolder', 'sub folder', 'folder inside folder'],
    answer:
      'To change files that are **already on a branch**, use **Update existing files** (left menu, or the switch above the upload area). Pick the branch, open the folder, and either drop your copy of the whole folder or click **Replace** next to a single file. Each file shows **Will be updated** when it replaces an old one, so you can see it before saving.\n\nIn **Upload new files**, a file only replaces the old one when it lands on **exactly the same path**. If a box says **new folder**, the **folder structure** probably doesn’t match the repository:\n1. Click the structure name next to the branch (or **Fix the folder structure**) and pick **Matches this repository**.\n2. Check the **Project** chip shows the right project.\n3. To remove a folder made by mistake, open **Put files somewhere else**, delete it and save.\n\nFolders inside what you upload, like `widgets/app`, are always kept.',
    actions: ['update'],
    next: ['change-structure', 'delete-file', 'replace-folder'],
    pages: ['feature-upload', 'feature-review', 'upload-picker'],
  },
  {
    id: 'delete-file',
    title: 'How do I delete a file?',
    keywords: ['delete', 'remove', 'delete file', 'remove file', 'get rid'],
    answer:
      'Two ways:\n- Open **Put files somewhere else** (the file browser), find the file and click **Delete**.\n- Or re-upload the folder with **Replace the whole folder** ticked. Files missing from your upload are removed.\n\nDeletions show up in red in the review, and only happen when you save.',
    next: ['undo'],
  },
  {
    id: 'blocked-files',
    title: 'Why were some files skipped or blocked?',
    keywords: ['blocked', 'skipped', 'not uploaded', 'env', '.env', 'secret', 'key', 'password file', 'ignored', 'unticked', 'flagged', 'node_modules', 'identical'],
    answer:
      'Git-easy protects the repository:\n- **Blocked:** secrets like `.env`, private keys and passwords. They must never be in Git.\n- **Flagged (unticked):** build output, logs and temp files. Tick them in the review if you really need them.\n- **Skipped:** files **identical** to what’s already on the branch (nothing to change), plus junk like `node_modules` or `.git`.',
    next: ['file-too-big', 'review-save'],
  },
  {
    id: 'file-too-big',
    title: 'My file is too big',
    keywords: ['too big', 'too large', 'size limit', 'large file', 'huge', 'mb', 'limit'],
    answer:
      'The limits are **25 MB per file** and **100 MB per save**. Tips:\n- Save in smaller parts, one folder at a time.\n- Leave out generated or downloaded files (build output, videos, installers).\n- Very large files usually belong in shared storage, not in Git. Ask your team lead.',
    next: ['blocked-files'],
  },

  // ---- Review & save ---------------------------------------------------------------------------
  {
    id: 'review-save',
    title: 'How do I review and save my changes?',
    keywords: ['review and save', 'review save', 'save changes', 'check changes', 'what changed', 'diff', 'compare', 'green red', 'before saving'],
    answer:
      'Click **Review & save** at the bottom. You’ll see every file:\n- **Green** = new, **yellow** = updated, **red** = removed.\n- Click a file to see the exact lines that changed (old vs new).\n- Untick anything you don’t want to save.\n\nThen write a one-line note about what you did and click **Save to GitHub**. Done!',
    next: ['commit-message', 'ask-review', 'save-failed'],
    pages: ['feature-upload', 'feature-review'],
  },
  {
    id: 'commit-message',
    title: 'What should I write when saving?',
    keywords: ['commit message', 'message', 'what to write', 'description', 'summary', 'note', 'change type'],
    answer:
      'One short line saying **what you changed and why**, e.g. *“Add retry button to ticket sync widget”*. Pick the kind of change (new feature, fix, docs…) and Git-easy formats it properly. Your reviewer will thank you!',
    next: ['ask-review'],
    pages: ['feature-review'],
  },
  {
    id: 'save-failed',
    title: 'Saving failed. What now?',
    keywords: ['nothing happens', 'click save', 'not saving', 'upload not working', 'upload failed', 'upload error', 'failed', 'error', 'save failed', 'could not save', 'didn’t work', 'didnt work', 'not working', 'problem', 'went wrong', 'issue', 'stuck', 'broken'],
    answer:
      'Don’t worry, **your uploads are kept**. Common causes:\n- **A teammate saved to the same branch meanwhile.** Click *Refresh*, check the review again and save.\n- **No write access** to this repository. Ask your team lead for “write” permission.\n- **Signed out / expired.** Sign in again. Your uploads are still in this tab.\n- **Too big or blocked files.** See the message next to the file.\n\nTell me the exact message you see and I’ll explain it.',
    next: ['teammate-saved', 'read-only', 'blocked-files'],
  },
  {
    id: 'teammate-saved',
    title: 'It says someone else saved meanwhile',
    keywords: ['someone else saved', 'teammate saved', 'out of date', 'stale', 'conflict', 'changed meanwhile', 'newer version', 'refresh'],
    answer:
      'Two people saved to the same branch close together. Git-easy stops you so **nobody’s work is overwritten**.\n1. Click **Refresh** (your uploads stay).\n2. Check the review. It now compares against your teammate’s latest version.\n3. Save again.',
    next: ['conflict'],
  },
  {
    id: 'conflict',
    title: 'What is a merge conflict?',
    keywords: ['merge conflict', 'conflicts', 'cannot merge', 'can’t merge', 'not mergeable', 'conflicting'],
    answer:
      'A **conflict** means the same lines were changed differently in your branch and in `release`, so Git can’t combine them automatically.\n\nIt’s normal and fixable. The usual fix is to upload the **latest correct version** of the affected files to your branch, or ask your reviewer or team lead to resolve it on GitHub. Your work isn’t lost.',
    next: ['behind', 'after-approval'],
  },
  {
    id: 'behind',
    title: 'My branch is “behind” release',
    keywords: ['behind', 'ahead', 'out of sync', 'outdated branch', 'update branch', 'sync with release', 'latest release'],
    answer:
      '**Behind** means `release` got new changes from others after you started. That’s usually fine: GitHub combines them when your review is merged.\n\nIf the review shows a conflict, ask your reviewer to **Update branch** on GitHub, or start a fresh feature from the latest `release` and re-upload.',
    next: ['conflict'],
    pages: ['feature-history'],
  },

  // ---- Review ---------------------------------------------------------------------------------
  {
    id: 'ask-review',
    title: 'How do I ask someone to review my work?',
    keywords: ['send to manager', 'send it to', 'manager', 'team lead check', 'check my work', 'ask for review', 'request review', 'send for review', 'reviewer pr', 'reviewer pull request', 'add reviewer pr', 'review my pr', 'review my work', 'reviewer', 'reviewers', 'add reviewer', 'choose reviewer', 'teammate', 'colleague', 'who reviews'],
    answer:
      'Open the **Ask for review** step on your feature:\n1. Give it a title (filled in for you) and a short description.\n2. **Pick reviewers** from the people who have access to the repository.\n3. Click **Ask for review**.\n\nThey get a GitHub notification. You can add more reviewers later from the same place.',
    actions: ['reviews'],
    next: ['review-status', 'changes-requested', 'draft'],
    pages: ['feature-pr', 'feature-review'],
  },
  {
    id: 'reviewer-missing',
    title: 'I can’t find a person in the reviewer list',
    keywords: ['reviewer not listed', 'cant find reviewer', 'person missing', 'colleague missing', 'not in list', 'add collaborator'],
    answer:
      'The list shows people who have **access to this repository**. If someone’s missing, ask a repository admin to add them on GitHub (Settings → Collaborators, or a team). Then they’ll appear here.',
    next: ['ask-review'],
  },
  {
    id: 'draft',
    title: 'What is a draft review?',
    keywords: ['draft', 'not ready', 'work in progress', 'wip', 'early feedback'],
    answer:
      'A **draft** says “not finished yet, but have a look”. Reviewers can see and comment, but it can’t be merged until you mark it **Ready for review** on GitHub.',
    next: ['ask-review'],
  },
  {
    id: 'review-status',
    title: 'How do I know if my work was approved?',
    keywords: ['approved', 'status', 'review status', 'did they approve', 'waiting', 'pending', 'in review', 'feedback', 'check status'],
    answer:
      'Open **Reviews** in the left menu or the **Ask for review** step on your feature. You’ll see each reviewer’s status:\n- ✅ **Approved**: good to merge\n- 🔁 **Changes requested**: they want something fixed\n- 💬 **Commented**: questions or notes\n- ⏳ **Waiting**: not reviewed yet\n\nGitHub also emails you when something happens.',
    actions: ['reviews'],
    next: ['changes-requested', 'after-approval'],
    pages: ['reviews', 'feature-pr'],
  },
  {
    id: 'review-number',
    title: 'What is the “Review #” number on a feature?',
    keywords: ['review #', 'review number', 'hash number', '# number', 'number on the card', 'pr number', 'pull request number', 'what is #', 'hashtag'],
    answer:
      'It’s the number GitHub gives the **review** (a *pull request*) when you click **Ask for review**. Every review in a repository gets the next number: #1, #2, #3…\n\nUse it to point teammates to the right one, e.g. “please look at #19”. Features that haven’t been sent for review yet don’t have a number.',
    actions: ['reviews'],
    next: ['ask-review', 'review-status'],
    pages: ['overview', 'reviews', 'feature-review'],
  },
  {
    id: 'changes-requested',
    title: 'The reviewer asked for changes. What do I do?',
    keywords: ['changes requested', 'requested changes', 'fix review', 'reviewer asked', 'feedback fix', 'rejected', 'update review', 'address comments'],
    answer:
      'Totally normal, that’s what reviews are for!\n1. Read their comments (link on the **Ask for review** step).\n2. Go to **Update existing files** and pick the **same branch**.\n3. Open the folder, replace the files you fixed, then review & save.\n\nThe review **updates automatically**. No need to ask again, though a short reply on GitHub is nice.',
    actions: ['upload'],
    next: ['review-status'],
    pages: ['feature-pr', 'reviews'],
  },
  {
    id: 'after-approval',
    title: 'It’s approved. What happens next?',
    keywords: ['after approval', 'approved what next', 'next step', 'done', 'finished', 'complete', 'go live', 'release it'],
    answer:
      'Your reviewer or team lead **merges** it on GitHub. Then your changes are part of `release`. 🎉\n\nOnce merged, the feature shows as **Done** on your board. For the next piece of work, start a new feature.',
    actions: ['new'],
    next: ['what-is-merge', 'delete-branch'],
  },
  {
    id: 'delete-branch',
    title: 'Should I delete my branch?',
    keywords: ['delete branch', 'remove branch', 'clean up', 'cleanup', 'old branch', 'close branch'],
    answer:
      'After it’s merged, you *can* delete the branch on GitHub (the pull request page shows a **Delete branch** button). Its history stays in `release`.\n\nGit-easy never deletes branches by itself, so nothing disappears by accident.',
    next: ['after-approval'],
  },

  // ---- History ----------------------------------------------------------------------------------
  {
    id: 'history',
    title: 'How do I see the history of a branch?',
    keywords: ['history', 'commit history', 'log', 'past changes', 'previous changes', 'timeline', 'versions', 'last commit', 'recent changes'],
    answer:
      'Open **Branches & history** in the left menu. Every branch shows its **last change, who made it and when**. Click a branch to see its full timeline of saves, newest first.\n\nInside a feature, the **History** tab shows just the saves made in that feature.',
    actions: ['branches'],
    next: ['who-changed', 'undo'],
    pages: ['overview', 'branches', 'branch', 'feature-history'],
  },
  {
    id: 'who-changed',
    title: 'Who changed this, and when?',
    keywords: ['who changed file', 'changed the file', 'who changed it', 'who updated', 'who changed', 'who made', 'who did', 'who edited', 'who saved', 'author', 'when changed', 'last change', 'blame'],
    answer:
      'Open **Branches & history**. Each branch shows the **last person who saved** and how long ago. Click it to see every save with name, time and note. Click a save to open it on GitHub with the exact lines.\n\nYou can also ask me “**last change**” while you’re in a repository.',
    actions: ['branches'],
    next: ['history'],
  },
  {
    id: 'undo',
    title: 'I made a mistake. How do I undo it?',
    keywords: ['undo', 'mistake', 'revert', 'rollback', 'roll back', 'go back', 'previous version', 'restore', 'oops', 'wrong', 'accidentally', 'accident'],
    answer:
      'It depends when you noticed:\n- **Before saving:** untick the file in the review, or remove it from the staged list. Nothing has happened yet.\n- **After saving:** upload the correct version again and save. The new save fixes it, and the old one stays in history.\n- **Deleted something by mistake:** open the file in **Branches & history** on GitHub, copy the old version, and upload it again.\n\nNothing reaches `release` without review, so a mistake in your branch is always fixable.',
    next: ['wrong-file', 'history'],
  },
  {
    id: 'wrong-file',
    title: 'I uploaded the wrong file or folder',
    keywords: ['wrong file', 'wrong folder', 'wrong place', 'uploaded wrong', 'incorrect file', 'bad upload'],
    answer:
      '- **Not saved yet?** Untick it in **Review & save**, or click the row’s *Replace folder* and choose the right one.\n- **Already saved?** Upload the right file to the same place and save again. To remove a wrong file, use the file browser’s **Delete**.\n\nYou’re fine. Reviews exist exactly for catching these.',
    next: ['delete-file', 'undo'],
  },

  // ---- Access & teams -----------------------------------------------------------------------
  {
    id: 'read-only',
    title: 'It says “read-only”',
    keywords: ['read only', 'read-only', 'no permission', 'permission', 'access denied', 'forbidden', 'not allowed', '403', 'write access'],
    answer:
      'You can **see** this repository but not **save** to it. Ask your team lead or a repository admin to give you **write** access on GitHub. Then refresh.',
    next: ['no-repos'],
  },
  {
    id: 'protected',
    title: 'Why can’t I save directly to release or main?',
    keywords: ['protected', 'release directly', 'main directly', 'master', 'save to release', 'skip review', 'bypass'],
    answer:
      '`release`, `main` and `master` are **protected** so that every change gets a second pair of eyes. Work in a feature branch and **ask for review**. That’s the only way in, for everyone.',
    actions: ['new'],
    next: ['what-is-pr'],
  },
  {
    id: 'same-branch-two-people',
    title: 'Can two people work on the same branch?',
    keywords: ['colleague work', 'also work', 'work on this', 'work on same', 'two people', 'same branch together', 'collaborate', 'share branch', 'work together', 'pair', 'team member branch'],
    answer:
      'Yes. Both open it via **Upload new files** or **Update existing files**. If you save at nearly the same time, Git-easy asks the second person to refresh first, so **nobody overwrites the other**.',
    actions: ['upload'],
    next: ['teammate-saved'],
  },
  {
    id: 'who-sees',
    title: 'Who can see my changes?',
    keywords: ['who can see', 'visible', 'private', 'public', 'privacy', 'see my changes'],
    answer:
      'Anyone with access to the repository can see your branch on GitHub. But your changes only become **part of the main code** after review and merge. Private repositories are visible only to people your team has added.',
    next: ['safe'],
  },
  {
    id: 'how-long',
    title: 'How long can I keep working on a feature?',
    keywords: ['how long', 'days', 'weeks', 'expire', 'time limit', 'keep branch', 'come back later'],
    answer:
      'As long as you need. Your branch stays on GitHub until someone deletes it. Come back any day via **Update existing files** or **Continue where you left off**.',
    actions: ['upload'],
    next: ['find-my-work'],
  },
  {
    id: 'activity-page',
    title: 'Where can I see what I did recently?',
    keywords: ['activity', 'recent', 'what did i do', 'my actions', 'timeline of me', 'my history'],
    answer: '**My activity** (top menu) shows your recent saves, new branches and reviews, read live from GitHub.',
    actions: ['activity'],
  },
  {
    id: 'sign-out',
    title: 'How do I sign out?',
    keywords: ['sign out', 'signout', 'log out', 'logout', 'switch account', 'other account'],
    answer:
      'Click your picture (top right), then **Sign out**. Git-easy also cancels its access to your GitHub account, so nothing stays signed in.',
  },
  {
    id: 'dark-mode',
    title: 'Can I use dark mode?',
    keywords: ['dark mode', 'dark', 'light mode', 'theme', 'colors', 'colours'],
    answer: 'Yes! Click your picture (top right) and choose **Light**, **Dark** or **System**.',
  },
  {
    id: 'mobile',
    title: 'Does it work on my phone?',
    keywords: ['phone', 'mobile', 'tablet', 'ipad', 'android', 'iphone'],
    answer:
      'You can check status and reviews on a phone. For uploading folders, a **computer** works best, because phones can’t pick whole folders.',
  },
  {
    id: 'data-stored',
    title: 'Does Git-easy store my files or data?',
    keywords: ['store', 'database', 'data', 'stored', 'keep my files', 'security', 'secure', 'privacy policy', 'token'],
    answer:
      'No. Git-easy has **no database**. Your files go straight to GitHub, and everything you see is read live from GitHub. Your sign-in is kept in an encrypted cookie, and it’s cancelled when you sign out.',
    next: ['who-sees'],
  },

  // ---- Small talk -------------------------------------------------------------------------------
  {
    id: 'hello',
    title: 'Hi Riyu!',
    keywords: ['hi', 'hello', 'hey', 'hii', 'hiya', 'good morning', 'good afternoon', 'good evening', 'yo', 'namaste', 'vanakkam', 'hi riyu', 'hey riyu'],
    answer: 'Hi there! 👋 I’m **Riyu**, your Git-easy guide. Ask me anything, however simple. No question is silly here.',
    next: ['first-time', 'upload-folder', 'safe'],
  },
  {
    id: 'who-are-you',
    title: 'Who are you?',
    keywords: ['who are you', 'what are you', 'your name', 'are you human', 'are you a bot', 'riyu', 'sha'],
    answer:
      'I’m **Riyu**, the Git-easy guide. I know how every screen works and what all the Git words mean. Ask in your own words. I can also take you to the right page.',
    next: ['what-is-this', 'first-time'],
  },
  {
    id: 'thanks',
    title: 'Thanks!',
    keywords: ['thanks', 'thank you', 'thx', 'ty', 'great', 'awesome', 'cool', 'perfect', 'nice', 'ok thanks', 'got it'],
    answer: 'You’re welcome! 😊 I’m here whenever you need me.',
    next: ['ask-review', 'history'],
  },
  {
    id: 'human-help',
    title: 'I want to talk to a person',
    keywords: ['human', 'person', 'real person', 'support', 'contact', 'team lead', 'admin', 'someone', 'escalate'],
    answer:
      'For access, permissions or approvals, your **team lead** or a **repository admin** is the right person. Tell them the repository name and the exact message you see. A screenshot helps too.',
    next: ['read-only', 'org-access'],
  },
]

export const SHA_TOPIC_BY_ID = new Map(SHA_TOPICS.map((t) => [t.id, t]))

// ---- Matching ------------------------------------------------------------------------------------

const STOP = new Set(
  'a an the i im i’m me my we our you your is are am was were be been do does did can could should would will to of in on at for from with and or it its this that there here how what why when where which please pls plz just so if about into as by'.split(
    ' ',
  ),
)

/** Words people use for the same idea → one canonical word. */
const SYNONYMS: Record<string, string> = {
  repo: 'repository',
  repos: 'repository',
  pr: 'pullrequest',
  prs: 'pullrequest',
  mr: 'pullrequest',
  login: 'signin',
  logon: 'signin',
  signin: 'signin',
  logout: 'signout',
  signout: 'signout',
  commit: 'save',
  committed: 'save',
  push: 'save',
  pushed: 'save',
  saving: 'save',
  saved: 'save',
  remove: 'delete',
  removed: 'delete',
  erase: 'delete',
  revert: 'undo',
  rollback: 'undo',
  mistake: 'undo',
  oops: 'undo',
  approve: 'approval',
  approved: 'approval',
  reviewer: 'review',
  reviewers: 'review',
  reviewed: 'review',
  folders: 'folder',
  directory: 'folder',
  files: 'file',
  branches: 'branch',
  uploading: 'upload',
  uploaded: 'upload',
  colour: 'color',
  organisation: 'organization',
  org: 'organization',
  zipped: 'zip',
}

function stem(w: string): string {
  if (SYNONYMS[w]) return SYNONYMS[w]
  if (w.length > 5 && w.endsWith('ing')) return w.slice(0, -3)
  if (w.length > 4 && w.endsWith('ed')) return w.slice(0, -2)
  if (w.length > 3 && w.endsWith('s') && !w.endsWith('ss')) return w.slice(0, -1)
  return w
}

export function shaTokens(text: string): string[] {
  const t = text
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/pull\s*requests?/g, 'pullrequest')
    .replace(/sign(ed|ing)?\s*in/g, 'signin')
    .replace(/log(ged|ging)?\s*in/g, 'signin')
    .replace(/sign(ed|ing)?\s*out/g, 'signout')
    .replace(/log(ged|ging)?\s*out/g, 'signout')
    .replace(/[^a-z0-9.\s-]/g, ' ')
  return t
    .split(/[\s-]+/)
    .map((w) => w.replace(/^\.+|\.+$/g, ''))
    .filter((w) => w && !STOP.has(w))
    .map(stem)
}

const INDEX = SHA_TOPICS.map((t) => {
  const seen = new Set<string>()
  const phrases = t.keywords
    .map(shaTokens)
    .filter((p) => p.length > 0)
    .filter((p) => {
      const k = p.join(' ')
      if (seen.has(k)) return false
      seen.add(k)
      return true
    })
  return { topic: t, phrases, title: new Set(shaTokens(t.title)) }
})

/** Rarer words say more about what someone wants (inverse document frequency). */
const IDF = (() => {
  const df = new Map<string, number>()
  for (const { phrases } of INDEX) for (const w of new Set(phrases.flat())) df.set(w, (df.get(w) ?? 0) + 1)
  const n = INDEX.length
  return (w: string) => Math.log(1 + n / (df.get(w) ?? n))
})()

export interface ShaMatch {
  topic: ShaTopic
  score: number
}

/**
 * Rank topics for a question. A topic scores the (rarity-weighted) question
 * words its keyword phrases cover, plus a bonus for multi-word phrases and a
 * little for words shared with its title.
 */
export function matchSha(question: string, limit = 3): ShaMatch[] {
  const q = new Set(shaTokens(question))
  if (q.size === 0) return []
  const scored: ShaMatch[] = []
  for (const { topic, phrases, title } of INDEX) {
    const covered = new Set<string>()
    let multi = 0
    for (const p of phrases) {
      if (!p.every((w) => q.has(w))) continue
      p.forEach((w) => covered.add(w))
      if (p.length > 1) multi++
    }
    if (covered.size === 0) continue
    let score = Math.min(multi, 3) * 0.6
    for (const w of covered) score += IDF(w)
    for (const w of q) if (!covered.has(w) && title.has(w)) score += 0.3 * IDF(w)
    // the question is essentially this topic's title ("what is a branch?")
    // every word of the question is explained by this topic
    if ([...q].every((w) => covered.has(w))) score += 0.5
    if (title.size > 0 && q.size <= title.size + 1 && [...title].every((w) => q.has(w))) score += 1.5
    scored.push({ topic, score })
  }
  return scored.sort((a, b) => b.score - a.score).slice(0, limit)
}

/** Minimum score for a confident answer. */
export const SHA_CONFIDENT = 2.2

/** Suggested questions for a page. */
export function shaSuggestions(page: ShaPage, limit = 4): ShaTopic[] {
  const own = SHA_TOPICS.filter((t) => t.pages?.includes(page))
  const fill = ['first-time', 'safe', 'upload-folder', 'history'].map((id) => SHA_TOPIC_BY_ID.get(id)!).filter((t) => !own.includes(t))
  return [...own, ...fill].slice(0, limit)
}

/** Every question, grouped for the "Browse all questions" list. */
export const SHA_CATEGORIES: { title: string; ids: string[] }[] = [
  { title: 'Getting started', ids: ['what-is-this', 'first-time', 'sign-in', 'signin-disabled', 'org-access', 'no-repos', 'switch-repo', 'demo'] },
  { title: 'Git words, explained simply', ids: ['what-is-repo', 'what-is-branch', 'why-base', 'what-is-commit', 'what-is-pr', 'what-is-merge', 'what-is-project'] },
  { title: 'Starting work', ids: ['safe', 'new-or-existing', 'start-feature', 'naming', 'structure', 'change-structure', 'find-my-work'] },
  { title: 'Uploading files', ids: ['upload-folder', 'zip', 'single-files', 'file-browser', 'replace-folder', 'update-existing', 'delete-file', 'blocked-files', 'file-too-big'] },
  { title: 'Saving', ids: ['review-save', 'commit-message', 'save-failed', 'teammate-saved', 'conflict', 'behind'] },
  { title: 'Reviews', ids: ['ask-review', 'review-number', 'reviewer-missing', 'draft', 'review-status', 'changes-requested', 'after-approval', 'delete-branch'] },
  { title: 'History and fixing mistakes', ids: ['history', 'who-changed', 'undo', 'wrong-file'] },
  { title: 'Permissions and teamwork', ids: ['read-only', 'protected', 'same-branch-two-people', 'who-sees', 'how-long', 'activity-page'] },
  { title: 'Account and app', ids: ['sign-out', 'dark-mode', 'mobile', 'data-stored', 'human-help'] },
]
