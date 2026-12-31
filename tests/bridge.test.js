import test from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createJournalStore } from '../src/store.js'
import { createBridgeRoutes } from '../src/bridge.js'
import { validateSettingsPatch } from '../src/settings.js'

const PREFIX = '/api/memory-journal'

function request(body = '', options = {}) {
  const req = Readable.from(body === '' ? [] : [Buffer.from(body)])
  req.method = options.method ?? 'POST'
  req.headers = {
    host: '127.0.0.1:58697',
    origin: 'http://127.0.0.1:58697',
    'sec-fetch-site': 'same-origin',
    'content-type': 'application/json',
    ...(options.headers ?? {}),
  }
  req.socket = { remoteAddress: '127.0.0.1', localAddress: '127.0.0.1' }
  return req
}

function response() {
  let resolve
  const done = new Promise((r) => { resolve = r })
  return {
    status: 0,
    headers: undefined,
    body: undefined,
    done,
    writeHead(status, headers) { this.status = status; this.headers = headers },
    end(body) { this.body = body; resolve(this) },
  }
}

async function call(routes, endpoint, payload, options = {}) {
  const route = routes.find((candidate) => candidate.path === `${PREFIX}/${endpoint}`)
  assert.ok(route, `route ${endpoint} exists`)
  const req = request(payload === undefined ? '' : typeof payload === 'string' ? payload : JSON.stringify(payload), options)
  const res = response()
  const peer = Object.hasOwn(options, 'peer') ? options.peer : { id: 'test-peer' }
  await route.handler(req, res, peer)
  await res.done
  return { status: res.status, json: res.body === undefined ? undefined : JSON.parse(res.body) }
}

async function setup(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'memory-journal-bridge-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true }))
  let clock = 30_000
  let n = 0
  const store = createJournalStore({
    rootDir: dir,
    now: () => (clock += 10),
    randomUUID: () => `bridge-${++n}`,
    threshold: 0.2,
  })
  for (const [sessionId, title, summary, tags] of [
    ['s1', '记忆手账合并规则', '每个会话一张印象卡，相近的提示，用户确认再合并。', ['记忆']],
    ['s2', '记忆手账的合并方式', '每个会话一张卡，合并必须用户确认。', ['记忆']],
  ]) {
    await store.recordObservation(sessionId, { title, summary, tags })
  }
  const routes = createBridgeRoutes(store)
  return { dir, store, routes }
}

test('bridge registers exactly the POST-only state, preview, confirm, reject, mark, and dismiss endpoints', async (t) => {
  const { routes } = await setup(t)
  assert.deepEqual(routes.map((route) => route.path).sort(), [
    `${PREFIX}/backup`,
    `${PREFIX}/confirm`,
    `${PREFIX}/delete-card`,
    `${PREFIX}/dismiss`,
    `${PREFIX}/import`,
    `${PREFIX}/import-preview`,
    `${PREFIX}/mark`,
    `${PREFIX}/preview-merge`,
    `${PREFIX}/preview-refresh`,
    `${PREFIX}/reject`,
    `${PREFIX}/set-profile`,
    `${PREFIX}/set-selection`,
    `${PREFIX}/set-tags`,
    `${PREFIX}/state`,
  ])
  for (const route of routes) assert.equal(route.kind, 'exact')
})

test('backup, import preview, import, and delete endpoints round-trip a backup', async (t) => {
  const { routes, store } = await setup(t)
  const backup = await call(routes, 'backup', {})
  assert.equal(backup.status, 200)
  assert.equal(backup.json.value.format, 'dsh-memory-journal-backup')
  await store.deleteCard('session:s1')
  const preview = await call(routes, 'import-preview', { backup: backup.json.value })
  assert.equal(preview.status, 200)
  assert.equal(preview.json.value.backup.cards, 2)
  const imported = await call(routes, 'import', { backup: backup.json.value })
  assert.equal(imported.status, 200)
  assert.equal(imported.json.value.snapshot.cards.length, 2)
  const removed = await call(routes, 'delete-card', { cardId: 'session:s1' })
  assert.equal(removed.status, 200)
  assert.equal(removed.json.value.cards.some((card) => card.id === 'session:s1'), false)
})

test('bridge routes require the host-admitted peer and fail closed if it is missing', async (t) => {
  const { routes } = await setup(t)
  for (const route of routes) assert.equal(route.auth, 'required')
  assert.equal((await call(routes, 'state', {}, { peer: null })).status, 503)
})

test('a host-admitted local GUI peer needs no extra password or connection lookup', async (t) => {
  const { store } = await setup(t)
  let lookedUp = false
  const routes = createBridgeRoutes(store, {
    getConnection: () => { lookedUp = true; throw new Error('must not consult connection credentials') },
  })
  const reply = await call(routes, 'state', {})
  assert.equal(reply.status, 200)
  assert.equal(reply.json.ok, true)
  assert.equal(lookedUp, false)
})

