import test from 'node:test'
import assert from 'node:assert/strict'
import {
  emptyJournal,
  recordObservation,
  createMergeProposal,
  confirmProposal,
  setCardMark,
  createRefreshProposal,
} from '../src/domain.js'
import { renderCatalog } from '../src/catalog.js'

const obs = (sessionId, title, summary, tags = []) => ({ sessionId, title, summary, tags })

function sample() {
  let state = emptyJournal(1000)
  state = recordObservation(state, obs('s1', '记忆手账 <草稿>', '把 `会话` 变成印象卡。', ['设计']), 2000).state
  state = recordObservation(state, obs('s2', '记忆手账的合并', '相近只提示，用户确认才合并。', ['设计', '边界']), 2100).state
  state = recordObservation(state, obs('s3', '番茄汤', '番茄炒出汁再加水。', ['厨房']), 2200).state
  state = recordObservation(state, obs('s4', '没有标签的片段', '只是一个普通的片段。', []), 2300).state
  const preview = createMergeProposal(state, {
    cardIds: ['session:s1', 'session:s2'],
    title: '记忆手账 <主题>',
    summary: '合并 `摘要`，仍然保留所有来源。',
    tags: ['设计'],
    reason: '测试',
    createdBy: 'user',
  }, 3000, 'p1')
  state = confirmProposal(preview.state, {
    proposalId: 'p1',
    title: '记忆手账 <主题>',
    summary: '合并 `摘要`，仍然保留所有来源。',
    tags: ['设计'],
  }, 3100, 'g1').state
  state = setCardMark(state, { cardId: 'group:g1', mark: 'starred', value: true }, 3200)
  return state
}

test('empty catalog says there are no impressions and has zero counts', () => {
  const markdown = renderCatalog(emptyJournal(1000), 1000)
  assert.match(markdown, /^# 记忆大目录/m)
  assert.match(markdown, /0 张卡 · 0 个来源会话 · 0 张重点/)
  assert.match(markdown, /还没有印象/)
  assert.equal(markdown.match(/^### /gm), null)
})

test('catalog puts each active card in one section and uses expected counts', () => {
  const state = sample()
  const markdown = renderCatalog(state, 5000)
  assert.match(markdown, /3 张卡 · 4 个来源会话 · 1 张重点/)
  assert.equal(markdown.match(/^### /gm).length, 3)
  assert.match(markdown, /## 重点\n\n### 记忆手账 &lt;主题&gt;/)
  assert.match(markdown, /## #厨房\n\n### 番茄汤/)
  assert.match(markdown, /## 未分类\n\n### 没有标签的片段/)
  assert.match(markdown, /来源：2/)
  assert.equal(markdown.match(/### 番茄汤/g).length, 1)
  const starredSection = markdown.slice(markdown.indexOf('## 重点'), markdown.indexOf('## #厨房'))
  assert.equal(starredSection.includes('番茄汤'), false)
})

test('catalog escapes raw markdown text from stored content', () => {
  const markdown = renderCatalog(sample(), 5000)
  assert.equal(markdown.includes('<草稿>'), false)
  assert.equal(markdown.includes('<主题>'), false)
  assert.equal(markdown.includes('把 `会话`'), false)
  assert.match(markdown, /&lt;主题&gt;/)
  assert.match(markdown, /&#96;摘要&#96;/)
})

test('catalog marks stale sources and pending review flags visibly', () => {
  let state = sample()
  state = recordObservation(state, obs('s1', '记忆手账 <草稿>', '来源后来多了一段总结。', ['设计']), 6000).state
  state = setCardMark(state, { cardId: 'session:s3', mark: 'needsReview', value: true }, 6100)
  const markdown = renderCatalog(state, 7000)
  assert.match(markdown, /来源有新总结，等待你确认更新/)
  assert.match(markdown, /待整理/)
  assert.match(markdown, /1 张来源待更新/)
})
