#!/usr/bin/env node
import { randomUUID } from 'node:crypto'
import { McpServer } from '@modelcontextprotocol/server'
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio'
import { generateChallenges, loadDetector } from 'lmfpd-sdk'
import * as z from 'zod/v4'

const SERVER_NAME = 'model-fingerprint-mcp'
const SERVER_VERSION = '1.0.0'
const CHALLENGE_COUNT = 3
const SESSION_TTL_MS = 30 * 60 * 1000
const MAX_CANDIDATES = 10

const sessions = new Map()
let detectorPromise

const challengeSchema = z.object({
  challenge_id: z.string(),
  prompt: z.string(),
  expected_count: z.number().int().positive(),
})

const candidateSchema = z.object({
  rank: z.number().int().positive(),
  model: z.string(),
  display_name: z.string(),
  family: z.string(),
  score: z.number(),
  probability: z.number().min(0).max(1).nullable(),
})

const diagnosticSchema = z.object({
  index: z.number().int().nonnegative(),
  parsed_numbers: z.number().int().nonnegative(),
  minimum_numbers: z.number().int().nonnegative(),
  accepted: z.boolean(),
})

const startOutputSchema = z.object({
  session_id: z.string().uuid(),
  expires_at: z.string(),
  challenges: z.array(challengeSchema).length(CHALLENGE_COUNT),
})

const submitOutputSchema = z.object({
  decision: z.enum(['scored', 'partial', 'unscorable', 'not_model']),
  top1: candidateSchema.nullable(),
  probability: z.number().min(0).max(1).nullable(),
  probability_scope: z.string(),
  used_outputs: z.number().int().nonnegative(),
  candidate_total: z.number().int().nonnegative(),
  candidates: z.array(candidateSchema).max(MAX_CANDIDATES),
  diagnostics: z.array(diagnosticSchema),
  markdown: z.string(),
})

const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION })

function pruneExpiredSessions(now = Date.now()) {
  for (const [id, session] of sessions) {
    if (session.expiresAt <= now) sessions.delete(id)
  }
}

function errorResult(message) {
  return {
    content: [{ type: 'text', text: message }],
    isError: true,
  }
}

function errorMessage(error) {
  return error instanceof Error ? error.message : String(error)
}

async function getDetector() {
  if (!detectorPromise) {
    detectorPromise = loadDetector().catch(error => {
      detectorPromise = undefined
      throw error
    })
  }
  return detectorPromise
}

function escapeTableCell(value) {
  return String(value ?? '').replaceAll('|', '\\|').replace(/[\r\n]+/g, ' ').trim()
}

function formatNumber(value, digits = 4) {
  return Number.isFinite(value) ? value.toFixed(digits) : '—'
}

function formatProbability(value) {
  return value === null || !Number.isFinite(value) ? '—' : `${(value * 100).toFixed(1)}%`
}

function buildMarkdown({ analysis, candidates, candidateTotal, top1, probability }) {
  const lines = []

  if (top1) {
    lines.push(`**Top-1: ${escapeTableCell(top1.display_name)}** (\`${escapeTableCell(top1.model)}\`), in-bank confidence ${formatProbability(probability)}.`)
  } else if (analysis.decision === 'not_model') {
    lines.push('**Result: The answer sequences did not pass the language-model shape check; no ranking was produced.**')
  } else {
    lines.push('**Result: Not all 3 answers passed validation; no ranking was produced.**')
  }

  lines.push('Confidence is distributed only among reference-bank candidates and does not confirm model identity.')
  lines.push('')

  if (candidates.length) {
    lines.push('| Rank | Model | Family | Score | In-bank confidence |')
    lines.push('| ---: | --- | --- | ---: | ---: |')
    for (const candidate of candidates) {
      lines.push(`| ${candidate.rank} | ${escapeTableCell(candidate.display_name)} (\`${escapeTableCell(candidate.model)}\`) | ${escapeTableCell(candidate.family)} | ${formatNumber(candidate.score)} | ${formatProbability(candidate.probability)} |`)
    }
  } else {
    lines.push('| Status | Note |')
    lines.push('| --- | --- |')
    lines.push(`| Unranked | ${analysis.decision === 'not_model' ? 'Failed sequence shape check' : 'Requires 3 valid answers'} |`)
  }

  lines.push('')
  lines.push(`Reference-bank candidates: ${candidateTotal}. Valid answers: ${analysis.used_outputs}/3.`)
  return lines.join('\n')
}

