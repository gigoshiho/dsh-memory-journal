import test from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createJournalStore } from '../src/store.js'
import { createHistoryService, extractTranscript } from '../src/history.js'

async function setup(t, { raw = '{"title":"历史整理","summary":"用户请助手整理记忆插件，并确认了边界。","tags":["记忆","历史"]}', selection = { provider: 'fake', model: 'fake-model' } } = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'memory-history-test-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true }))
  let clock = 1000
  const store = createJournalStore({ rootDir: dir, now: () => (clock += 10), randomUUID: () => `id-${clock}` })
  const logs = {
    s2: {
      session: { id: 's2', origin: undefined },
      inheritedEventCount: 1,
      events: [
        { seq: 0, type: 'user/message', data: { role: 'user', content: [{ type: 'text', text: '被继承的旧内容' }] } },
        { seq: 1, type: 'user/message', data: { role: 'user', content: [{ type: 'text', text: '请记住我们讨论的设计边界。' }] } },
        { seq: 2, type: 'assistant/message', data: { message: { role: 'assistant', content: [{ type: 'text', text: '好的：合并必须由用户亲自确认。' }] } } },
        { seq: 3, type: 'tool/result', data: { message: { role: 'tool', content: [{ type: 'text', text: '工具细节不应进入摘要' }] } } },
        { seq: 4, type: 'session/title', data: { title: '与助手聊插件', messageSeqs: [], source: { kind: 'fallback' } } },
      ],
    },
    s3: { session: { id: 's3' }, inheritedEventCount: 0, events: [{ seq: 0, type: 'user/message', data: { role: 'user', content: [{ type: 'text', text: '一个会话。' }] } }] },
  }
  const calls = []
  const llm = {
    async *stream(options) {
      calls.push(options)
      yield { type: 'text-delta', index: 0, text: raw }
      yield { type: 'finish', reason: { kind: 'stop' } }
    },
  }
  const records = [
    { header: { id: 's2', createdAt: 200, origin: undefined } },
    { header: { id: 'side', createdAt: 300, origin: 'side' } },
    { header: { id: 'sub', createdAt: 400, origin: 'subagent' } },
  ]
  const history = createHistoryService({
    store,
    getSessionQuery: () => ({ listSessions: async () => records, readSession: async (id) => logs[id] }),
    getLlm: () => llm,
    getModelSelection: () => selection,
    customPrompt: '多记设计取舍',
  })
  return { dir, store, history, calls, logs, records }
}

test('transcripts ignore inherited history and tool details', async (t) => {
  const { logs } = await setup(t)
  const transcript = extractTranscript(logs.s2)
  assert.equal(transcript.includes('被继承的旧内容'), false)
  assert.equal(transcript.includes('工具细节'), false)
  assert.match(transcript, /请记住我们讨论的设计边界/)
  assert.match(transcript, /合并必须由用户亲自确认/)
})

test('history lists only eligible unsummarized ordinary sessions and summarizes one with the default model', async (t) => {
  const { store, history, calls } = await setup(t)
  await store.recordObservation('s1', { title: '已有记忆', summary: '已有记忆的会话。' })
  const listed = await history.list()
  assert.deepEqual(listed.sessions.map((item) => item.id), ['s2'])
  assert.equal(listed.sessions[0].title, '与助手聊插件')
  assert.equal(listed.total, 1)
  const saved = await history.summarize('s2')
  assert.equal(saved.cardId, 'session:s2')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].provider, 'fake')
  assert.match(calls[0].system, /多记设计取舍/)
  assert.match(JSON.stringify(calls[0].messages), /请记住我们讨论的设计边界/)
  const snapshot = await store.getSnapshot()
  assert.equal(snapshot.cards.find((card) => card.id === 'session:s2').title, '历史整理')
  assert.deepEqual((await history.list()).sessions, [])
})

test('bad model output and a missing model fail clearly without adding a card', async (t) => {
  const bad = await setup(t, { raw: '这里不是 JSON' })
  await assert.rejects(bad.history.summarize('s2'), (error) => error.code === 'SUMMARY_FAILED')
  assert.equal((await bad.store.getSnapshot()).cards.some((card) => card.id === 'session:s2'), false)
  const noModel = await setup(t, { selection: null })
  await assert.rejects(noModel.history.summarize('s3'), (error) => error.code === 'HISTORY_UNAVAILABLE')
  const empty = await setup(t)
  await assert.rejects(empty.history.summarize('missing'), (error) => error.code === 'SUMMARY_FAILED')
})

test('history summarization calls the explicitly selected imported provider and model', async (t) => {
  const { store, history, calls } = await setup(t, { selection: { provider: 'xing', model: 'gpt-6.1-sol' } })
  await history.summarize('s2')
  assert.equal(calls.length, 1)
  assert.equal(calls[0].provider, 'xing')
  assert.equal(calls[0].model, 'gpt-6.1-sol')
  assert.equal((await store.getSnapshot()).cards.find((card) => card.id === 'session:s2').title, '历史整理')
})
