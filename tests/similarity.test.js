import test from 'node:test'
import assert from 'node:assert/strict'
import { scoreSimilarity, computeSuggestions } from '../src/similarity.js'

function card(id, title, summary, tags = []) {
  return { id, title, summary, tags }
}

const a = card('a', '记忆手账怎么合并', '每个会话总结成一张印象卡，相近的卡片先提示，由用户确认再合并。', ['记忆', '产品'])
const close = card('b', '记忆手账的合并方式', '每个会话只有一张印象卡，相似的卡片合并前先提醒用户确认。', ['记忆'])
const far = card('c', '番茄汤的做法', '番茄先炒出汁，再加水慢慢炖。', ['厨房'])

test('identical cards score one', () => {
  assert.equal(scoreSimilarity(a, { ...a }), 1)
})

test('similar cards score above unrelated cards and empty cards are safe', () => {
  const similar = scoreSimilarity(a, close)
  const unrelated = scoreSimilarity(a, far)
  assert.ok(similar > unrelated)
  assert.ok(similar > 0.25)
  assert.ok(unrelated < 0.2)
  assert.equal(scoreSimilarity(card('x', '', '', []), card('y', '', '', [])), 0)
})

test('shared tags add a bounded bonus without overwhelming text', () => {
  const base = scoreSimilarity(a, { ...close, tags: [] })
  const withTag = scoreSimilarity(a, { ...close, tags: ['记忆'] })
  assert.ok(withTag > base)
  assert.ok(withTag <= 1)
  assert.equal(scoreSimilarity(card('x', '', '', ['共同']), card('y', '', '', ['共同'])), 0.12)
})

test('suggestions are score-sorted, disjoint, bounded, and omit dismissed pairs', () => {
  const cards = [a, close, far, card('d', '另一张关于记忆手账的卡', '把印象卡合并成主题，由用户确认。')]
  const suggestions = computeSuggestions(cards, [], 0.2, 2)
  assert.ok(suggestions.length > 0)
  assert.ok(suggestions.length <= 2)
  for (let i = 0; i < suggestions.length; i++) {
    if (i > 0) assert.ok(suggestions[i - 1].score >= suggestions[i].score)
    const ids = suggestions[i].cardIds
    assert.equal(ids.length, 2)
    assert.notEqual(ids[0], ids[1])
  }
  const seen = new Set()
  for (const suggestion of suggestions) {
    for (const id of suggestion.cardIds) {
      assert.equal(seen.has(id), false)
      seen.add(id)
    }
  }
  const dismissed = suggestions.length ? [suggestions[0].cardIds] : []
  const after = computeSuggestions(cards, dismissed, 0.2, 10)
  if (suggestions.length) assert.equal(after.some((s) => s.key === suggestions[0].key), false)
})

test('suggestions respect the threshold and handle no candidates', () => {
  assert.deepEqual(computeSuggestions([a], [], 0.1), [])
  assert.deepEqual(computeSuggestions([a, far], [], 0.99), [])
})
