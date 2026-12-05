/** Plain-language explanations for Git words, shown on hover throughout the app. */
export const GLOSSARY = {
  repository: 'The shared online folder (on GitHub) that holds all of your team’s code and its full history.',
  branch:
    'Your own safe copy of the code to work in. Changes on a branch don’t affect anyone else until they are reviewed and merged.',
  base:
    'The branch your feature starts from, usually “release”. Your feature begins as an exact copy of it, and your finished work goes back into it after review.',
  feature: 'A feature branch named feature-<name>. It holds your work on one extension or change, for as many days as it takes.',
  project: 'The extension you are working on. Each project has its own folder in the repository, with the same set of sub-folders.',
  structure:
    'The list of folders every project has, for example widget, docs and Deluge callback. It is saved in the repository as .extflow.json so the whole team shares it.',
  save: 'Saving creates a “commit” (a snapshot of your changes with a message) and “pushes” it to GitHub, on your feature branch only.',
  review:
    'A pull request asks teammates to review your branch. Once they approve, it is merged into the base branch. This app never merges by itself.',
} as const

export type GlossaryKey = keyof typeof GLOSSARY
