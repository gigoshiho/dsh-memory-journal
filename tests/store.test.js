import test from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createJournalStore, JournalError, BACKUP_FORMAT, BACKUP_VERSION } from '../src/store.js'

async function workspace(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'memory-journal-test-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true }))
  const clock = { value: 10_000 }
  let id = 0
  const make = (overrides = {}) => createJournalStore({
    rootDir: dir,
    now: () => clock.value,
    randomUUID: () => `test-${++id}`,
    threshold: 0.2,
    ...overrides,
  })
  return { dir, clock, make }
}

const obs = (sessionId, title, summary, tags = []) => ({ sessionId, title, summary, tags })

async function seeded(store) {
  const a = await store.recordObservation('s1', obs('s1', '记忆手账合并规则', '把每个会话总结成一张印象卡，相近的卡片由用户确认后合并。', ['设计', '记忆']))
  const b = await store.recordObservation('s2', obs('s2', '记忆手账的合并方式', '每个会话一张印象卡，只有用户确认才合并相近的卡。', ['记忆']))
  await store.recordObservation('s3', obs('s3', '番茄汤', '番茄先炒出汁，再加水慢慢煮。', ['厨房']))
  return { a, b }
}

test('init creates a journal and catalog under the configured root', async (t) => {
  const { dir, make } = await workspace(t)
  const store = make()
  const snapshot = await store.init()
  assert.deepEqual(snapshot.cards, [])
  assert.equal(snapshot.counts.cards, 0)
  assert.equal(snapshot.threshold, 0.2)
  assert.equal(snapshot.dataDir, dir)
  const journal = JSON.parse(await fs.readFile(path.join(dir, 'journal.json'), 'utf8'))
  assert.equal(journal.schemaVersion, 1)
  assert.match(await fs.readFile(path.join(dir, 'catalog.md'), 'utf8'), /还没有印象/)
})

test('observations survive a second store instance and keep one card per session', async (t) => {
  const { make } = await workspace(t)
  const store = make()
  await seeded(store)
  await store.recordObservation('s1', obs('s1', '记忆手账合并规则（补全）', '每个会话只留一张原始印象，补充后原位更新。', ['设计', '记忆']))
  const reopened = make()
  const snapshot = await reopened.init()
  assert.equal(snapshot.cards.length, 3)
  assert.equal(snapshot.counts.sessions, 3)
  assert.equal(snapshot.cards.find((card) => card.id === 'session:s1').title, '记忆手账合并规则（补全）')
  assert.equal(snapshot.suggestions.length, 1)
  assert.deepEqual(snapshot.suggestions[0].cardIds.sort(), ['session:s1', 'session:s2'])
})

test('a corrupt journal is preserved byte-for-byte and reported', async (t) => {
  const { dir, make } = await workspace(t)
  await fs.mkdir(dir, { recursive: true })
  const file = path.join(dir, 'journal.json')
  const broken = '{"schemaVersion":1,'
  await fs.writeFile(file, broken, 'utf8')
  await assert.rejects(make().init(), (error) => error instanceof JournalError && error.code === 'JOURNAL_CORRUPT')
  assert.equal(await fs.readFile(file, 'utf8'), broken)
})

