import { describe, expect, it } from 'vitest'
import { SHA_CONFIDENT, SHA_TOPICS, SHA_TOPIC_BY_ID, matchSha, shaKnowledgeText, shaSuggestions } from '../shared/src/sha'

const best = (q: string) => {
  const [m] = matchSha(q)
  return m && m.score >= SHA_CONFIDENT ? m.topic.id : null
}

describe('Sha knowledge base', () => {
  it('has unique ids and valid follow-ups', () => {
    expect(new Set(SHA_TOPICS.map((t) => t.id)).size).toBe(SHA_TOPICS.length)
    for (const t of SHA_TOPICS) for (const n of t.next ?? []) expect(SHA_TOPIC_BY_ID.has(n), `${t.id} -> ${n}`).toBe(true)
  })

  it.each([
    ['how do I upload my folder?', 'upload-folder'],
    ['can i upload a zip file', 'zip'],
    ['what is a branch', 'what-is-branch'],
    ['why do I need to choose a base branch', 'why-base'],
    ['I made a mistake, how do I undo it', 'undo'],
    ['how do I add a reviewer to my PR', 'ask-review'],
    ['the reviewer requested changes, what now', 'changes-requested'],
    ['I am scared I will break something', 'safe'],
    ['sign in button is greyed out', 'signin-disabled'],
    ['how to log in', 'sign-in'],
    ['where can i see the commit history', 'history'],
    ['my file is too big', 'file-too-big'],
    ['what is a pull request', 'what-is-pr'],
    ['hello', 'hello'],
    ['thank you!', 'thanks'],
    ['should I start a new feature or use the same branch', 'new-or-existing'],
    ['it says read-only', 'read-only'],
    ['how do I delete a file', 'delete-file'],
    ['help', 'first-time'],
    ['how do i send it to my manager', 'ask-review'],
    ['nothing happens when i click save', 'save-failed'],
    ['I want to update my existing extension', 'new-or-existing'],
    ['how to change my repository', 'switch-repo'],
  ])('understands “%s”', (q, id) => {
    expect(best(q)).toBe(id)
  })

  it('admits when it does not know', () => {
    expect(best('what is the weather in paris')).toBeNull()
    expect(matchSha('')).toEqual([])
  })

  it('suggests questions for every page and builds the AI background text', () => {
    expect(shaSuggestions('feature-upload').length).toBeGreaterThan(0)
    expect(shaSuggestions('login').map((t) => t.id)).toContain('sign-in')
    expect(shaKnowledgeText()).toContain('### How do I upload my folder?')
  })
})
