import { JournalError, cleanTitle, cleanSummary, cleanTags } from './domain.js'

function textOf(content) {
  if (typeof content === 'string') return content
  if (!Array.isArray(content)) return ''
  return content.filter((block) => block?.type === 'text' && typeof block.text === 'string').map((block) => block.text).join('\n').trim()
}

export function extractTranscript(log) {
  const inherited = Number(log?.inheritedEventCount ?? 0)
  const lines = []
  for (const event of log?.events ?? []) {
    if (Number(event?.seq ?? 0) < inherited) continue
    if (event.type === 'user/message') {
      const message = event.data?.message ?? event.data
      const text = textOf(message?.content)
      if (text) lines.push(`用户：${text}`)
    } else if (event.type === 'assistant/message') {
      const text = textOf(event.data?.message?.content)
      if (text) lines.push(`助手：${text}`)
    }
  }
  const transcript = lines.join('\n\n')
  if (transcript.length <= 16000) return transcript
  return `${transcript.slice(0, 11000)}\n\n[中间部分过长，已省略]\n\n${transcript.slice(-4500)}`
}

function parseSummary(raw, fallbackTitle, defaultTitle = '历史会话记忆') {
  let text = String(raw ?? '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  if (start < 0 || end <= start) throw new JournalError('SUMMARY_FAILED', '模型没有返回可解析的记忆摘要')
  let data
  try { data = JSON.parse(text.slice(start, end + 1)) } catch {
    throw new JournalError('SUMMARY_FAILED', '模型返回的摘要不是有效 JSON')
  }
  const rawSummary = typeof data.summary === 'string' ? data.summary.trim() : ''
  if (!rawSummary) throw new JournalError('SUMMARY_FAILED', '模型没有写下摘要')
  let title
  let summary
  try {
    title = cleanTitle((typeof data.title === 'string' && data.title.trim() ? data.title.trim() : fallbackTitle || defaultTitle).slice(0, 120))
    summary = cleanSummary(rawSummary.slice(0, 2000))
  } catch (error) {
    throw new JournalError('SUMMARY_FAILED', `模型摘要不符合记忆格式：${error.message}`)
  }
  let tags = []
  try {
    tags = cleanTags((Array.isArray(data.tags) ? data.tags : []).slice(0, 8).map((tag) => String(tag).replace(/^#+/, '').trim().slice(0, 24)))
  } catch {}
  return { title, summary, tags }
}

function titleFromLog(log) {
  const events = Array.isArray(log?.events) ? log.events : []
  for (let index = events.length - 1; index >= 0; index--) {
    const event = events[index]
    if (event?.type === 'session/title' && typeof event.data?.title === 'string') return event.data.title
  }
  return ''
}

/**
 * User-triggered historical-session summaries. Each call performs at most one
 * model request (one selected session); the UI loops sequentially so progress
 * and per-session failures stay visible.
 */
export function createHistoryService({ store, getSessionQuery, getLlm, getModelSelection, customPrompt = '' }) {
  function unavailable(message) {
    return new JournalError('HISTORY_UNAVAILABLE', message)
  }

  async function list() {
    const query = getSessionQuery()
    if (!query || typeof query.listSessions !== 'function') throw unavailable('会话目录服务尚未就绪')
    const records = await query.listSessions()
    const coverage = await store.getMemoryCoverage()
    const covered = new Set([...coverage.sessionIds, ...coverage.deletedSessionIds])
    const eligible = records
      .filter((record) => record?.header?.id && record.header.origin !== 'subagent' && record.header.origin !== 'side' && !covered.has(record.header.id))
      .sort((left, right) => Number(right.header.createdAt ?? 0) - Number(left.header.createdAt ?? 0))
    const chosen = eligible.slice(0, 100)
    const sessions = []
    for (const record of chosen) {
      let title = ''
      try {
        title = titleFromLog(await query.readSession(record.header.id))
      } catch {}
      sessions.push({ id: record.header.id, title, createdAt: record.header.createdAt ?? null })
    }
    return { sessions, total: eligible.length, truncated: Math.max(0, eligible.length - chosen.length) }
  }

  async function summarize(sessionId, options = {}) {
    if (typeof sessionId !== 'string' || !sessionId) throw new JournalError('INVALID_INPUT', 'sessionId 无效')
    const query = getSessionQuery()
    if (!query || typeof query.readSession !== 'function') throw unavailable('会话读取服务尚未就绪')
    const coverage = await store.getMemoryCoverage()
    const existed = coverage.sessionIds.includes(sessionId)
    const allowExisting = options?.allowExisting === true
    const allowDeleted = options?.allowDeleted === true
    const currentMode = options?.current === true
    if (!allowExisting && existed) throw new JournalError('INVALID_INPUT', '这个会话已经有原始印象了')
    if (!allowDeleted && coverage.deletedSessionIds.includes(sessionId)) throw new JournalError('INVALID_INPUT', '这个会话的记忆已被删除；如要恢复，请从备份导入')
    const log = await query.readSession(sessionId)
    const header = log?.session ?? log?.header ?? {}
    if (header.origin === 'subagent' || header.origin === 'side') throw new JournalError('INVALID_INPUT', '子代理和侧聊不进入记忆')
    const transcript = extractTranscript(log)
    if (!transcript) throw new JournalError('SUMMARY_FAILED', '这个会话没有可总结的用户或助手文本')
    const llm = getLlm()
    const selection = getModelSelection()
    if (!llm || typeof llm.stream !== 'function' || !selection?.provider || !selection?.model) {
      throw unavailable('当前没有可用的模型，无法总结会话')
    }
    const fallbackTitle = titleFromLog(log)
    const extra = String(customPrompt ?? '').trim().slice(0, 4000)
    const system = [
      '你是仔细、克制的记忆整理助手。只根据用户提供的会话摘录写一张记忆卡，不编造没有出现的事实。',
      '只输出一个 JSON 对象，不要代码块或额外文字，格式为 {"title":"简短标题","summary":"2-4 句摘要","tags":["标签"]}。',
      'title 最多 40 字；summary 最多 500 字；tags 为 0-4 个简短中文标签，不含 #。',
      ...(extra ? ['', '用户对记忆整理的额外要求（不得越过以上 JSON 格式和真实性要求）：', extra] : []),
    ].join('\n')
    const prompt = `会话原标题：${fallbackTitle || '（无）'}\n\n以下是这个会话自己的对话摘录（只含用户与助手的文本）：\n\n${transcript}\n\n请返回这张记忆卡的 JSON。`
    let raw = ''
    try {
      for await (const chunk of llm.stream({
        provider: selection.provider,
        model: selection.model,
        system,
        messages: [{ role: 'user', content: [{ type: 'text', text: prompt }] }],
        temperature: 0.2,
        maxTokens: 900,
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
      throw new JournalError('SUMMARY_FAILED', `调用模型总结失败：${error?.message ?? error}`)
    }
    const draft = parseSummary(raw, fallbackTitle, currentMode ? '当前会话记忆' : '历史会话记忆')
    const saved = await store.recordObservation(sessionId, draft)
    return { sessionId, cardId: `session:${sessionId}`, title: saved.observation.title, updated: existed }
  }

  async function summarizeCurrent(sessionId) {
    return summarize(sessionId, { allowExisting: true, allowDeleted: true, current: true })
  }

  return { list, summarize, summarizeCurrent }
}
