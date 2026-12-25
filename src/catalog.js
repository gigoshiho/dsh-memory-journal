import { listCards } from './domain.js'

function escapeMarkdown(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/`/g, '&#96;')
}

function formattedTime(now) {
  const date = new Date(now)
  if (Number.isNaN(date.getTime())) return '未知时间'
  return date.toISOString().replace('T', ' ').replace(/\.\d{3}Z$/, ' UTC')
}

function cardBlock(card) {
  const title = escapeMarkdown(card.title.replace(/\s+/g, ' '))
  const flags = []
  if (card.starred) flags.push('★ 重点')
  if (card.needsReview) flags.push('待整理')
  const tagLine = card.tags.length > 0
    ? card.tags.map((tag) => `#${escapeMarkdown(tag)}`).join(' ')
    : '无标签'
  const lines = [
    `### ${title}`,
    '',
    escapeMarkdown(card.summary),
    '',
    `来源：${card.sourceCount}${flags.length ? ` · ${flags.join(' · ')}` : ''}`,
    '',
    `标签：${tagLine}`,
  ]
  if (card.stale) {
    lines.push('', '> 来源有新总结，等待你确认更新。')
  }
  return lines.join('\n')
}

/**
 * Render a deterministic reading catalog. This is a projection of currently
 * visible cards, not a new model-written essay; it can be regenerated at will.
 */
export function renderCatalog(state, now) {
  const cards = listCards(state)
  const sessions = Object.keys(state.observations).length
  const starred = cards.filter((card) => card.starred)
  const rest = cards.filter((card) => !card.starred)
  const stale = cards.filter((card) => card.stale).length
  const lines = [
    '# 记忆大目录',
    '',
    `> 更新：${formattedTime(now)} · ${cards.length} 张卡 · ${sessions} 个来源会话 · ${starred.length} 张重点 · ${stale} 张来源待更新`,
    '',
  ]
  if (cards.length === 0) {
    lines.push('还没有印象。和助手把一个话题聊到一个自然的段落，再请它记下来。', '')
    return lines.join('\n')
  }
  if (starred.length > 0) {
    lines.push('## 重点', '')
    for (const card of starred) lines.push(cardBlock(card), '')
  }
  const sections = new Map()
  for (const card of rest) {
    const key = card.tags[0] ?? '未分类'
    if (!sections.has(key)) sections.set(key, [])
    sections.get(key).push(card)
  }
  for (const [tag, sectionCards] of sections) {
    lines.push(tag === '未分类' ? '## 未分类' : `## #${escapeMarkdown(tag)}`, '')
    for (const card of sectionCards) lines.push(cardBlock(card), '')
  }
  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n'
}
