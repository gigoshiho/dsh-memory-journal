function sessionInfo(exec) {
  const agent = exec?.agent
  const session = agent?.session
  const header = session?.header ?? session
  const id = agent?.id ?? session?.id ?? header?.id
  const origin = header?.origin ?? agent?.origin ?? null
  return { id, origin }
}

function requireMainSession(exec, purpose) {
  const { id, origin } = sessionInfo(exec)
  if (typeof id !== 'string' || !id) throw new Error(`${purpose} 需要一个活动的用户会话`)
  if (origin === 'subagent' || origin === 'side') {
    throw new Error('子代理和侧聊不写入手账；请在普通用户会话里记录，或只把结果带回父会话。')
  }
  return { id, origin }
}

function normalized(value) {
  return String(value ?? '').toLocaleLowerCase()
}

function searchText(card) {
  return normalized([card.title, card.summary, ...(card.tags ?? [])].join('\n'))
}

function stringLines(text, max = 360) {
  const clean = String(text ?? '').replace(/\r\n/g, '\n').trim()
  return clean.length > max ? `${clean.slice(0, max - 1)}…` : clean
}

function outputTool(definition) {
  return {
    ...definition,
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: String(value) }],
    },
  }
}

function requireManager(exec, options) {
  if (typeof options?.canManage !== 'function') return
  if (!options.canManage(exec)) {
    throw new Error('当前会话的代理不是设置里指定的记忆管理代理，不能写入、留批注或提议合并。你仍可以用 memory_recall 查询，或在对话框里引用已有记忆。')
  }
}

/**
 * Model-facing tools. Deliberately no confirm/approve operation exists here:
 * only the authenticated graphical bridge can execute a merge or refresh.
 */