test('preview is inert and confirm persists a group, history, catalog, and consumes the pending item', async (t) => {
  const { dir, make } = await workspace(t)
  const store = make()
  await seeded(store)
  const preview = await store.previewMerge({
    cardIds: ['session:s1', 'session:s2'],
    title: '记忆手账：设计与边界',
    summary: '一张原始印象，一次用户确认，保留所有来源。',
    tags: ['设计', '边界'],
  })
  assert.equal(preview.valid, true)
  assert.match(preview.note, /尚未合并/)
  assert.equal((await store.getSnapshot()).cards.length, 3)
  const confirmed = await store.confirmProposal(preview.id, {
    title: '记忆手账：设计与边界',
    summary: '一张原始印象，一次用户确认，保留所有来源。',
    tags: ['设计', '边界'],
  })
  assert.equal(confirmed.group.id.startsWith('g_'), true)
  const snapshot = await store.getSnapshot()
  assert.equal(snapshot.counts.cards, 2)
  assert.equal(snapshot.counts.groups, 1)
  assert.equal(snapshot.pending.length, 0)
  const group = snapshot.cards.find((card) => card.kind === 'group')
  assert.equal(group.sourceCount, 2)
  assert.equal(group.stale, false)
  const journal = JSON.parse(await fs.readFile(path.join(dir, 'journal.json'), 'utf8'))
  assert.equal(journal.history.length, 1)
  assert.match(await fs.readFile(path.join(dir, 'catalog.md'), 'utf8'), /记忆手账：设计与边界/)
  const files = await fs.readdir(dir)
  assert.deepEqual(files.filter((name) => name.endsWith('.tmp')), [])
})

test('a preview invalidated by a concurrent mark cannot merge', async (t) => {
  const { make } = await workspace(t)
  const store = make()
  await seeded(store)
  const preview = await store.previewMerge({
    cardIds: ['session:s1', 'session:s2'],
    title: '待确认',
    summary: '一旦卡片改变，这份草稿就不算数。',
    tags: [],
  })
  const results = await Promise.allSettled([
    store.setMark('session:s1', 'starred', true),
    store.confirmProposal(preview.id, { title: '待确认', summary: '一旦卡片改变，这份草稿就不算数。', tags: [] }),
  ])
  assert.equal(results[0].status, 'fulfilled')
  assert.equal(results[1].status, 'rejected')
  assert.equal(results[1].reason.code, 'PENDING_STALE')
  const snapshot = await store.getSnapshot()
  assert.equal(snapshot.counts.groups, 0)
  assert.equal(snapshot.pending[0].valid, false)
  assert.equal(snapshot.cards.find((card) => card.id === 'session:s1').starred, true)
})

test('marks and pending decisions persist across restart', async (t) => {
  const { make } = await workspace(t)
  const first = make()
  await seeded(first)
  await first.setMark('session:s3', 'needsReview', true)
  const preview = await first.proposeMerge({
    cardIds: ['session:s1', 'session:s2'],
    title: '来自助手',
    summary: '请你决定是否合并，我没有直接合并。',
    tags: ['设计'],
    reason: '交给用户确认',
  })
  assert.equal(preview.createdBy, 'agent')
  assert.match(preview.note, /等待用户/)
  const second = make()
  const snapshot = await second.init()
  assert.equal(snapshot.cards.find((card) => card.id === 'session:s3').needsReview, true)
  assert.equal(snapshot.pending.length, 1)
  assert.equal(snapshot.pending[0].valid, true)
  await second.rejectProposal(snapshot.pending[0].id)
  assert.equal((await second.getSnapshot()).pending.length, 0)
})

test('dismissing a suggestion hides it but does not merge or delete cards', async (t) => {
  const { make } = await workspace(t)
  const store = make()
  await seeded(store)
  const before = await store.getSnapshot()
  assert.equal(before.suggestions.length, 1)
  const after = await store.dismissSuggestion(before.suggestions[0].cardIds)
  assert.equal(after.suggestions.length, 0)
  assert.equal(after.cards.length, 3)
  assert.equal(after.counts.groups, 0)
})

