import test from 'node:test'
import assert from 'node:assert/strict'
import {
  SCHEMA_VERSION,
  PENDING_TTL_MS,
  emptyJournal,
  validateJournal,
  recordObservation,
  listCards,
  createMergeProposal,
  createRefreshProposal,
  confirmProposal,
  rejectProposal,
  setCardMark,
  dismissSuggestion,
  pendingViews,
  mergeDraft,
  setCardTags,
  setSessionSelection,
  selectedCardIds,
  MAX_SESSION_SELECTION,
  deleteCard,
  cleanProfileContent,
  setProfile,
  MAX_PROFILE,
  JournalError,
} from '../src/domain.js'

const input = (overrides = {}) => ({
  sessionId: 's1',
  title: '记忆手账',
  summary: '把每个会话整理成一张印象卡，合并前先征求同意。',
  tags: ['#设计', '设计', '记忆'],
  ...overrides,
})

function seeded() {
  let state = emptyJournal(1000)
  state = recordObservation(state, input(), 2000).state
  state = recordObservation(state, input({
    sessionId: 's2',
    title: '记忆手账的合并边界',
    summary: '相近的印象只是提示，必须用户确认后才能合并，原总结保留。',
    tags: ['设计', '边界'],
  }), 2100).state
  state = recordObservation(state, input({
    sessionId: 's3',
    title: '一道番茄汤',
    summary: '番茄先炒出汁，再加水慢慢煮。',
    tags: ['厨房'],
  }), 2200).state
  return state
}

function mergePair(state, ids = ['session:s1', 'session:s2'], now = 3000, id = 'p1') {
  const draft = {
    cardIds: ids,
    title: '记忆手账：设计与边界',
    summary: '每个会话一张印象，相近只提示，用户确认才合并。',
    tags: ['设计', '边界'],
    reason: '测试合并',
    createdBy: 'user',
  }
  const created = createMergeProposal(state, draft, now, id)
  const confirmed = confirmProposal(created.state, {
    proposalId: id,
    title: draft.title,
    summary: draft.summary,
    tags: draft.tags,
  }, now + 10, 'g1')
  return { draft, created, confirmed, state: confirmed.state }
}

test('emptyJournal starts at schema version 1 with no cards', () => {
  const state = emptyJournal(100)
  assert.equal(state.schemaVersion, SCHEMA_VERSION)
  assert.equal(state.revision, 0)
  assert.deepEqual(listCards(state), [])
})

test('recording a session creates one normalized impression', () => {
  const result = recordObservation(emptyJournal(1000), input(), 2000)
  const card = listCards(result.state)[0]
  assert.equal(result.created, true)
  assert.equal(result.changed, true)
  assert.equal(card.id, 'session:s1')
  assert.equal(card.kind, 'session')
  assert.equal(card.sourceCount, 1)
  assert.equal(card.createdAt, 2000)
  assert.deepEqual(card.tags, ['设计', '记忆'])
})

test('the same content is idempotent and does not bump updatedAt', () => {
  const first = recordObservation(emptyJournal(1000), input(), 2000)
  const second = recordObservation(first.state, input({ tags: ['设计', '记忆'] }), 5000)
  assert.equal(second.changed, false)
  assert.equal(second.created, false)
  assert.equal(second.state, first.state)
  assert.equal(listCards(second.state).length, 1)
  assert.equal(listCards(second.state)[0].updatedAt, 2000)
})

test('updating a session replaces its content but preserves identity and user marks', () => {
  let state = recordObservation(emptyJournal(1000), input(), 2000).state
  state = setCardMark(state, { cardId: 'session:s1', mark: 'starred', value: true }, 2500)
  const updated = recordObservation(state, input({ title: '新的标题', summary: '补全后的总结。' }), 3000)
  assert.equal(updated.created, false)
  assert.equal(updated.changed, true)
  const card = listCards(updated.state)[0]
  assert.equal(listCards(updated.state).length, 1)
  assert.equal(card.title, '新的标题')
  assert.equal(card.createdAt, 2000)
  assert.equal(card.updatedAt, 3000)
  assert.equal(card.starred, true)
})

