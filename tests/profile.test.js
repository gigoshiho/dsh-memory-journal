import test from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createJournalStore } from '../src/store.js'
import { createProfileService } from '../src/profile.js'

async function setup(t, { raw = '{"content":"- 称呼：亲爱的\\n- 沟通偏好：先给结论，再补充细节"}', selection = { provider: 'fake', model: 'fake-model' } } = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'memory-profile-test-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true }))
  let clock = 1000
  const store = createJournalStore({ rootDir: dir, now: () => (clock += 10), randomUUID: () => `id-${clock}` })
  const calls = []
  const llm = {
    async *stream(options) {
      calls.push(options)
      yield { type: 'text-delta', index: 0, text: raw }
      yield { type: 'finish', reason: { kind: 'stop' } }
    },
  }
  const profile = createProfileService({
    store,
    getLlm: () => llm,
    getModelSelection: () => selection,
    customPrompt: '多记设计取舍',
  })
  return { dir, store, profile, calls }
}

test('profile organizing refuses to call the model when both the profile and memories are empty', async (t) => {
  const { store, profile, calls } = await setup(t)
  await assert.rejects(profile.suggest(), (error) => error.code === 'INVALID_INPUT')
  assert.equal(calls.length, 0)
})

test('profile organizing can tidy an auto-maintained profile even before any memory card exists', async (t) => {
  const { store, profile, calls } = await setup(t, { raw: '{"content":"- 称呼：亲爱的\\n- 沟通偏好：先给结论"}' })
  await store.setProfile('- 称呼：亲爱的\n- 沟通偏好：先给结论\n- 沟通偏好：先给结论', 'assistant')
  const result = await profile.suggest()
  assert.match(result.content, /先给结论/)
  assert.equal(calls.length, 1)
  assert.match(JSON.stringify(calls[0].messages), /暂无记忆卡/)
  assert.match(JSON.stringify(calls[0].messages), /称呼：亲爱的/)
  const saved = await store.getSnapshot()
  assert.equal(saved.profile.content, '- 称呼：亲爱的\n- 沟通偏好：先给结论\n- 沟通偏好：先给结论')
  assert.equal(saved.profile.updatedBy, 'assistant')
})

test('profile drafting uses stored memory cards, the existing profile, the selected model, and custom prompt but never saves automatically', async (t) => {
  const { store, profile, calls } = await setup(t)
  await store.recordObservation('s1', {
    title: '协作偏好',
    summary: '用户喜欢先给结论，再补充技术细节；偏好本地优先、可回退的方案。',
    tags: ['偏好', '协作'],
  })
  await store.setProfile('- 称呼：亲爱的')
  const result = await profile.suggest()
  assert.match(result.content, /称呼：亲爱的/)
  assert.match(result.content, /先给结论/)
  assert.equal(calls.length, 1)
  assert.equal(calls[0].provider, 'fake')
  assert.equal(calls[0].model, 'fake-model')
  assert.match(calls[0].system, /多记设计取舍/)
  assert.match(calls[0].system, /不要推断健康、宗教、政治/)
  const userPrompt = JSON.stringify(calls[0].messages)
  assert.match(userPrompt, /协作偏好/)
  assert.match(userPrompt, /本地优先/)
  assert.match(userPrompt, /称呼：亲爱的/)
  assert.equal((await store.getSnapshot()).profile.content, '- 称呼：亲爱的')
})

test('profile drafting accepts a plain-text draft and reports malformed JSON or missing models clearly', async (t) => {
  const plain = await setup(t, { raw: '```markdown\n- 称呼：亲爱的\n- 偏好：先给结论\n```' })
  await plain.store.recordObservation('s1', { title: '偏好', summary: '喜欢先给结论。', tags: [] })
  assert.match((await plain.profile.suggest()).content, /先给结论/)
  const malformed = await setup(t, { raw: '{"content": ' })
  await malformed.store.recordObservation('s1', { title: '偏好', summary: '喜欢先给结论。', tags: [] })
  await assert.rejects(malformed.profile.suggest(), (error) => error.code === 'SUMMARY_FAILED')
  const noModel = await setup(t, { selection: null })
  await noModel.store.recordObservation('s1', { title: '偏好', summary: '喜欢先给结论。', tags: [] })
  await assert.rejects(noModel.profile.suggest(), (error) => error.code === 'HISTORY_UNAVAILABLE')
})

test('profile drafting surfaces model stream errors and trims oversized drafts to validation errors', async (t) => {
  const huge = await setup(t, { raw: JSON.stringify({ content: 'x'.repeat(8001) }) })
  await huge.store.recordObservation('s1', { title: '偏好', summary: '喜欢先给结论。', tags: [] })
  await assert.rejects(huge.profile.suggest(), (error) => error.code === 'SUMMARY_FAILED' && /8000/.test(error.message))
  const failing = setup(t)
  const { store } = await failing
  await store.recordObservation('s1', { title: '偏好', summary: '喜欢先给结论。', tags: [] })
  const bad = createProfileService({
    store,
    getLlm: () => ({ async *stream() { throw new Error('network down') } }),
    getModelSelection: () => ({ provider: 'fake', model: 'fake-model' }),
  })
  await assert.rejects(bad.suggest(), (error) => error.code === 'SUMMARY_FAILED' && error.message.includes('network down'))
})
