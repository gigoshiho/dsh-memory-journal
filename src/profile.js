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
    if (cards.length === 0) {
      throw new JournalError('INVALID_INPUT', '还没有记忆卡可以整理成画像；请先记录一些印象，或直接手写画像')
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
      '你是谨慎的用户画像整理助手。只根据下面提供的现有记忆摘要与已有画像来写草稿，不编造事实，不要把一次性的任务要求当成人格或长期偏好，不要推断健康、宗教、政治、性取向、财务状况等敏感属性或身份。',
      '只输出一个 JSON 对象，不要代码块或额外文字，格式为 {"content":"画像正文"}。',
      '画像使用简洁的中文分点，只写较稳定、对后续协作有帮助的信息：称呼偏好、沟通方式、长期关注点、工作背景、协作习惯等；每条应有记忆作为依据，不确定的不要写。最多约 1800 字。',
      '已有画像可能是用户亲手写的，应尽量保留其中的明确自述；只有新记忆明确与其矛盾时才调整，不要无故删减。',
      ...(extra ? ['', '用户对记忆整理的额外要求（不得越过以上 JSON 格式、真实性与隐私边界）：', extra] : []),
    ].join('\n')
    const existing = snapshot.profile?.content?.trim() ?? ''
    const prompt = `已有用户画像（可能为空）：\n${existing || '（空）'}\n\n现有记忆摘要：\n\n${clipped}\n\n请返回新的用户画像草稿 JSON。`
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