test('a preview creates a pending proposal without creating a group', () => {
  const state = seeded()
  const draft = mergeDraft(listCards(state).slice(0, 2), '测试合并')
  const created = createMergeProposal(state, {
    cardIds: ['session:s1', 'session:s2'],
    ...draft,
    createdBy: 'user',
  }, 3000, 'p1')
  assert.equal(created.state.groups.length, 0)
  assert.equal(created.state.pending.length, 1)
  assert.equal(created.proposal.type, 'merge')
  assert.match(created.proposal.summary, /记忆手账的合并边界/)
})

test('confirming a merge preserves every source snapshot and hides member singles', () => {
  const result = mergePair(seeded())
  const state = result.state
  const cards = listCards(state)
  assert.equal(state.groups.length, 1)
  assert.equal(state.observations.s1.summary, input().summary)
  assert.equal(state.observations.s2.summary, '相近的印象只是提示，必须用户确认后才能合并，原总结保留。')
  assert.equal(state.history.length, 1)
  assert.equal(state.history[0].beforeGroups.length, 0)
  assert.equal(state.history[0].afterGroup.id, 'g1')
  assert.equal(state.pending.length, 0)
  const group = cards.find((card) => card.id === 'group:g1')
  assert.equal(group.sourceCount, 2)
  assert.deepEqual(group.members.map((member) => member.sessionId), ['s1', 's2'])
  assert.deepEqual(cards.map((card) => card.id).sort(), ['group:g1', 'session:s3'])
})

test('merging a group with a single makes a union without duplicate sources', () => {
  const first = mergePair(seeded())
  const before = first.state.observations.s3
  const created = createMergeProposal(first.state, {
    cardIds: ['group:g1', 'session:s3'],
    title: '所有记忆',
    summary: '合并三份来源的总主题。',
    tags: ['全部'],
    reason: '手动选择',
    createdBy: 'user',
  }, 4000, 'p2')
  const confirmed = confirmProposal(created.state, {
    proposalId: 'p2',
    title: '所有记忆',
    summary: '合并三份来源的总主题。',
    tags: ['全部'],
  }, 4100, 'g2')
  assert.equal(confirmed.state.groups.length, 1)
  assert.equal(confirmed.state.groups[0].id, 'g2')
  assert.deepEqual(confirmed.state.groups[0].members.map((member) => member.sessionId), ['s1', 's2', 's3'])
  assert.deepEqual(confirmed.state.observations.s3, before)
  assert.equal(confirmed.state.observations.s1.updatedAt, 2000)
  assert.equal(confirmed.state.history.length, 2)
  assert.equal(confirmed.state.history[1].beforeGroups.length, 1)
})

test('merging a stale group never pulls a newer unconfirmed observation', () => {
  const first = mergePair(seeded())
  const newer = '这是尚未确认带入主题的新总结。'
  const updated = recordObservation(first.state, input({ summary: newer }), 5000).state
  const group = listCards(updated).find((card) => card.id === 'group:g1')
  assert.equal(group.stale, true)
  assert.equal(group.members.find((member) => member.sessionId === 's1').summary, input().summary)
  const created = createMergeProposal(updated, {
    cardIds: ['group:g1', 'session:s3'],
    title: '仍然使用已确认快照',
    summary: '本次合并不能顺带刷新旧来源。',
    tags: [],
    reason: '手动选择',
    createdBy: 'user',
  }, 6000, 'p2')
  const pending = pendingViews(created.state, 6000)[0]
  assert.equal(pending.sources.find((source) => source.id === 'group:g1').members[0].summary, input().summary)
  const confirmed = confirmProposal(created.state, {
    proposalId: 'p2',
    title: '仍然使用已确认快照',
    summary: '本次合并不能顺带刷新旧来源。',
    tags: [],
  }, 6100, 'g2')
  const merged = confirmed.state.groups[0]
  assert.equal(merged.members.find((member) => member.sessionId === 's1').summary, input().summary)
  const mergedView = listCards(confirmed.state)[0]
  assert.equal(mergedView.stale, true)
  assert.equal(confirmed.state.observations.s1.summary, newer)
})