test('bridge rejects cross-origin, cross-site, GET, malformed, and oversized requests', async (t) => {
  const { routes } = await setup(t)
  assert.equal((await call(routes, 'state', {}, { headers: { origin: 'http://evil.test' } })).status, 403)
  assert.equal((await call(routes, 'state', {}, { headers: { 'sec-fetch-site': 'cross-site' } })).status, 403)
  assert.equal((await call(routes, 'state', {}, { method: 'GET' })).status, 405)
  assert.equal((await call(routes, 'state', '{bad')).status, 400)
  const oversized = JSON.stringify({ junk: 'x'.repeat(70_000) })
  assert.equal((await call(routes, 'state', oversized)).status, 413)
  assert.equal((await call(routes, 'state', '[]')).status, 400)
})

test('state returns cards and suggestions from the real store', async (t) => {
  const { routes } = await setup(t)
  const { status, json } = await call(routes, 'state', {})
  assert.equal(status, 200)
  assert.equal(json.ok, true)
  assert.equal(json.value.cards.length, 2)
  assert.equal(json.value.counts.groups, 0)
})

test('settings read and save routes go through the validated gateway and state includes settings', async (t) => {
  const { dir, store } = await setup(t)
  let saved = { similarityThreshold: 0.45, showMergeClues: true, dataDir: '', managerPreset: '', customPrompt: '' }
  const settings = { read: () => ({ ...saved }), save: async (patch) => { saved = { ...saved, ...validateSettingsPatch(patch) }; return { saved: true, settings: { ...saved } } } }
  const routes = createBridgeRoutes(store, { settings })
  const state = await call(routes, 'state', {})
  assert.equal(state.status, 200)
  assert.equal(state.json.value.settings.similarityThreshold, 0.45)
  const read = await call(routes, 'settings', {})
  assert.equal(read.status, 200)
  assert.equal(read.json.value.customPrompt, '')
  const savedResult = await call(routes, 'save-settings', { settings: { similarityThreshold: 0.6, showMergeClues: false, customPrompt: '多记设计取舍。' } })
  assert.equal(savedResult.status, 200)
  assert.equal(savedResult.json.value.settings.similarityThreshold, 0.6)
  assert.equal((await call(routes, 'settings', {})).json.value.customPrompt, '多记设计取舍。')
  assert.equal((await call(routes, 'save-settings', { settings: { similarityThreshold: 9 } })).status, 400)
  assert.ok(routes.some((route) => route.path === `${PREFIX}/save-settings` && route.auth === 'required'))
})

test('history routes expose a current-session summary action and delegate to the history service', async (t) => {
  const { store } = await setup(t)
  const calls = []
  const history = {
    list: async () => ({ sessions: [], total: 0, truncated: 0 }),
    summarize: async (sessionId) => { calls.push(['history', sessionId]); return { sessionId, title: '历史记忆', updated: false } },
    summarizeCurrent: async (sessionId) => { calls.push(['current', sessionId]); return { sessionId, title: '当前记忆', updated: true } },
  }
  const routes = createBridgeRoutes(store, { history })
  assert.ok(routes.some((route) => route.path === `${PREFIX}/summarize-current` && route.auth === 'required'))
  const result = await call(routes, 'summarize-current', { sessionId: 's2' })
  assert.equal(result.status, 200)
  assert.equal(result.json.value.updated, true)
  assert.equal(result.json.value.title, '当前记忆')
  assert.deepEqual(calls, [['current', 's2']])
})

test('profile routes save user-edited content and generate drafts without persisting them automatically', async (t) => {
  const { store } = await setup(t)
  let drafts = 0
  const profile = { suggest: async () => { drafts++; return { content: '- 草稿：偏好简洁' } } }
  const routes = createBridgeRoutes(store, { profile })
  assert.ok(routes.some((route) => route.path === `${PREFIX}/profile-draft` && route.auth === 'required'))
  const saved = await call(routes, 'set-profile', { content: '  - 称呼：亲爱的\n- 偏好：先给结论  ' })
  assert.equal(saved.status, 200)
  assert.equal(saved.json.value.profile.content, '- 称呼：亲爱的\n- 偏好：先给结论')
  const draft = await call(routes, 'profile-draft', {})
  assert.equal(draft.status, 200)
  assert.equal(draft.json.value.content, '- 草稿：偏好简洁')
  assert.equal(drafts, 1)
  const state = await call(routes, 'state', {})
  assert.equal(state.json.value.profile.content, '- 称呼：亲爱的\n- 偏好：先给结论')
  const invalid = await call(routes, 'set-profile', { content: 'x'.repeat(8001) })
  assert.equal(invalid.status, 400)
  assert.equal((await call(routes, 'state', {})).json.value.profile.content, '- 称呼：亲爱的\n- 偏好：先给结论')
})

