import { JournalError, cleanProfileContent } from './domain.js'

const MAX_MATERIAL_CHARS = 20000

function parseProfileDraft(raw) {
  let text = String(raw ?? '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  if (!text) throw new JournalError('SUMMARY_FAILED', '模型没有写下画像草稿')
  let content = text
  if (text.startsWith('{')) {
    let data
    try { data = JSON.parse(text) } catch {
      throw new JournalError('SUMMARY_FAILED', '模型返回的画像草稿不是有效 JSON')
    }
    if (typeof data?.content !== 'string' || !data.content.trim()) {
      throw new JournalError('SUMMARY_FAILED', '模型返回的画像草稿缺少 content')
    }
    content = data.content.trim()
  }
  try {
    const cleaned = cleanProfileContent(content)
    if (!cleaned) throw new Error('内容为空')
    return cleaned
  } catch (error) {
    throw new JournalError('SUMMARY_FAILED', `画像草稿不符合格式：${error.message}`)
  }
}

/**
 * User-initiated profile drafting from already stored memories. It only
 * returns a draft; persisting it requires the user to review and save it in
 * the journal UI. The profile is never rewritten by a background task.
 */
export function createProfileService({ store, getLlm, getModelSelection, customPrompt = '' }) {
  async function suggest() {
    const snapshot = await store.getSnapshot()
    const cards = snapshot.cards ?? []
    const existing = snapshot.profile?.content?.trim() ?? ''
    if (cards.length === 0 && !existing) {
      throw new JournalError('INVALID_INPUT', '还没有可整理的画像或记忆卡；请先手写画像或记录一些印象')
    }
    const llm = getLlm()
    const selection = getModelSelection()
    if (!llm || typeof llm.stream !== 'function' || !selection?.provider || !selection?.model) {
      throw new JournalError('HISTORY_UNAVAILABLE', '当前没有可用的模型，无法生成画像草稿')
    }
    const material = cards
      .slice()
      .sort((left, right) => right.updatedAt - left.updatedAt)
      .map((card) => `### ${card.title}（${card.kind === 'group' ? '合并主题' : '原始印象'}）\n${card.summary}${card.tags?.length ? `\n标签：${card.tags.map((tag) => `#${tag}`).join(' ')}` : ''}`)
      .join('\n\n')
    const clipped = material.length > MAX_MATERIAL_CHARS ? `${material.slice(0, MAX_MATERIAL_CHARS)}\n\n[更多记忆已省略]` : material
    const extra = String(customPrompt ?? '').trim().slice(0, 4000)
    const system = [
      '你是谨慎的用户画像整理助手。用户提供了已有画像（可能由用户手写，也可能由各对话 AI 自动补充，可能有重复、顺序凌乱或过时条目）以及现有记忆摘要。请把它们整理成一份更清晰、去重、连贯的新版用户画像草稿。只根据所给材料整理，不编造事实，不要把一次性的任务要求当成人格或长期偏好，不要推断健康、宗教、政治、性取向、财务状况等敏感属性或身份。',
      '只输出一个 JSON 对象，不要代码块或额外文字，格式为 {"content":"画像正文"}。',
      '画像使用简洁的中文分点，只写较稳定、对后续协作有帮助的信息：称呼偏好、沟通方式、长期关注点、工作背景、协作习惯等；每条应有画像自述或记忆作为依据，不确定的不要写。尽量保留所有仍然有效的细节，合并重复与近义条目，整理结构，不要无故删减；最多约 1800 字。',
      '已有画像里用户明确自述的内容优先保留；若自动补充与用户自述或较新、更明确的记忆矛盾，保留更可靠的一方。整理结果只是草稿，必须由用户审阅并确认保存。',
      ...(extra ? ['', '用户对记忆整理的额外要求（不得越过以上 JSON 格式、真实性与隐私边界）：', extra] : []),
    ].join('\n')
    const prompt = `已有用户画像（可能为空）：\n${existing || '（空）'}\n\n现有记忆摘要：\n\n${clipped || '（暂无记忆卡）'}\n\n请返回整理后的用户画像草稿 JSON。`
    let raw = ''
    try {
      for await (const chunk of llm.stream({
        provider: selection.provider,
        model: selection.model,
        system,
        messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
        temperature: 0.2,
        maxTokens: 1400,
      })) {
        if (chunk?.type === 'text-delta') raw += chunk.text ?? ''
        else if (chunk?.type === 'finish') {
          const kind = chunk.reason?.kind
          if (kind === 'error' || kind === 'aborted') {
            throw new Error(chunk.reason?.failure?.message ?? '模型调用没有完成')
          }
        }
      }
    } catch (error) {
      if (error instanceof JournalError) throw error
      throw new JournalError('SUMMARY_FAILED', `调用模型生成画像草稿失败：${error?.message ?? error}`)
    }
    return { content: parseProfileDraft(raw) }
  }

  return { suggest }
}
