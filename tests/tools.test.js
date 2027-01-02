import test from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createJournalStore } from '../src/store.js'
import { createMemoryTools } from '../src/tools.js'

async function setup(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'memory-journal-tools-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true }))
  let clock = 20_000
  let n = 0
  const store = createJournalStore({
    rootDir: dir,
    now: () => (clock += 10),
    randomUUID: () => `tool-${++n}`,
    threshold: 0.2,
  })
  const tools = createMemoryTools(store)
  const exec = (sessionId = 's1', origin) => ({
    agent: { id: sessionId, session: { header: { id: sessionId, ...(origin ? { origin } : {}) } } },
  })
  return { dir, store, tools, exec }
}

function tool(tools, name) {
  return tools.find((candidate) => candidate.name === name)
}

test('the exported tool surface has no confirmation, approval, or direct merge executor', async (t) => {
  const { tools } = await setup(t)
  assert.deepEqual(tools.map((item) => item.name).sort(), [
    'memory_propose_merge',
    'memory_recall',
    'memory_record',
    'memory_reflect',
    'memory_update_profile',
  ])
  assert.equal(tools.some((item) => /confirm|approve|execute[_-]?merge|merge[_-]?now/i.test(item.name)), false)
  for (const item of tools) {
    assert.equal(typeof item.execute, 'function')
    assert.equal(item.parameters.type, 'object')
    assert.equal(typeof item.description, 'string')
    assert.equal(item.output.schema.type, 'string')
  }
})

test('memory_record creates one impression and updates the same session in place', async (t) => {
  const { store, tools, exec } = await setup(t)
  const record = tool(tools, 'memory_record')
  const first = await record.execute({ title: '记忆手账', summary: '一张会话一张印象。', tags: ['记忆'] }, exec('s1'))
  assert.match(first, /记下/)
  const changed = await record.execute({ title: '记忆手账（补全）', summary: '同一会话补充后仍在原卡里。', tags: ['记忆'] }, exec('s1'))
  assert.match(changed, /补全/)
  const unchanged = await record.execute({ title: '记忆手账（补全）', summary: '同一会话补充后仍在原卡里。', tags: ['记忆'] }, exec('s1'))
  assert.match(unchanged, /没有改动/)
  const snapshot = await store.getSnapshot()
  assert.equal(snapshot.cards.length, 1)
  assert.equal(snapshot.cards[0].id, 'session:s1')
  assert.equal(snapshot.cards[0].title, '记忆手账（补全）')
})

test('memory_record refuses subagent and sidechat sessions but allows rewind branches', async (t) => {
  const { tools, exec, store } = await setup(t)
  const record = tool(tools, 'memory_record')
  await assert.rejects(record.execute({ title: '子会话', summary: '不该被记下。' }, exec('sub', 'subagent')), /子代理|subagent|侧聊|side/i)
  await assert.rejects(record.execute({ title: '侧聊', summary: '不该被记下。' }, exec('side', 'side')), /侧聊|side|子代理/i)
  const branch = await record.execute({ title: '分支后的新工作', summary: '只总结分叉后的内容。' }, exec('branch', 'rewind'))
  assert.match(branch, /分支|分叉|rewind/)
  assert.equal((await store.getSnapshot()).cards.length, 1)
})

test('memory_recall finds cards and separates reflections in its output', async (t) => {
  const { tools, exec, store } = await setup(t)
  await tool(tools, 'memory_record').execute({ title: '番茄汤', summary: '番茄先炒出汁，再加水煮。', tags: ['厨房'] }, exec('s1'))
  await tool(tools, 'memory_record').execute({ title: '记忆手账', summary: '每个会话整理一张印象卡。', tags: ['记忆'] }, exec('s2'))
  await tool(tools, 'memory_reflect').execute({ content: '我觉得今天记住了番茄汤的耐心。' }, exec('s1'))
  await store.setSelection('s2', ['session:s1'])
  const recall = tool(tools, 'memory_recall')
  const tomato = await recall.execute({ query: '番茄' }, exec('s2'))
  assert.match(tomato, /番茄汤/)
  const all = await recall.execute({ query: '番茄', includeReflections: true }, exec('s2'))
  assert.match(all, /小批注/)
  assert.match(all, /耐心/)
  const nothing = await recall.execute({ query: '完全不存在的关键词' }, exec('s2'))
  assert.match(nothing, /没有找到/)
  assert.equal((await store.getSnapshot()).cards.length, 2)
})