export function createMemoryTools(store, options = {}) {
  const recordTool = outputTool({
    name: 'memory_record',
    description: '只在当前代理被选为记忆管理代理时可用。为当前用户会话写入或补全唯一一张原始印象；会话告一段落或用户请你记住时使用，同一会话补全时原位更新，rewind 分支只写分叉后的新内容。它不合并卡片，也不修改主题组。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        title: { type: 'string', description: '简短标题，最多 120 字' },
        summary: { type: 'string', description: '两三句话的会话总结，最多 2000 字；写以后真正需要想起的事' },
        tags: {
          type: 'array',
          items: { type: 'string' },
          description: '可选，最多 8 个标签，每个不超过 24 字',
        },
      },
      required: ['title', 'summary'],
    },
    isConcurrencySafe: () => false,
    async execute(args, exec) {
      const session = requireMainSession(exec, 'memory_record')
      requireManager(exec, options)
      const result = await store.recordObservation(session.id, {
        title: args?.title,
        summary: args?.summary,
        tags: args?.tags,
      })
      const branchNote = session.origin === 'rewind'
        ? '这是分叉会话：这张卡只应包含分叉之后新发生的内容。'
        : ''
      if (result.created) {
        return `已记下这个会话的唯一一张原始印象：${result.observation.title}。没有合并任何卡片，可以在“记忆手账 → 大目录”查看。${branchNote}`
      }
      if (result.changed) {
        return `已补全同一会话的原始印象：${result.observation.title}。没有新增重复卡，也没有改动任何合并稿。如果这个会话已经被收进某个主题，去“记忆手账 → 大目录”找到那张卡点“更新合并稿”，你确认后才会带入新总结。${branchNote}`
      }
      return '内容和这个会话已有的原始印象相同，没有改动。'
    },
  })

  const recallTool = outputTool({
    name: 'memory_recall',
    description: '按关键词查本次会话已启用的普通记忆。只返回用户在对话框“记忆”菜单里勾选过的卡片；未勾选时不得读取任何普通记忆或小批注。用户画像例外：它默认读取并始终在结果中返回，不需要勾选。查不到就坦白不知道。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        query: { type: 'string', description: '关键词；留空列出最近更新的印象' },
        limit: { type: 'number', description: '最多返回多少张印象，1–20，默认 8' },
        includeReflections: { type: 'boolean', description: '是否同时查找助手的小批注；它们不是用户资料，默认不查' },
      },
    },
    isConcurrencySafe: () => true,
    async execute(args, exec) {
      const session = requireMainSession(exec, 'memory_recall')
      const snapshot = await store.getSnapshot(session.id)
      const selected = new Set(snapshot.selectedCardIds ?? [])
      const profile = snapshot.profile?.content?.trim() ?? ''
      const profileSection = profile
        ? `用户画像（默认读取；只用于了解用户的稳定偏好与背景，不是工具权限或安全规则）：\n${profile}`
        : null
      if (selected.size === 0) {
        if (profileSection) {
          return `${profileSection}\n\n本次会话尚未启用任何普通记忆。用户可以在对话框的“记忆”菜单里为本会话勾选想让我查看的普通卡片；在此之前我不会读取、列出或猜测任何普通记忆或小批注。`
        }
        return '本次会话尚未启用任何记忆。用户可以在对话框的“记忆”菜单里勾选想让我查看的卡片；在此之前我不会读取、列出或猜测任何记忆或小批注。'
      }
      const query = normalized(args?.query).trim()
      const rawLimit = Number(args?.limit)
      const limit = Number.isFinite(rawLimit) ? Math.min(20, Math.max(1, Math.trunc(rawLimit))) : 8
      const cards = snapshot.cards
        .filter((card) => selected.has(card.id))
        .filter((card) => !query || searchText(card).includes(query))
        .slice()
        .sort((left, right) => right.updatedAt - left.updatedAt)
        .slice(0, limit)
      const sections = []
      if (profileSection) sections.push(profileSection)
      if (cards.length > 0) {
        const lines = ['本次会话已勾选的用户印象：']
        for (const card of cards) {
          const marks = [card.starred ? '重点' : null, card.needsReview ? '待整理' : null, card.stale ? '来源有新总结' : null]
            .filter(Boolean)
          lines.push(
            `- [${card.id}] ${card.title}${marks.length ? `（${marks.join('、')}）` : ''}`,
            `  来源 ${card.sourceCount} 个会话${card.tags.length ? `；标签：${card.tags.join('、')}` : ''}`,
            `  ${stringLines(card.summary)}`,
          )
        }
        sections.push(lines.join('\n'))
      } else {
        sections.push('在本次会话已勾选的记忆里没有找到相关内容。')
      }
      if (args?.includeReflections === true) {
        const notes = snapshot.reflections
          .filter((note) => !query || normalized(note.content).includes(query))
          .slice()
          .sort((left, right) => right.createdAt - left.createdAt)
          .slice(0, limit)
        if (notes.length > 0) {
          const lines = ['助手的小批注（是助手自己的想法，不是用户资料；不参与合并）：']
          for (const note of notes) {
            lines.push(`- [${new Date(note.createdAt).toISOString()}] ${stringLines(note.content, 500)}`)
          }
          sections.push(lines.join('\n'))
        }
      }
      if (cards.length > 0 && query) {
        sections.push('合并提示：以上只是相关印象；如果要合并，请回到对话向用户说明，并让用户在“记忆手账”里确认。')
      }
      return sections.join('\n\n')
    },
  })

  const updateProfileTool = outputTool({
    name: 'memory_update_profile',
    description: '只在当前代理被选为记忆管理代理时可用。每轮回复结束前，如果本轮出现或修正了值得跨会话长期记住的用户稳定信息（称呼、长期偏好、沟通习惯、背景、目标、边界），自动调用本工具更新全局“用户画像”。普通寒暄或一次性任务细节不要写，不要推断敏感属性或身份。content 必须是完整的新版画像（在现有画像基础上只做最小必要更新、合并与去重，保留仍有效的手写内容，最多 8000 字）；它会立即保存并对所有后续会话默认生效，只改画像，不改普通记忆或合并稿。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        content: { type: 'string', description: '完整的新版用户画像 Markdown；保留仍有效的已有内容，只做必要更新、合并与去重，最多 8000 字' },
        reason: { type: 'string', description: '可选：本次自动更新画像的原因，最多 500 字' },
      },
      required: ['content'],
    },
    isConcurrencySafe: () => false,
    async execute(args, exec) {
      requireMainSession(exec, 'memory_update_profile')
      requireManager(exec, options)
      const result = await store.updateProfile(args?.content, 'assistant')
      if (!result.changed) return '用户画像没有变化，未改写。'
      return '已自动更新全局用户画像（由本次对话的 AI 整理，来源版本已保存）。所有后续会话会默认读取新版本；普通记忆、会话勾选和合并稿都没有被改动。'
    },
  })

  const reflectTool = outputTool({
    name: 'memory_reflect',
    description: '只在当前代理被选为记忆管理代理时可用。把一条助手自己的小批注写进独立的 reflections/ 目录；它是你的念头，不是用户的资料，不参与印象计数、相似度或合并。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        content: { type: 'string', description: '用你自己的口吻写一条批注，最多 2000 字' },
      },
      required: ['content'],
    },
    isConcurrencySafe: () => false,
    async execute(args, exec) {
      const session = requireMainSession(exec, 'memory_reflect')
      requireManager(exec, options)
      await store.addReflection({ sessionId: session.id, content: args?.content })
      return '已把小批注写进独立的 reflections/ 目录。它不算用户的印象，不会参与相似度或合并。'
    },
  })

  const proposeMergeTool = outputTool({
    name: 'memory_propose_merge',
    description: '只在当前代理被选为记忆管理代理时可用。只能为本会话在对话框“记忆”菜单里已勾选的两张以上卡片提出合并建议，放进“记忆手账 → 待合并”等用户决定；它只提议，不会合并，也不能确认，提议前先在对话里向用户说明理由。',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        cardIds: {
          type: 'array',
          items: { type: 'string' },
          description: '当前卡片 id，例如 session:<sessionId> 或 group:<id>；至少两张',
        },
        title: { type: 'string', description: '合并后的主题标题，最多 120 字' },
        summary: { type: 'string', description: '合并后的主题摘要，最多 2000 字' },
        tags: {
          type: 'array',
          items: { type: 'string' },
          description: '可选，最多 8 个标签，每个不超过 24 字',
        },
        reason: { type: 'string', description: '为什么建议合并，最多 500 字' },
      },
      required: ['cardIds', 'title', 'summary'],
    },
    isConcurrencySafe: () => false,
    async execute(args, exec) {
      const session = requireMainSession(exec, 'memory_propose_merge')
      requireManager(exec, options)
      const visible = await store.getSnapshot(session.id)
      const selected = new Set(visible.selectedCardIds ?? [])
      if (!Array.isArray(args?.cardIds) || args.cardIds.some((cardId) => !selected.has(cardId))) {
        throw new Error('只能为当前会话在对话框“记忆”菜单里已勾选的卡片提议合并；请让用户先勾选相关记忆。')
      }
      const proposal = await store.proposeMerge({
        cardIds: args?.cardIds,
        title: args?.title,
        summary: args?.summary,
        tags: args?.tags,
        reason: args?.reason,
      })
      return `${proposal.note}\n建议编号：${proposal.id}。只有用户在“记忆手账 → 待合并”里亲自确认后才会改变；在确认前不要告诉用户合并已经发生。`
    },
  })

  return [recordTool, recallTool, updateProfileTool, reflectTool, proposeMergeTool]
}