test('refreshing a group keeps its confirmed prose by default and updates snapshots only on confirm', () => {
  const first = mergePair(seeded())
  const newer = '来源有了更完整的新总结，但不能在刷新确认前改变主题。'
  const updated = recordObservation(first.state, input({ summary: newer }), 5000).state
  const preview = createRefreshProposal(updated, { groupCardId: 'group:g1', createdBy: 'user' }, 6000, 'p3')
  const proposal = preview.proposal
  assert.equal(proposal.title, '记忆手账：设计与边界')
  assert.equal(proposal.summary, '每个会话一张印象，相近只提示，用户确认才合并。')
  assert.deepEqual(proposal.tags, ['设计', '边界'])
  assert.equal(listCards(preview.state).find((card) => card.id === 'group:g1').members[0].summary, input().summary)
  const confirmed = confirmProposal(preview.state, {
    proposalId: 'p3',
    title: proposal.title,
    summary: proposal.summary,
    tags: proposal.tags,
  }, 6100, 'unused')
  const group = listCards(confirmed.state)[0]
  assert.equal(group.title, '记忆手账：设计与边界')
  assert.equal(group.summary, '每个会话一张印象，相近只提示，用户确认才合并。')
  assert.equal(group.members[0].summary, newer)
  assert.equal(group.stale, false)
  assert.equal(confirmed.state.observations.s1.summary, newer)
})

test('an invalidated merge preview is rejected and changes nothing', () => {
  const state = seeded()
  const created = createMergeProposal(state, {
    cardIds: ['session:s1', 'session:s2'],
    title: '编辑前',
    summary: '尚未确认的草稿。',
    tags: [],
    reason: '测试',
    createdBy: 'user',
  }, 3000, 'p1')
  const marked = setCardMark(created.state, {
    cardId: 'session:s1', mark: 'starred', value: true,
  }, 3100)
  assert.throws(() => confirmProposal(marked, {
    proposalId: 'p1', title: '编辑前', summary: '尚未确认的草稿。', tags: [],
  }, 3200, 'g1'), (error) => error instanceof JournalError && error.code === 'PENDING_STALE')
  assert.equal(marked.groups.length, 0)
})

test('a consumed or rejected proposal cannot be replayed', () => {
  const state = seeded()
  const created = createMergeProposal(state, {
    cardIds: ['session:s1', 'session:s2'],
    title: '不可重放',
    summary: '一次批准只生效一次。',
    tags: [],
    reason: '测试',
    createdBy: 'user',
  }, 3000, 'p1')
  const confirmed = confirmProposal(created.state, {
    proposalId: 'p1', title: '不可重放', summary: '一次批准只生效一次。', tags: [],
  }, 3100, 'g1')
  assert.throws(() => confirmProposal(confirmed.state, {
    proposalId: 'p1', title: '不可重放', summary: '一次批准只生效一次。', tags: [],
  }, 3200, 'g2'), (error) => error.code === 'PENDING_MISSING')
  const rejected = rejectProposal(created.state, 'p1', 3100)
  assert.equal(rejected.pending.length, 0)
  assert.throws(() => confirmProposal(rejected, {
    proposalId: 'p1', title: '不可重放', summary: '一次批准只生效一次。', tags: [],
  }, 3200, 'g2'), (error) => error.code === 'PENDING_MISSING')
})

test('pending previews expire after the TTL', () => {
  const state = seeded()
  const created = createMergeProposal(state, {
    cardIds: ['session:s1', 'session:s2'],
    title: '过期草稿',
    summary: '超过一天就不算数。',
    tags: [],
    reason: '测试',
    createdBy: 'user',
  }, 3000, 'p1')
  assert.throws(() => confirmProposal(created.state, {
    proposalId: 'p1', title: '过期草稿', summary: '超过一天就不算数。', tags: [],
  }, 3000 + PENDING_TTL_MS + 1, 'g1'), (error) => error.code === 'PENDING_EXPIRED')
})

test('marks mutate only the chosen card and do not touch original observations for groups', () => {
  const first = mergePair(seeded())
  const marked = setCardMark(first.state, {
    cardId: 'group:g1', mark: 'needsReview', value: true,
  }, 5000)
  const group = listCards(marked).find((card) => card.id === 'group:g1')
  assert.equal(group.needsReview, true)
  assert.equal(marked.observations.s1.needsReview, false)
  assert.equal(marked.observations.s2.needsReview, false)
})

test('dismissSuggestion records one unordered pair', () => {
  const state = dismissSuggestion(seeded(), ['session:s2', 'session:s1'], 3000)
  assert.deepEqual(state.dismissed, [['session:s1', 'session:s2']])
})

