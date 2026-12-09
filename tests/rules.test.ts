import { describe, expect, it } from 'vitest'
import {
  buildFeatureBranchName,
  checkFileSafety,
  featureSlug,
  isFeatureBranch,
  isProtectedBranch,
  joinRepoPath,
  slugifyFeatureName,
  validateBranchName,
  validateCommitMessage,
  validateRepoPath,
} from '@shared/rules'

describe('branch naming', () => {
  it('slugifies free-text feature names', () => {
    expect(slugifyFeatureName('Ticket Sync')).toBe('ticket-sync')
    expect(slugifyFeatureName('  Asset  Tracker v2!! ')).toBe('asset-tracker-v2')
    expect(slugifyFeatureName('Café Widget')).toBe('cafe-widget')
    expect(slugifyFeatureName('---')).toBe('')
  })

  it('builds prefixed branch names', () => {
    expect(buildFeatureBranchName('feature-', 'Ticket Sync')).toBe('feature-ticket-sync')
    expect(buildFeatureBranchName('feature-', '!!!')).toBe('')
  })

  it('rejects invalid git ref names', () => {
    for (const bad of ['', 'a b', 'a..b', 'a~b', 'a^b', 'a:b', 'a?b', 'a*b', 'a[b', 'a\\b', '-x', 'x.lock', 'x/', '/x', 'a//b', 'a@{b', '.hidden', 'a/.b', 'x.']) {
      expect(validateBranchName(bad), bad).not.toBeNull()
    }
    for (const good of ['feature-ticket-sync', 'release', 'feature/abc_1.2']) {
      expect(validateBranchName(good), good).toBeNull()
    }
  })

  it('detects protected branches case-insensitively', () => {
    expect(isProtectedBranch('Release', ['main', 'release'])).toBe(true)
    expect(isProtectedBranch('feature-x', ['main', 'release'])).toBe(false)
  })
})

describe('feature branches', () => {
  it('recognises the usual spellings', () => {
    expect(featureSlug('feature-wrike')).toBe('wrike')
    expect(featureSlug('feature/redmine-update')).toBe('redmine-update')
    expect(featureSlug('features/x')).toBe('x')
    expect(featureSlug('feat/sso')).toBe('sso')
    expect(featureSlug('Feature/ClickUp')).toBe('ClickUp')
  })
  it('honours a custom prefix', () => {
    expect(featureSlug('ext-asana', 'ext-')).toBe('asana')
    expect(isFeatureBranch('feature/asana', 'ext-')).toBe(true)
  })
  it('leaves other branches alone', () => {
    expect(isFeatureBranch('main')).toBe(false)
    expect(isFeatureBranch('backup-before-revert')).toBe(false)
    expect(isFeatureBranch('feature-')).toBe(false)
  })
})

describe('repository paths', () => {
  it('blocks traversal and absolute paths', () => {
    for (const bad of ['../etc/passwd', 'a/../../b', './a', '/abs', 'C:/x', 'a\\b', 'a//b', '.git/config', 'x/.GIT/hooks/pre-commit', 'a\0b', '']) {
      expect(validateRepoPath(bad), JSON.stringify(bad)).not.toBeNull()
    }
  })

  it('accepts normal nested paths', () => {
    expect(validateRepoPath('extensions/ticket-sync/app/widget.js')).toBeNull()
    expect(validateRepoPath('.gitignore')).toBeNull()
    expect(validateRepoPath('docs/.github/x.md')).toBeNull()
  })

  it('joins and normalises', () => {
    expect(joinRepoPath('', 'a.txt')).toBe('a.txt')
    expect(joinRepoPath('extensions/x/', '/app/a.js')).toBe('extensions/x/app/a.js')
  })
})

describe('file safety', () => {
  it('blocks secrets, keys and dependency folders', () => {
    expect(checkFileSafety('.env')?.level).toBe('block')
    expect(checkFileSafety('ext/.env.production')?.level).toBe('block')
    expect(checkFileSafety('certs/server.key')?.level).toBe('block')
    expect(checkFileSafety('certs/server.pem')?.level).toBe('block')
    expect(checkFileSafety('id_rsa')?.level).toBe('block')
    expect(checkFileSafety('ext/node_modules/react/index.js')?.level).toBe('block')
    expect(checkFileSafety('.npmrc')?.level).toBe('block')
  })

  it('warns about build output, logs and temp files', () => {
    expect(checkFileSafety('ext/dist/bundle.js')?.level).toBe('warn')
    expect(checkFileSafety('debug.log')?.level).toBe('warn')
    expect(checkFileSafety('.DS_Store')?.level).toBe('warn')
    expect(checkFileSafety('ext/release.zip')?.level).toBe('warn')
  })

  it('allows normal source files and env templates', () => {
    expect(checkFileSafety('ext/app/widget.js')).toBeNull()
    expect(checkFileSafety('.env.example')).toBeNull()
    expect(checkFileSafety('src/distance.ts')).toBeNull()
  })
})

describe('commit messages', () => {
  it('requires a meaningful message', () => {
    expect(validateCommitMessage('')).not.toBeNull()
    expect(validateCommitMessage('   ')).not.toBeNull()
    expect(validateCommitMessage('ab')).not.toBeNull()
    expect(validateCommitMessage('feat(x): add widget')).toBeNull()
  })
})