test('reflections live in their own file and never enter the journal, catalog, or suggestions', async (t) => {
  const { dir, clock, make } = await workspace(t)
  const store = make()
  await seeded(store)
  const before = await store.getSnapshot()
  const note = await store.addReflection({ sessionId: 's1', content: '我觉得这次最要紧的是：批准必须是真的。' })
  assert.equal(note.content, '我觉得这次最要紧的是：批准必须是真的。')
  const reflected = await store.getSnapshot()
  assert.equal(reflected.cards.length, before.cards.length)
  assert.equal(reflected.suggestions.length, before.suggestions.length)
  assert.equal(reflected.reflections.length, 1)
  const journalRaw = await fs.readFile(path.join(dir, 'journal.json'), 'utf8')
  assert.equal(journalRaw.includes('批准必须是真的'), false)
  const notesRaw = await fs.readFile(path.join(dir, 'reflections', 'notes.json'), 'utf8')
  assert.equal(notesRaw.includes('批准必须是真的'), true)
  assert.equal((await fs.readFile(path.join(dir, 'catalog.md'), 'utf8')).includes('批准必须是真的'), false)
  clock.value += 100
  const reopened = make()
  const snapshot = await reopened.init()
  assert.equal(snapshot.reflections.length, 1)
  assert.equal(snapshot.reflections[0].id, note.id)
})

test('a corrupt notes file does not damage or replace the journal', async (t) => {
  const { dir, make } = await workspace(t)
  const store = make()
  await seeded(store)
  const journalBefore = await fs.readFile(path.join(dir, 'journal.json'), 'utf8')
  await fs.mkdir(path.join(dir, 'reflections'), { recursive: true })
  await fs.writeFile(path.join(dir, 'reflections', 'notes.json'), '{"broken"', 'utf8')
  await assert.rejects(store.addReflection({ sessionId: 's1', content: '一条批注' }), (error) => error.code === 'NOTES_CORRUPT')
  assert.equal(await fs.readFile(path.join(dir, 'reflections', 'notes.json'), 'utf8'), '{"broken"')
  assert.equal(await fs.readFile(path.join(dir, 'journal.json'), 'utf8'), journalBefore)
})

test('validation failures do not mutate or write state', async (t) => {
  const { dir, make } = await workspace(t)
  const store = make()
  await seeded(store)
  const journalBefore = await fs.readFile(path.join(dir, 'journal.json'), 'utf8')
  await assert.rejects(store.recordObservation('s1', obs('s1', '', '空标题')), (error) => error.code === 'INVALID_INPUT')
  await assert.rejects(store.previewMerge({ cardIds: ['session:s1'], title: 't', summary: 's' }), (error) => error.code === 'INVALID_INPUT')
  await assert.rejects(store.addReflection({ sessionId: 's1', content: '   ' }), (error) => error.code === 'INVALID_INPUT')
  assert.equal(await fs.readFile(path.join(dir, 'journal.json'), 'utf8'), journalBefore)
})

test('a corrupt notes file does not hide cards or pending decisions from the snapshot', async (t) => {
  const { dir, make } = await workspace(t)
  const store = make()
  await seeded(store)
  const preview = await store.previewMerge({
    cardIds: ['session:s1', 'session:s2'], title: '仍然可见的待确认项', summary: '不能因为批注坏了而消失。', tags: [],
  })
  await fs.mkdir(path.join(dir, 'reflections'), { recursive: true })
  await fs.writeFile(path.join(dir, 'reflections', 'notes.json'), '{broken', 'utf8')
  const snapshot = await store.getSnapshot()
  assert.equal(snapshot.cards.length, 3)
  assert.equal(snapshot.pending.length, 1)
  assert.equal(snapshot.pending[0].id, preview.id)
  assert.deepEqual(snapshot.reflections, [])
  assert.equal(snapshot.reflectionsError.code, 'NOTES_CORRUPT')
  assert.match(snapshot.reflectionsError.message, /批注/)
})

test('notes can still be written when the journal cannot be read, and journal corruption is preserved', async (t) => {
  const { dir, make } = await workspace(t)
  const store = make()
  await seeded(store)
  const journalFile = path.join(dir, 'journal.json')
  const broken = '{"schemaVersion":1,"broken":'
  await fs.writeFile(journalFile, broken, 'utf8')
  await assert.rejects(store.recordObservation('s1', obs('s1', '不应覆盖', '绝不能覆盖损坏的手账。')), (error) => error.code === 'JOURNAL_CORRUPT')
  assert.equal(await fs.readFile(journalFile, 'utf8'), broken)
  const note = await store.addReflection({ sessionId: 's1', content: '即使手账文件坏了，我自己的批注目录仍然能写。' })
  assert.match(note.content, /批注目录/)
})

