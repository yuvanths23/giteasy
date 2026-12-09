# Git-easy user guide: how to upload an extension

This guide walks you through uploading an extension with Git-easy, from signing in to getting your work reviewed. You don't need to know Git, type any commands or install anything. All you need is a GitHub account that has access to your team's repository.

The same guide, with bigger pictures, is inside the app: open **User guide** in the left menu.

**Steps**

1. [Sign in with GitHub](#1-sign-in-with-github)
2. [Choose your repository](#2-choose-your-repository)
3. [Start a new feature](#3-start-a-new-feature)
4. [Keep the starting branch](#4-keep-the-starting-branch)
5. [First time only: choose the folders](#5-first-time-only-choose-the-folders)
6. [Choose the extension (project)](#6-choose-the-extension-project)
7. [Name your feature](#7-name-your-feature)
8. [Upload each folder into its box](#8-upload-each-folder-into-its-box)
9. [Review and save to GitHub](#9-review-and-save-to-github)
10. [Ask a teammate to review](#10-ask-a-teammate-to-review)
11. [Coming back later, or fixing review comments](#11-coming-back-later-or-fixing-review-comments)

---

## 1. Sign in with GitHub

Open the site and click **Continue with GitHub**. The first time, GitHub asks you to allow access: click **Authorize**. You are then brought back to Git-easy.

> There is no separate password. You use your normal GitHub account.

![The sign-in page](../frontend/public/guide/01-sign-in.webp)

## 2. Choose your repository

**Repositories** is the first section of the left menu. It lists every repository your GitHub account can use, and the one you are in is highlighted.

1. Click the repository your team keeps its extensions in.
2. If the list is long, type part of a name in the box above it, or click **Show all**.
3. Click the star next to a repository to pin it to the top.

Click the **Repositories** title to fold the list away; the repository you are in stays visible. Next time, Git-easy opens your last repository straight away.

![The Repositories section in the left menu](../frontend/public/guide/02-repositories.webp)

## 3. Start a new feature

On the repository's **Overview**, click **Start a new feature**. A *feature* is your own private copy of the code (a branch), so nothing you do affects anyone else until it has been reviewed.

- New extension or new work: **Start a new feature**.
- Continuing earlier work, or fixing review comments: **Upload new files** or **Update existing files** (see [step 11](#11-coming-back-later-or-fixing-review-comments)).

![The repository overview](../frontend/public/guide/03-overview.webp)

## 4. Keep the starting branch

Your feature starts as an exact copy of the *starting branch*. Keep the recommended one (usually `release`) unless your lead has told you otherwise. It's the first row of the **New feature** form.

![Choosing the starting branch](../frontend/public/guide/04-starting-branch.webp)

## 5. First time only: choose the folders

If nobody has set up the repository yet, you are asked which folders every extension has. For SDP extensions:

1. Pick **SDP extension** (Extension widget, Docs and Deluge callback).
2. Keep **Save it in the repository**, so the whole team shares the same setup.
3. Click **Use this structure**.

Each folder gets its own upload box later.

> Once the repository is set up, this row just shows the folders, so you will usually skip straight past it.

![Choosing the folder structure](../frontend/public/guide/14-folder-structure.webp)

## 6. Choose the extension (project)

Under **Project**, keep **Existing project** and pick the extension you are working on. For a brand-new extension, choose **New project** and type its name.

![Choosing or creating a project](../frontend/public/guide/05-project.webp)

## 7. Name your feature

Write a short name for the work, such as *SLA timer widget*. Git-easy turns it into the branch name for you (`feature-sla-timer-widget`). Click **Create feature**.

![Naming the feature](../frontend/public/guide/06-name.webp)

## 8. Upload each folder into its box

Your feature opens with one box per folder. For each box, click **Choose folder** and pick that folder on your computer, or drag the folder onto the box.

- Your widget folder goes in **Extension widget**, your docs folder in **Docs**, and so on. You only need the folders you changed.
- `.zip` files are unpacked for you.
- Secrets, keys and `.env` files are blocked, and `node_modules` is skipped.
- Turn on **Replace the whole folder** if you also want to remove files that are no longer in your upload.

![The upload boxes](../frontend/public/guide/07-upload-boxes.webp)

![Files added to the boxes](../frontend/public/guide/08-uploaded.webp)

## 9. Review and save to GitHub

Click **Review & save**. You see every new, updated and removed file:

1. Click a file to compare the old and new versions line by line.
2. Untick anything you don't want to save.
3. Write one line about what you changed.
4. Click **Save to GitHub**.

> You can save as often as you like. Every save is kept in the history, so nothing is lost.

![Checking the changes before saving](../frontend/public/guide/09-review.webp)

![Saved to GitHub](../frontend/public/guide/10-saved.webp)

## 10. Ask a teammate to review

Click **Ask for review**, pick one or more reviewers, and click **Send**. Once they approve, your work is merged into `release`. You can follow its status on the **Overview** board and under **Reviews**.

![Choosing reviewers](../frontend/public/guide/11-ask-review.webp)

![The feature waiting for review](../frontend/public/guide/12-in-review.webp)

## 11. Coming back later, or fixing review comments

Click **Update existing files** in the left menu (or click your feature under **My features**), then choose your feature. Open the folder that holds the files, then drop your corrected folder or click **Replace** next to a single file. Each file shows **Will be updated**, so you can check before saving. The new save is added to the same review automatically, so you don't need to send it again.

To add brand-new files to the branch instead, use **Upload new files**. The switch above the upload area moves between the two.

![Choosing an existing branch](../frontend/public/guide/13-upload-to-branch.webp)

---

## Need more help?

- **Riyu**, the round button at the bottom right of every page, answers questions in plain words, for example "I uploaded the wrong file" or "how do I send it to my manager?".
- **Help & questions** in the left menu explains how it all works and what the Git words mean.
