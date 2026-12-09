/**
 * Shared workflow rules used by both the frontend (instant feedback)
 * and the backend (authoritative validation).
 */

// ---------------------------------------------------------------------------
// Branch naming
// ---------------------------------------------------------------------------

/** Turn a free-text extension/feature name into a branch-safe slug. */
export function slugifyFeatureName(input: string): string {
  return input
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/[-_.]{2,}/g, '-')
    .replace(/^[-_.]+|[-_.]+$/g, '')
    .slice(0, 60)
}

export function buildFeatureBranchName(prefix: string, featureName: string): string {
  const slug = slugifyFeatureName(featureName)
  return slug ? `${prefix}${slug}` : ''
}

/**
 * Validates a branch name against git's check-ref-format rules
 * (simplified to the subset relevant for branch creation).
 * Returns an error message, or null when valid.
 */
export function validateBranchName(name: string): string | null {
  if (!name) return 'Branch name is required.'
  if (name.length > 200) return 'Branch name is too long (max 200 characters).'
  if (name.startsWith('-')) return 'Branch name cannot start with "-".'
  if (name.startsWith('/') || name.endsWith('/')) return 'Branch name cannot start or end with "/".'
  if (name.endsWith('.')) return 'Branch name cannot end with ".".'
  if (name.endsWith('.lock')) return 'Branch name cannot end with ".lock".'
  if (name.includes('..')) return 'Branch name cannot contain "..".'
  if (name.includes('//')) return 'Branch name cannot contain "//".'
  if (name.includes('@{')) return 'Branch name cannot contain "@{".'
  if (name === '@') return 'Branch name cannot be "@".'
  // eslint-disable-next-line no-control-regex
  if (/[\x00-\x20\x7f~^:?*[\\]/.test(name)) {
    return 'Branch name cannot contain spaces or any of: ~ ^ : ? * [ \\'
  }
  if (name.split('/').some((part) => part.startsWith('.'))) {
    return 'Branch name segments cannot start with ".".'
  }
  return null
}

export function isProtectedBranch(name: string, protectedBranches: string[]): boolean {
  return protectedBranches.some((p) => p.toLowerCase() === name.toLowerCase())
}

/** Spellings teams use for feature branches, besides the configured prefix. */
const FEATURE_PREFIXES = ['feature-', 'feature/', 'features/', 'feat/', 'feat-']

/**
 * The part of a feature branch's name after its prefix ("feature/clickup-update" -> "clickup-update"),
 * or null when the branch isn't a feature branch.
 */
export function featureSlug(name: string, prefix = 'feature-'): string | null {
  const lower = name.toLowerCase()
  const match = [prefix, ...FEATURE_PREFIXES]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .find((p) => lower.startsWith(p.toLowerCase()) && name.length > p.length)
  return match ? name.slice(match.length) : null
}

export const isFeatureBranch = (name: string, prefix = 'feature-') => featureSlug(name, prefix) !== null

// ---------------------------------------------------------------------------
// Repository paths
// ---------------------------------------------------------------------------

export const MAX_PATH_LENGTH = 400

/** Normalise a repository-relative path (forward slashes, no leading/trailing slash). */
export function normalizeRepoPath(p: string): string {
  return p.replace(/\\/g, '/').replace(/\/{2,}/g, '/').replace(/^\/+|\/+$/g, '')
}

export function joinRepoPath(...parts: string[]): string {
  return normalizeRepoPath(parts.filter(Boolean).join('/'))
}

/**
 * Validates a repository-relative file path. Prevents path traversal,
 * absolute paths and writes into the .git directory.
 * Returns an error message, or null when valid.
 */
export function validateRepoPath(path: string): string | null {
  if (typeof path !== 'string' || path.length === 0) return 'Path is required.'
  if (path.length > MAX_PATH_LENGTH) return `Path is too long (max ${MAX_PATH_LENGTH} characters).`
  if (path.includes('\0')) return 'Path contains a null byte.'
  if (path.includes('\\')) return 'Path must use forward slashes.'
  if (path.startsWith('/')) return 'Path must be relative to the repository root.'
  if (/^[a-zA-Z]:/.test(path)) return 'Path must not be a drive path.'
  // eslint-disable-next-line no-control-regex
  if (/[\x00-\x1f\x7f]/.test(path)) return 'Path contains control characters.'
  const segments = path.split('/')
  for (const seg of segments) {
    if (seg === '') return 'Path contains an empty segment.'
    if (seg === '.' || seg === '..') return 'Path traversal ("." or "..") is not allowed.'
    if (seg.toLowerCase() === '.git') return 'Writing into the .git directory is not allowed.'
    if (seg.length > 255) return 'A path segment is too long.'
  }
  return null
}

// ---------------------------------------------------------------------------
// File safety
// ---------------------------------------------------------------------------

export type SafetyLevel = 'block' | 'warn'

export interface SafetyIssue {
  level: SafetyLevel
  reason: string
}

interface SafetyRule {
  level: SafetyLevel
  reason: string
  test: (path: string, name: string, segments: string[]) => boolean
}

const dirIs = (dirs: string[]) => (_p: string, _n: string, segs: string[]) =>
  segs.slice(0, -1).some((s) => dirs.includes(s.toLowerCase()))

const SAFETY_RULES: SafetyRule[] = [
  {
    level: 'block',
    reason: 'Environment file — may contain secrets',
    test: (_p, n) => /^\.env(\..+)?$/i.test(n) && !/\.(example|sample|template)$/i.test(n),
  },
  {
    level: 'block',
    reason: 'Private key or certificate',
    test: (_p, n) =>
      /\.(pem|key|p12|pfx|jks|keystore|crt|cer|der|p8|ppk|asc|gpg)$/i.test(n) ||
      /^id_(rsa|dsa|ecdsa|ed25519)(\.pub)?$/i.test(n),
  },
  {
    level: 'block',
    reason: 'Credential file',
    test: (_p, n) =>
      /^(\.npmrc|\.pypirc|\.netrc|\.git-credentials|credentials(\.json)?|secrets?\.(json|ya?ml|txt)|service-account.*\.json)$/i.test(
        n,
      ),
  },
  {
    level: 'block',
    reason: 'Dependency directory (node_modules, vendor packages)',
    test: dirIs(['node_modules', 'bower_components', '.venv', 'venv', '__pycache__']),
  },
  {
    level: 'warn',
    reason: 'Build output — usually generated, not committed',
    test: dirIs(['dist', 'build', 'out', '.next', 'target', 'coverage', '.cache', '.turbo']),
  },
  {
    level: 'warn',
    reason: 'Log file',
    test: (_p, n) => /\.log$/i.test(n) || /^npm-debug\.log/i.test(n),
  },
  {
    level: 'warn',
    reason: 'Temporary or OS file',
    test: (_p, n) =>
      /^(\.DS_Store|Thumbs\.db|desktop\.ini)$/i.test(n) || /(\.tmp|\.temp|\.swp|\.swo|~)$/i.test(n),
  },
  {
    level: 'warn',
    reason: 'Editor / IDE settings',
    test: dirIs(['.idea', '.vscode']),
  },
  {
    level: 'warn',
    reason: 'Archive file — check it is intended',
    test: (_p, n) => /\.(zip|tar|gz|tgz|rar|7z)$/i.test(n),
  },
]

/** Returns the most severe safety issue for a path, or null if none. */
export function checkFileSafety(path: string): SafetyIssue | null {
  const normalized = normalizeRepoPath(path)
  const segments = normalized.split('/')
  const name = segments[segments.length - 1] ?? ''
  let found: SafetyIssue | null = null
  for (const rule of SAFETY_RULES) {
    if (rule.test(normalized, name, segments)) {
      if (rule.level === 'block') return { level: 'block', reason: rule.reason }
      found ??= { level: rule.level, reason: rule.reason }
    }
  }
  return found
}

/** Directories never worth traversing when a folder is dropped. */
export const SKIP_DIRECTORIES = new Set(['node_modules', '.git', 'bower_components', '.venv', '__pycache__'])

// ---------------------------------------------------------------------------
// Commit messages
// ---------------------------------------------------------------------------

export const COMMIT_TYPES = [
  { value: 'feat', label: 'feat', description: 'A new feature' },
  { value: 'fix', label: 'fix', description: 'A bug fix' },
  { value: 'refactor', label: 'refactor', description: 'Code change that is not a fix or feature' },
  { value: 'style', label: 'style', description: 'Formatting / UI styling' },
  { value: 'docs', label: 'docs', description: 'Documentation only' },
  { value: 'chore', label: 'chore', description: 'Maintenance, config, tooling' },
  { value: 'test', label: 'test', description: 'Adding or fixing tests' },
] as const

export const MAX_COMMIT_MESSAGE_LENGTH = 5000

export function validateCommitMessage(message: string): string | null {
  const trimmed = message.trim()
  if (!trimmed) return 'A commit message is required.'
  if (trimmed.length > MAX_COMMIT_MESSAGE_LENGTH) return 'Commit message is too long.'
  const subject = trimmed.split('\n')[0]
  if (subject.length < 3) return 'Commit subject is too short.'
  return null
}

export function commitSubjectHint(message: string): string | null {
  const subject = message.trim().split('\n')[0] ?? ''
  if (subject.length > 72) return `Subject line is ${subject.length} characters — keep it under 72 for readability.`
  return null
}

// ---------------------------------------------------------------------------
// Limits
// ---------------------------------------------------------------------------

export const MAX_FILE_BYTES = 25 * 1024 * 1024 // 25 MB per file (GitHub warns >50MB, blocks >100MB)
export const MAX_COMMIT_BYTES = 100 * 1024 * 1024 // 100 MB per commit
export const MAX_FILES_PER_COMMIT = 1000