server.registerTool(
  'start_fingerprint_check',
  {
    title: 'Start model fingerprint check',
    description: 'Generate exactly three number challenges. The calling model must answer each prompt, then call submit_fingerprint_answers with the session ID and all three raw answers.',
    inputSchema: z.object({}),
    outputSchema: startOutputSchema,
  },
  async () => {
    pruneExpiredSessions()
    try {
      const generated = generateChallenges(CHALLENGE_COUNT)
      if (generated.length !== CHALLENGE_COUNT) {
        throw new Error(`The SDK generated ${generated.length} challenges; expected ${CHALLENGE_COUNT}.`)
      }

      const challenges = generated.map(challenge => ({
        challenge_id: challenge.id,
        prompt: challenge.prompt,
        expected_count: challenge.expected_count,
      }))
      const ids = new Set(challenges.map(challenge => challenge.challenge_id))
      const counts = new Set(challenges.map(challenge => challenge.expected_count))
      if (ids.size !== CHALLENGE_COUNT || counts.size !== CHALLENGE_COUNT) {
        throw new Error('The SDK must return three challenges with unique IDs and requested counts.')
      }

      const sessionId = randomUUID()
      const expiresAt = Date.now() + SESSION_TTL_MS
      sessions.set(sessionId, {
        expiresAt,
        challenges: new Map(challenges.map(challenge => [challenge.challenge_id, challenge])),
      })

      const output = {
        session_id: sessionId,
        expires_at: new Date(expiresAt).toISOString(),
        challenges,
      }
      return {
        content: [{
          type: 'text',
          text: [
            `Fingerprint session ${sessionId} expires at ${output.expires_at}.`,
            'Answer each challenge independently. Then submit all three answers with their challenge IDs.',
            ...challenges.map((challenge, index) => `\nChallenge ${index + 1} (${challenge.challenge_id}; expected_count=${challenge.expected_count}):\n${challenge.prompt}`),
          ].join('\n'),
        }],
        structuredContent: output,
      }
    } catch (error) {
      const message = `Could not generate fingerprint challenges: ${errorMessage(error)}`
      console.error(`[${SERVER_NAME}] ${message}`)
      return errorResult(message)
    }
  },
)

server.registerTool(
  'submit_fingerprint_answers',
  {
    title: 'Verify model fingerprint answers',
    description: 'Submit all three raw challenge answers from the calling model. Present the returned Markdown table in the final response. The result is a closed-set ranking, not proof of model identity.',
    inputSchema: z.object({
      session_id: z.string().uuid(),
      answers: z.array(z.object({
        challenge_id: z.string().min(1),
        text: z.string().min(1),
      })).length(CHALLENGE_COUNT),
    }),
    outputSchema: submitOutputSchema,
  },
  async ({ session_id: sessionId, answers }) => {
    pruneExpiredSessions()
    const session = sessions.get(sessionId)
    if (!session) {
      return errorResult('Unknown or expired fingerprint session. Start a new check and submit its answers within 30 minutes.')
    }

    const answerIds = answers.map(answer => answer.challenge_id)
    if (new Set(answerIds).size !== CHALLENGE_COUNT) {
      return errorResult('Each of the three answers must use a different challenge_id. The session remains available for retry.')
    }

    const challengeIds = new Set(session.challenges.keys())
    if (answerIds.some(id => !challengeIds.has(id)) || challengeIds.size !== CHALLENGE_COUNT) {
      return errorResult('Answers must match all three challenge IDs from this session. The session remains available for retry.')
    }

    try {
      const outputs = answers.map(answer => ({
        text: answer.text,
        expected_count: session.challenges.get(answer.challenge_id).expected_count,
      }))
      const detector = await getDetector()
      const analysis = detector.analyze(outputs, { strict: true })
      const allAccepted = analysis.diagnostics.length === CHALLENGE_COUNT && analysis.diagnostics.every(item => item.accepted)
      const ranked = analysis.decision !== 'unscorable'
        && analysis.decision !== 'not_model'
        && Boolean(analysis.prediction)
      const results = ranked && Array.isArray(analysis.results) ? analysis.results : []
      const candidateTotal = results.length
      const candidates = results.slice(0, MAX_CANDIDATES).map((item, index) => ({
        rank: index + 1,
        model: item.model,
        display_name: item.display_name,
        family: item.family,
        score: item.score,
        probability: item.probability ?? null,
      }))
      const top1 = candidates[0] ?? null
      const probability = top1?.probability ?? analysis.probability ?? null
      const diagnostics = analysis.diagnostics.map(item => ({
        index: item.index,
        parsed_numbers: item.parsed_numbers,
        minimum_numbers: item.minimum_numbers,
        accepted: item.accepted,
      }))
      const markdown = buildMarkdown({ analysis, candidates, candidateTotal, top1, probability })
      const output = {
        decision: analysis.decision,
        top1,
        probability,
        probability_scope: 'reference-bank-only',
        used_outputs: analysis.used_outputs,
        candidate_total: candidateTotal,
        candidates,
        diagnostics,
        markdown,
      }

      if (allAccepted) sessions.delete(sessionId)
      return {
        content: [{ type: 'text', text: markdown }],
        structuredContent: output,
      }
    } catch (error) {
      const message = `Fingerprint scoring failed: ${errorMessage(error)}`
      console.error(`[${SERVER_NAME}] ${message}`)
      return errorResult(message)
    }
  },
)

async function main() {
  const transport = new StdioServerTransport()
  await server.connect(transport)
  console.error(`[${SERVER_NAME}] listening on stdio`)
}

main().catch(error => {
  console.error(`[${SERVER_NAME}] startup failed: ${errorMessage(error)}`)
  process.exitCode = 1
})
