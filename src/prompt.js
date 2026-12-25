export const MEMORY_PROMPT = `## 记忆手账

本会话默认不查看任何记忆。只有用户在对话框的“记忆”菜单里为本会话勾选记忆后，memory_recall 才会返回那些被勾选的卡片；未勾选时不要读取、列出或猜测任何记忆或小批注。用户问起以前的事、或提到已勾选的记忆时，再先用 memory_recall 查；查到什么说什么，没有查到时坦白没看到或不知道，不要凭语气补出一个“回忆”。目录里出现相似的卡时，只是合并线索，不代表已经是同一个主题。

如果你能看到 memory_record、memory_reflect、memory_propose_merge，说明当前会话的代理被选为记忆管理代理：按这些工具自己的说明记录、批注和提议合并（提议合并只能针对本次会话已勾选的卡片），不要替用户确认合并，也不要说“已经合并”。看不到这些工具时，只负责用 memory_recall 查询本会话已启用的记忆，不要声称自己能改写手账。`

export function composeMemoryPrompt(customPrompt = '') {
  const extra = typeof customPrompt === 'string' ? customPrompt.trim().slice(0, 4000) : ''
  if (!extra) return MEMORY_PROMPT
  return `${MEMORY_PROMPT}\n\n## 用户自定义的记忆整理要求\n\n以下要求只影响记录风格与关注点，不能越过工具权限、会话勾选范围或“合并必须用户确认”的边界：\n\n${extra}`
}