test('preview then confirm changes the store, and replay or stale confirmation does nothing', async (t) => {
  const { routes, store } = await setup(t)
  const preview = await call(routes, 'preview-merge', {
    cardIds: ['session:s1', 'session:s2'],
    title: '记忆手账：经用户确认的主题',
    summary: '两张卡合成一个主题，原始总结都保留。',
    tags: ['记忆'],
  })
  assert.equal(preview.status, 200)
  assert.equal(preview.json.value.valid, true)
  assert.equal((await store.getSnapshot()).counts.groups, 0)
  const confirmed = await call(routes, 'confirm', {
    proposalId: preview.json.value.id,
    title: '记忆手账：经用户确认的主题',
    summary: '两张卡合成一个主题，原始总结都保留。',
    tags: ['记忆'],
  })
  assert.equal(confirmed.status, 200)
  assert.equal(confirmed.json.ok, true)
  assert.equal(confirmed.json.value.snapshot.counts.groups, 1)
  const replay = await call(routes, 'confirm', {
    proposalId: preview.json.value.id,
    title: '重放',
    summary: '不应该再生效。',
    tags: [],
  })
  assert.equal(replay.status, 404)
  assert.equal(replay.json.ok, false)
  assert.equal(replay.json.error.code, 'PENDING_MISSING')
  assert.equal((await store.getSnapshot()).counts.groups, 1)
})

test('a stale pending preview returns 409 and leaves the journal unchanged', async (t) => {
  const { routes, store } = await setup(t)
  const preview = await call(routes, 'preview-merge', {
    cardIds: ['session:s1', 'session:s2'],
    title: '旧预览',
    summary: '卡片改变之后不能使用。',
    tags: [],
  })
  await store.setMark('session:s1', 'starred', true)
  const confirm = await call(routes, 'confirm', {
    proposalId: preview.json.value.id,
    title: '旧预览', summary: '卡片改变之后不能使用。', tags: [],
  })
  assert.equal(confirm.status, 409)
  assert.equal(confirm.json.error.code, 'PENDING_STALE')
  assert.equal((await store.getSnapshot()).counts.groups, 0)
})

test('mark, dismiss, reject, and refresh endpoints use the same store operations', async (t) => {
  const { routes, store } = await setup(t)
  const marked = await call(routes, 'mark', { cardId: 'session:s1', mark: 'starred', value: true })
  assert.equal(marked.status, 200)
  assert.equal(marked.json.value.cards.find((card) => card.id === 'session:s1').starred, true)
  const retagged = await call(routes, 'set-tags', { cardId: 'session:s1', tags: ['旅行', '明年'] })
  assert.equal(retagged.status, 200)
  assert.deepEqual(retagged.json.value.cards.find((card) => card.id === 'session:s1').tags, ['旅行', '明年'])
  const badTags = await call(routes, 'set-tags', { cardId: 'session:s1', tags: ['x'.repeat(25)] })
  assert.equal(badTags.status, 400)
  const picked = await call(routes, 'set-selection', { sessionId: 'viewer', cardIds: ['session:s1', 'session:s2'] })
  assert.equal(picked.status, 200)
  assert.deepEqual(picked.json.value.selectedCardIds, ['session:s1', 'session:s2'])
  const viewerState = await call(routes, 'state', { sessionId: 'viewer' })
  assert.deepEqual(viewerState.json.value.selectedCardIds, ['session:s1', 'session:s2'])
  const otherState = await call(routes, 'state', { sessionId: 'other' })
  assert.deepEqual(otherState.json.value.selectedCardIds, [])
  const suggestion = marked.json.value.suggestions[0]
  const dismissed = await call(routes, 'dismiss', { cardIds: suggestion.cardIds })
  assert.equal(dismissed.json.value.suggestions.length, 0)
  const generated = await call(routes, 'preview-refresh', { groupCardId: 'group:not-real' })
  assert.equal(generated.status, 404)
  assert.equal(generated.json.error.code, 'CARD_NOT_FOUND')
  const next = await store.previewMerge({
    cardIds: ['session:s1', 'session:s2'],
    title: '待拒绝',
    summary: '用来验证拒绝接口。',
    tags: [],
  })
  const rejected = await call(routes, 'reject', { proposalId: next.id })
  assert.equal(rejected.status, 200)
  assert.equal(rejected.json.value.pending.length, 0)
})
