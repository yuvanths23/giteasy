import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import Anthropic from '@anthropic-ai/sdk'
import { z } from 'zod'
import { shaKnowledgeText, type ShaAction } from '@shared/sha'
import { config } from '../config.js'
import { asyncHandler } from '../middleware/security.js'
import { ProviderError } from '../providers/index.js'

/**
 * Sha's "smart answers": questions the built-in guide can't answer go to
 * Claude, with the guide as background. Only active when the server has an
 * Anthropic API key (config.shaAi). Nothing is stored: the browser sends the
 * recent conversation with each question.
 */
export const shaRouter = Router()

const MODEL = 'claude-opus-5-5'
const ACTIONS: ShaAction[] = ['home', 'overview', 'new', 'upload', 'branches', 'reviews', 'activity', 'guide']

let client: Anthropic | null = null
const anthropic = () => (client ??= new Anthropic())

function systemPrompt(): string {
  return `You are Sha, the friendly guide inside Git-easy, a web app that lets people put work into GitHub repositories without Git commands. Many users are not technical and may feel anxious; be warm, calm and encouraging.

How to answer:
- Reply in plain, simple language. Explain any Git word you use in a few words.
- Keep it short: usually 2-6 sentences or a few numbered steps (under 150 words).
- Format with only: **bold**, \`code\`, lines starting with "- " for bullets, "1. " for steps, and blank lines between paragraphs. No headings, tables or links.
- Describe what to click in Git-easy (its screens are described below), not Git commands, unless the user explicitly asks about the command line.
- If the question is unrelated to Git-easy, Git or GitHub, answer briefly and kindly steer back.
- If you don't know something about the user's specific repository, say so and suggest where in Git-easy to look.
- Never ask for passwords, tokens or secrets.
- When a screen would help, end with one final line exactly like: [[actions: upload, reviews]] using only these words: ${ACTIONS.join(', ')}. Omit the line otherwise.

Team settings on this server: feature branches are named "${config.branchPrefix}<name>"; the recommended starting branch is "${config.defaultBaseBranch}"; protected branches (no direct saves, review required): ${config.protectedBranches.join(', ')}.

Git-easy screens: Home (choose a repository). Inside a repository, a left menu has Overview (board of features: In progress, In review, Done; choose between starting a new feature or uploading to an existing branch), Start a new feature (one question per screen: starting branch, folder structure if missing, project, name), Upload to a branch (pick an existing branch to continue), Branches & history (every branch with its last save, who and when; click for the full commit timeline), Reviews (pull requests and their status). A feature has steps: Upload files (one row per folder with Choose folder / Files / drag and drop; zips unpacked), Review & save (diff, then commit and push in one click), Ask for review (pull request with reviewer picker), History. Top menu: My activity, Help. Theme and sign out are under the user's picture.

The built-in guide (authoritative facts about Git-easy):

${shaKnowledgeText()}`
}

const bodySchema = z.object({
  messages: z
    .array(z.object({ role: z.enum(['user', 'assistant']), content: z.string().trim().min(1).max(2000) }))
    .min(1)
    .max(16),
  context: z
    .object({
      page: z.string().max(40).optional(),
      repo: z.string().max(201).optional(),
      branch: z.string().max(200).optional(),
      project: z.string().max(100).optional(),
    })
    .optional(),
})

const limiter = rateLimit({
  windowMs: 10 * 60_000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => `sha:${req.auth?.user.login ?? req.ip}`,
  handler: (_req, res) =>
    res.status(429).json({ error: 'Sha needs a short breather. Try again in a few minutes.', code: 'RATE_LIMITED' }),
})

shaRouter.post(
  '/sha/chat',
  limiter,
  asyncHandler(async (req, res) => {
    if (!config.shaAi) throw new ProviderError(404, 'Smart answers are not switched on.', 'SHA_AI_OFF')
    const { messages, context } = bodySchema.parse(req.body)
    if (messages[0].role !== 'user' || messages[messages.length - 1].role !== 'user') {
      throw new ProviderError(400, 'The conversation must start and end with a question.', 'VALIDATION')
    }

    // Where the user is, attached to the latest question (keeps the system prompt cacheable).
    const where = [
      context?.page && `page: ${context.page}`,
      context?.repo && `repository: ${context.repo}`,
      context?.branch && `branch: ${context.branch}`,
      context?.project && `project: ${context.project}`,
      `signed in as: ${req.auth!.user.login}${req.auth!.provider === 'demo' ? ' (demo mode)' : ''}`,
    ]
      .filter(Boolean)
      .join('; ')
    const history: Anthropic.Beta.BetaMessageParam[] = messages.map((m, i) =>
      i === messages.length - 1
        ? { role: 'user', content: [{ type: 'text', text: `<where_the_user_is>${where}</where_the_user_is>\n\n${m.content}` }] }
        : { role: m.role, content: m.content },
    )

    let response: Anthropic.Beta.BetaMessage
    try {
      response = await anthropic().beta.messages.create({
        model: MODEL,
        max_tokens: 4000,
        betas: ['server-side-fallback-2026-07-01'],
        fallbacks: 'default',
        output_config: { effort: 'low' },
        system: [{ type: 'text', text: systemPrompt(), cache_control: { type: 'ephemeral' } }],
        messages: history,
      })
    } catch (e) {
      if (e instanceof Anthropic.RateLimitError) throw new ProviderError(429, 'Sha is busy right now. Try again in a minute.', 'RATE_LIMITED')
      if (e instanceof Anthropic.AuthenticationError) throw new ProviderError(503, 'Smart answers are misconfigured on the server.', 'SHA_AI_OFF')
      if (e instanceof Anthropic.APIError) throw new ProviderError(502, 'Sha couldn’t think that through just now.', 'SHA_AI_ERROR')
      throw e
    }

    if (response.stop_reason === 'refusal') {
      return res.json({ reply: 'I can’t help with that one, but I’m happy to help with anything about Git-easy or GitHub.', actions: [] })
    }
    let text = response.content
      .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
      .map((b) => b.text)
      .join('')
      .trim()
    let actions: ShaAction[] = []
    const m = text.match(/\[\[actions:\s*([^\]]*)\]\]\s*$/i)
    if (m) {
      actions = m[1]
        .split(',')
        .map((s) => s.trim().toLowerCase())
        .filter((s): s is ShaAction => (ACTIONS as string[]).includes(s))
        .slice(0, 3)
      text = text.slice(0, m.index).trim()
    }
    if (response.stop_reason === 'max_tokens') text += '…'
    res.json({ reply: text || 'Sorry, I lost my words there. Could you ask that another way?', actions })
  }),
)