test('input validation fails loudly without returning a partial state', () => {
  const state = emptyJournal(1)
  assert.throws(() => recordObservation(state, input({ title: '   ' }), 2), (error) => error.code === 'INVALID_INPUT')
  assert.throws(() => recordObservation(state, input({ title: 'x'.repeat(121) }), 2), (error) => error.code === 'INVALID_INPUT')
  assert.throws(() => recordObservation(state, input({ summary: 'x'.repeat(2001) }), 2), (error) => error.code === 'INVALID_INPUT')
  assert.throws(() => recordObservation(state, input({ tags: Array.from({ length: 9 }, (_, i) => `t${i}`) }), 2), (error) => error.code === 'INVALID_INPUT')
  assert.throws(() => recordObservation(state, input({ tags: ['x'.repeat(25)] }), 2), (error) => error.code === 'INVALID_INPUT')
  assert.equal(state.revision, 0)
})

test('a merge needs at least two distinct existing cards', () => {
  const state = seeded()
  const draft = { title: 't', summary: 's', tags: [], reason: '', createdBy: 'user' }
  assert.throws(() => createMergeProposal(state, { ...draft, cardIds: ['session:s1'] }, 3000, 'p'), (error) => error.code === 'INVALID_INPUT')
  assert.throws(() => createMergeProposal(state, { ...draft, cardIds: ['session:s1', 'session:s1'] }, 3000, 'p'), (error) => error.code === 'INVALID_INPUT')
  assert.throws(() => createMergeProposal(state, { ...draft, cardIds: ['session:s1', 'session:nope'] }, 3000, 'p'), (error) => error.code === 'CARD_NOT_FOUND')
})

test('journal validation rejects wrong versions, duplicate group membership, and dangling pending proposals', () => {
  assert.throws(() => validateJournal({ ...emptyJournal(1), schemaVersion: 2 }), (error) => error.code === 'JOURNAL_INVALID')
  const merged = mergePair(seeded()).state
  const duplicate = structuredClone(merged)
  duplicate.groups.push({ ...duplicate.groups[0], id: 'g9' })
  assert.throws(() => validateJournal(duplicate), (error) => error.code === 'JOURNAL_INVALID')
  const dangling = structuredClone(merged)
  dangling.pending.push({ id: 'p9', type: 'merge', cardIds: ['session:s1', 'session:s2'] })
  assert.throws(() => validateJournal(dangling), (error) => error.code === 'JOURNAL_INVALID')
})

test('mergeDraft joins distinct titles and unions tags', () => {
  const cards = listCards(seeded())
  const draft = mergeDraft([cards[0], cards[1]], '来自相似建议')
  assert.match(draft.title, /记忆手账/)
  assert.deepEqual(draft.tags.sort(), ['设计', '记忆', '边界'].sort())
  assert.equal(draft.reason, '来自相似建议')
  assert.ok(draft.summary.length <= 2000)
})

test('a grouped source session cannot be proposed or confirmed as an active single card again', () => {
  const first = mergePair(seeded())
  const draft = {
    title: '非法重复', summary: '同一会话不能被收进两个主题。', tags: [], reason: '', createdBy: 'user',
  }
  assert.throws(() => createMergeProposal(first.state, {
    ...draft, cardIds: ['session:s1', 'session:s3'],
  }, 5000, 'p2'), (error) => error.code === 'CARD_NOT_FOUND')
})

test('overlapping previews are cleaned when a merge consumes their cards, keeping the journal valid', () => {
  const state = seeded()
  const first = createMergeProposal(state, {
    cardIds: ['session:s1', 'session:s2'],
    title: '先放着', summary: '稍后可能已经失效。', tags: [], reason: '', createdBy: 'user',
  }, 3000, 'pA')
  const second = createMergeProposal(first.state, {
    cardIds: ['session:s1', 'session:s3'],
    title: '先确认这一份', summary: '会把 s1 收进主题。', tags: [], reason: '', createdBy: 'agent',
  }, 3100, 'pB')
  const confirmed = confirmProposal(second.state, {
    proposalId: 'pB', title: '先确认这一份', summary: '会把 s1 收进主题。', tags: [],
  }, 3200, 'gB')
  assert.deepEqual(confirmed.state.pending, [])
  assert.equal(confirmed.state.groups.length, 1)
  assert.equal(validateJournal(confirmed.state).schemaVersion, 1)
  assert.throws(() => confirmProposal(confirmed.state, {
    proposalId: 'pA', title: '先放着', summary: '稍后可能已经失效。', tags: [],
  }, 3300, 'gA'), (error) => error.code === 'PENDING_MISSING')
})