test('two store instances cannot silently overwrite each other', async (t) => {
  const { dir, make } = await workspace(t)
  const first = make()
  const second = make()
  await first.init()
  await second.init()
  await first.recordObservation('s1', obs('s1', '第一份写入', '这是第一份写入。', ['记忆']))
  await assert.rejects(second.recordObservation('s2', obs('s2', '第二份写入', '这份建立在过期内存上。', ['记忆'])), (error) => error.code === 'JOURNAL_CONFLICT')
  const disk = JSON.parse(await fs.readFile(path.join(dir, 'journal.json'), 'utf8'))
  assert.equal(disk.observations.s1.title, '第一份写入')
  assert.equal(disk.observations.s2, undefined)
})

test('counts.pending reports only valid previews and counts stale ones separately', async (t) => {
  const { make } = await workspace(t)
  const store = make()
  await seeded(store)
  await store.previewMerge({
    cardIds: ['session:s1', 'session:s2'], title: '即将失效', summary: '标记后应转入失效计数。', tags: [],
  })
  assert.equal((await store.getSnapshot()).counts.pending, 1)
  const changed = await store.setMark('session:s1', 'starred', true)
  assert.equal(changed.counts.pending, 0)
  assert.equal(changed.counts.pendingInvalid, 1)
})

test('user tags persist on a card and immediately affect tag lookups after restart', async (t) => {
  const { make } = await workspace(t)
  const first = make()
  await seeded(first)
  await first.setTags('session:s1', ['旅行', '明年'])
  const reopened = make()
  const snapshot = await reopened.init()
  assert.deepEqual(snapshot.cards.find((card) => card.id === 'session:s1').tags, ['旅行', '明年'])
  assert.deepEqual(snapshot.cards.find((card) => card.id === 'session:s2').tags, ['记忆'])
})

test('session memory selection persists and is visible only in that session snapshot', async (t) => {
  const { make } = await workspace(t)
  const first = make()
  await seeded(first)
  const selected = await first.setSelection('viewer', ['session:s1', 'session:s2'])
  assert.deepEqual(selected.selectedCardIds, ['session:s1', 'session:s2'])
  const reopened = make()
  const snapshot = await reopened.getSnapshot('viewer')
  assert.deepEqual(snapshot.selectedCardIds, ['session:s1', 'session:s2'])
  assert.equal((await reopened.getSnapshot('other')).selectedCardIds.length, 0)
  assert.equal('selectedCardIds' in await reopened.getSnapshot(), false)
})

test('deleting a memory card persists without needing any session store operation', async (t) => {
  const { make } = await workspace(t)
  const store = make()
  await seeded(store)
  const after = await store.deleteCard('session:s1')
  assert.deepEqual(after.cards.map((card) => card.id).filter((id) => id === 'session:s1'), [])
  assert.equal(after.cards.length, 2)
  const reopened = make()
  const snapshot = await reopened.init()
  assert.equal(snapshot.cards.some((card) => card.id === 'session:s1'), false)
})

