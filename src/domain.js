import { createHash } from 'node:crypto'
import { computeSuggestions } from './similarity.js'

export const SCHEMA_VERSION = 1
export const MAX_TITLE = 120
export const MAX_SUMMARY = 2000
export const MAX_TAGS = 8
export const MAX_TAG_LEN = 24
export const MAX_REASON = 500
export const MAX_SESSION_ID = 240
export const PENDING_TTL_MS = 24 * 60 * 60 * 1000
export const DEFAULT_SUGGESTION_THRESHOLD = 0.45
export const DEFAULT_MAX_SUGGESTIONS = 6
export const MAX_SESSION_SELECTION = 20
export const MAX_PROFILE = 8000

export class JournalError extends Error {
  constructor(code, message) {
    super(message)
    this.name = 'JournalError'
    this.code = code
  }
}

function fail(code, message) {
  throw new JournalError(code, message)
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function stamp(value, label = 'time') {
  if (typeof value !== 'number' || !Number.isFinite(value)) fail('INVALID_INPUT', `${label} must be a finite number`)
  return Math.trunc(value)
}

function nextTime(now, ...previous) {
  const base = stamp(now, 'now')
  let value = base
  for (const item of previous) {
    if (typeof item === 'number' && Number.isFinite(item)) value = Math.max(value, Math.trunc(item) + 1)
  }
  return value
}

export function cleanText(value, label, max) {
  if (typeof value !== 'string') fail('INVALID_INPUT', `${label} must be a string`)
  const trimmed = value.trim()
  if (trimmed.length === 0) fail('INVALID_INPUT', `${label} cannot be empty`)
  if (trimmed.length > max) fail('INVALID_INPUT', `${label} must be at most ${max} characters`)
  return trimmed
}

export function cleanTitle(value) {
  return cleanText(value, 'title', MAX_TITLE).replace(/\s+/g, ' ')
}

export function cleanSummary(value) {
  return cleanText(value, 'summary', MAX_SUMMARY)
}

export function cleanTags(value) {
  if (value === undefined) return []
  if (!Array.isArray(value)) fail('INVALID_INPUT', 'tags must be an array of strings')
  const result = []
  const seen = new Set()
  for (const item of value) {
    if (typeof item !== 'string') fail('INVALID_INPUT', 'each tag must be a string')
    const tag = item.trim().replace(/^#+/, '').trim().replace(/\s+/g, ' ')
    if (!tag) continue
    if (tag.length > MAX_TAG_LEN) fail('INVALID_INPUT', `each tag must be at most ${MAX_TAG_LEN} characters`)
    const folded = tag.toLocaleLowerCase()
    if (seen.has(folded)) continue
    seen.add(folded)
    result.push(tag)
  }
  if (result.length > MAX_TAGS) fail('INVALID_INPUT', `at most ${MAX_TAGS} tags are allowed`)
  return result
}

function cleanReason(value) {
  if (value === undefined || value === null) return ''
  if (typeof value !== 'string') fail('INVALID_INPUT', 'reason must be a string')
  const trimmed = value.trim()
  if (trimmed.length > MAX_REASON) fail('INVALID_INPUT', `reason must be at most ${MAX_REASON} characters`)
  return trimmed
}

function cleanCreator(value) {
  if (value !== 'user' && value !== 'agent') fail('INVALID_INPUT', 'createdBy must be user or agent')
  return value
}

function cleanSessionId(value) {
  if (typeof value !== 'string') fail('INVALID_INPUT', 'sessionId must be a string')
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > MAX_SESSION_ID) fail('INVALID_INPUT', 'sessionId is invalid')
  if (trimmed === '__proto__' || trimmed === 'constructor' || trimmed === 'prototype') fail('INVALID_INPUT', 'sessionId is reserved')
  return trimmed
}

function cleanId(value, label) {
  if (typeof value !== 'string' || value.trim().length === 0) fail('INVALID_INPUT', `${label} must be a non-empty string`)
  return value.trim()
}

function normalizeDraft(input) {
  if (!isObject(input)) fail('INVALID_INPUT', 'draft must be an object')
  return {
    title: cleanTitle(input.title),
    summary: cleanSummary(input.summary),
    tags: cleanTags(input.tags),
  }
}

export function emptyJournal(now) {
  const at = stamp(now, 'now')
  return {
    schemaVersion: SCHEMA_VERSION,
    revision: 0,
    createdAt: at,
    updatedAt: at,
    observations: {},
    groups: [],
    pending: [],
    dismissed: [],
    history: [],
    selections: {},
    deletedSessions: {},
    profile: { content: '', updatedAt: 0, updatedBy: 'manual' },
  }
}

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (isObject(value)) {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`
  }
  return JSON.stringify(value)
}

function hashValue(value) {
  return createHash('sha256').update(canonical(value)).digest('hex')
}

function clone(value) {
  return structuredClone(value)
}

function sameStrings(left, right) {
  return left.length === right.length && left.every((item, index) => item === right[index])
}

function assertObservationShape(observation, key) {
  if (!isObject(observation) || observation.sessionId !== key) fail('JOURNAL_INVALID', 'observation key/sessionId mismatch')
  if (typeof observation.title !== 'string' || typeof observation.summary !== 'string') fail('JOURNAL_INVALID', 'observation text is invalid')
  if (!Array.isArray(observation.tags) || !observation.tags.every((tag) => typeof tag === 'string')) fail('JOURNAL_INVALID', 'observation tags are invalid')
  for (const field of ['createdAt', 'updatedAt']) {
    if (typeof observation[field] !== 'number' || !Number.isFinite(observation[field])) fail('JOURNAL_INVALID', `observation ${field} is invalid`)
  }
  if (typeof observation.starred !== 'boolean' || typeof observation.needsReview !== 'boolean') fail('JOURNAL_INVALID', 'observation marks are invalid')
}

function assertMemberShape(member) {
  if (!isObject(member) || typeof member.sessionId !== 'string' || !member.sessionId) fail('JOURNAL_INVALID', 'group member id is invalid')
  if (typeof member.title !== 'string' || typeof member.summary !== 'string') fail('JOURNAL_INVALID', 'group member text is invalid')
  if (!Array.isArray(member.tags) || !member.tags.every((tag) => typeof tag === 'string')) fail('JOURNAL_INVALID', 'group member tags are invalid')
  if (typeof member.updatedAt !== 'number' || !Number.isFinite(member.updatedAt)) fail('JOURNAL_INVALID', 'group member timestamp is invalid')
}

function assertGroupShape(group) {
  if (!isObject(group) || typeof group.id !== 'string' || !group.id) fail('JOURNAL_INVALID', 'group id is invalid')
  if (typeof group.title !== 'string' || typeof group.summary !== 'string') fail('JOURNAL_INVALID', 'group text is invalid')
  if (!Array.isArray(group.tags) || !group.tags.every((tag) => typeof tag === 'string')) fail('JOURNAL_INVALID', 'group tags are invalid')
  if (!Array.isArray(group.members) || group.members.length < 2) fail('JOURNAL_INVALID', 'group must contain at least two members')
  group.members.forEach(assertMemberShape)
  for (const field of ['createdAt', 'updatedAt']) {
    if (typeof group[field] !== 'number' || !Number.isFinite(group[field])) fail('JOURNAL_INVALID', `group ${field} is invalid`)
  }
  if (typeof group.starred !== 'boolean' || typeof group.needsReview !== 'boolean') fail('JOURNAL_INVALID', 'group marks are invalid')
}

function assertPendingShape(pending) {
  if (!isObject(pending)) fail('JOURNAL_INVALID', 'pending proposal is invalid')
  if (typeof pending.id !== 'string' || !['merge', 'refresh'].includes(pending.type)) fail('JOURNAL_INVALID', 'pending type is invalid')
  if (!Array.isArray(pending.cardIds) || !pending.cardIds.every((id) => typeof id === 'string')) fail('JOURNAL_INVALID', 'pending cardIds are invalid')
  if (!Array.isArray(pending.sources) || pending.sources.length === 0) fail('JOURNAL_INVALID', 'pending sources are invalid')
  for (const source of pending.sources) {
    if (!isObject(source) || typeof source.id !== 'string' || !['session', 'group'].includes(source.kind)) fail('JOURNAL_INVALID', 'pending source is invalid')
    if (typeof source.title !== 'string' || typeof source.summary !== 'string') fail('JOURNAL_INVALID', 'pending source text is invalid')
    if (!Array.isArray(source.tags) || !source.tags.every((tag) => typeof tag === 'string')) fail('JOURNAL_INVALID', 'pending source tags are invalid')
    if (!Array.isArray(source.members) || !source.members.every((member) => {
      try { assertMemberShape(member); return true } catch { return false }
    })) fail('JOURNAL_INVALID', 'pending source members are invalid')
    if (typeof source.updatedAt !== 'number' || !Number.isFinite(source.updatedAt)) fail('JOURNAL_INVALID', 'pending source timestamp is invalid')
  }
  if (!isObject(pending.fingerprints) || !Object.values(pending.fingerprints).every((value) => typeof value === 'string')) fail('JOURNAL_INVALID', 'pending fingerprints are invalid')
  if (typeof pending.title !== 'string' || pending.title.trim().length === 0 || typeof pending.summary !== 'string'
    || pending.summary.trim().length === 0 || !Array.isArray(pending.tags) || !pending.tags.every((tag) => typeof tag === 'string')) {
    fail('JOURNAL_INVALID', 'pending draft is invalid')
  }
  if (typeof pending.reason !== 'string') fail('JOURNAL_INVALID', 'pending reason is invalid')
  if (!['user', 'agent'].includes(pending.createdBy)) fail('JOURNAL_INVALID', 'pending creator is invalid')
  if (typeof pending.createdAt !== 'number' || !Number.isFinite(pending.createdAt)
    || typeof pending.expiresAt !== 'number' || !Number.isFinite(pending.expiresAt)) fail('JOURNAL_INVALID', 'pending timestamps are invalid')
  if (pending.type === 'refresh') {
    if (typeof pending.targetGroupId !== 'string' || !Array.isArray(pending.refreshMembers) || pending.refreshMembers.length < 2) {
      fail('JOURNAL_INVALID', 'refresh pending has no incoming member snapshots')
    }
    pending.refreshMembers.forEach(assertMemberShape)
  }
}

export function validateJournal(raw) {
  if (!isObject(raw) || raw.schemaVersion !== SCHEMA_VERSION) fail('JOURNAL_INVALID', 'journal schema version is not supported')
  if (!isObject(raw.observations) || !Array.isArray(raw.groups) || !Array.isArray(raw.pending)
    || !Array.isArray(raw.dismissed) || !Array.isArray(raw.history)) {
    fail('JOURNAL_INVALID', 'journal shape is invalid')
  }
  if (raw.selections === undefined) raw.selections = {}
  if (!isObject(raw.selections)) fail('JOURNAL_INVALID', 'journal selections are invalid')
  for (const [sessionId, selected] of Object.entries(raw.selections)) {
    if (!sessionId || sessionId === '__proto__' || sessionId === 'constructor' || sessionId === 'prototype'
      || !Array.isArray(selected) || !selected.every((id) => typeof id === 'string')) {
      fail('JOURNAL_INVALID', 'journal session selection is invalid')
    }
    if (new Set(selected).size !== selected.length || selected.length > MAX_SESSION_SELECTION) {
      fail('JOURNAL_INVALID', 'journal session selection is invalid')
    }
  }
  if (raw.deletedSessions === undefined) raw.deletedSessions = {}
  if (!isObject(raw.deletedSessions) || !Object.values(raw.deletedSessions).every((value) => typeof value === 'number' && Number.isFinite(value))) {
    fail('JOURNAL_INVALID', 'journal deleted-session markers are invalid')
  }
  if (raw.profile === undefined) raw.profile = { content: '', updatedAt: 0, updatedBy: 'manual' }
  if (!isObject(raw.profile)) fail('JOURNAL_INVALID', 'journal user profile is invalid')
  if (raw.profile.updatedBy === undefined) raw.profile.updatedBy = 'manual'
  if (typeof raw.profile.content !== 'string' || raw.profile.content.length > MAX_PROFILE
    || typeof raw.profile.updatedAt !== 'number' || !Number.isFinite(raw.profile.updatedAt) || raw.profile.updatedAt < 0
    || (raw.profile.updatedBy !== 'manual' && raw.profile.updatedBy !== 'assistant')) {
    fail('JOURNAL_INVALID', 'journal user profile is invalid')
  }
  if (!Number.isInteger(raw.revision) || raw.revision < 0 || typeof raw.updatedAt !== 'number' || !Number.isFinite(raw.updatedAt)) {
    fail('JOURNAL_INVALID', 'journal revision/timestamp is invalid')
  }
  for (const [key, observation] of Object.entries(raw.observations)) assertObservationShape(observation, key)
  const groupIds = new Set()
  const groupedSessions = new Set()
  for (const group of raw.groups) {
    assertGroupShape(group)
    if (groupIds.has(group.id)) fail('JOURNAL_INVALID', 'duplicate group id')
    groupIds.add(group.id)
    const own = new Set()
    for (const member of group.members) {
      if (own.has(member.sessionId) || groupedSessions.has(member.sessionId)) fail('JOURNAL_INVALID', 'a source session belongs to more than one group')
      if (!raw.observations[member.sessionId]) fail('JOURNAL_INVALID', 'group member has no original observation')
      own.add(member.sessionId)
      groupedSessions.add(member.sessionId)
    }
  }
  const pendingIds = new Set()
  for (const pending of raw.pending) {
    assertPendingShape(pending)
    if (pendingIds.has(pending.id)) fail('JOURNAL_INVALID', 'duplicate pending id')
    pendingIds.add(pending.id)
    if (pending.type === 'merge') {
      const unique = new Set(pending.cardIds)
      if (pending.cardIds.length < 2 || unique.size !== pending.cardIds.length) fail('JOURNAL_INVALID', 'merge pending needs distinct cards')
      for (const cardId of pending.cardIds) {
        if (typeof cardId !== 'string' || !cardId) fail('JOURNAL_INVALID', 'dangling pending proposal')
        if (cardId.startsWith('session:')) {
          const sessionId = cardId.slice('session:'.length)
          if (!raw.observations[sessionId] || groupedSessions.has(sessionId)) fail('JOURNAL_INVALID', 'dangling pending proposal')
        } else if (cardId.startsWith('group:')) {
          if (!groupIds.has(cardId.slice('group:'.length))) fail('JOURNAL_INVALID', 'dangling pending proposal')
        } else {
          fail('JOURNAL_INVALID', 'dangling pending proposal')
        }
        if (!(cardId in pending.fingerprints)) fail('JOURNAL_INVALID', 'pending proposal has no fingerprint')
      }
    } else {
      if (pending.cardIds.length !== 1 || !pending.cardIds[0]?.startsWith('group:')) fail('JOURNAL_INVALID', 'refresh pending needs one group')
      const groupId = pending.cardIds[0].slice('group:'.length)
      if (!groupIds.has(groupId) || pending.targetGroupId !== groupId) fail('JOURNAL_INVALID', 'dangling refresh proposal')
      if (!(pending.cardIds[0] in pending.fingerprints)) fail('JOURNAL_INVALID', 'pending proposal has no fingerprint')
    }
  }
  for (const item of raw.dismissed) {
    if (!Array.isArray(item) || item.length !== 2 || typeof item[0] !== 'string' || typeof item[1] !== 'string') {
      fail('JOURNAL_INVALID', 'dismissed suggestions are invalid')
    }
  }
  return raw
}

function resolveCard(state, cardId) {
  if (typeof cardId !== 'string') fail('INVALID_INPUT', 'card id must be a string')
  if (cardId.startsWith('session:')) {
    const sessionId = cardId.slice('session:'.length)
    const observation = state.observations[sessionId]
    if (!observation) fail('CARD_NOT_FOUND', 'that session impression does not exist')
    if (state.groups.some((group) => group.members.some((member) => member.sessionId === sessionId))) {
      fail('CARD_NOT_FOUND', 'that session impression is already part of a merged theme')
    }
    return { kind: 'session', id: cardId, observation }
  }
  if (cardId.startsWith('group:')) {
    const groupId = cardId.slice('group:'.length)
    const group = state.groups.find((item) => item.id === groupId)
    if (!group) fail('CARD_NOT_FOUND', 'that merged theme does not exist')
    return { kind: 'group', id: cardId, group }
  }
  fail('CARD_NOT_FOUND', 'unknown card id')
}

function groupView(state, group) {
  const members = group.members.map((member) => {
    const latest = state.observations[member.sessionId]
    return {
      ...clone(member),
      hasNewer: Boolean(latest && latest.updatedAt > member.updatedAt),
      latestUpdatedAt: latest?.updatedAt ?? null,
    }
  })
  return {
    id: `group:${group.id}`,
    kind: 'group',
    title: group.title,
    summary: group.summary,
    tags: [...group.tags],
    starred: group.starred,
    needsReview: group.needsReview,
    sourceCount: group.members.length,
    createdAt: group.createdAt,
    updatedAt: group.updatedAt,
    stale: members.some((member) => member.hasNewer),
    members,
  }
}

function sessionView(observation) {
  return {
    id: `session:${observation.sessionId}`,
    kind: 'session',
    title: observation.title,
    summary: observation.summary,
    tags: [...observation.tags],
    starred: observation.starred,
    needsReview: observation.needsReview,
    sourceCount: 1,
    createdAt: observation.createdAt,
    updatedAt: observation.updatedAt,
    stale: false,
    members: [],
  }
}

/** Stable order: groups in creation order, then ungrouped observations in creation order. UI sorts for display. */
export function listCards(state) {
  const cards = state.groups
    .slice()
    .sort((left, right) => left.createdAt - right.createdAt || left.id.localeCompare(right.id))
    .map((group) => groupView(state, group))
  const grouped = new Set(state.groups.flatMap((group) => group.members.map((member) => member.sessionId)))
  const singles = Object.values(state.observations)
    .filter((observation) => !grouped.has(observation.sessionId))
    .sort((left, right) => left.createdAt - right.createdAt || left.sessionId.localeCompare(right.sessionId))
    .map(sessionView)
  return [...cards, ...singles]
}

function touch(state, now, ...previous) {
  state.revision += 1
  state.updatedAt = nextTime(now, state.updatedAt, ...previous)
}

export function recordObservation(state, input, now) {
  if (!isObject(input)) fail('INVALID_INPUT', 'observation input must be an object')
  const sessionId = cleanSessionId(input.sessionId)
  const title = cleanTitle(input.title)
  const summary = cleanSummary(input.summary)
  const tags = cleanTags(input.tags)
  const previous = state.observations[sessionId]
  if (previous && previous.title === title && previous.summary === summary && sameStrings(previous.tags, tags)) {
    return { state, observation: clone(previous), changed: false, created: false }
  }
  const at = nextTime(now, state.updatedAt, previous?.updatedAt)
  const next = clone(state)
  const observation = {
    sessionId,
    title,
    summary,
    tags,
    createdAt: previous?.createdAt ?? at,
    updatedAt: at,
    starred: previous?.starred ?? false,
    needsReview: previous?.needsReview ?? false,
  }
  next.observations[sessionId] = observation
  if (next.deletedSessions) delete next.deletedSessions[sessionId]
  touch(next, now, previous?.updatedAt)
  next.updatedAt = Math.max(next.updatedAt, at)
  return { state: next, observation: clone(observation), changed: true, created: !previous }
}

function sourceSnapshot(state, cardId) {
  const resolved = resolveCard(state, cardId)
  const view = resolved.kind === 'session' ? sessionView(resolved.observation) : groupView(state, resolved.group)
  return {
    id: view.id,
    kind: view.kind,
    title: view.title,
    summary: view.summary,
    tags: [...view.tags],
    sourceCount: view.sourceCount,
    updatedAt: view.updatedAt,
    starred: view.starred,
    needsReview: view.needsReview,
    stale: view.stale,
    members: view.kind === 'group'
      ? view.members.map((member) => ({
          sessionId: member.sessionId,
          title: member.title,
          summary: member.summary,
          tags: [...member.tags],
          updatedAt: member.updatedAt,
        }))
      : [],
  }
}

function cardFingerprint(state, cardId) {
  const resolved = resolveCard(state, cardId)
  if (resolved.kind === 'session') {
    const observation = resolved.observation
    return hashValue({
      id: cardId,
      kind: 'session',
      title: observation.title,
      summary: observation.summary,
      tags: observation.tags,
      updatedAt: observation.updatedAt,
      starred: observation.starred,
      needsReview: observation.needsReview,
    })
  }
  const group = resolved.group
  return hashValue({
    id: cardId,
    kind: 'group',
    title: group.title,
    summary: group.summary,
    tags: group.tags,
    createdAt: group.createdAt,
    updatedAt: group.updatedAt,
    starred: group.starred,
    needsReview: group.needsReview,
    members: group.members,
    freshness: group.members.map((member) => ({
      sessionId: member.sessionId,
      latestUpdatedAt: state.observations[member.sessionId]?.updatedAt ?? null,
    })),
  })
}

function pendingErrorReason(state, pending, now) {
  if (stamp(now, 'now') > pending.expiresAt) return 'expired'
  for (const cardId of pending.cardIds) {
    let current
    try {
      current = cardFingerprint(state, cardId)
    } catch (error) {
      if (error instanceof JournalError && error.code === 'CARD_NOT_FOUND') return 'changed'
      throw error
    }
    if (pending.fingerprints[cardId] !== current) return 'changed'
  }
  if (pending.type === 'refresh') {
    const groupId = pending.targetGroupId
    if (!state.groups.some((group) => group.id === groupId)) return 'changed'
  }
  return null
}

function normalizeProposalInput(input, allowedCreator) {
  if (!isObject(input)) fail('INVALID_INPUT', 'proposal input must be an object')
  const draft = normalizeDraft(input)
  return {
    ...draft,
    reason: cleanReason(input.reason),
    createdBy: cleanCreator(input.createdBy ?? allowedCreator),
  }
}

function sameCardSet(left, right) {
  return left.length === right.length && [...left].sort().every((id, index) => id === [...right].sort()[index])
}

export function createMergeProposal(state, input, now, id) {
  if (!Array.isArray(input?.cardIds) || input.cardIds.length < 2) fail('INVALID_INPUT', 'choose at least two impressions to merge')
  if (new Set(input.cardIds).size !== input.cardIds.length) fail('INVALID_INPUT', 'each card can only be chosen once')
  const cleaned = normalizeProposalInput(input, 'user')
  for (const cardId of input.cardIds) resolveCard(state, cardId)
  const proposalId = cleanId(id, 'proposal id')
  const at = nextTime(now, state.updatedAt)
  const sources = input.cardIds.map((cardId) => sourceSnapshot(state, cardId))
  const fingerprints = Object.fromEntries(input.cardIds.map((cardId) => [cardId, cardFingerprint(state, cardId)]))
  const proposal = {
    id: proposalId,
    type: 'merge',
    cardIds: [...input.cardIds],
    title: cleaned.title,
    summary: cleaned.summary,
    tags: cleaned.tags,
    reason: cleaned.reason,
    createdBy: cleaned.createdBy,
    createdAt: at,
    expiresAt: at + PENDING_TTL_MS,
    fingerprints,
    sources,
  }
  const next = clone(state)
  next.pending = next.pending.filter((pending) => !(pending.type === 'merge' && sameCardSet(pending.cardIds, input.cardIds)))
  next.pending.push(proposal)
  touch(next, now)
  return { state: next, proposal: clone(proposal) }
}

export function createRefreshProposal(state, input, now, id) {
  if (!isObject(input)) fail('INVALID_INPUT', 'refresh input must be an object')
  const groupCardId = cleanId(input.groupCardId, 'group card id')
  if (!groupCardId.startsWith('group:')) fail('INVALID_INPUT', 'refresh needs a merged theme')
  const resolved = resolveCard(state, groupCardId)
  if (resolved.kind !== 'group') fail('INVALID_INPUT', 'refresh needs a merged theme')
  const creator = cleanCreator(input.createdBy ?? 'user')
  const proposalId = cleanId(id, 'proposal id')
  const at = nextTime(now, state.updatedAt)
  const proposal = {
    id: proposalId,
    type: 'refresh',
    targetGroupId: resolved.group.id,
    cardIds: [groupCardId],
    title: resolved.group.title,
    summary: resolved.group.summary,
    tags: [...resolved.group.tags],
    reason: cleanReason(input.reason),
    createdBy: creator,
    createdAt: at,
    expiresAt: at + PENDING_TTL_MS,
    fingerprints: { [groupCardId]: cardFingerprint(state, groupCardId) },
    sources: [sourceSnapshot(state, groupCardId)],
    refreshMembers: resolved.group.members.map((member) => {
      const latest = state.observations[member.sessionId]
      return {
        sessionId: member.sessionId,
        title: latest.title,
        summary: latest.summary,
        tags: [...latest.tags],
        updatedAt: latest.updatedAt,
      }
    }),
  }
  const next = clone(state)
  next.pending = next.pending.filter((pending) => !(pending.type === 'refresh' && pending.targetGroupId === resolved.group.id))
  next.pending.push(proposal)
  touch(next, now)
  return { state: next, proposal: clone(proposal) }
}

export function pendingViews(state, now) {
  return state.pending.map((pending) => {
    const invalidReason = pendingErrorReason(state, pending, now)
    return { ...clone(pending), valid: invalidReason === null, invalidReason }
  })
}

export function confirmProposal(state, input, now, groupId) {
  if (!isObject(input)) fail('INVALID_INPUT', 'confirmation input must be an object')
  const proposalId = cleanId(input.proposalId, 'proposal id')
  const pending = state.pending.find((item) => item.id === proposalId)
  if (!pending) fail('PENDING_MISSING', 'this preview is no longer pending; please review again')
  const reason = pendingErrorReason(state, pending, now)
  if (reason === 'expired') fail('PENDING_EXPIRED', 'this preview has expired; please review again')
  if (reason === 'changed') fail('PENDING_STALE', 'one of the cards changed after this preview; please review again')
  const draft = normalizeDraft(input)
  const at = nextTime(now, state.updatedAt)
  const next = clone(state)
  let resultGroup
  if (pending.type === 'merge') {
    const newId = cleanId(groupId, 'group id')
    if (next.groups.some((group) => group.id === newId)) fail('INVALID_INPUT', 'group id is already in use')
    const sources = clone(pending.sources)
    const memberMap = new Map()
    for (const source of sources) {
      if (source.kind === 'group') {
        for (const member of source.members) {
          if (!memberMap.has(member.sessionId)) memberMap.set(member.sessionId, clone(member))
        }
      } else if (source.kind === 'session') {
        const sessionId = source.id.slice('session:'.length)
        if (!memberMap.has(sessionId)) {
          memberMap.set(sessionId, {
            sessionId,
            title: source.title,
            summary: source.summary,
            tags: [...source.tags],
            updatedAt: source.updatedAt,
          })
        }
      }
    }
    if (memberMap.size < 2) fail('INVALID_INPUT', 'a merged theme needs at least two source sessions')
    const sourceGroups = sources
      .filter((source) => source.kind === 'group')
      .map((source) => next.groups.find((group) => `group:${group.id}` === source.id))
      .filter(Boolean)
    const beforeGroups = clone(sourceGroups)
    const sourceIds = new Set(sourceGroups.map((group) => group.id))
    const group = {
      id: newId,
      title: draft.title,
      summary: draft.summary,
      tags: draft.tags,
      members: [...memberMap.values()],
      createdAt: at,
      updatedAt: at,
      starred: sources.some((source) => source.starred),
      needsReview: sources.some((source) => source.needsReview),
    }
    next.groups = next.groups.filter((item) => !sourceIds.has(item.id))
    next.groups.push(group)
    const selectedSources = new Set(pending.cardIds)
    const newCardId = `group:${newId}`
    const nextSelections = {}
    for (const [sessionId, ids] of Object.entries(next.selections ?? {})) {
      let touched = false
      const remapped = []
      for (const id of ids) {
        if (selectedSources.has(id)) {
          touched = true
          continue
        }
        if (!remapped.includes(id)) remapped.push(id)
      }
      if (touched && !remapped.includes(newCardId)) remapped.push(newCardId)
      if (remapped.length > 0) nextSelections[sessionId] = remapped.slice(0, MAX_SESSION_SELECTION)
    }
    next.selections = nextSelections
    next.history.push({
      id: `merges:${proposalId}`,
      type: 'merge',
      at,
      proposalId,
      sourceCardIds: [...pending.cardIds],
      beforeGroups,
      afterGroup: clone(group),
    })
    const consumedGroupIds = new Set(sourceGroups.map((item) => item.id))
    const consumedSessions = new Set(group.members.map((member) => member.sessionId))
    next.pending = next.pending.filter((item) => {
      if (item.id === proposalId) return false
      if (item.type === 'refresh' && consumedGroupIds.has(item.targetGroupId)) return false
      return !item.cardIds.some((cardId) => {
        if (cardId.startsWith('group:')) return consumedGroupIds.has(cardId.slice('group:'.length))
        if (cardId.startsWith('session:')) return consumedSessions.has(cardId.slice('session:'.length))
        return false
      })
    })
    resultGroup = clone(group)
  } else {
    const group = next.groups.find((item) => item.id === pending.targetGroupId)
    if (!group) fail('GROUP_MISSING', 'this merged theme no longer exists')
    const before = clone(group)
    const byId = new Map(group.members.map((member) => [member.sessionId, member.updatedAt]))
    group.title = draft.title
    group.summary = draft.summary
    group.tags = draft.tags
    group.members = pending.refreshMembers.map((member) => ({ ...member, tags: [...member.tags] }))
    group.updatedAt = at
    next.history.push({
      id: `refreshes:${proposalId}`,
      type: 'refresh',
      at,
      proposalId,
      groupId: group.id,
      beforeGroups: [before],
      afterGroup: clone(group),
      previousMemberTimes: Object.fromEntries(byId),
    })
    next.pending = next.pending.filter((item) => item.id !== proposalId)
    resultGroup = clone(group)
  }
  touch(next, now)
  return { state: next, group: resultGroup, proposal: clone(pending) }
}

export function rejectProposal(state, proposalId, now) {
  const id = cleanId(proposalId, 'proposal id')
  if (!state.pending.some((pending) => pending.id === id)) fail('PENDING_MISSING', 'this preview is no longer pending')
  const next = clone(state)
  next.pending = next.pending.filter((pending) => pending.id !== id)
  touch(next, now)
  return next
}

export function setCardMark(state, input, now) {
  if (!isObject(input)) fail('INVALID_INPUT', 'mark input must be an object')
  if (input.mark !== 'starred' && input.mark !== 'needsReview') fail('INVALID_INPUT', 'mark must be starred or needsReview')
  if (typeof input.value !== 'boolean') fail('INVALID_INPUT', 'mark value must be boolean')
  const resolved = resolveCard(state, input.cardId)
  const next = clone(state)
  if (resolved.kind === 'session') {
    const observation = next.observations[resolved.observation.sessionId]
    if (observation[input.mark] === input.value) return state
    observation[input.mark] = input.value
    observation.updatedAt = nextTime(now, observation.updatedAt)
    touch(next, now, observation.updatedAt)
    return next
  }
  const group = next.groups.find((item) => item.id === resolved.group.id)
  if (group[input.mark] === input.value) return state
  group[input.mark] = input.value
  group.updatedAt = nextTime(now, group.updatedAt)
  touch(next, now, group.updatedAt)
  return next
}

export function setCardTags(state, input, now) {
  if (!isObject(input)) fail('INVALID_INPUT', 'tag input must be an object')
  const tags = cleanTags(input.tags)
  const resolved = resolveCard(state, input.cardId)
  const current = resolved.kind === 'session' ? resolved.observation.tags : resolved.group.tags
  if (sameStrings(current, tags)) return state
  const next = clone(state)
  if (resolved.kind === 'session') {
    const observation = next.observations[resolved.observation.sessionId]
    observation.tags = tags
    observation.updatedAt = nextTime(now, observation.updatedAt)
    touch(next, now, observation.updatedAt)
    return next
  }
  const group = next.groups.find((item) => item.id === resolved.group.id)
  group.tags = tags
  group.updatedAt = nextTime(now, group.updatedAt)
  touch(next, now, group.updatedAt)
  return next
}

export function selectedCardIds(state, sessionId) {
  if (typeof sessionId !== 'string' || !sessionId) return []
  if (sessionId === '__proto__' || sessionId === 'constructor' || sessionId === 'prototype') return []
  if (!state.selections || !Object.hasOwn(state.selections, sessionId)) return []
  const stored = state.selections[sessionId]
  if (!Array.isArray(stored)) return []
  const active = new Set(listCards(state).map((card) => card.id))
  return stored.filter((id) => active.has(id))
}

export function setSessionSelection(state, input, now) {
  if (!isObject(input)) fail('INVALID_INPUT', 'selection input must be an object')
  const sessionId = cleanSessionId(input.sessionId)
  if (!Array.isArray(input.cardIds)) fail('INVALID_INPUT', 'cardIds must be an array')
  const nextIds = []
  for (const cardId of input.cardIds) {
    if (typeof cardId !== 'string') fail('INVALID_INPUT', 'each selected card id must be a string')
    resolveCard(state, cardId)
    if (!nextIds.includes(cardId)) nextIds.push(cardId)
  }
  if (nextIds.length > MAX_SESSION_SELECTION) fail('INVALID_INPUT', `at most ${MAX_SESSION_SELECTION} memories can be selected for one session`)
  if (sameStrings(selectedCardIds(state, sessionId), nextIds)) return state
  const next = clone(state)
  next.selections = next.selections ?? {}
  if (nextIds.length === 0) delete next.selections[sessionId]
  else next.selections[sessionId] = nextIds
  touch(next, now)
  return next
}

export function cleanProfileContent(value) {
  if (typeof value !== 'string') fail('INVALID_INPUT', '用户画像必须是文字')
  const content = value.replace(/\r\n/g, '\n').trim()
  if (content.length > MAX_PROFILE) fail('INVALID_INPUT', `用户画像最多 ${MAX_PROFILE} 个字符`)
  return content
}

export function setProfile(state, content, now, updatedBy = 'manual') {
  if (updatedBy !== 'manual' && updatedBy !== 'assistant') fail('INVALID_INPUT', '用户画像更新来源无效')
  const normalized = cleanProfileContent(content)
  if ((state.profile?.content ?? '') === normalized) return state
  const at = nextTime(now, state.updatedAt, state.profile?.updatedAt ?? 0)
  const next = clone(state)
  next.profile = { content: normalized, updatedAt: at, updatedBy }
  touch(next, now, at)
  return next
}

export function dismissSuggestion(state, cardIds, now) {
  if (!Array.isArray(cardIds) || cardIds.length !== 2 || cardIds[0] === cardIds[1]) fail('INVALID_INPUT', 'dismiss needs two different cards')
  for (const cardId of cardIds) resolveCard(state, cardId)
  const pair = [...cardIds].sort()
  if (state.dismissed.some((item) => item[0] === pair[0] && item[1] === pair[1])) return state
  const next = clone(state)
  next.dismissed.push(pair)
  touch(next, now)
  return next
}

/**
 * Remove memory cards only. Session logs are owned elsewhere and are untouched.
 * Deleting a single card removes its session impression; deleting a merged
 * theme removes that theme and all of its member session impressions.
 */
export function deleteCard(state, input, now) {
  if (!isObject(input)) fail('INVALID_INPUT', 'delete input must be an object')
  const resolved = resolveCard(state, input.cardId)
  const at = nextTime(now, state.updatedAt)
  const next = clone(state)
  next.selections = next.selections ?? {}
  next.deletedSessions = next.deletedSessions ?? {}
  let sessionIds
  let removedGroupId = null
  if (resolved.kind === 'session') {
    sessionIds = [resolved.observation.sessionId]
    delete next.observations[resolved.observation.sessionId]
  } else {
    removedGroupId = resolved.group.id
    sessionIds = resolved.group.members.map((member) => member.sessionId)
    next.groups = next.groups.filter((group) => group.id !== removedGroupId)
    for (const sessionId of sessionIds) delete next.observations[sessionId]
  }
  for (const sessionId of sessionIds) next.deletedSessions[sessionId] = at
  for (const [sessionId, ids] of Object.entries(next.selections)) {
    const remaining = ids.filter((id) => {
      if (removedGroupId && id === `group:${removedGroupId}`) return false
      if (id.startsWith('session:')) return !sessionIds.includes(id.slice('session:'.length))
      return true
    })
    if (remaining.length > 0) next.selections[sessionId] = remaining
    else delete next.selections[sessionId]
  }
  const touchedCards = new Set(sessionIds.map((sessionId) => `session:${sessionId}`))
  if (removedGroupId) touchedCards.add(`group:${removedGroupId}`)
  next.pending = next.pending.filter((pending) => {
    if (pending.type === 'refresh' && removedGroupId && pending.targetGroupId === removedGroupId) return false
    return !pending.cardIds.some((cardId) => touchedCards.has(cardId))
  })
  next.history.push({ type: 'delete', at, cardId: resolved.id, sessionIds: [...sessionIds] })
  touch(next, now)
  return next
}

export function mergeDraft(cards, reason = '') {
  if (!Array.isArray(cards) || cards.length < 2) fail('INVALID_INPUT', 'mergeDraft needs at least two cards')
  const titles = [...new Set(cards.map((card) => cleanTitle(card.title)))]
  let title = titles.slice(0, 2).join(' / ')
  if (cards.length > 2) title += ` 等 ${cards.length} 张`
  title = title.length > MAX_TITLE ? `${title.slice(0, MAX_TITLE - 1)}…` : title
  const tags = cleanTags(cards.flatMap((card) => card.tags ?? []))
  let summary = cards.map((card) => `【${cleanTitle(card.title)}】\n${cleanSummary(card.summary)}`).join('\n\n')
  if (summary.length > MAX_SUMMARY) summary = `${summary.slice(0, MAX_SUMMARY - 1)}…`
  return {
    title: cleanTitle(title),
    summary: cleanSummary(summary),
    tags,
    reason: cleanReason(reason),
  }
}

export function suggestionsFor(state, threshold = DEFAULT_SUGGESTION_THRESHOLD, max = DEFAULT_MAX_SUGGESTIONS) {
  return computeSuggestions(listCards(state), state.dismissed, threshold, max)
}