test('re-previewing the same cards mints a new id so an old dialog cannot approve the new snapshot', () => {
  const state = seeded()
  const first = createMergeProposal(state, {
    cardIds: ['session:s1', 'session:s2'],
    title: '第一份预览', summary: '基于旧总结。', tags: [], reason: '', createdBy: 'user',
  }, 3000, 'p1')
  const newer = '这个新总结出现在第二份预览里，旧的确认不能采纳它。'
  const updated = recordObservation(first.state, input({ summary: newer }), 3100).state
  const second = createMergeProposal(updated, {
    cardIds: ['session:s1', 'session:s2'],
    title: '第二份预览', summary: '基于新总结。', tags: [], reason: '', createdBy: 'user',
  }, 3200, 'p2')
  assert.equal(second.proposal.id, 'p2')
  assert.equal(second.state.pending.length, 1)
  assert.equal(second.state.pending[0].id, 'p2')
  assert.throws(() => confirmProposal(second.state, {
    proposalId: 'p1', title: '第一份预览', summary: '基于旧总结。', tags: [],
  }, 3300, 'g1'), (error) => error.code === 'PENDING_MISSING')
  const confirmed = confirmProposal(second.state, {
    proposalId: 'p2', title: '第二份预览', summary: '基于新总结。', tags: [],
  }, 3400, 'g1')
  assert.equal(confirmed.state.groups[0].members.find((member) => member.sessionId === 's1').summary, newer)
})

test('a pending refresh targeting a group is removed when a merge consumes that group', () => {
  const first = mergePair(seeded())
  const refresh = createRefreshProposal(first.state, { groupCardId: 'group:g1', createdBy: 'user' }, 4000, 'pR')
  const merge = createMergeProposal(refresh.state, {
    cardIds: ['group:g1', 'session:s3'],
    title: '消费掉 g1 的合并', summary: 'g1 和 s3 成为一个新主题。', tags: [], reason: '', createdBy: 'user',
  }, 5000, 'pM')
  const confirmed = confirmProposal(merge.state, {
    proposalId: 'pM', title: '消费掉 g1 的合并', summary: 'g1 和 s3 成为一个新主题。', tags: [],
  }, 6000, 'g2')
  assert.equal(confirmed.state.pending.length, 0)
  assert.equal(validateJournal(confirmed.state).schemaVersion, 1)
  assert.throws(() => confirmProposal(confirmed.state, {
    proposalId: 'pR', title: '旧更新稿', summary: '目标组已被合并。', tags: [],
  }, 7000, 'unused'), (error) => error.code === 'PENDING_MISSING')
})

test('a refresh preview carries the exact incoming member summaries that confirm will adopt', () => {
  const first = mergePair(seeded())
  const newer = '这是将要进入更新稿的新总结，必须在确认前给用户看到。'
  const updated = recordObservation(first.state, input({ summary: newer }), 5000).state
  const preview = createRefreshProposal(updated, { groupCardId: 'group:g1', createdBy: 'user' }, 6000, 'p3')
  assert.equal(preview.proposal.sources[0].members[0].summary, input().summary)
  assert.equal(preview.proposal.refreshMembers.find((member) => member.sessionId === 's1').summary, newer)
  const another = recordObservation(preview.state, input({ summary: '预览之后又变了。' }), 7000).state
  assert.throws(() => confirmProposal(another, {
    proposalId: 'p3', title: preview.proposal.title, summary: preview.proposal.summary, tags: preview.proposal.tags,
  }, 8000, 'unused'), (error) => error.code === 'PENDING_STALE')
  const confirmed = confirmProposal(preview.state, {
    proposalId: 'p3', title: preview.proposal.title, summary: preview.proposal.summary, tags: preview.proposal.tags,
  }, 8000, 'unused')
  assert.equal(confirmed.state.groups[0].members.find((member) => member.sessionId === 's1').summary, newer)
})

test('reserved object keys are rejected as session ids', () => {
  for (const sessionId of ['__proto__', 'constructor', 'prototype']) {
    assert.throws(() => recordObservation(emptyJournal(1), input({ sessionId }), 2), (error) => error.code === 'INVALID_INPUT')
  }
})