test('backup export and import round-trip cards and notes, clearing pending and selections with a safety copy', async (t) => {
  const { dir, make } = await workspace(t)
  const store = make()
  await seeded(store)
  await store.addReflection({ sessionId: 's1', content: '备份前的一条小批注。' })
  const backup = await store.exportBackup()
  assert.equal(backup.format, BACKUP_FORMAT)
  assert.equal(backup.version, BACKUP_VERSION)
  assert.equal(Object.keys(backup.journal.observations).length, 3)
  assert.equal(backup.reflections.length, 1)
  await store.previewMerge({ cardIds: ['session:s1', 'session:s2'], title: '会被清掉的草稿', summary: '导入后不应存在。', tags: [] })
  await store.setSelection('viewer', ['session:s1'])
  await store.deleteCard('session:s3')
  await store.addReflection({ sessionId: 's3', content: '备份之后新增的批注。' })
  const preview = await store.previewImport(backup)
  assert.equal(preview.backup.cards, 3)
  assert.equal(preview.backup.notes, 1)
  assert.ok(preview.willClear.includes('pending'))
  assert.ok(preview.willClear.includes('selections'))
  const result = await store.importBackup(backup)
  assert.equal(result.snapshot.cards.length, 3)
  assert.equal(result.snapshot.reflections.length, 1)
  assert.equal(result.snapshot.pending.length, 0)
  assert.equal(result.snapshot.selectedCardIds, undefined)
  assert.equal((await store.getSnapshot('viewer')).selectedCardIds.length, 0)
  assert.equal((await fs.stat(result.safetyBackupDir)).isDirectory(), true)
  assert.equal((await fs.readdir(result.safetyBackupDir)).includes('journal.json'), true)
  assert.equal(JSON.parse(await fs.readFile(result.safetyBackupDir + '/journal.json', 'utf8')).observations.s3, undefined)
  const reopened = make()
  const persisted = await reopened.init()
  assert.equal(persisted.cards.length, 3)
  assert.equal(persisted.reflections[0].content, '备份前的一条小批注。')
})

test('an invalid backup is rejected without touching the current journal', async (t) => {
  const { dir, make } = await workspace(t)
  const store = make()
  await seeded(store)
  const before = await fs.readFile(path.join(dir, 'journal.json'), 'utf8')
  await assert.rejects(store.previewImport({ hello: 'world' }), (error) => error.code === 'INVALID_BACKUP')
  await assert.rejects(store.importBackup({ format: BACKUP_FORMAT, version: 999, journal: {}, reflections: [] }), (error) => error.code === 'INVALID_BACKUP')
  assert.equal(await fs.readFile(path.join(dir, 'journal.json'), 'utf8'), before)
})

test('user profile persists, is synchronously readable before init, and round-trips through backups', async (t) => {
  const { dir, make } = await workspace(t)
  const store = make()
  await seeded(store)
  const saved = await store.setProfile('  - 称呼：亲爱的\n- 偏好：先给结论  ')
  assert.equal(saved.profile.content, '- 称呼：亲爱的\n- 偏好：先给结论')
  assert.equal(saved.profile.updatedAt > 0, true)
  assert.equal(saved.profile.updatedBy, 'manual')
  assert.equal(saved.cards.length, 3)
  const reopened = make()
  assert.equal(reopened.getProfileSync().content, '- 称呼：亲爱的\n- 偏好：先给结论')
  const persisted = await reopened.init()
  assert.equal(persisted.profile.content, '- 称呼：亲爱的\n- 偏好：先给结论')
  assert.equal(JSON.parse(await fs.readFile(path.join(dir, 'journal.json'), 'utf8')).profile.content.includes('先给结论'), true)
  const auto = await reopened.updateProfile('- 称呼：亲爱的\n- 偏好：先给结论\n- 补充：自动整理', 'assistant')
  assert.equal(auto.changed, true)
  assert.equal(auto.profile.updatedBy, 'assistant')
  assert.equal((await reopened.updateProfile(auto.profile.content, 'assistant')).changed, false)
  const autoContent = '- 称呼：亲爱的\n- 偏好：先给结论\n- 补充：自动整理'
  const backup = await reopened.exportBackup()
  await reopened.setProfile('改成了别的内容')
  const restored = await reopened.importBackup(backup)
  assert.equal(restored.snapshot.profile.content, autoContent)
  assert.equal(restored.snapshot.profile.updatedBy, 'assistant')
  assert.equal(reopened.getProfileSync().content, autoContent)
  assert.equal(reopened.getProfileSync().updatedBy, 'assistant')
  await assert.rejects(reopened.setProfile('x'.repeat(8001)), (error) => error.code === 'INVALID_INPUT')
  assert.equal(reopened.getProfileSync().content, autoContent)
})
