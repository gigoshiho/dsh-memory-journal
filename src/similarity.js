const CJK_RUN = /[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]+/gu
const LATIN_WORD = /[a-z0-9]+/g

function normalizeText(value) {
  return String(value ?? '').normalize('NFKC').toLowerCase()
}

function addCount(map, key, amount = 1) {
  map.set(key, (map.get(key) ?? 0) + amount)
}

/** Weighted token bag: CJK bigrams plus Latin/digit words. */
export function tokenize(text) {
  const normalized = normalizeText(text)
  const bag = new Map()
  for (const run of normalized.match(CJK_RUN) ?? []) {
    if (run.length === 1) {
      addCount(bag, `c:${run}`)
      continue
    }
    for (let i = 0; i < run.length - 1; i++) addCount(bag, `c:${run.slice(i, i + 2)}`)
  }
  for (const word of normalized.match(LATIN_WORD) ?? []) {
    if (word.length >= 2) addCount(bag, `w:${word}`)
  }
  return bag
}

function cosine(left, right) {
  if (left.size === 0 || right.size === 0) return 0
  let dot = 0
  let leftNorm = 0
  let rightNorm = 0
  for (const [token, count] of left) {
    leftNorm += count * count
    const other = right.get(token)
    if (other !== undefined) dot += count * other
  }
  for (const count of right.values()) rightNorm += count * count
  if (leftNorm === 0 || rightNorm === 0) return 0
  return dot / Math.sqrt(leftNorm * rightNorm)
}

function normalizedTags(card) {
  return [...new Set((Array.isArray(card.tags) ? card.tags : [])
    .map((tag) => normalizeText(tag).trim())
    .filter(Boolean))]
}

export function sharedTags(cardA, cardB) {
  const right = new Set(normalizedTags(cardB))
  return normalizedTags(cardA).filter((tag) => right.has(tag))
}

function prepare(card) {
  const tokens = tokenize(`${card?.title ?? ''} ${card?.summary ?? ''}`)
  const tags = normalizedTags(card)
  return { tokens, tags, tagSet: new Set(tags) }
}

function scorePrepared(left, right) {
  const textScore = cosine(left.tokens, right.tokens)
  const tagsA = left.tags
  const tagsB = right.tags
  let tagBonus = 0
  if (tagsA.length > 0 && tagsB.length > 0) {
    const union = new Set([...tagsA, ...tagsB]).size
    const shared = tagsA.filter((tag) => right.tagSet.has(tag)).length
    tagBonus = 0.12 * (shared / union)
  }
  return Math.max(0, Math.min(1, textScore + tagBonus))
}

/** Text cosine plus a small, bounded tag bonus. Missing text is safe and yields zero. */
export function scoreSimilarity(cardA, cardB) {
  return scorePrepared(prepare(cardA), prepare(cardB))
}

export function pairKey(cardIds) {
  return [...cardIds].sort().join('|')
}

/**
 * Pick high-scoring, pairwise-disjoint suggestions. Suggestions are only clues;
 * nothing here mutates cards or approves a merge.
 */
export function computeSuggestions(cards, dismissed = [], threshold = 0.45, max = 6) {
  const input = Array.isArray(cards) ? cards : []
  if (input.length < 2 || !Number.isFinite(max) || max <= 0) return []
  const skipped = new Set((Array.isArray(dismissed) ? dismissed : [])
    .filter((pair) => Array.isArray(pair) && pair.length === 2)
    .map((pair) => pairKey(pair.map(String))))
  const candidates = []
  const prepared = input.map(prepare)
  for (let i = 0; i < input.length; i++) {
    for (let j = i + 1; j < input.length; j++) {
      const a = input[i]
      const b = input[j]
      if (!a?.id || !b?.id || a.id === b.id) continue
      const key = pairKey([a.id, b.id])
      if (skipped.has(key)) continue
      const score = scorePrepared(prepared[i], prepared[j])
      if (score < threshold) continue
      const shared = prepared[i].tags.filter((tag) => prepared[j].tagSet.has(tag))
      candidates.push({
        key,
        cardIds: [a.id, b.id],
        score: Math.round(score * 1000) / 1000,
        sharedTags: shared,
      })
    }
  }
  candidates.sort((left, right) => right.score - left.score || left.key.localeCompare(right.key))
  const used = new Set()
  const picked = []
  for (const candidate of candidates) {
    if (picked.length >= Math.max(0, max)) break
    if (candidate.cardIds.some((id) => used.has(id))) continue
    for (const id of candidate.cardIds) used.add(id)
    picked.push(candidate)
  }
  return picked
}