test('a user can retag a single impression without changing its text, source, or marks', () => {
  let state = seeded()
  state = setCardMark(state, { cardId: 'session:s1', mark: 'starred', value: true }, 2300)
  const before = state.observations.s1
  const next = setCardTags(state, { cardId: 'session:s1', tags: ['新标签', '设计'] }, 4000)
  const card = listCards(next).find((item) => item.id === 'session:s1')
  assert.deepEqual(card.tags, ['新标签', '设计'])
  assert.equal(card.title, before.title)
  assert.equal(card.summary, before.summary)
  assert.equal(card.starred, true)
  assert.equal(next.observations.s1.updatedAt, 4000)
  assert.equal(setCardTags(next, { cardId: 'session:s1', tags: ['新标签', '设计'] }, 5000), next)
})

test('retagging a merged theme never edits its source observations', () => {
  const first = mergePair(seeded())
  const next = setCardTags(first.state, { cardId: 'group:g1', tags: ['归档', '关系'] }, 5000)
  const group = listCards(next).find((card) => card.id === 'group:g1')
  assert.deepEqual(group.tags, ['归档', '关系'])
  assert.deepEqual(next.observations.s1.tags, ['设计', '记忆'])
  assert.equal(next.observations.s1.summary, input().summary)
})

test('retagging invalidates a pending merge preview and refuses bad tags', () => {
  const state = seeded()
  const opened = createMergeProposal(state, {
    cardIds: ['session:s1', 'session:s2'], title: '标签修改前', summary: '修改标签后应失效。',
    tags: [], reason: '', createdBy: 'user',
  }, 3000, 'p1')
  const retagged = setCardTags(opened.state, { cardId: 'session:s1', tags: ['设计', '重新整理'] }, 4000)
  assert.equal(pendingViews(retagged, 4000)[0].valid, false)
  assert.throws(() => confirmProposal(retagged, {
    proposalId: 'p1', title: '标签修改前', summary: '修改标签后应失效。', tags: [],
  }, 5000, 'g1'), (error) => error.code === 'PENDING_STALE')
  assert.throws(() => setCardTags(state, { cardId: 'session:s1', tags: Array.from({ length: 9 }, (_, i) => `t${i}`) }, 4000), (error) => error.code === 'INVALID_INPUT')
  assert.throws(() => setCardTags(state, { cardId: 'session:s1', tags: ['x'.repeat(25)] }, 4000), (error) => error.code === 'INVALID_INPUT')
})

test('a session starts with no selected memories and can opt in current cards only', () => {
  const state = seeded()
  assert.deepEqual(state.selections, {})
  assert.deepEqual(selectedCardIds(state, 'viewer'), [])
  const picked = setSessionSelection(state, { sessionId: 'viewer', cardIds: ['session:s1', 'session:s3'] }, 4000)
  assert.deepEqual(selectedCardIds(picked, 'viewer'), ['session:s1', 'session:s3'])
  assert.deepEqual(selectedCardIds(picked, 'someone-else'), [])
  const cleared = setSessionSelection(picked, { sessionId: 'viewer', cardIds: [] }, 5000)
  assert.deepEqual(selectedCardIds(cleared, 'viewer'), [])
  assert.equal(cleared.selections.viewer, undefined)
})

test('session selection rejects grouped source cards and caps its size', () => {
  const first = mergePair(seeded())
  assert.throws(() => setSessionSelection(first.state, { sessionId: 'viewer', cardIds: ['session:s1'] }, 5000), (error) => error.code === 'CARD_NOT_FOUND')
  let crowded = emptyJournal(1000)
  const many = []
  for (let index = 0; index <= MAX_SESSION_SELECTION; index++) {
    const sessionId = `bulk-${index}`
    crowded = recordObservation(crowded, input({ sessionId, title: `批量 ${index}`, summary: `第 ${index} 条用来测试上限。` }), 2000 + index).state
    many.push(`session:${sessionId}`)
  }
  assert.throws(() => setSessionSelection(crowded, { sessionId: 'viewer', cardIds: many }, 4000), (error) => error.code === 'INVALID_INPUT')
})

test('merging selected cards remaps that session to the new theme instead of leaking the old singles', () => {
  let state = seeded()
  state = setSessionSelection(state, { sessionId: 'viewer', cardIds: ['session:s1', 'session:s3'] }, 2500)
  const merged = mergePair(state)
  assert.deepEqual(selectedCardIds(merged.state, 'viewer'), ['session:s3', 'group:g1'])
  const onlyOne = mergePair(setSessionSelection(seeded(), { sessionId: 'viewer', cardIds: ['session:s1'] }, 2500))
  assert.deepEqual(selectedCardIds(onlyOne.state, 'viewer'), ['group:g1'])
})