test('memory_recall exposes nothing until the user selects memories for that session', async (t) => {
  const { tools, exec, store } = await setup(t)
  await tool(tools, 'memory_record').execute({ title: '番茄汤', summary: '番茄先炒出汁，再加水煮。', tags: ['厨房'] }, exec('s1'))
  await tool(tools, 'memory_reflect').execute({ content: '这是我私下记的番茄念头。' }, exec('s1'))
  const recall = tool(tools, 'memory_recall')
  const hidden = await recall.execute({ query: '番茄', includeReflections: true }, exec('s2'))
  assert.match(hidden, /尚未启用任何记忆|没有启用记忆/)
  assert.equal(hidden.includes('番茄汤'), false)
  assert.equal(hidden.includes('私下记的番茄念头'), false)
  await store.setSelection('s2', ['session:s1'])
  const revealed = await recall.execute({ query: '番茄', includeReflections: true }, exec('s2'))
  assert.match(revealed, /番茄汤/)
  assert.match(revealed, /私下记的番茄念头/)
  await assert.rejects(recall.execute({ query: '番茄' }, {}), /会话|session/i)
})

test('memory_recall always returns the user profile, while ordinary memories and notes stay gated', async (t) => {
  const { tools, exec, store } = await setup(t)
  await tool(tools, 'memory_record').execute({ title: '番茄汤', summary: '番茄先炒出汁，再加水煮。', tags: ['厨房'] }, exec('s1'))
  await tool(tools, 'memory_reflect').execute({ content: '这是我私下记的番茄念头。' }, exec('s1'))
  await store.setProfile('- 称呼：亲爱的\n- 沟通偏好：先给结论，再解释细节\n- 长期关注：记忆插件')
  const recall = tool(tools, 'memory_recall')
  const hidden = await recall.execute({ query: '番茄', includeReflections: true }, exec('s2'))
  assert.match(hidden, /用户画像（默认读取/)
  assert.match(hidden, /先给结论/)
  assert.match(hidden, /尚未启用任何普通记忆/)
  assert.equal(hidden.includes('番茄汤'), false)
  assert.equal(hidden.includes('私下记的番茄念头'), false)
  await store.setSelection('s2', ['session:s1'])
  const revealed = await recall.execute({ includeReflections: true }, exec('s2'))
  assert.match(revealed, /用户画像（默认读取/)
  assert.match(revealed, /番茄汤/)
  assert.match(revealed, /私下记的番茄念头/)
  assert.ok(revealed.indexOf('用户画像（默认读取') < revealed.indexOf('本次会话已勾选的用户印象'))
})

test('memory_update_profile lets the conversation AI automatically save a merged profile without touching cards or notes', async (t) => {
  const { tools, exec, store } = await setup(t)
  await tool(tools, 'memory_record').execute({ title: '番茄汤', summary: '番茄先炒出汁。', tags: ['厨房'] }, exec('s1'))
  await store.setProfile('- 称呼：亲爱的')
  const update = tool(tools, 'memory_update_profile')
  assert.match(update.description, /每轮回复结束前/)
  assert.match(update.description, /不要推断敏感属性/)
  const reply = await update.execute({ content: '  - 称呼：亲爱的\n- 沟通：先给结论，再补充细节\n- 长期关注：本地优先  ', reason: '用户说明了协作偏好' }, exec('s2'))
  assert.match(reply, /自动更新/)
  const snapshot = await store.getSnapshot()
  assert.equal(snapshot.profile.content, '- 称呼：亲爱的\n- 沟通：先给结论，再补充细节\n- 长期关注：本地优先')
  assert.equal(snapshot.profile.updatedBy, 'assistant')
  assert.equal(snapshot.cards.length, 1)
  assert.equal(snapshot.reflections.length, 0)
  const same = await update.execute({ content: snapshot.profile.content }, exec('s2'))
  assert.match(same, /没有变化/)
  await assert.rejects(update.execute({ content: '子代理不许写' }, { agent: { id: 'sub', session: { header: { id: 'sub', origin: 'subagent' } } } }), /子代理|侧聊/)
})

test('memory_reflect writes only the separate notes file and never adds cards', async (t) => {
  const { store, tools, exec, dir } = await setup(t)
  const reply = await tool(tools, 'memory_reflect').execute({ content: '这是助手自己的一个念头。' }, exec('s9'))
  assert.match(reply, /reflections|小批注/)
  const snapshot = await store.getSnapshot()
  assert.equal(snapshot.cards.length, 0)
  assert.equal(snapshot.reflections.length, 1)
  assert.equal(snapshot.reflections[0].sessionId, 's9')
  assert.equal((await fs.readFile(path.join(dir, 'journal.json'), 'utf8')).includes('一个念头'), false)
})

test('memory_propose_merge never merges and says the user must confirm', async (t) => {
  const { store, tools, exec } = await setup(t)
  const record = tool(tools, 'memory_record')
  await record.execute({ title: '合并前 A', summary: '相似的第一张。', tags: ['记忆'] }, exec('s1'))
  await record.execute({ title: '合并前 B', summary: '相似的第二张。', tags: ['记忆'] }, exec('s2'))
  await store.setSelection('s1', ['session:s1', 'session:s2'])
  const reply = await tool(tools, 'memory_propose_merge').execute({
    cardIds: ['session:s1', 'session:s2'],
    title: '由用户决定的合并',
    summary: '两张合成一张主题，来源都还在。',
    tags: ['记忆'],
    reason: '内容相似，先问一句。',
  }, exec('s1'))
  assert.match(reply, /尚未合并/)
  assert.match(reply, /等待用户|待合并|确认/)
  assert.equal(reply.includes('已经合并'), false)
  assert.equal(reply.includes('已合并'), false)
  const snapshot = await store.getSnapshot()
  assert.equal(snapshot.counts.groups, 0)
  assert.equal(snapshot.cards.length, 2)
  assert.equal(snapshot.pending.length, 1)
  assert.equal(snapshot.pending[0].createdBy, 'agent')
})

test('tools requiring an active session fail clearly without one', async (t) => {
  const { tools } = await setup(t)
  await assert.rejects(tool(tools, 'memory_record').execute({ title: 't', summary: 's' }, {}), /会话|session/i)
  await assert.rejects(tool(tools, 'memory_reflect').execute({ content: 'x' }, {}), /会话|session/i)
  await assert.rejects(tool(tools, 'memory_update_profile').execute({ content: 'x' }, {}), /会话|session/i)
})

test('a configured manager gate keeps recall open but refuses record, reflection, merge proposals, and automatic profile updates', async (t) => {
  const { store, exec } = await setup(t)
  let allowed = false
  const tools = createMemoryTools(store, { canManage: () => allowed })
  const record = tool(tools, 'memory_record')
  const reflect = tool(tools, 'memory_reflect')
  const propose = tool(tools, 'memory_propose_merge')
  const updateProfile = tool(tools, 'memory_update_profile')
  const recall = tool(tools, 'memory_recall')
  await assert.rejects(record.execute({ title: '不该写入', summary: '不是管理代理。' }, exec('s1')), /记忆管理代理/)
  await assert.rejects(reflect.execute({ content: '不是管理代理。' }, exec('s1')), /记忆管理代理/)
  await assert.rejects(propose.execute({
    cardIds: ['session:s1', 'session:s2'], title: '不该提议', summary: '不是管理代理。',
  }, exec('s1')), /记忆管理代理/)
  await assert.rejects(updateProfile.execute({ content: '- 不该自动写入' }, exec('s1')), /记忆管理代理/)
  assert.match(await recall.execute({ query: '' }, exec('s1')), /尚未启用|没有找到|用户印象/)
  allowed = true
  assert.match(await record.execute({ title: '管理代理可以记', summary: '切到对应预设后即可。' }, exec('s1')), /已记下/)
  assert.match(await updateProfile.execute({ content: '- 管理代理可以更新画像' }, exec('s1')), /自动更新/)
  assert.equal((await store.getSnapshot()).cards.length, 1)
  assert.equal((await store.getSnapshot()).profile.updatedBy, 'assistant')
})