test('journals saved before session selection existed remain loadable', () => {
  const old = emptyJournal(1)
  delete old.selections
  const validated = validateJournal(old)
  assert.deepEqual(validated.selections, {})
})

test('deleting a single memory removes the impression, selections, and pending drafts but never touches a session log', () => {
  let state = seeded()
  state = setSessionSelection(state, { sessionId: 'viewer', cardIds: ['session:s1', 'session:s3'] }, 2500)
  const opened = createMergeProposal(state, {
    cardIds: ['session:s1', 'session:s2'], title: '将被清理', summary: '删除单卡后不应残留。', tags: [], reason: '', createdBy: 'user',
  }, 3000, 'p1')
  const after = deleteCard(opened.state, { cardId: 'session:s1' }, 4000)
  assert.equal(after.observations.s1, undefined)
  assert.equal(after.observations.s2.sessionId, 's2')
  assert.deepEqual(selectedCardIds(after, 'viewer'), ['session:s3'])
  assert.deepEqual(after.pending, [])
  assert.equal(after.deletedSessions.s1, 4000)
  assert.equal(validateJournal(after).schemaVersion, 1)
  const revived = recordObservation(after, input({ sessionId: 's1', title: '重新记下', summary: '用户后来选择再次记录。' }), 5000)
  assert.equal(revived.state.deletedSessions.s1, undefined)
})

test('deleting a merged theme removes the theme and all member impressions', () => {
  let state = mergePair(seeded()).state
  state = setSessionSelection(state, { sessionId: 'viewer', cardIds: ['group:g1'] }, 4000)
  state = createRefreshProposal(state, { groupCardId: 'group:g1', createdBy: 'user' }, 4100, 'pR').state
  const after = deleteCard(state, { cardId: 'group:g1' }, 5000)
  assert.equal(after.groups.length, 0)
  assert.equal(after.observations.s1, undefined)
  assert.equal(after.observations.s2, undefined)
  assert.deepEqual(listCards(after).map((card) => card.id), ['session:s3'])
  assert.deepEqual(after.selections, {})
  assert.deepEqual(after.pending, [])
  assert.equal(after.deletedSessions.s1, 5000)
  assert.equal(after.deletedSessions.s2, 5000)
})

test('user profile normalizes line endings, trims edges, rejects invalid input, and is versioned in the journal', () => {
  assert.equal(cleanProfileContent('  称呼：亲爱的\r\n\r\n偏好：简洁  '), '称呼：亲爱的\n\n偏好：简洁')
  assert.equal(cleanProfileContent('   '), '')
  assert.throws(() => cleanProfileContent(null), (error) => error.code === 'INVALID_INPUT')
  assert.throws(() => cleanProfileContent('x'.repeat(MAX_PROFILE + 1)), (error) => error.code === 'INVALID_INPUT')
  const before = seeded()
  const next = setProfile(before, '  - 称呼：亲爱的\n- 沟通：先给结论  ', 5000)
  assert.equal(next.profile.content, '- 称呼：亲爱的\n- 沟通：先给结论')
  assert.equal(next.profile.updatedAt, 5000)
  assert.equal(next.profile.updatedBy, 'manual')
  assert.equal(next.revision, before.revision + 1)
  assert.equal(setProfile(next, '- 称呼：亲爱的\n- 沟通：先给结论', 6000), next)
  const auto = setProfile(next, '- 称呼：亲爱的\n- 沟通：先给结论\n- 新稳定偏好：本地优先', 7000, 'assistant')
  assert.equal(auto.profile.updatedBy, 'assistant')
  assert.throws(() => setProfile(next, '内容', 8000, 'system'), (error) => error.code === 'INVALID_INPUT')
  assert.equal(validateJournal(next).profile.content.includes('先给结论'), true)
  assert.equal(validateJournal(next).observations.s1.title, before.observations.s1.title)
})

test('journals and imported backups from before user profiles default to an empty profile', () => {
  const legacy = emptyJournal(1000)
  delete legacy.profile
  assert.deepEqual(validateJournal(legacy).profile, { content: '', updatedAt: 0, updatedBy: 'manual' })
  const bad = emptyJournal(1000)
  bad.profile = { content: 5, updatedAt: 0 }
  assert.throws(() => validateJournal(bad), (error) => error.code === 'JOURNAL_INVALID')
})
