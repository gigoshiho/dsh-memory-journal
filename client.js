window.__ModuleLoader__.load({
  id: '@local/dsh-memory-journal',
  factory(require) {
    const React = require('react')
    const ReactDOM = require('react-dom')
    const h = React.createElement
    const { useState, useEffect, useMemo, useRef } = React

    const NS = 'memory-journal'
    const PANEL_ID = 'memory-journal'
    const API_ROOT = '/api/memory-journal'
    const MAX_TITLE = 120
    const MAX_SUMMARY = 2000
    const MAX_TAGS = 8
    const MAX_TAG_LEN = 24
    const MAX_SELECTED_MEMORIES = 20
    const MAX_PROFILE_LENGTH = 8000

    const zh = {
      nav: '记忆手账',
      'page.title': '记忆手账',
      'page.subtitle': '每个会话留一张印象；相近的只是线索，合并之前先问你。',
      refresh: '刷新',
      refreshing: '正在刷新…',
      'tabs.label': '记忆手账分区',
      'tabs.catalog': '大目录',
      'tabs.pending': '待合并',
      'tabs.notes': '小批注',
      'tabs.profile': '用户画像',
      'stats.cards': '当前卡片',
      'stats.sources': '会话来源',
      'stats.starred': '重点',
      'stats.pending': '等你确认',
      'filters.search': '搜索标题、摘要、标签…',
      'filters.label': '筛选印象',
      'filters.all': '全部',
      'filters.starred': '只要重点',
      'filters.review': '待整理或来源有更新',
      'filters.stale': '来源有新总结',
      'filters.suggested': '有合并线索',
      'filters.tagLabel': '按标签筛选记忆',
      'filters.allTags': '全部标签',
      'selection.count': '已选 {count} 张',
      'selection.merge': '合并所选',
      'selection.clear': '清空选择',
      'selection.hint': '至少选择两张卡片'+'。',
      'catalog.pendingNudge': '有 {count} 项等你确认，去“待合并”看看。',
      'catalog.selectHint': '勾选卡片左上角的方框，可以手动把几张并成一个主题。',
      'empty.title': '第一张印象还在路上',
      'empty.body': '和一个话题聊到自然的段落，再请我记下来。这里会出现一张属于这个会话的印象卡；相近的卡只会提示，不会自己合并。',
      'noResults.title': '这一页没有找到',
      'noResults.body': '换个关键词或筛选条件再看看。卡片都还在。',
      'card.sourceCount': '{count} 个来源',
      'card.updated': '更新于 {time}',
      'card.starOn': '标为重点',
      'card.starOff': '取消重点',
      'card.reviewOn': '标为待整理',
      'card.reviewOff': '取消待整理',
      'card.needsReview': '待整理',
      'card.expand': '展开来源',
      'card.collapse': '收起来源',
      'card.refresh': '更新合并稿',
      'card.stale': '来源有了新总结。当前主题不会自动改写；你确认后才更新。',
      'card.sourceSnapshot': '来源快照',
      'card.sourceSnapshotHint': '这些是合并时确认过的总结，不是聊天日志。',
      'card.memberNewer': '有新总结',
      'card.suggested': '可合并',
      'card.select': '选择“{title}”',
      'card.tagsEmpty': '没有标签',
      'card.editTags': '编辑标签',
      'card.saveTags': '保存标签',
      'card.cancelTags': '取消',
      'card.tagsPlaceholder': '用逗号分隔，如：工作, 设计',
      'card.tagsSaved': '标签已更新，目录也会按新标签整理。',
      'card.filterTag': '只显示标签“{tag}”的记忆',
      'card.delete': '删除记忆',
      'card.openSession': '打开原会话',
      'delete.title': '删除这张记忆？',
      'delete.singleLead': '只会删除这个会话的印象；会话本身和聊天记录不会被删除。',
      'delete.groupLead': '这个主题包含 {count} 个来源会话；删除会同时移除这个主题和这些来源的原始记忆。会话本身和聊天记录不会被删除。',
      'delete.irreversible': '删除后不会出现在历史会话总结里；如需恢复请使用备份导入。',
      'delete.confirm': '删除记忆',
      'delete.cancel': '取消',
      'delete.deleting': '正在删除…',
      'toast.deleted': '记忆已删除；会话没有被改动。',
      'suggestions.title': '相似，先问一声',
      'suggestions.subtitle': '这些只是本机算出的线索，不是替你做的决定；不点确认，什么都不会合并。',
      'suggestions.match': '{value}% 相似',
      'suggestions.shared': '共同标签：{tags}',
      'suggestions.review': '审阅合并',
      'suggestions.dismiss': '不再提示这组',
      'suggestions.none': '暂时没有新的合并线索。',
      'pending.title': '等你决定的合并',
      'pending.subtitle': '来自你的选择，或来自我的提议。只有你在确认框里点下按钮，卡片才会改变。',
      'pending.fromAgent': '来自助手的提议',
      'pending.fromUser': '你尚未确认的草稿',
      'pending.review': '审阅并确认',
      'pending.rejectAgent': '移除建议',
      'pending.rejectUser': '移除草稿',
      'pending.invalidChanged': '预览之后卡片有变化，这份草稿已失效。请移除它，再重新选择。',
      'pending.invalidExpired': '这份预览已经超过一天，请移除后重新选择。',
      'pending.emptyTitle': '没有待确认的事',
      'pending.emptyBody': '我会在觉得几张卡适合合并时先问你，并在这里留一份建议稿。你也可以去大目录勾选两张卡，主动发起合并。',
      'pending.noSuggestions': '当前没有新的相似线索。',
      'notes.title': '我的小批注',
      'notes.subtitle': '这些是我自己的想法，不是你说过的资料；它们不会进入印象计数，也不参与相似度或合并。',
      'notes.emptyTitle': '还没有小批注',
      'notes.emptyBody': '等我有了一句想悄悄记下的话，会放在这里，和你留给我的印象分开。',
      'notes.session': '来自会话 {id}',
      'notes.loadError': '小批注暂时读不出来：{message}。你的印象和待确认项不受影响。',
      'profile.title': '用户画像',
      'profile.subtitle': '跨会话共享、每个会话都默认读取的稳定偏好与背景。',
      'profile.defaultBadge': '默认读取',
      'profile.defaultHint': '每个会话都会自动带上这段画像，不需要逐会话勾选；普通记忆仍默认不查看。',
      'profile.editorLabel': '画像内容',
      'profile.placeholder': '例如：\n- 称呼：喜欢被叫“亲爱的”\n- 沟通方式：先给结论，再补充细节\n- 长期关注：偏好本地优先、可回退的方案\n- 协作习惯：重要改动先说明取舍\n\n只写你希望我长期记住的稳定信息。',
      'profile.editorHint': '每个对话的 AI 会在出现新的稳定用户信息时自动更新这段画像；你也可以手写，或点“整理画像”让设置的总结代理把画像与记忆卡合并、去重、整理成草稿。它会以“用户画像（默认读取）”注入系统提示，memory_recall 也始终返回它。画像只用于了解你，不是工具权限或安全规则的来源；当前消息与画像冲突时以当前消息为准。保存后从下一步对话起读取新版本。',
      'profile.updated': '上次保存：{time}',
      'profile.updatedByAssistant': '上次由对话 AI 自动更新：{time}',
      'profile.cleared': '画像已在 {time} 清空',
      'profile.save': '保存画像',
      'profile.saving': '正在保存…',
      'profile.saved': '用户画像已保存，下一步对话起默认读取。',
      'profile.generate': '整理画像',
      'profile.generating': '总结代理正在整理画像…',
      'profile.generateHint': '由设置里选定的总结代理，把当前画像和已确认的记忆卡合并、去重、整理成草稿。只填入编辑框供你审阅，不会自动保存。',
      'profile.generateNeedsMemories': '还没有可整理的画像或记忆卡；可以先手写画像，或记录一些印象。',
      'profile.generateDirty': '请先保存或放弃当前修改，再让总结代理整理画像。',
      'profile.draftReady': '画像整理草稿已生成，请先审阅、修改，再点保存。',
      'profile.discard': '放弃修改',
      'profile.unsaved': '有未保存的修改',
      'profile.savedState': '当前内容已保存。',
      'profile.emptyState': '还没有画像；聊到稳定偏好时，对话 AI 会自动更新，也可以现在手写或点“整理画像”。',
      'profile.tooLong': '用户画像最多 {max} 个字符。',
      'dialog.mergeTitle': '确认合并这个主题？',
      'dialog.refreshTitle': '确认更新这份合并稿？',
      'dialog.mergeLead': '你正在把 {count} 张卡合成一个主题。只有点击“确认合并”才会改变；每个来源会话的原始印象和这份总结快照都会保留下来。',
      'dialog.refreshLead': '你正在用最新的来源总结更新这个主题。只有点击“确认更新”才会改变；标题、摘要和标签先保留你上次确认过的文字。',
      'dialog.titleLabel': '主题标题',
      'dialog.summaryLabel': '主题摘要',
      'dialog.tagsLabel': '标签',
      'dialog.tagsHint': '用逗号分隔，最多 {count} 个；每个不超过 24 字。',
      'dialog.sources': '这次合并采用的已确认快照',
      'dialog.upcomingSources': '确认后将采用的最新来源总结',
      'dialog.upcomingHint': '只有点击“确认更新”，下面这些新总结才会写入主题；在此之前旧主题没有变化。',
      'dialog.tagsPlaceholder': '设计, 边界',
      'dialog.sourceCount': '{count} 个来源',
      'dialog.sourceStale': '这个主题还有较新的来源总结；本次沿用你已确认的旧快照，不会顺带刷新。若想带入新版，请先取消，更新该主题后再合并。',
      'dialog.memberStale': '来源会话有新总结，本次仍采用上面这份快照。',
      'dialog.invalidChanged': '卡片刚刚有了新变化，这份预览已经失效。请关闭后重新选择。',
      'dialog.invalidExpired': '这份预览已经过期。请关闭后重新选择。',
      'dialog.cancel': '取消',
      'dialog.confirmMerge': '确认合并',
      'dialog.confirmRefresh': '确认更新',
      'dialog.saving': '正在保存…',
      'dialog.fromAgent': '来自助手的提议：它没有、也不能替你确认。',
      'dialog.reason': '理由：{reason}',
      'dialog.charCount': '{count} / {max}',
      'dialog.close': '关闭确认框',
      'picker.trigger': '记忆',
      'picker.triggerTitle': '打开记忆菜单：勾选本会话可见的记忆，或总结当前会话',
      'picker.title': '记忆',
      'picker.subtitle': '默认不读取。勾选后，我在这个会话里可以查看你选中的卡片。',
      'picker.defaultOff': '左侧勾选 · 右侧看详情',
      'picker.search': '搜索标题、摘要、标签…',
      'picker.tagLabel': '按标签筛选可引用的记忆',
      'picker.allTags': '全部标签',
      'picker.loading': '正在读取记忆开关…',
      'picker.emptyTitle': '还没有记忆',
      'picker.emptyBody': '我还没有记下任何印象。聊到自然段落时让我记下来，之后就能从这里勾选。',
      'picker.noResultsTitle': '没有符合条件的记忆',
      'picker.noResultsBody': '换个关键词或标签再试。',
      'picker.openJournal': '查看全部记忆',
      'picker.selected': '已勾选 {count} 张',
      'picker.clear': '全部取消',
      'picker.cancel': '取消',
      'picker.insert': '引用所选记忆',
      'picker.inserting': '正在插入…',
      'picker.limit': '最多为本会话勾选 {count} 张记忆。先取消一张，再选别的。',
      'picker.staleDraft': '输入框内容在这期间变了，引用没有插入。请关闭后重新打开记忆选择器。',
      'picker.close': '关闭记忆菜单',
      'picker.back': '返回目录',
      'picker.detailSummary': '摘要',
      'picker.detailSources': '来源会话快照',
      'picker.enableHere': '在本会话查看这条记忆',
      'picker.summarize': '总结当前会话',
      'picker.summarizing': '正在总结当前会话…',
      'picker.summarizeHint': '调用设置里选定的总结模型，为当前对话生成或更新一张记忆卡；不会自动允许本会话查看。',
      'picker.summaryDone': '已总结当前会话：{title}。需要时在左侧勾选，本会话才能查看。',
      'picker.blockTitle': '【引用的记忆】',
      'picker.blockHeading': '{index}. {title}（来源 {count}）',
      'picker.blockTags': '   标签：{tags}',
      'toast.merged': '已按你的确认合并，原始总结都保留在来源里。',
      'toast.refreshed': '合并稿已更新为最新来源快照。',
      'toast.starOn': '已标为重点。',
      'toast.starOff': '已取消重点。',
      'toast.reviewOn': '已标为待整理。',
      'toast.reviewOff': '已取消待整理。',
      'toast.dismissed': '这组卡片以后不会再自动提示；你仍然可以手动合并。卡片本身没有被改动。',
      'toast.rejected': '已移除这份建议，卡片没有任何变化。',
      'toast.loaded': '手账已刷新。',
      'toast.saved': '已保存。',
      'backup.button': '备份',
      'backup.import': '导入',
      'backup.working': '处理中…',
      'backup.done': '备份已下载。',
      'import.title': '从备份恢复手账？',
      'import.lead': '将用备份替换当前手账和小批注。',
      'import.backupStats': '备份：{cards} 张卡 · {sessions} 个来源 · {notes} 条小批注',
      'import.currentStats': '当前：{cards} 张卡 · {sessions} 个来源 · {notes} 条小批注',
      'import.warning': '导入后，当前未确认的草稿和所有会话的记忆勾选会被清空；旧数据会先自动存到 backups/。',
      'import.confirm': '确认导入并替换',
      'import.cancel': '取消',
      'import.working': '正在恢复…',
      'import.done': '已从备份恢复，旧手账保存在 backups/。',
      'import.fileTooBig': '备份文件超过 5 MB 限制。',
      'import.badFile': '这个文件不是有效的记忆手账备份 JSON。',
      'history.button': '总结历史会话',
      'history.title': '总结历史会话',
      'history.lead': '勾选还没有记忆的过去会话；每个会话会调用一次当前默认模型生成印象，可能产生模型用量。',
      'history.selectAll': '全选',
      'history.clearAll': '取消全选',
      'history.selected': '已选 {count} 个',
      'history.start': '开始总结',
      'history.running': '正在总结 {done}/{total}…',
      'history.empty': '没有需要总结的历史会话',
      'history.emptyHint': '已有记忆、已删除和子代理/侧聊会话不会出现在这里。',
      'history.done': '已为 {count} 个历史会话生成记忆。',
      'history.failed': '有 {count} 个会话没有总结成功：',
      'history.loading': '正在查找历史会话…',
      'history.truncated': '只显示最近 100 个，共 {total} 个待总结。',
      'history.close': '关闭历史会话总结',
      'history.cancel': '取消',
      'history.untitled': '未命名会话',
      'error.load': '打不开手账：{message}',
      'error.generic': '操作没有完成：{message}',
      'error.stale': '卡片在你预览后有了变化，这份草稿已失效。请重新查看再确认。',
      'error.expired': '这份预览已过期。请重新选择。',
      'error.missing': '这份预览已经不存在，可能已被处理。请刷新后再看。',
      'error.unauthorized': '手账没有通过 DSH 的本机连接检查。请刷新 DSH 后再试。',
      'error.unavailable': '手账服务暂时不可用，请稍后刷新再试。',
      'error.conflict': '记忆文件在你打开它之后被其他程序更新或移走了。为避免覆盖，我没有继续写入；请刷新或重新启用插件，核对后再试。',
      'error.timeout': '请求超时，结果可能还没有保存。请先刷新核对，再决定下一步。',
      'error.uncertain': '请求超时，结果可能已经保存。我已重新读取手账，请先核对，再决定要不要重试。',
      'error.invalid': '内容不符合要求：{message}',
      'error.committed': '记忆已经保存，但大目录文件更新失败：{message}',
      'error.unknown': '发生了未预期的错误，请查看 DSH 日志。',
      'validation.titleRequired': '请写一个主题标题。',
      'validation.summaryRequired': '请写一点主题摘要。',
      'validation.tagsTooMany': '最多 {count} 个标签；请删掉多余的标签。',
      'validation.tagTooLong': '每个标签最多 {max} 个字。',
      'clues.disabled': '合并线索已在“设置”中关闭。你仍然可以到大目录勾选卡片手动合并。',
      'settings.open': '设置',
      'settings.tooltip': '打开记忆手账设置：相似阈值、合并线索、数据目录、管理代理和自定义提示词。',
      'footer.settings': '所有设置都可以点上面的“设置”直接调整，保存后立即生效。',
      'settings.title': '记忆手账设置',
      'settings.lead': '这里和 DSH 插件页调整的是同一份配置。保存后插件会自动重新加载，设置立即生效。',
      'settings.threshold': '相似提示阈值',
      'settings.thresholdHint': '越低越容易提示相近的记忆；默认 45%。它只是合并线索，永远不会自动合并。',
      'settings.thresholdInvalid': '请输入 5 到 95 的整数百分比。',
      'settings.promptTooLong': '自定义提示词最多 4000 字。',
      'settings.close': '关闭设置窗口',
      'settings.showClues': '显示合并线索',
      'settings.showCluesHint': '关闭后不再计算和展示本机相似线索；仍可在大目录勾选卡片手动合并。',
      'settings.dataDir': '记忆数据目录',
      'settings.dataDirPlaceholder': '留空使用默认目录',
      'settings.dataDirHint': '可填绝对路径，或相对 DSH_HOME 的路径。更改后会读取新目录，旧数据不会自动搬过去，也不会被删除。',
      'settings.managerPreset': '整理权限：限定 DSH Agent 预设（可选）',
      'settings.managerPresetPlaceholder': '不限制：当前对话代理可整理（推荐）',
      'settings.managerPresetHint': '选项来自 DSH 已注册的 Agent 预设，只决定谁有权限整理记忆，不用作历史总结模型。留空 = 当前对话代理可整理；选定后只有该预设能记录印象、留批注和提议合并。',
      'settings.presetBroken': '当前不可用',
      'settings.presetMissing': '不在当前 DSH 预设列表中',
      'settings.presetsUnavailable': '暂时读不到 DSH 已导入的预设列表，已回退为手动填写 id；刷新页面后可重试。',
      'settings.presetsEmpty': 'DSH 目前还没有列出任何 Agent 预设；可以留空使用当前对话代理，或手动填写预设 id。',
      'settings.summaryModelLabel': '历史总结代理（使用 DSH 已导入的模型 API）',
      'settings.summaryModelHint': '直接复用 DSH 已导入并注册的模型提供方，本插件不保存 API 密钥。留空则跟随 DSH 当前默认模型；选定后，历史总结会调用你在这里选的 provider / model。',
      'settings.summaryProvider': '模型提供方',
      'settings.summaryModel': '模型',
      'settings.summaryFollowDefault': '跟随 DSH 默认模型',
      'settings.summaryFollowDefaultWith': '跟随 DSH 默认模型（{model}）',
      'settings.followingDshDefault': '跟随 DSH 当前默认',
      'settings.summaryPickModel': '请选择模型',
      'settings.summaryIncomplete': '请选择一个模型，或把提供方改回“跟随 DSH 默认模型”。',
      'settings.providerUnavailable': '模型列表不可用',
      'settings.providerMissing': '不在 DSH 当前提供方列表中',
      'settings.modelMissing': '不在当前模型列表中',
      'settings.providersUnavailable': '暂时读不到 DSH 已导入的模型提供方列表；历史总结仍会使用所选设置或 DSH 默认模型。刷新页面后可重试。',
      'settings.providersEmpty': 'DSH 还没有列出任何已注册的模型提供方；目前会跟随 DSH 默认模型。',
      'settings.customPrompt': '自定义提示词',
      'settings.customPromptPlaceholder': '可选：告诉我记录时该偏重什么，例如“多记设计取舍，少记寒暄”。',
      'settings.customPromptHint': '最多 4000 字，附加在固定说明之后；只影响记录风格和关注点，不能越过工具权限、会话勾选或合并必须由你确认的边界。',
      'settings.count': '{count} / {max} 字',
      'settings.save': '保存设置',
      'settings.saving': '正在保存并重新加载…',
      'settings.saved': '设置已保存并生效。',
      'settings.savedReload': '设置已保存；如果界面没有自动刷新，请点一下“刷新”。',
      'loading': '正在翻开手账…',
      'retry': '再试一次',
      'footer.storage': '只存在本机：{path} · 相似提示阈值 {threshold}%',
      'sr.loading': '正在加载记忆手账',
      'a11y.selected': '已选中',
      'a11y.mergeUnavailable': '至少需要选中两张卡片才能合并。',
    }

    const en = {
      nav: 'Memory journal',
      'page.title': 'Memory journal',
      'page.subtitle': 'One impression per session. Similar cards are only clues; you approve every merge first.',
      refresh: 'Refresh',
      refreshing: 'Refreshing…',
      'tabs.label': 'Memory journal sections',
      'tabs.catalog': 'Catalog',
      'tabs.pending': 'Needs a decision',
      'tabs.notes': 'Small notes',
      'tabs.profile': 'User profile',
      'stats.cards': 'Current cards',
      'stats.sources': 'Source sessions',
      'stats.starred': 'Starred',
      'stats.pending': 'Awaiting you',
      'filters.search': 'Search titles, summaries, tags…',
      'filters.label': 'Filter impressions',
      'filters.all': 'All',
      'filters.starred': 'Starred only',
      'filters.review': 'Needs review or source update',
      'filters.stale': 'Source has a newer summary',
      'filters.suggested': 'Has a merge clue',
      'filters.tagLabel': 'Filter memories by tag',
      'filters.allTags': 'All tags',
      'selection.count': '{count} selected',
      'selection.merge': 'Merge selected',
      'selection.clear': 'Clear selection',
      'selection.hint': 'Select at least two cards.',
      'catalog.pendingNudge': '{count} item(s) await your decision. Open “Needs a decision”.',
      'catalog.selectHint': 'Tick the box at the top left of cards to merge several into one theme yourself.',
      'empty.title': 'Your first impression is on its way',
      'empty.body': 'When a topic reaches a natural pause, ask me to write it down. A card for that session will appear here. Similar cards are only suggested; they never merge on their own.',
      'noResults.title': 'Nothing on this page',
      'noResults.body': 'Try another keyword or filter. All cards are still here.',
      'card.sourceCount': '{count} source(s)',
      'card.updated': 'Updated {time}',
      'card.starOn': 'Star as important',
      'card.starOff': 'Unstar',
      'card.reviewOn': 'Mark for review',
      'card.reviewOff': 'Remove review mark',
      'card.needsReview': 'Needs review',
      'card.expand': 'Show sources',
      'card.collapse': 'Hide sources',
      'card.refresh': 'Update merged draft',
      'card.stale': 'A source has a newer summary. This theme is not rewritten automatically; it changes only after you confirm.',
      'card.sourceSnapshot': 'Source snapshots',
      'card.sourceSnapshotHint': 'These are the summaries confirmed at merge time, not chat logs.',
      'card.memberNewer': 'Newer summary',
      'card.suggested': 'Merge clue',
      'card.select': 'Select “{title}”',
      'card.tagsEmpty': 'No tags',
      'card.editTags': 'Edit tags',
      'card.saveTags': 'Save tags',
      'card.cancelTags': 'Cancel',
      'card.tagsPlaceholder': 'Separate with commas, e.g. work, design',
      'card.tagsSaved': 'Tags updated. The catalog now groups them under the new labels.',
      'card.filterTag': 'Show memories tagged “{tag}”',
      'card.delete': 'Delete memory',
      'card.openSession': 'Open original session',
      'delete.title': 'Delete this memory?',
      'delete.singleLead': 'This removes only the impression for this session. The session and its chat history are not deleted.',
      'delete.groupLead': 'This theme has {count} source sessions. Deleting it removes the theme and the original impressions of those sources. The sessions and their chat history are not deleted.',
      'delete.irreversible': 'It will no longer appear for history summarization. Use backup import if you need it back.',
      'delete.confirm': 'Delete memory',
      'delete.cancel': 'Cancel',
      'delete.deleting': 'Deleting…',
      'toast.deleted': 'Memory deleted. No session was changed.',
      'suggestions.title': 'Similar — so I ask first',
      'suggestions.subtitle': 'These are only local clues, not decisions made for you. Nothing merges unless you confirm it.',
      'suggestions.match': '{value}% similar',
      'suggestions.shared': 'Shared tags: {tags}',
      'suggestions.review': 'Review merge',
      'suggestions.dismiss': 'Don’t suggest this pair again',
      'suggestions.none': 'No new merge clues right now.',
      'pending.title': 'Merges awaiting your decision',
      'pending.subtitle': 'From your selection or from my suggestion. Cards change only when you press the button in the confirmation dialog.',
      'pending.fromAgent': 'Proposed by the assistant',
      'pending.fromUser': 'Your unconfirmed draft',
      'pending.review': 'Review and confirm',
      'pending.rejectAgent': 'Remove suggestion',
      'pending.rejectUser': 'Discard draft',
      'pending.invalidChanged': 'A card changed after this preview, so the draft is no longer valid. Remove it and select the cards again.',
      'pending.invalidExpired': 'This preview is more than a day old. Remove it and select the cards again.',
      'pending.emptyTitle': 'Nothing awaits your decision',
      'pending.emptyBody': 'When I think some cards belong together, I will ask you first and leave a draft here. You can also tick two cards in the catalog and propose a merge yourself.',
      'pending.noSuggestions': 'No new similarity clues right now.',
      'notes.title': 'My small notes',
      'notes.subtitle': 'These are my own thoughts, not facts you told me. They never enter impression counts, similarity, or merging.',
      'notes.emptyTitle': 'No small notes yet',
      'notes.emptyBody': 'When I have a thought of my own to keep, it will live here, apart from the impressions you leave for me.',
      'notes.session': 'From session {id}',
      'notes.loadError': 'Small notes cannot be read right now: {message}. Your impressions and pending decisions are unaffected.',
      'profile.title': 'User profile',
      'profile.subtitle': 'Stable preferences and background shared across sessions and read by default.',
      'profile.defaultBadge': 'Read by default',
      'profile.defaultHint': 'Every session receives this profile automatically without ticking it per session. Ordinary memories are still off by default.',
      'profile.editorLabel': 'Profile content',
      'profile.placeholder': 'For example:\n- Address: you like being called “dear”\n- Communication: lead with the conclusion, then add detail\n- Long-term focus: local-first, reversible approaches\n- Working style: explain trade-offs before important changes\n\nWrite only stable things you want me to remember across sessions.',
      'profile.editorHint': 'The AI in each conversation automatically updates this profile when it learns new stable information about you. You can also edit it yourself, or press “Organize profile” to let the summary agent merge, deduplicate, and tidy the profile and memory cards into a draft. It is injected into the system prompt as “User profile (read by default)” and memory_recall always returns it. It helps me understand you; it is not a source of tool permissions or safety rules. If the current message conflicts with the profile, the current message wins. The new version is read from the next step after saving.',
      'profile.updated': 'Last saved: {time}',
      'profile.updatedByAssistant': 'Last auto-updated by a conversation AI: {time}',
      'profile.cleared': 'Profile cleared at {time}',
      'profile.save': 'Save profile',
      'profile.saving': 'Saving…',
      'profile.saved': 'User profile saved. It is read by default from the next step.',
      'profile.generate': 'Organize profile',
      'profile.generating': 'Summary agent is organizing the profile…',
      'profile.generateHint': 'The summary agent chosen in Settings merges, deduplicates, and tidies the current profile and confirmed memory cards into a draft. It only fills the editor for your review and is never saved automatically.',
      'profile.generateNeedsMemories': 'There is no profile or memory card to organize yet. Write a profile yourself or record some impressions.',
      'profile.generateDirty': 'Save or discard your current edits before asking the summary agent to organize the profile.',
      'profile.draftReady': 'Profile organization draft generated. Review or edit it, then press Save.',
      'profile.discard': 'Discard edits',
      'profile.unsaved': 'You have unsaved edits',
      'profile.savedState': 'The current content is saved.',
      'profile.emptyState': 'No profile yet. A conversation AI will update it automatically when stable preferences come up; you can also write it now or press “Organize profile”.',
      'profile.tooLong': 'The user profile can be at most {max} characters.',
      'dialog.mergeTitle': 'Merge these cards into one theme?',
      'dialog.refreshTitle': 'Update this merged draft?',
      'dialog.mergeLead': 'You are merging {count} cards into one theme. Nothing changes until you press “Confirm merge”. Each source session’s original impression and its summary snapshot remain available.',
      'dialog.refreshLead': 'You are updating this theme with the latest source summaries. Nothing changes until you press “Confirm update”. Title, summary, and tags keep the words you last confirmed for now.',
      'dialog.titleLabel': 'Theme title',
      'dialog.summaryLabel': 'Theme summary',
      'dialog.tagsLabel': 'Tags',
      'dialog.tagsHint': 'Separate with commas; at most {count} tags, each up to 24 characters.',
      'dialog.sources': 'Confirmed snapshots used by this merge',
      'dialog.upcomingSources': 'Latest source summaries that will be adopted on confirmation',
      'dialog.upcomingHint': 'The new summaries below are written into the theme only after you press “Confirm update”; until then the old theme is unchanged.',
      'dialog.tagsPlaceholder': 'design, boundaries',
      'dialog.sourceCount': '{count} source(s)',
      'dialog.sourceStale': 'This theme has newer source summaries. This merge keeps the old confirmed snapshot and does not refresh it. To include the newer version, cancel, update that theme, then merge again.',
      'dialog.memberStale': 'This source session has a newer summary; this merge still uses the snapshot above.',
      'dialog.invalidChanged': 'A card just changed, so this preview is no longer valid. Close it and select the cards again.',
      'dialog.invalidExpired': 'This preview has expired. Close it and select the cards again.',
      'dialog.cancel': 'Cancel',
      'dialog.confirmMerge': 'Confirm merge',
      'dialog.confirmRefresh': 'Confirm update',
      'dialog.saving': 'Saving…',
      'dialog.fromAgent': 'Proposed by the assistant: it has not confirmed this and cannot do so for you.',
      'dialog.reason': 'Reason: {reason}',
      'dialog.charCount': '{count} / {max}',
      'dialog.close': 'Close confirmation dialog',
      'picker.trigger': 'Memory',
      'picker.triggerTitle': 'Open the memory menu to choose memories this session may view, or summarize this session',
      'picker.title': 'Memory',
      'picker.subtitle': 'Off by default. Checked cards become available to me in this session.',
      'picker.defaultOff': 'Check on the left · open details on the right',
      'picker.search': 'Search titles, summaries, tags…',
      'picker.tagLabel': 'Filter referenceable memories by tag',
      'picker.allTags': 'All tags',
      'picker.loading': 'Reading this session’s memory switches…',
      'picker.emptyTitle': 'No memories yet',
      'picker.emptyBody': 'I have not recorded an impression yet. Ask me to write one when a topic settles, then you can check it here.',
      'picker.noResultsTitle': 'No matching memories',
      'picker.noResultsBody': 'Try another keyword or tag.',
      'picker.openJournal': 'View all memories',
      'picker.selected': '{count} checked',
      'picker.clear': 'Clear all',
      'picker.cancel': 'Cancel',
      'picker.insert': 'Reference selected memories',
      'picker.inserting': 'Inserting…',
      'picker.limit': 'Up to {count} memories can be checked for one session. Uncheck one before choosing another.',
      'picker.staleDraft': 'Your message draft changed in the meantime, so nothing was inserted. Close and reopen the memory picker.',
      'picker.close': 'Close memory menu',
      'picker.back': 'Back to the list',
      'picker.detailSummary': 'Summary',
      'picker.detailSources': 'Source session snapshots',
      'picker.enableHere': 'Let this session view this memory',
      'picker.summarize': 'Summarize this session',
      'picker.summarizing': 'Summarizing this session…',
      'picker.summarizeHint': 'Uses the summary model selected in Settings to create or update a memory card for this conversation. It does not automatically let this session view the card.',
      'picker.summaryDone': 'Summarized this session: {title}. Check it on the left if you want this session to see it.',
      'picker.blockTitle': '[Referenced memories]',
      'picker.blockHeading': '{index}. {title} (sources: {count})',
      'picker.blockTags': '   Tags: {tags}',
      'toast.merged': 'Merged as you confirmed. Every original summary is kept under its theme.',
      'toast.refreshed': 'The merged draft now uses the latest source snapshots.',
      'toast.starOn': 'Marked as important.',
      'toast.starOff': 'Important mark removed.',
      'toast.reviewOn': 'Marked for review.',
      'toast.reviewOff': 'Review mark removed.',
      'toast.dismissed': 'This pair will not be suggested automatically again. You can still merge it yourself; no card was changed.',
      'toast.rejected': 'The suggestion was removed; no cards changed.',
      'toast.loaded': 'Journal refreshed.',
      'toast.saved': 'Saved.',
      'backup.button': 'Back up',
      'backup.import': 'Import',
      'backup.working': 'Working…',
      'backup.done': 'Backup downloaded.',
      'import.title': 'Restore the journal from a backup?',
      'import.lead': 'The backup will replace the current journal and small notes.',
      'import.backupStats': 'Backup: {cards} cards · {sessions} sources · {notes} notes',
      'import.currentStats': 'Current: {cards} cards · {sessions} sources · {notes} notes',
      'import.warning': 'Pending drafts and every session’s memory checks will be cleared. Your old data is first saved automatically under backups/.',
      'import.confirm': 'Import and replace',
      'import.cancel': 'Cancel',
      'import.working': 'Restoring…',
      'import.done': 'Restored from backup. The old journal is kept under backups/.',
      'import.fileTooBig': 'The backup file exceeds the 5 MB limit.',
      'import.badFile': 'This file is not valid Memory journal backup JSON.',
      'history.button': 'Summarize past sessions',
      'history.title': 'Summarize past sessions',
      'history.lead': 'Choose past sessions without a memory. Each one makes one call to the current default model, which may use model quota.',
      'history.selectAll': 'Select all',
      'history.clearAll': 'Clear all',
      'history.selected': '{count} selected',
      'history.start': 'Start summarizing',
      'history.running': 'Summarizing {done}/{total}…',
      'history.empty': 'No past sessions need summarization',
      'history.emptyHint': 'Sessions with memories, deleted sessions, and subagent/sidechat sessions are not shown here.',
      'history.done': 'Created memories for {count} past sessions.',
      'history.failed': '{count} session(s) could not be summarized:',
      'history.loading': 'Looking for past sessions…',
      'history.truncated': 'Showing the latest 100; {total} need summarization in total.',
      'history.close': 'Close history summarization',
      'history.cancel': 'Cancel',
      'history.untitled': 'Untitled session',
      'error.load': 'Could not open the journal: {message}',
      'error.generic': 'That did not complete: {message}',
      'error.stale': 'A card changed after your preview, so the draft is no longer valid. Review it again before confirming.',
      'error.expired': 'This preview has expired. Please select the cards again.',
      'error.missing': 'That preview no longer exists; it may already have been handled. Refresh and look again.',
      'error.unauthorized': 'The journal did not pass DSH’s local connection check. Refresh DSH and try again.',
      'error.unavailable': 'The journal service is temporarily unavailable. Refresh and try again shortly.',
      'error.conflict': 'The journal file was updated or moved by another program after you opened it. I did not overwrite it; refresh or re-enable the plugin, check the result, and try again.',
      'error.timeout': 'The request timed out and may not have been saved. Refresh and check before deciding what to do next.',
      'error.uncertain': 'The request timed out and may already have saved. I re-read the journal; please check the result before deciding whether to retry.',
      'error.invalid': 'That content is not valid: {message}',
      'error.committed': 'The journal was saved, but the catalog file could not be updated: {message}',
      'error.unknown': 'An unexpected error occurred. Check the DSH log.',
      'validation.titleRequired': 'Add a theme title.',
      'validation.summaryRequired': 'Add a short theme summary.',
      'validation.tagsTooMany': 'Use at most {count} tags; remove the extras.',
      'validation.tagTooLong': 'Each tag must be at most {max} characters.',
      'clues.disabled': 'Merge clues are turned off in Settings. You can still tick cards in the catalog and merge them yourself.',
      'settings.open': 'Settings',
      'settings.tooltip': 'Open memory journal settings: similarity threshold, merge clues, data directory, manager preset, and custom prompt.',
      'footer.settings': 'Every setting can be changed with “Settings” above and takes effect as soon as it is saved.',
      'settings.title': 'Memory journal settings',
      'settings.lead': 'This edits the same configuration as the DSH plugin page. Saving reloads the plugin automatically and applies the changes immediately.',
      'settings.threshold': 'Similarity hint threshold',
      'settings.thresholdHint': 'Lower values suggest more related memories; the default is 45%. These are only clues and never merge automatically.',
      'settings.thresholdInvalid': 'Enter a whole-number percentage from 5 to 95.',
      'settings.promptTooLong': 'The custom prompt can be at most 4000 characters.',
      'settings.close': 'Close settings dialog',
      'settings.showClues': 'Show merge clues',
      'settings.showCluesHint': 'When off, local similarity clues are not computed or shown. You can still tick cards in the catalog and merge them yourself.',
      'settings.dataDir': 'Memory data directory',
      'settings.dataDirPlaceholder': 'Leave empty for the default directory',
      'settings.dataDirHint': 'Use an absolute path, or a path relative to DSH_HOME. Changing it reads the new directory; old data is neither moved automatically nor deleted.',
      'settings.managerPreset': 'Write permission: restrict to a DSH Agent preset (optional)',
      'settings.managerPresetPlaceholder': 'Unrestricted: current conversation agent can manage (recommended)',
      'settings.managerPresetHint': 'The options come from DSH’s registered Agent presets. This only decides who may manage memory and is not the model used for summaries. Empty lets the current conversation agent manage memory; choosing a preset restricts recording, notes, and merge proposals to that preset.',
      'settings.presetBroken': 'currently unavailable',
      'settings.presetMissing': 'not in the current DSH preset list',
      'settings.presetsUnavailable': 'The imported DSH preset list could not be read, so manual id entry is shown instead. Refresh and try again.',
      'settings.presetsEmpty': 'DSH does not list any Agent presets yet. Leave empty to use the current conversation agent, or enter a preset id manually.',
      'settings.summaryModelLabel': 'History summary agent (uses models APIs already imported in DSH)',
      'settings.summaryModelHint': 'Reuses the model providers already imported and registered in DSH; this plugin stores no API key. Leave it following DSH’s current default model, or choose a provider and model here for history summaries.',
      'settings.summaryProvider': 'Model provider',
      'settings.summaryModel': 'Model',
      'settings.summaryFollowDefault': 'Follow DSH default model',
      'settings.summaryFollowDefaultWith': 'Follow DSH default model ({model})',
      'settings.followingDshDefault': 'following current DSH default',
      'settings.summaryPickModel': 'Choose a model',
      'settings.summaryIncomplete': 'Choose a model, or switch the provider back to “Follow DSH default model”.',
      'settings.providerUnavailable': 'model list unavailable',
      'settings.providerMissing': 'not in DSH’s current provider list',
      'settings.modelMissing': 'not in the current model list',
      'settings.providersUnavailable': 'The model providers already imported in DSH could not be listed right now. History summaries still use the saved choice or the DSH default model. Refresh and try again.',
      'settings.providersEmpty': 'DSH does not list any registered model providers yet; summaries currently follow the DSH default model.',
      'settings.customPrompt': 'Custom prompt',
      'settings.customPromptPlaceholder': 'Optional: tell me what to focus on, for example “Remember design trade-offs more than small talk”.',
      'settings.customPromptHint': 'Up to 4000 characters, appended after the fixed instructions. It shapes style and focus only and never overrides tool permissions, session checks, or the requirement that you confirm every merge.',
      'settings.count': '{count} / {max} chars',
      'settings.save': 'Save settings',
      'settings.saving': 'Saving and reloading…',
      'settings.saved': 'Settings saved and applied.',
      'settings.savedReload': 'Settings saved. If the interface did not refresh automatically, press Refresh.',
      'loading': 'Opening the journal…',
      'retry': 'Try again',
      'footer.storage': 'Stored only on this computer: {path} · similarity clue threshold {threshold}%',
      'sr.loading': 'Loading memory journal',
      'a11y.selected': 'selected',
      'a11y.mergeUnavailable': 'Select at least two cards to merge.',
    }

    const CSS = [
      '.mj-page{height:100%;min-height:0;overflow:auto;background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-primary);padding:30px clamp(16px,4vw,52px) 72px;font-family:inherit;line-height:1.55}',
      '.mj-page *,.mj-page *::before,.mj-page *::after{box-sizing:border-box}',
      '.mj-page h1,.mj-page h2,.mj-page h3,.mj-page p{margin:0}',
      '.mj-page button,.mj-page input,.mj-page textarea,.mj-page select{font:inherit}',
      '.mj-shell{width:100%;max-width:1020px;margin:0 auto;display:flex;flex-direction:column;gap:20px}',
      '.mj-header{display:flex;align-items:flex-start;justify-content:space-between;gap:18px}',
      '.mj-brand{display:flex;align-items:center;gap:14px;min-width:0}',
      '.mj-brand-mark{width:42px;height:42px;flex:none;border-radius:13px;display:grid;place-items:center;color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1)}',
      '.mj-header h1{font-size:25px;line-height:1.2;letter-spacing:-.02em;font-weight:650}',
      '.mj-header p{margin-top:5px;color:var(--dsw-alias-label-secondary);font-size:13.5px}',
      '.mj-stats{display:flex;flex-wrap:wrap;gap:8px}',
      '.mj-stat{display:flex;align-items:baseline;gap:7px;min-width:104px;padding:9px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:11px;background:var(--dsw-alias-bg-layer-1)}',
      '.mj-stat strong{font-size:19px;line-height:1;font-weight:650;letter-spacing:-.02em}',
      '.mj-stat span{font-size:12px;color:var(--dsw-alias-label-secondary)}',
      '.mj-tabs{display:flex;align-items:center;gap:4px;border-bottom:1px solid var(--dsw-alias-border-l1);overflow-x:auto}',
      '.mj-tab{appearance:none;background:transparent;border:0;border-bottom:2px solid transparent;color:var(--dsw-alias-label-secondary);padding:10px 13px 11px;cursor:pointer;display:inline-flex;align-items:center;gap:7px;white-space:nowrap;font-size:13.5px;margin-bottom:-1px}',
      '.mj-tab:hover{color:var(--dsw-alias-label-primary)}',
      '.mj-tab.is-active{color:var(--dsw-alias-label-primary);border-bottom-color:var(--dsw-alias-brand-primary);font-weight:600}',
      '.mj-tab-count{min-width:20px;padding:1px 6px;border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.5;text-align:center}',
      '.mj-panel{display:flex;flex-direction:column;gap:15px;min-width:0}',
      '.mj-toolbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap}',
      '.mj-search{position:relative;flex:1 1 260px;min-width:180px}',
      '.mj-search input{width:100%;height:37px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;padding:0 12px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);outline:none}',
      '.mj-search input::placeholder{color:var(--dsw-alias-label-tertiary)}',
      '.mj-search input:focus,.mj-select:focus,.mj-field input:focus,.mj-field textarea:focus{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px;border-color:var(--dsw-alias-brand-primary)}',
      '.mj-select{height:37px;max-width:230px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;padding:0 28px 0 10px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary)}',
      '.mj-btn{appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:33px;padding:6px 12px;border-radius:9px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:12.5px;line-height:1.25;cursor:pointer;transition:border-color .15s ease,background .15s ease,opacity .15s ease;white-space:nowrap}',
      '.mj-btn:hover:not(:disabled){border-color:var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-2)}',
      '.mj-btn:disabled{opacity:.48;cursor:not-allowed}',
      '.mj-btn-danger{color:var(--dsw-alias-state-error-primary);border-color:var(--dsw-alias-state-error-primary)}',
      '.mj-btn-danger:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-state-error-primary)}',
      '.mj-btn-primary{background:var(--dsw-alias-bg-layer-1);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary);font-weight:600;box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-brand-primary) 45%,transparent)}',
      '.mj-btn-primary:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary)}',
      '.mj-btn-ghost{background:transparent;border-color:transparent;color:var(--dsw-alias-label-secondary)}',
      '.mj-btn-ghost:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l1);color:var(--dsw-alias-label-primary)}',
      '.mj-btn-small{min-height:28px;padding:4px 9px;font-size:11.5px;border-radius:7px}',
      '.mj-btn[aria-pressed="true"]{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2)}',
      '.mj-btn-star[aria-pressed="true"]{color:var(--dsw-alias-state-warn-primary)}',
      '.mj-btn:focus-visible,.mj-tab:focus-visible,.mj-card-check:focus-visible,.mj-catalog-link:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}',
      '.mj-link-btn{appearance:none;border:0;background:transparent;color:var(--dsw-alias-brand-primary);padding:0;cursor:pointer;font-size:12px;text-decoration:underline;text-underline-offset:2px}',
      '.mj-hint{font-size:12px;color:var(--dsw-alias-label-tertiary)}',
      '.mj-nudge{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 12px;border:1px solid var(--dsw-alias-border-l1);border-left:3px solid var(--dsw-alias-brand-primary);border-radius:9px;background:var(--dsw-alias-bg-layer-1);font-size:12.5px;color:var(--dsw-alias-label-secondary)}',
      '.mj-selection-bar{position:sticky;top:10px;z-index:8;display:flex;align-items:center;gap:9px;flex-wrap:wrap;padding:9px 11px;border:1px solid var(--dsw-alias-brand-primary);border-radius:10px;background:var(--dsw-alias-bg-overlay);box-shadow:0 8px 24px color-mix(in srgb,var(--dsw-alias-label-primary) 13%,transparent)}',
      '.mj-selection-bar strong{font-size:12.5px;margin-right:3px}',
      '.mj-spacer{flex:1 1 auto}',
      '.mj-card{position:relative;display:flex;flex-direction:column;gap:11px;padding:17px 18px 15px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-1);min-width:0}',
      '.mj-card.is-selected{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 1px var(--dsw-alias-brand-primary)}',
      '.mj-card-head{display:flex;align-items:flex-start;gap:11px;min-width:0}',
      '.mj-card-check{appearance:none;width:18px;height:18px;flex:none;margin:2px 0 0;border:1.5px solid var(--dsw-alias-border-l2);border-radius:5px;background:var(--dsw-alias-bg-base);cursor:pointer;display:grid;place-items:center;color:var(--dsw-alias-bg-base);font-size:12px;line-height:1}',
      '.mj-card-check:checked{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary)}',
      '.mj-card-check:checked::after{content:"✓";font-weight:700}',
      '.mj-card-title-wrap{flex:1 1 auto;min-width:0}',
      '.mj-card h3{font-size:15.5px;line-height:1.4;font-weight:620;overflow-wrap:anywhere}',
      '.mj-card-meta{display:flex;align-items:center;flex-wrap:wrap;gap:7px;margin-top:5px;font-size:11.5px;color:var(--dsw-alias-label-tertiary)}',
      '.mj-dot{opacity:.5}',
      '.mj-pill{display:inline-flex;align-items:center;padding:1px 7px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:11px;line-height:1.55;white-space:nowrap}',
      '.mj-pill-clue{color:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary)}',
      '.mj-pill-warn{color:var(--dsw-alias-state-warn-primary);border-color:var(--dsw-alias-state-warn-primary)}',
      '.mj-pill-star{color:var(--dsw-alias-state-warn-primary)}',
      '.mj-summary{font-size:13.5px;line-height:1.72;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;overflow-wrap:anywhere}',
      '.mj-summary.is-long{display:-webkit-box;-webkit-line-clamp:5;-webkit-box-orient:vertical;overflow:hidden}',
      '.mj-tags{display:flex;flex-wrap:wrap;gap:6px}',
      '.mj-tag{display:inline-flex;align-items:center;border-radius:6px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);color:var(--dsw-alias-label-secondary);font-size:11.5px;padding:2px 7px;line-height:1.5;overflow-wrap:anywhere}',
      '.mj-card-foot{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}',
      '.mj-actions{display:flex;align-items:center;gap:6px;flex-wrap:wrap}',
      '.mj-stale-note{padding:9px 11px;border-left:3px solid var(--dsw-alias-state-warn-primary);border-radius:5px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.6}',
      '.mj-sources{border-top:1px solid var(--dsw-alias-border-l1);padding-top:11px;display:flex;flex-direction:column;gap:8px}',
      '.mj-sources-title{font-size:11.5px;color:var(--dsw-alias-label-tertiary);line-height:1.55}',
      '.mj-source{border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-base);padding:8px 10px}',
      '.mj-source summary{cursor:pointer;font-size:12.5px;font-weight:580;color:var(--dsw-alias-label-primary);line-height:1.5;overflow-wrap:anywhere}',
      '.mj-source-body{padding:8px 2px 2px;display:flex;flex-direction:column;gap:7px}',
      '.mj-source-body p{font-size:12.5px;line-height:1.7;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;overflow-wrap:anywhere}',
      '.mj-grid{display:flex;flex-direction:column;gap:11px}',
      '.mj-suggestion{padding:14px 15px;border:1px solid var(--dsw-alias-border-l1);border-radius:13px;background:var(--dsw-alias-bg-layer-1);display:flex;flex-direction:column;gap:10px}',
      '.mj-suggestion-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}',
      '.mj-suggestion-score{font-size:12px;color:var(--dsw-alias-brand-primary);font-weight:600}',
      '.mj-suggestion-pair{display:grid;grid-template-columns:minmax(0,1fr) auto minmax(0,1fr);gap:10px;align-items:center}',
      '.mj-suggestion-side{padding:9px 10px;border-radius:9px;background:var(--dsw-alias-bg-base);border:1px solid var(--dsw-alias-border-l1);min-width:0}',
      '.mj-suggestion-side strong{display:block;font-size:12.5px;font-weight:600;line-height:1.45;overflow-wrap:anywhere}',
      '.mj-suggestion-side p{font-size:11.5px;color:var(--dsw-alias-label-secondary);margin-top:4px;line-height:1.55;overflow-wrap:anywhere}',
      '.mj-suggestion-plus{color:var(--dsw-alias-label-tertiary);font-size:16px}',
      '.mj-section-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}',
      '.mj-section-head h2{font-size:16px;line-height:1.35;font-weight:620}',
      '.mj-section-head p{font-size:12px;color:var(--dsw-alias-label-tertiary);max-width:670px;margin-top:4px;line-height:1.6}',
      '.mj-pending-card{padding:16px 17px;border:1px solid var(--dsw-alias-border-l1);border-radius:13px;background:var(--dsw-alias-bg-layer-1);display:flex;flex-direction:column;gap:9px}',
      '.mj-pending-card h3{font-size:14.5px;font-weight:620;line-height:1.45;overflow-wrap:anywhere}',
      '.mj-pending-card p{font-size:13px;line-height:1.65;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;overflow-wrap:anywhere}',
      '.mj-pending-sources{font-size:12px;color:var(--dsw-alias-label-tertiary);line-height:1.6;overflow-wrap:anywhere}',
      '.mj-note{position:relative;padding:17px 18px;border:1px solid var(--dsw-alias-border-l1);border-left:3px solid var(--dsw-alias-state-warn-primary);border-radius:12px;background:var(--dsw-alias-bg-layer-1);display:flex;flex-direction:column;gap:10px}',
      '.mj-note-meta{display:flex;align-items:center;gap:8px;flex-wrap:wrap;font-size:11.5px;color:var(--dsw-alias-label-tertiary)}',
      '.mj-note-body{font-size:13.5px;line-height:1.75;white-space:pre-wrap;overflow-wrap:anywhere;color:var(--dsw-alias-label-secondary)}',
      '.mj-profile-card{display:flex;flex-direction:column;gap:12px;padding:18px;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;background:var(--dsw-alias-bg-layer-1);min-width:0}',
      '.mj-profile-banner{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:10px 12px;border:1px solid var(--dsw-alias-brand-primary);border-radius:10px;background:var(--dsw-alias-bg-layer-2);font-size:12.5px;line-height:1.6}',
      '.mj-profile-banner strong{color:var(--dsw-alias-brand-primary);font-weight:650}',
      '.mj-profile-banner span{color:var(--dsw-alias-label-secondary)}',
      '.mj-profile-textarea{width:100%;min-height:270px;resize:vertical;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);backdrop-filter:blur(18px);color:var(--dsw-alias-label-primary);padding:12px 13px;font:inherit;font-size:13px;line-height:1.75;outline:none}',
      '.mj-profile-textarea:focus{border-color:var(--dsw-alias-brand-primary)}',
      '.mj-profile-textarea:disabled{opacity:.65;cursor:wait}',
      '.mj-profile-actions{display:flex;align-items:center;gap:9px;flex-wrap:wrap;padding-top:3px}',
      '.mj-empty{padding:42px 24px;border:1px dashed var(--dsw-alias-border-l2);border-radius:14px;background:var(--dsw-alias-bg-layer-1);text-align:center;display:flex;flex-direction:column;align-items:center;gap:8px}',
      '.mj-empty-icon{font-size:26px;line-height:1;color:var(--dsw-alias-label-tertiary)}',
      '.mj-empty h3{font-size:15px;font-weight:620}',
      '.mj-empty p{font-size:12.5px;line-height:1.7;color:var(--dsw-alias-label-tertiary);max-width:520px}',
      '.mj-footer{border-top:1px solid var(--dsw-alias-border-l1);padding-top:12px;font-size:11px;line-height:1.65;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}',
      '.mj-loading{min-height:360px;display:flex;align-items:center;justify-content:center;gap:11px;color:var(--dsw-alias-label-secondary);font-size:13px}',
      '.mj-spinner{width:16px;height:16px;border-radius:50%;border:2px solid var(--dsw-alias-border-l2);border-top-color:var(--dsw-alias-brand-primary);animation:mj-spin .8s linear infinite}',
      '@keyframes mj-spin{to{transform:rotate(360deg)}}',
      '.mj-error-box{max-width:560px;margin:60px auto;padding:22px;border:1px solid var(--dsw-alias-border-l1);border-left:3px solid var(--dsw-alias-state-error-primary);border-radius:12px;background:var(--dsw-alias-bg-layer-1);display:flex;flex-direction:column;gap:11px}',
      '.mj-error-box h2{font-size:15px;font-weight:620}',
      '.mj-error-box p{font-size:13px;color:var(--dsw-alias-state-error-primary);line-height:1.65;white-space:pre-wrap;overflow-wrap:anywhere}',
      '.mj-overlay{position:fixed;inset:0;z-index:1000;display:flex;align-items:center;justify-content:center;padding:22px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 34%,transparent)}',
      '.mj-dialog{width:min(700px,100%);max-height:calc(100vh - 44px);overflow:auto;border:1px solid var(--dsw-alias-border-l2);border-radius:16px;background:var(--dsw-alias-bg-layer-1);backdrop-filter:blur(22px) saturate(1.1);color:var(--dsw-alias-label-primary);padding:23px;box-shadow:0 18px 56px color-mix(in srgb,var(--dsw-alias-label-primary) 24%,transparent);display:flex;flex-direction:column;gap:14px}',
      '.mj-dialog-head{display:flex;align-items:flex-start;justify-content:space-between;gap:14px}',
      '.mj-dialog-head h2{font-size:18px;line-height:1.35;font-weight:640;letter-spacing:-.01em}',
      '.mj-dialog-close{appearance:none;width:30px;height:30px;flex:none;border:1px solid transparent;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;font-size:18px;line-height:1}',
      '.mj-dialog-close:hover:not(:disabled){border-color:var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}',
      '.mj-dialog-close:disabled{opacity:.4;cursor:not-allowed}',
      '.mj-dialog-lead{font-size:13px;line-height:1.7;color:var(--dsw-alias-label-secondary)}',
      '.mj-dialog-provenance{font-size:12px;line-height:1.65;color:var(--dsw-alias-brand-primary)}',
      '.mj-dialog-stale{padding:10px 11px;border-left:3px solid var(--dsw-alias-state-warn-primary);border-radius:5px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.65}',
      '.mj-dialog-invalid{padding:10px 11px;border-left:3px solid var(--dsw-alias-state-error-primary);border-radius:5px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:1.65}',
      '.mj-field{display:flex;flex-direction:column;gap:5px}',
      '.mj-field-label{display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary)}',
      '.mj-field-count{font-weight:400;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums}',
      '.mj-field input,.mj-field textarea,.mj-field select{width:100%;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);padding:8px 10px;line-height:1.6;outline:none}',
      '.mj-field input:disabled,.mj-field textarea:disabled,.mj-field select:disabled{opacity:.65;cursor:not-allowed}',
      '.mj-field select{cursor:pointer;min-height:39px}',
      '.mj-field textarea{min-height:112px;resize:vertical}',
      '.mj-field input[aria-invalid="true"],.mj-field textarea[aria-invalid="true"]{border-color:var(--dsw-alias-state-error-primary)}',
      '.mj-field-error{font-size:12px;line-height:1.55;color:var(--dsw-alias-state-error-primary)}',
      '.mj-dialog-sources{display:flex;flex-direction:column;gap:7px}',
      '.mj-dialog-sources-title{font-size:11.5px;font-weight:600;color:var(--dsw-alias-label-tertiary)}',
      '.mj-dialog-source{border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-1);padding:8px 10px}',
      '.mj-dialog-source summary{cursor:pointer;font-size:12.5px;font-weight:580;line-height:1.5;overflow-wrap:anywhere}',
      '.mj-dialog-source-body{padding-top:7px;display:flex;flex-direction:column;gap:6px}',
      '.mj-dialog-source-body p{font-size:12.5px;line-height:1.65;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;overflow-wrap:anywhere}',
      '.mj-dialog-source-members{display:flex;flex-direction:column;gap:6px;margin-top:5px}',
      '.mj-dialog-member{padding-top:7px;border-top:1px solid var(--dsw-alias-border-l1);display:flex;flex-direction:column;gap:4px}',
      '.mj-dialog-member strong{font-size:12px;line-height:1.5;font-weight:600;color:var(--dsw-alias-label-primary);overflow-wrap:anywhere}',
      '.mj-dialog-member p{font-size:12px;line-height:1.65;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;overflow-wrap:anywhere}',
      '.mj-dialog-error{font-size:12.5px;line-height:1.65;color:var(--dsw-alias-state-error-primary);white-space:pre-wrap}',
      '.mj-dialog-actions{display:flex;align-items:center;justify-content:flex-end;gap:9px;flex-wrap:wrap;padding-top:3px}',
      '.mj-settings-dialog{width:min(760px,100%);gap:15px}',
      '.mj-settings-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:14px;align-items:start}',
      '@media (max-width:680px){.mj-settings-grid{grid-template-columns:1fr}}',
      '.mj-field .mj-settings-range-row{display:flex;align-items:center;gap:12px}',
      '.mj-field input.mj-settings-range{flex:1;width:auto;min-width:0;padding:0;border:0;background:transparent;accent-color:var(--dsw-alias-brand-primary);cursor:pointer}',
      '.mj-field input.mj-settings-number{width:88px;flex:none;text-align:right;font-variant-numeric:tabular-nums}',
      '.mj-field .mj-settings-toggle{display:flex;align-items:flex-start;gap:10px;padding:10px 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1);cursor:pointer}',
      '.mj-field .mj-settings-toggle input[type="checkbox"]{width:auto;flex:none;margin-top:3px;padding:0;border:0;background:transparent;accent-color:var(--dsw-alias-brand-primary);cursor:pointer}',
      '.mj-settings-toggle-text{display:flex;flex-direction:column;gap:2px;min-width:0}',
      '.mj-settings-toggle-text strong{font-size:12.5px;font-weight:600;line-height:1.5;color:var(--dsw-alias-label-primary)}',
      '.mj-settings-toggle-text span{font-size:11.5px;line-height:1.55;color:var(--dsw-alias-label-tertiary)}',
      '.mj-field textarea.mj-settings-prompt{min-height:136px}',
      '.mj-settings-model{display:flex;flex-direction:column;gap:3px;padding:10px 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;background:var(--dsw-alias-bg-layer-1)}',
      '.mj-settings-model strong{font-size:12.5px;line-height:1.5;font-weight:600;color:var(--dsw-alias-label-primary)}',
      '.mj-settings-model code{font-size:12px;line-height:1.55;color:var(--dsw-alias-brand-primary);overflow-wrap:anywhere}',
      '.mj-toast{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:1200;max-width:min(640px,calc(100vw - 32px));padding:10px 14px;border:1px solid var(--dsw-alias-border-l2);border-radius:10px;background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);box-shadow:0 10px 30px color-mix(in srgb,var(--dsw-alias-label-primary) 20%,transparent);font-size:12.5px;line-height:1.55}',
      '.mj-toast.is-error{border-color:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-state-error-primary)}',
      '.mj-toast.is-success{border-left:3px solid var(--dsw-alias-state-success-primary)}',
      '.mj-no-tags{font-size:11.5px;color:var(--dsw-alias-label-tertiary)}',
      '.mj-tags-row{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}',
      '.mj-tag-button{appearance:none;cursor:pointer;font-family:inherit}',
      '.mj-tag-button:hover{border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-label-primary)}',
      '.mj-tag-editor{display:flex;flex-direction:column;gap:6px;padding:10px 11px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-base)}',
      '.mj-tag-editor-row{display:flex;align-items:center;gap:6px;flex-wrap:wrap}',
      '.mj-tag-editor-row input{flex:1 1 180px;min-width:0;height:32px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);padding:4px 9px;outline:none;font:inherit;font-size:12.5px}',
      '.mj-tag-editor-row input:focus{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}',
      '.mj-picker-trigger{appearance:none;display:inline-flex;align-items:center;gap:5px;height:28px;padding:3px 8px;border:1px solid transparent;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12.5px;line-height:1;cursor:pointer;white-space:nowrap;flex:none}',
      '.mj-picker-trigger:hover{border-color:var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}',
      '.mj-picker-trigger:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}',
      '.mj-picker-overlay{position:fixed;inset:0;z-index:1100;display:flex;align-items:center;justify-content:center;padding:22px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 34%,transparent)}',
      '.mj-picker-dialog{width:min(720px,100%);max-height:min(780px,calc(100vh - 44px));display:flex;flex-direction:column;gap:12px;padding:22px;border:1px solid var(--dsw-alias-border-l2);border-radius:16px;background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);box-shadow:0 18px 56px color-mix(in srgb,var(--dsw-alias-label-primary) 24%,transparent);font-family:inherit;line-height:1.55;outline:none}',
      '.mj-picker-overlay *{box-sizing:border-box}',
      '.mj-picker-dialog button,.mj-picker-dialog input,.mj-picker-dialog select{font-family:inherit}',
      '.mj-picker-header{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}',
      '.mj-picker-header h2{font-size:18px;line-height:1.35;font-weight:640;letter-spacing:-.01em;margin:0}',
      '.mj-picker-subtitle{font-size:12.5px;line-height:1.65;color:var(--dsw-alias-label-secondary);margin:0}',
      '.mj-picker-toolbar{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.mj-picker-toolbar .mj-select{flex:0 1 210px}',
      '.mj-picker-toolbar .mj-search{flex:1 1 220px}',
      '.mj-picker-list{display:flex;flex-direction:column;gap:8px;overflow:auto;min-height:130px;max-height:440px;padding:2px}',
      '.mj-picker-item{display:flex;align-items:flex-start;gap:10px;padding:11px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:11px;background:var(--dsw-alias-bg-layer-1);cursor:pointer}',
      '.mj-picker-item:hover{border-color:var(--dsw-alias-border-l2)}',
      '.mj-picker-item.is-selected{border-color:var(--dsw-alias-brand-primary);box-shadow:0 0 0 1px var(--dsw-alias-brand-primary)}',
      '.mj-picker-item input[type="checkbox"]{width:17px;height:17px;margin:2px 0 0;flex:none;accent-color:var(--dsw-alias-brand-primary)}',
      '.mj-picker-item-body{min-width:0;flex:1;display:flex;flex-direction:column;gap:4px}',
      '.mj-picker-item-title{display:flex;align-items:center;gap:6px;flex-wrap:wrap}',
      '.mj-picker-item-title strong{font-size:13.5px;font-weight:620;line-height:1.45;overflow-wrap:anywhere}',
      '.mj-picker-item-summary{margin:0;font-size:12px;color:var(--dsw-alias-label-secondary);line-height:1.6;display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;overflow-wrap:anywhere}',
      '.mj-picker-footer{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;padding-top:2px}',
      '.mj-picker-footer-links,.mj-picker-footer-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}',
      '.mj-picker-count{font-size:12px;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}',
      '.mj-picker-error{padding:8px 10px;border-left:3px solid var(--dsw-alias-state-error-primary);border-radius:5px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:1.6;margin:0}',
      '.mj-picker-trigger.is-open{border-color:var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}',
      '.mj-picker-trigger:disabled{opacity:.55;cursor:wait}',
      '.mj-picker-trigger-caret{font-size:10px;line-height:1;color:var(--dsw-alias-label-tertiary);margin-left:1px}',
      '.mj-memory-menu{position:fixed;z-index:1100;display:flex;flex-direction:column;overflow:hidden;padding:8px;border:1px solid var(--dsw-alias-border-l2);border-radius:16px;background:var(--dsw-alias-bg-overlay);color:var(--dsw-alias-label-primary);box-shadow:0 18px 56px color-mix(in srgb,var(--dsw-alias-label-primary) 24%,transparent);font-family:inherit;line-height:1.5;outline:none}',
      '.mj-memory-menu *{box-sizing:border-box}',
      '.mj-memory-menu button,.mj-memory-menu input{font-family:inherit}',
      '.mj-memory-menu-head{display:flex;align-items:flex-start;justify-content:space-between;gap:10px;padding:6px 8px 9px;border-bottom:1px solid var(--dsw-alias-border-l1);margin-bottom:4px;flex:none}',
      '.mj-memory-menu-head>div{min-width:0;display:flex;flex-direction:column;gap:2px}',
      '.mj-memory-menu-head strong{font-size:13px;font-weight:650;line-height:1.4}',
      '.mj-memory-menu-head span{font-size:11.5px;color:var(--dsw-alias-label-tertiary);line-height:1.5}',
      '.mj-memory-close{appearance:none;width:26px;height:26px;flex:none;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);font-size:17px;line-height:1;cursor:pointer}',
      '.mj-memory-close:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}',
      '.mj-memory-menu-body{flex:1 1 auto;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:1px;padding:0 1px}',
      '.mj-memory-row{display:flex;align-items:center;gap:2px;border-radius:10px;min-width:0}',
      '.mj-memory-row:hover,.mj-memory-row.is-selected{background:var(--dsw-alias-bg-layer-2)}',
      '.mj-memory-check{width:17px;height:17px;flex:none;margin:0 3px 0 8px;accent-color:var(--dsw-alias-brand-primary);cursor:pointer}',
      '.mj-memory-check:disabled{cursor:not-allowed}',
      '.mj-memory-main{appearance:none;flex:1;min-width:0;display:flex;align-items:center;justify-content:space-between;gap:8px;background:transparent;border:0;border-radius:8px;padding:9px 6px;color:inherit;font:inherit;cursor:pointer;text-align:left}',
      '.mj-memory-main:disabled{opacity:.55;cursor:wait}',
      '.mj-memory-main:focus-visible,.mj-memory-close:focus-visible,.mj-memory-all:focus-visible,.mj-memory-back:focus-visible,.mj-memory-detail-toggle:focus-within{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}',
      '.mj-memory-text{display:flex;flex-direction:column;gap:1px;min-width:0}',
      '.mj-memory-title{font-size:13px;font-weight:580;line-height:1.5;color:var(--dsw-alias-label-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.mj-memory-sub{font-size:11.5px;line-height:1.45;color:var(--dsw-alias-label-tertiary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      '.mj-memory-chevron{flex:none;color:var(--dsw-alias-label-tertiary);font-size:18px;line-height:1}',
      '.mj-memory-menu-state{display:flex;align-items:center;justify-content:center;gap:8px;padding:22px 12px;font-size:12.5px;color:var(--dsw-alias-label-secondary)}',
      '.mj-memory-menu-error{margin:4px;padding:9px 10px;border-left:3px solid var(--dsw-alias-state-error-primary);border-radius:6px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-state-error-primary);font-size:12px;line-height:1.6}',
      '.mj-memory-notice{margin:4px;padding:9px 10px;border-left:3px solid var(--dsw-alias-brand-primary);border-radius:6px;background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-size:12px;line-height:1.6}',
      '.mj-memory-menu .mj-empty{padding:22px 14px;border:0;background:transparent}',
      '.mj-memory-menu .mj-empty h3{font-size:13.5px}',
      '.mj-memory-menu .mj-empty p{font-size:12px}',
      '.mj-memory-all{appearance:none;display:flex;align-items:center;gap:8px;width:100%;flex:none;padding:10px 9px;margin-top:4px;border:0;border-top:1px solid var(--dsw-alias-border-l1);border-radius:0 0 8px 8px;background:transparent;color:var(--dsw-alias-label-primary);font-size:12.5px;line-height:1.4;cursor:pointer;text-align:left}',
      '.mj-memory-all:hover:not(:disabled){background:var(--dsw-alias-bg-layer-2)}',
      '.mj-memory-all .mj-memory-chevron{margin-left:auto}',
      '.mj-memory-all svg{color:var(--dsw-alias-label-secondary)}',
      '.mj-memory-all:disabled{opacity:.55;cursor:not-allowed}',
      '.mj-memory-summary-icon{display:inline-flex;align-items:center;justify-content:center;width:16px;height:16px;flex:none;color:var(--dsw-alias-brand-primary);font-size:14px;line-height:1}',
      '.mj-memory-summary .mj-spinner{width:14px;height:14px;flex:none}',
      '.mj-memory-menu-footer{display:flex;align-items:center;justify-content:space-between;gap:8px;flex:none;padding:6px 8px 2px;border-top:1px solid var(--dsw-alias-border-l1);margin-top:4px;font-size:11.5px;color:var(--dsw-alias-label-tertiary)}',
      '.mj-memory-detail{flex:1 1 auto;min-height:0;overflow:auto;display:flex;flex-direction:column;gap:9px;padding:1px 7px 5px}',
      '.mj-memory-back{appearance:none;display:inline-flex;align-items:center;gap:3px;align-self:flex-start;padding:5px 6px;margin:0 0 2px -3px;border:0;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);font-size:12px;line-height:1.4;cursor:pointer}',
      '.mj-memory-back:hover{background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary)}',
      '.mj-memory-back:disabled{opacity:.45;cursor:not-allowed}',
      '.mj-memory-detail h3{margin:0;font-size:15px;font-weight:640;line-height:1.5;overflow-wrap:anywhere}',
      '.mj-memory-detail-meta{display:flex;align-items:center;flex-wrap:wrap;gap:7px;font-size:11.5px;color:var(--dsw-alias-label-tertiary)}',
      '.mj-memory-detail-summary{margin:0;font-size:12.5px;line-height:1.75;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;overflow-wrap:anywhere}',
      '.mj-memory-detail-section{display:flex;flex-direction:column;gap:5px}',
      '.mj-memory-detail-label{font-size:11.5px;font-weight:600;color:var(--dsw-alias-label-tertiary)}',
      '.mj-memory-detail-toggle{display:flex;align-items:center;gap:8px;padding:9px 10px;border:1px solid var(--dsw-alias-border-l1);border-radius:9px;background:var(--dsw-alias-bg-layer-1);font-size:12px;line-height:1.5;cursor:pointer}',
      '.mj-memory-detail-toggle input{width:17px;height:17px;flex:none;accent-color:var(--dsw-alias-brand-primary);cursor:pointer}',
      '.mj-memory-detail-members{display:flex;flex-direction:column;gap:7px}',
      '.mj-memory-detail-member{padding:8px 9px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1)}',
      '.mj-memory-detail-member strong{display:block;font-size:12px;font-weight:600;line-height:1.5;overflow-wrap:anywhere}',
      '.mj-memory-detail-member p{margin:3px 0 0;font-size:11.5px;line-height:1.65;color:var(--dsw-alias-label-secondary);white-space:pre-wrap;overflow-wrap:anywhere}',
      '@media (max-width:720px){.mj-page{padding:20px 14px 68px}.mj-header{flex-direction:column;gap:14px}.mj-stats{width:100%}.mj-stat{flex:1 1 130px}.mj-toolbar{gap:8px}.mj-select{max-width:none;flex:1 1 170px}.mj-suggestion-pair{grid-template-columns:1fr}.mj-suggestion-plus{display:none}.mj-dialog{padding:18px;max-height:calc(100vh - 28px)}.mj-overlay{padding:14px}}',
      '@media (max-width:720px){.mj-picker-overlay{padding:12px}.mj-picker-dialog{padding:16px;max-height:calc(100vh - 24px)}.mj-picker-list{max-height:none}.mj-picker-toolbar .mj-select{flex:1 1 150px}}',
      '@media (prefers-reduced-motion:reduce){.mj-spinner{animation:none}.mj-btn{transition:none}}',
    ].join('')

    function mergeDraft(cards, reason) {
      const uniqueTitles = [...new Set(cards.map((card) => card.title))]
      let title = uniqueTitles.slice(0, 2).join(' / ')
      if (cards.length > 2) title += ` 等 ${cards.length} 张`
      if (title.length > MAX_TITLE) title = `${title.slice(0, MAX_TITLE - 1)}…`
      const seen = new Set()
      const tags = []
      for (const raw of cards.flatMap((card) => card.tags ?? [])) {
        const tag = String(raw).trim()
        const folded = tag.toLocaleLowerCase()
        if (!tag || seen.has(folded)) continue
        seen.add(folded)
        tags.push(tag)
        if (tags.length >= MAX_TAGS) break
      }
      let summary = cards.map((card) => `【${card.title}】\n${card.summary}`).join('\n\n')
      if (summary.length > MAX_SUMMARY) summary = `${summary.slice(0, MAX_SUMMARY - 1)}…`
      return { title, summary, tags, reason: reason || '' }
    }

    function parseTags(text) {
      return String(text ?? '').split(/[,，]/).map((tag) => tag.trim().replace(/^#+/, '').trim()).filter(Boolean)
    }

    function uniqueTags(text) {
      const seen = new Set()
      const tags = []
      for (const tag of parseTags(text)) {
        const folded = tag.toLocaleLowerCase()
        if (seen.has(folded)) continue
        seen.add(folded)
        tags.push(tag)
      }
      return tags
    }

    function validateDialog(t, dialog) {
      const errors = {}
      if (!dialog.title.trim()) errors.title = t('validation.titleRequired')
      else if (dialog.title.trim().length > MAX_TITLE) errors.title = t('dialog.charCount', { count: dialog.title.length, max: MAX_TITLE })
      if (!dialog.summary.trim()) errors.summary = t('validation.summaryRequired')
      else if (dialog.summary.trim().length > MAX_SUMMARY) errors.summary = t('dialog.charCount', { count: dialog.summary.length, max: MAX_SUMMARY })
      const tags = uniqueTags(dialog.tagsText)
      if (tags.length > MAX_TAGS) errors.tags = t('validation.tagsTooMany', { count: MAX_TAGS })
      else if (tags.some((tag) => tag.length > MAX_TAG_LEN)) errors.tags = t('validation.tagTooLong', { max: MAX_TAG_LEN })
      return errors
    }

    function validateTagsText(t, text) {
      const tags = uniqueTags(text)
      if (tags.length > MAX_TAGS) return t('validation.tagsTooMany', { count: MAX_TAGS })
      if (tags.some((tag) => tag.length > MAX_TAG_LEN)) return t('validation.tagTooLong', { max: MAX_TAG_LEN })
      return ''
    }

    function timestampText(value) {
      try {
        return new Date(value).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
      } catch {
        return ''
      }
    }

    function shortSessionId(id) {
      const value = String(id ?? '')
      return value.length > 18 ? `${value.slice(0, 18)}…` : value
    }

    function cardSearchText(card) {
      return [card.title, card.summary, ...(card.tags ?? [])].join(' ').toLocaleLowerCase()
    }

    function errorMessage(t, error) {
      if (error?.code === 'PENDING_STALE') return t('error.stale')
      if (error?.code === 'PENDING_EXPIRED') return t('error.expired')
      if (error?.code === 'PENDING_MISSING') return t('error.missing')
      if (error?.code === 'UNAUTHORIZED') return t('error.unauthorized')
      if (error?.code === 'UNAVAILABLE') return t('error.unavailable')
      if (error?.code === 'JOURNAL_CONFLICT' || error?.code === 'NOTES_CONFLICT') return t('error.conflict')
      if (error?.code === 'TIMEOUT') return t('error.timeout')
      if (error?.code === 'INVALID_INPUT') return t('error.invalid', { message: error.message || t('error.unknown') })
      if (error?.committed === true) return t('error.committed', { message: error.message || t('error.unknown') })
      return t('error.generic', { message: error?.message || t('error.unknown') })
    }

    function apiUrl(endpoint) {
      try {
        return new URL(`${API_ROOT}/${endpoint}`, document.baseURI).toString()
      } catch {
        return `${API_ROOT}/${endpoint}`
      }
    }

    async function api(endpoint, payload, timeoutMs = 20_000) {
      let response
      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), timeoutMs)
      try {
        response = await fetch(apiUrl(endpoint), {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(payload ?? {}),
          credentials: 'same-origin',
          signal: controller.signal,
        })
      } catch (error) {
        const wrapped = new Error(error?.message || 'network request failed')
        wrapped.code = error?.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK'
        throw wrapped
      } finally {
        clearTimeout(timer)
      }
      let body
      try {
        body = await response.json()
      } catch {
        const invalid = new Error(`HTTP ${response.status}`)
        invalid.code = 'BAD_RESPONSE'
        throw invalid
      }
      if (!response.ok || !body?.ok) {
        const error = new Error(body?.error?.message || `HTTP ${response.status}`)
        error.code = body?.error?.code || 'HTTP_ERROR'
        error.committed = body?.error?.committed === true
        throw error
      }
      return body.value
    }

    function downloadJson(filename, value) {
      const blob = new Blob([JSON.stringify(value, null, 2)], { type: 'application/json;charset=utf-8' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = filename
      anchor.style.display = 'none'
      document.body.appendChild(anchor)
      anchor.click()
      anchor.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    }

    function MemoryIcon(props) {
      const edge = typeof props?.size === 'number' && props.size > 0 ? props.size : 18
      return h('svg', {
        viewBox: '0 0 36 36', width: edge, height: edge, 'aria-hidden': true,
        style: { display: 'block', flex: 'none' },
      },
      h('rect', { x: 7, y: 6, width: 21, height: 24, rx: 5, fill: 'none', stroke: 'currentColor', strokeWidth: 2.1 }),
      h('path', { d: 'M12 13h10M12 18h7', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' }),
      h('path', { d: 'M23 6v10l-3-1.9L17 16V6', fill: 'currentColor', opacity: .9 }))
    }

    function EmptyState({ icon, title, body }) {
      return h('div', { className: 'mj-empty' },
        h('div', { className: 'mj-empty-icon', 'aria-hidden': true }, icon),
        h('h3', null, title),
        h('p', null, body))
    }

    function Card({ card, t, selected, expanded, onToggleSelect, onMark, onRefresh, onToggleSources, busyMark, busyRefresh, suggested, onSaveTags, onFilterTag, onOpenSession, onDelete }) {
      const group = card.kind === 'group'
      const starLabel = card.starred ? t('card.starOff') : t('card.starOn')
      const reviewLabel = card.needsReview ? t('card.reviewOff') : t('card.reviewOn')
      const [editingTags, setEditingTags] = useState(false)
      const [tagsText, setTagsText] = useState(card.tags.join(', '))
      const [tagError, setTagError] = useState('')
      const [savingTags, setSavingTags] = useState(false)
      const tagInputId = `mj-tag-${String(card.id).replace(/[^a-zA-Z0-9_-]/g, '-')}`

      useEffect(() => {
        if (!editingTags) setTagsText(card.tags.join(', '))
      }, [card.tags, editingTags])

      function beginTagEdit() {
        setTagsText(card.tags.join(', '))
        setTagError('')
        setEditingTags(true)
      }

      function cancelTagEdit() {
        if (savingTags) return
        setEditingTags(false)
        setTagError('')
        setTagsText(card.tags.join(', '))
      }

      async function saveTagEdit() {
        if (savingTags) return
        const invalid = validateTagsText(t, tagsText)
        if (invalid) {
          setTagError(invalid)
          return
        }
        setSavingTags(true)
        try {
          const saved = await onSaveTags(card, uniqueTags(tagsText))
          if (saved) {
            setEditingTags(false)
            setTagError('')
          }
        } finally {
          setSavingTags(false)
        }
      }

      function tagKeyDown(event) {
        if (event.key === 'Escape') {
          event.preventDefault()
          cancelTagEdit()
        } else if (event.key === 'Enter' && !event.nativeEvent?.isComposing) {
          event.preventDefault()
          saveTagEdit()
        }
      }
      return h('article', { className: `mj-card${selected ? ' is-selected' : ''}`, 'data-card-id': card.id },
        h('div', { className: 'mj-card-head' },
          h('input', {
            type: 'checkbox', className: 'mj-card-check', checked: selected,
            'aria-label': t('card.select', { title: card.title }),
            onChange: () => onToggleSelect(card.id),
          }),
          h('div', { className: 'mj-card-title-wrap' },
            h('h3', null, card.title),
            h('div', { className: 'mj-card-meta' },
              h('span', null, t('card.sourceCount', { count: card.sourceCount })),
              h('span', { className: 'mj-dot', 'aria-hidden': true }, '·'),
              h('span', null, t('card.updated', { time: timestampText(card.updatedAt) })),
              suggested ? h('span', { className: 'mj-pill mj-pill-clue' }, t('card.suggested')) : null,
              card.starred ? h('span', { className: 'mj-pill mj-pill-star' }, '★ ' + t('stats.starred')) : null,
              card.needsReview ? h('span', { className: 'mj-pill mj-pill-warn' }, t('card.needsReview')) : null)),
          h('button', {
            type: 'button', className: 'mj-btn mj-btn-small mj-btn-star',
            'aria-pressed': card.starred, 'aria-label': t('stats.starred'), title: starLabel,
            disabled: Boolean(busyMark), onClick: () => onMark(card, 'starred'),
          }, card.starred ? '★' : '☆')),
        h('p', { className: 'mj-summary' }, card.summary),
        editingTags
          ? h('div', { className: 'mj-tag-editor' },
            h('label', { className: 'mj-field-label', htmlFor: tagInputId }, h('span', null, t('dialog.tagsLabel'))),
            h('div', { className: 'mj-tag-editor-row' },
              h('input', {
                id: tagInputId, type: 'text', value: tagsText, placeholder: t('card.tagsPlaceholder'),
                disabled: savingTags, 'aria-invalid': Boolean(tagError),
                'aria-describedby': tagError ? `${tagInputId}-error` : undefined,
                onChange: (event) => { setTagsText(event.target.value); if (tagError) setTagError('') },
                onKeyDown: tagKeyDown,
              }),
              h('button', {
                type: 'button', className: 'mj-btn mj-btn-small mj-btn-primary', disabled: savingTags, onClick: saveTagEdit,
              }, savingTags ? t('dialog.saving') : t('card.saveTags')),
              h('button', {
                type: 'button', className: 'mj-btn mj-btn-small mj-btn-ghost', disabled: savingTags, onClick: cancelTagEdit,
              }, t('card.cancelTags'))),
            tagError
              ? h('div', { className: 'mj-field-error', id: `${tagInputId}-error`, role: 'alert' }, tagError)
              : h('div', { className: 'mj-hint' }, t('dialog.tagsHint', { count: MAX_TAGS })))
          : h('div', { className: 'mj-tags-row' },
            h('div', { className: 'mj-tags' },
              card.tags.length > 0
                ? card.tags.map((tag) => h('button', {
                  type: 'button', className: 'mj-tag mj-tag-button', key: tag,
                  title: t('card.filterTag', { tag }), onClick: () => onFilterTag(tag),
                }, `#${tag}`))
                : h('span', { className: 'mj-no-tags' }, t('card.tagsEmpty'))),
            h('button', {
              type: 'button', className: 'mj-btn mj-btn-small mj-btn-ghost', onClick: beginTagEdit,
            }, t('card.editTags'))),
        card.stale ? h('div', { className: 'mj-stale-note' }, t('card.stale')) : null,
        h('div', { className: 'mj-card-foot' },
          h('div', { className: 'mj-actions' },
            h('button', {
              type: 'button', className: 'mj-btn mj-btn-small',
              'aria-pressed': card.needsReview, title: reviewLabel, disabled: Boolean(busyMark),
              onClick: () => onMark(card, 'needsReview'),
            }, t('card.needsReview')),
            !group && onOpenSession ? h('button', {
              type: 'button', className: 'mj-btn mj-btn-small mj-btn-ghost',
              onClick: () => onOpenSession(card.id.slice('session:'.length)),
            }, t('card.openSession')) : null,
            h('button', {
              type: 'button', className: 'mj-btn mj-btn-small mj-btn-ghost mj-btn-danger',
              disabled: Boolean(busyMark), onClick: () => onDelete(card),
            }, t('card.delete')),
            group && card.stale ? h('button', {
              type: 'button', className: 'mj-btn mj-btn-small mj-btn-primary',
              disabled: Boolean(busyRefresh), onClick: () => onRefresh(card),
            }, busyRefresh ? t('dialog.saving') : t('card.refresh')) : null,
            group ? h('button', {
              type: 'button', className: 'mj-btn mj-btn-small mj-btn-ghost',
              'aria-expanded': expanded, onClick: () => onToggleSources(card.id),
            }, expanded ? t('card.collapse') : t('card.expand')) : null),
          group && card.members.some((member) => member.hasNewer)
            ? h('span', { className: 'mj-pill mj-pill-warn' }, t('card.memberNewer'))
            : null),
        group && expanded ? h('div', { className: 'mj-sources' },
          h('div', { className: 'mj-sources-title' }, `${t('card.sourceSnapshot')} · ${t('card.sourceSnapshotHint')}`),
          card.members.map((member) => h('details', { className: 'mj-source', key: member.sessionId },
            h('summary', null, member.title, member.hasNewer ? ` · ${t('card.memberNewer')}` : ''),
            h('div', { className: 'mj-source-body' },
              h('p', null, member.summary),
              member.tags.length > 0 ? h('div', { className: 'mj-tags' }, member.tags.map((tag) => h('span', { className: 'mj-tag', key: tag }, `#${tag}`))) : null,
              onOpenSession ? h('button', {
                type: 'button', className: 'mj-btn mj-btn-small mj-btn-ghost',
                onClick: () => onOpenSession(member.sessionId),
              }, t('card.openSession')) : null)))) : null)
    }

    function SuggestionRow({ t, suggestion, left, right, reviewing, onReview, onDismiss }) {
      return h('article', { className: 'mj-suggestion', 'data-suggestion-key': suggestion.key },
        h('div', { className: 'mj-suggestion-head' },
          h('strong', { className: 'mj-suggestion-score' }, t('suggestions.match', { value: Math.round(suggestion.score * 100) })),
          h('div', { className: 'mj-actions' },
            h('button', {
              type: 'button', className: 'mj-btn mj-btn-small mj-btn-primary',
              disabled: reviewing, onClick: () => onReview(suggestion, left, right),
            }, reviewing ? t('dialog.saving') : t('suggestions.review')),
            h('button', {
              type: 'button', className: 'mj-btn mj-btn-small mj-btn-ghost',
              disabled: reviewing, onClick: () => onDismiss(suggestion),
            }, t('suggestions.dismiss')))),
        suggestion.sharedTags.length > 0
          ? h('div', { className: 'mj-hint' }, t('suggestions.shared', { tags: suggestion.sharedTags.map((tag) => `#${tag}`).join(' ') }))
          : null,
        h('div', { className: 'mj-suggestion-pair' },
          h('div', { className: 'mj-suggestion-side' }, h('strong', null, left.title), h('p', null, left.summary)),
          h('span', { className: 'mj-suggestion-plus', 'aria-hidden': true }, '+'),
          h('div', { className: 'mj-suggestion-side' }, h('strong', null, right.title), h('p', null, right.summary))))
    }

    function PendingCard({ t, pending, onOpen, onReject, busy }) {
      const invalidText = pending.invalidReason === 'expired' ? t('pending.invalidExpired') : t('pending.invalidChanged')
      return h('article', { className: 'mj-pending-card', 'data-pending-id': pending.id },
        h('div', { className: 'mj-card-meta' },
          h('span', { className: 'mj-pill' }, pending.createdBy === 'agent' ? t('pending.fromAgent') : t('pending.fromUser')),
          h('span', null, timestampText(pending.createdAt))),
        h('h3', null, pending.title),
        pending.reason ? h('div', { className: 'mj-hint' }, t('dialog.reason', { reason: pending.reason })) : null,
        h('p', null, pending.summary),
        h('div', { className: 'mj-pending-sources' }, pending.sources.map((source) => source.title).join('  +  ')),
        !pending.valid ? h('div', { className: 'mj-dialog-invalid' }, invalidText) : null,
        h('div', { className: 'mj-actions' },
          h('button', {
            type: 'button', className: 'mj-btn mj-btn-primary', disabled: !pending.valid || busy,
            onClick: () => onOpen(pending),
          }, pending.type === 'refresh' ? t('card.refresh') : t('pending.review')),
          h('button', {
            type: 'button', className: 'mj-btn mj-btn-ghost', disabled: busy,
            onClick: () => onReject(pending),
          }, pending.createdBy === 'agent' ? t('pending.rejectAgent') : t('pending.rejectUser'))))
    }

    function SourceDetails({ title, children, defaultOpen = true }) {
      const [open, setOpen] = useState(defaultOpen)
      return h('details', {
        className: 'mj-dialog-source', open,
        onToggle: (event) => setOpen(event.currentTarget.open),
      },
      h('summary', null, title),
      h('div', { className: 'mj-dialog-source-body' }, children))
    }

    function ConfirmDialog({ t, dialog, error, fieldErrors = {}, busy, onChange, onCancel, onConfirm }) {
      const titleRef = useRef(null)
      const dialogRef = useRef(null)
      const busyRef = useRef(busy)
      const cancelRef = useRef(onCancel)
      busyRef.current = busy
      cancelRef.current = onCancel
      useEffect(() => {
        const previous = typeof document !== 'undefined' ? document.activeElement : null
        const timer = setTimeout(() => {
          if (titleRef.current && !titleRef.current.disabled) titleRef.current.focus()
          else dialogRef.current?.focus?.()
        }, 0)
        const onKeyDown = (event) => {
          if (event.key === 'Escape' && !busyRef.current) {
            cancelRef.current?.()
            return
          }
          if (event.key !== 'Tab') return
          const root = dialogRef.current
          if (!root) return
          const focusable = [...root.querySelectorAll('button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),summary,a[href]')]
            .filter((element) => element.getClientRects().length > 0)
          if (focusable.length === 0) {
            event.preventDefault()
            root.focus()
            return
          }
          const index = focusable.indexOf(document.activeElement)
          let next
          if (event.shiftKey) next = index <= 0 ? focusable.length - 1 : index - 1
          else next = index === -1 || index === focusable.length - 1 ? 0 : index + 1
          event.preventDefault()
          focusable[next].focus()
        }
        document.addEventListener('keydown', onKeyDown)
        return () => {
          clearTimeout(timer)
          document.removeEventListener('keydown', onKeyDown)
          if (previous && document.contains(previous)) previous.focus?.()
          else document.querySelector('.mj-tab.is-active')?.focus?.()
        }
      }, [])
      const proposal = dialog.proposal
      const isMerge = proposal.type === 'merge'
      const invalidText = proposal.invalidReason === 'expired' ? t('dialog.invalidExpired') : t('dialog.invalidChanged')
      const disabled = busy || !proposal.valid || Object.keys(fieldErrors).length > 0
      const sourceStale = proposal.sources.some((source) => source.stale)
      const incomingMembers = Array.isArray(proposal.refreshMembers) ? proposal.refreshMembers : []
      return h('div', {
        className: 'mj-overlay',
        onMouseDown: (event) => {
          if (event.target === event.currentTarget && !busy) onCancel()
        },
      },
      h('section', {
        className: 'mj-dialog', role: 'dialog', 'aria-modal': true,
        ref: dialogRef, tabIndex: -1,
        'aria-labelledby': 'mj-dialog-title',
      },
      h('div', { className: 'mj-dialog-head' },
        h('h2', { id: 'mj-dialog-title' }, isMerge ? t('dialog.mergeTitle') : t('dialog.refreshTitle')),
        h('button', {
          type: 'button', className: 'mj-dialog-close', 'aria-label': t('dialog.close'),
          disabled: busy, onClick: onCancel,
        }, '×')),
      h('p', { className: 'mj-dialog-lead' }, isMerge
        ? t('dialog.mergeLead', { count: proposal.sources.length })
        : t('dialog.refreshLead')),
      proposal.createdBy === 'agent'
        ? h('div', { className: 'mj-dialog-provenance' }, t('dialog.fromAgent'))
        : null,
      proposal.reason ? h('div', { className: 'mj-hint' }, t('dialog.reason', { reason: proposal.reason })) : null,
      !proposal.valid ? h('div', { className: 'mj-dialog-invalid' }, invalidText) : null,
      sourceStale ? h('div', { className: 'mj-dialog-stale' }, t('dialog.sourceStale')) : null,
      h('div', { className: 'mj-field' },
        h('label', { className: 'mj-field-label', htmlFor: 'mj-dialog-title-input' },
          h('span', null, t('dialog.titleLabel')),
          h('span', { className: 'mj-field-count' }, t('dialog.charCount', { count: dialog.title.length, max: MAX_TITLE }))),
        h('input', {
          id: 'mj-dialog-title-input', ref: titleRef, type: 'text', value: dialog.title,
          maxLength: MAX_TITLE, disabled, 'aria-invalid': Boolean(fieldErrors.title),
          'aria-describedby': fieldErrors.title ? 'mj-dialog-title-error' : undefined,
          onChange: (event) => onChange('title', event.target.value),
        }),
        fieldErrors.title ? h('div', { className: 'mj-field-error', id: 'mj-dialog-title-error', role: 'alert' }, fieldErrors.title) : null),
      h('div', { className: 'mj-field' },
        h('label', { className: 'mj-field-label', htmlFor: 'mj-dialog-summary-input' },
          h('span', null, t('dialog.summaryLabel')),
          h('span', { className: 'mj-field-count' }, t('dialog.charCount', { count: dialog.summary.length, max: MAX_SUMMARY }))),
        h('textarea', {
          id: 'mj-dialog-summary-input', value: dialog.summary, maxLength: MAX_SUMMARY,
          rows: 6, disabled, 'aria-invalid': Boolean(fieldErrors.summary),
          'aria-describedby': fieldErrors.summary ? 'mj-dialog-summary-error' : undefined,
          onChange: (event) => onChange('summary', event.target.value),
        }),
        fieldErrors.summary ? h('div', { className: 'mj-field-error', id: 'mj-dialog-summary-error', role: 'alert' }, fieldErrors.summary) : null),
      h('div', { className: 'mj-field' },
        h('label', { className: 'mj-field-label', htmlFor: 'mj-dialog-tags-input' }, h('span', null, t('dialog.tagsLabel'))),
        h('input', {
          id: 'mj-dialog-tags-input', type: 'text', value: dialog.tagsText, disabled,
          placeholder: t('dialog.tagsPlaceholder'), 'aria-invalid': Boolean(fieldErrors.tags),
          'aria-describedby': fieldErrors.tags ? 'mj-dialog-tags-error' : undefined,
          onChange: (event) => onChange('tagsText', event.target.value),
        }),
        fieldErrors.tags
          ? h('div', { className: 'mj-field-error', id: 'mj-dialog-tags-error', role: 'alert' }, fieldErrors.tags)
          : h('div', { className: 'mj-hint' }, t('dialog.tagsHint', { count: MAX_TAGS }))),
      isMerge
        ? h('div', { className: 'mj-dialog-sources' },
          h('div', { className: 'mj-dialog-sources-title' }, t('dialog.sources')),
          proposal.sources.map((source) => h(SourceDetails, {
            key: source.id,
            title: `${source.title} · ${t('dialog.sourceCount', { count: source.sourceCount })}`,
          },
          h('p', null, source.summary),
          source.members.length > 0
            ? h('div', { className: 'mj-dialog-source-members' }, source.members.map((member) => h('div', { className: 'mj-dialog-member', key: member.sessionId },
              h('strong', null, member.title, member.hasNewer ? ` · ${t('card.memberNewer')}` : ''),
              h('p', null, member.summary))))
            : null)))
        : h('div', { className: 'mj-dialog-sources' },
          h('div', { className: 'mj-dialog-sources-title' }, t('dialog.upcomingSources')),
          h('div', { className: 'mj-hint' }, t('dialog.upcomingHint')),
          incomingMembers.map((member) => h(SourceDetails, {
            key: member.sessionId,
            title: `${member.title} · ${timestampText(member.updatedAt)}`,
          },
          h('p', null, member.summary),
          member.tags.length > 0
            ? h('div', { className: 'mj-tags' }, member.tags.map((tag) => h('span', { className: 'mj-tag', key: tag }, `#${tag}`)))
            : null))),
      error ? h('div', { className: 'mj-dialog-error', role: 'alert' }, error) : null,
      h('div', { className: 'mj-dialog-actions' },
        h('button', { type: 'button', className: 'mj-btn', disabled: busy, onClick: onCancel }, t('dialog.cancel')),
        h('button', {
          type: 'button', className: 'mj-btn mj-btn-primary', disabled,
          onClick: onConfirm,
        }, busy ? t('dialog.saving') : isMerge ? t('dialog.confirmMerge') : t('dialog.confirmRefresh')))))
    }

    function useModalFocus(dialogRef, initialRef, busyRef, closeRef) {
      useEffect(() => {
        const previous = document.activeElement
        const timer = setTimeout(() => {
          if (initialRef?.current && !initialRef.current.disabled) initialRef.current.focus()
          else dialogRef.current?.focus?.()
        }, 0)
        const onKeyDown = (event) => {
          if (event.key === 'Escape' && !busyRef.current) {
            closeRef.current?.()
            return
          }
          if (event.key !== 'Tab') return
          const root = dialogRef.current
          if (!root) return
          const items = [...root.querySelectorAll('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href]')]
            .filter((element) => element.getClientRects().length > 0)
          if (items.length === 0) {
            event.preventDefault()
            root.focus()
            return
          }
          const index = items.indexOf(document.activeElement)
          let next
          if (event.shiftKey) next = index <= 0 ? items.length - 1 : index - 1
          else next = index === -1 || index === items.length - 1 ? 0 : index + 1
          event.preventDefault()
          items[next].focus()
        }
        document.addEventListener('keydown', onKeyDown)
        return () => {
          clearTimeout(timer)
          document.removeEventListener('keydown', onKeyDown)
          if (previous && document.contains(previous)) previous.focus?.()
        }
      }, [])
    }

    function DeleteCardDialog({ t, card, busy, error, onClose, onConfirm }) {
      const dialogRef = useRef(null)
      const confirmRef = useRef(null)
      const busyRef = useRef(busy)
      const closeRef = useRef(onClose)
      busyRef.current = busy
      closeRef.current = onClose
      useModalFocus(dialogRef, confirmRef, busyRef, closeRef)
      return h('div', {
        className: 'mj-overlay',
        onMouseDown: (event) => { if (event.target === event.currentTarget && !busy) onClose() },
      },
      h('section', {
        ref: dialogRef, tabIndex: -1, className: 'mj-dialog', role: 'dialog', 'aria-modal': true,
        'aria-labelledby': 'mj-delete-title',
      },
      h('div', { className: 'mj-dialog-head' },
        h('h2', { id: 'mj-delete-title' }, t('delete.title')),
        h('button', { type: 'button', className: 'mj-dialog-close', 'aria-label': t('dialog.close'), disabled: busy, onClick: onClose }, '×')),
      h('p', { className: 'mj-dialog-lead' }, card.kind === 'group'
        ? t('delete.groupLead', { count: card.sourceCount })
        : t('delete.singleLead')),
      h('div', { className: 'mj-hint' }, card.title),
      h('div', { className: 'mj-dialog-invalid' }, t('delete.irreversible')),
      error ? h('div', { className: 'mj-dialog-error', role: 'alert' }, error) : null,
      h('div', { className: 'mj-dialog-actions' },
        h('button', { type: 'button', className: 'mj-btn', disabled: busy, onClick: onClose }, t('delete.cancel')),
        h('button', {
          ref: confirmRef, type: 'button', className: 'mj-btn mj-btn-danger', disabled: busy, onClick: onConfirm,
        }, busy ? t('delete.deleting') : t('delete.confirm')))))
    }

    function ImportDialog({ t, data, busy, error, onClose, onConfirm }) {
      const dialogRef = useRef(null)
      const confirmRef = useRef(null)
      const busyRef = useRef(busy)
      const closeRef = useRef(onClose)
      busyRef.current = busy
      closeRef.current = onClose
      useModalFocus(dialogRef, confirmRef, busyRef, closeRef)
      const preview = data.preview
      return h('div', {
        className: 'mj-overlay',
        onMouseDown: (event) => { if (event.target === event.currentTarget && !busy) onClose() },
      },
      h('section', {
        ref: dialogRef, tabIndex: -1, className: 'mj-dialog', role: 'dialog', 'aria-modal': true,
        'aria-labelledby': 'mj-import-title',
      },
      h('div', { className: 'mj-dialog-head' },
        h('h2', { id: 'mj-import-title' }, t('import.title')),
        h('button', { type: 'button', className: 'mj-dialog-close', 'aria-label': t('dialog.close'), disabled: busy, onClick: onClose }, '×')),
      h('p', { className: 'mj-dialog-lead' }, t('import.lead')),
      h('div', { className: 'mj-field' },
        h('div', { className: 'mj-hint' }, t('import.backupStats', preview.backup)),
        h('div', { className: 'mj-hint' }, t('import.currentStats', preview.current))),
      h('div', { className: 'mj-dialog-invalid' }, t('import.warning')),
      error ? h('div', { className: 'mj-dialog-error', role: 'alert' }, error) : null,
      h('div', { className: 'mj-dialog-actions' },
        h('button', { type: 'button', className: 'mj-btn', disabled: busy, onClick: onClose }, t('import.cancel')),
        h('button', {
          ref: confirmRef, type: 'button', className: 'mj-btn mj-btn-danger', disabled: busy, onClick: onConfirm,
        }, busy ? t('import.working') : t('import.confirm')))))
    }

    function HistoryDialog({ t, onClose, onSnapshot, onNotify }) {
      const [sessions, setSessions] = useState([])
      const [meta, setMeta] = useState({ total: 0, truncated: 0 })
      const [loading, setLoading] = useState(true)
      const [loadError, setLoadError] = useState(null)
      const [reloadToken, setReloadToken] = useState(0)
      const [selected, setSelected] = useState(() => new Set())
      const [running, setRunning] = useState(false)
      const [progress, setProgress] = useState({ done: 0, total: 0, title: '' })
      const [actionError, setActionError] = useState('')
      const dialogRef = useRef(null)
      const firstRef = useRef(null)
      const busyRef = useRef(running)
      const closeRef = useRef(onClose)
      busyRef.current = running
      closeRef.current = onClose
      useModalFocus(dialogRef, firstRef, busyRef, closeRef)

      useEffect(() => {
        let alive = true
        setLoading(true)
        setLoadError(null)
        api('history-list', {}).then((result) => {
          if (!alive) return
          setSessions(result.sessions ?? [])
          setMeta({ total: result.total ?? 0, truncated: result.truncated ?? 0 })
          setSelected(new Set())
        }).catch((error) => {
          if (alive) setLoadError(error)
        }).finally(() => {
          if (alive) setLoading(false)
        })
        return () => { alive = false }
      }, [reloadToken])

      const allSelected = sessions.length > 0 && sessions.every((session) => selected.has(session.id))

      function toggleAll() {
        if (running) return
        setSelected(allSelected ? new Set() : new Set(sessions.map((session) => session.id)))
      }

      async function start() {
        if (running || selected.size === 0) return
        const chosen = sessions.filter((session) => selected.has(session.id))
        setRunning(true)
        setActionError('')
        let success = 0
        const failures = []
        for (let index = 0; index < chosen.length; index++) {
          setProgress({ done: index, total: chosen.length, title: chosen[index].title || t('history.untitled') })
          try {
            await api('summarize-session', { sessionId: chosen[index].id }, 120_000)
            success++
          } catch (error) {
            failures.push(`· ${chosen[index].title || t('history.untitled')} — ${errorMessage(t, error)}`)
          }
        }
        setProgress({ done: chosen.length, total: chosen.length, title: '' })
        setRunning(false)
        try { onSnapshot(await api('state', {})) } catch {}
        if (success > 0) onNotify(t('history.done', { count: success }))
        if (failures.length === 0) {
          onClose()
          return
        }
        setActionError(`${t('history.failed', { count: failures.length })}\n${failures.join('\n')}`)
        setReloadToken((value) => value + 1)
      }

      let body
      if (running) {
        body = h('div', { className: 'mj-memory-menu-state' },
          h('span', { className: 'mj-spinner', 'aria-hidden': true }),
          h('span', null, t('history.running', { done: Math.min(progress.done + 1, progress.total), total: progress.total }), progress.title ? ` ${progress.title}` : ''))
      } else if (loading) {
        body = h('div', { className: 'mj-memory-menu-state' }, h('span', { className: 'mj-spinner', 'aria-hidden': true }), h('span', null, t('history.loading')))
      } else if (loadError) {
        body = h('div', null,
          h('div', { className: 'mj-dialog-error', role: 'alert' }, errorMessage(t, loadError)),
          h('div', { style: { marginTop: '8px' } }, h('button', { type: 'button', className: 'mj-btn mj-btn-small', onClick: () => setReloadToken((value) => value + 1) }, t('retry'))))
      } else if (sessions.length === 0) {
        body = h(EmptyState, { icon: '✓', title: t('history.empty'), body: t('history.emptyHint') })
      } else {
        body = h('div', { className: 'mj-memory-menu-body', style: { gap: '3px' } },
          sessions.map((session) => {
            const checked = selected.has(session.id)
            return h('label', { className: `mj-memory-row${checked ? ' is-selected' : ''}`, key: session.id, style: { padding: '2px 6px 2px 2px' } },
              h('input', {
                type: 'checkbox', className: 'mj-memory-check', checked,
                onChange: () => setSelected((previous) => {
                  const next = new Set(previous)
                  if (next.has(session.id)) next.delete(session.id)
                  else next.add(session.id)
                  return next
                }),
              }),
              h('div', { className: 'mj-memory-text', style: { padding: '6px 4px' } },
                h('span', { className: 'mj-memory-title' }, session.title || t('history.untitled')),
                h('span', { className: 'mj-memory-sub' }, session.createdAt ? timestampText(session.createdAt) : session.id)))
          }))
      }

      return h('div', {
        className: 'mj-overlay',
        onMouseDown: (event) => { if (event.target === event.currentTarget && !running) onClose() },
      },
      h('section', {
        ref: dialogRef, tabIndex: -1, className: 'mj-dialog', role: 'dialog', 'aria-modal': true,
        'aria-labelledby': 'mj-history-title',
      },
      h('div', { className: 'mj-dialog-head' },
        h('h2', { id: 'mj-history-title' }, t('history.title')),
        h('button', { type: 'button', className: 'mj-dialog-close', 'aria-label': t('history.close'), disabled: running, onClick: onClose }, '×')),
      h('p', { className: 'mj-dialog-lead' }, t('history.lead')),
      meta.truncated > 0 ? h('div', { className: 'mj-hint' }, t('history.truncated', { total: meta.total })) : null,
      body,
      actionError ? h('div', { className: 'mj-dialog-error', role: 'alert', style: { whiteSpace: 'pre-wrap' } }, actionError) : null,
      h('div', { className: 'mj-dialog-actions' },
        sessions.length > 0 && !running ? h('button', { ref: firstRef, type: 'button', className: 'mj-btn mj-btn-small', onClick: toggleAll }, allSelected ? t('history.clearAll') : t('history.selectAll')) : null,
        h('span', { className: 'mj-spacer' }),
        h('span', { className: 'mj-hint' }, t('history.selected', { count: selected.size })),
        h('button', { type: 'button', className: 'mj-btn', disabled: running, onClick: onClose }, t('history.cancel')),
        h('button', {
          type: 'button', className: 'mj-btn mj-btn-primary', disabled: running || selected.size === 0, onClick: start,
        }, t('history.start')))))
    }

    function SettingsDialog({ t, settings, busy, error, onClose, onSave }) {
      const initial = settings ?? {}
      const [threshold, setThreshold] = useState(String(Math.round((initial.similarityThreshold ?? 0.45) * 100)))
      const [showClues, setShowClues] = useState(initial.showMergeClues !== false)
      const [dataDir, setDataDir] = useState(initial.dataDir ?? '')
      const [managerPreset, setManagerPreset] = useState(initial.managerPreset ?? '')
      const [summaryProvider, setSummaryProvider] = useState(initial.summaryProvider ?? '')
      const [summaryModel, setSummaryModel] = useState(initial.summaryModel ?? '')
      const [customPrompt, setCustomPrompt] = useState(initial.customPrompt ?? '')
      const dialogRef = useRef(null)
      const firstRef = useRef(null)
      const busyRef = useRef(busy)
      const closeRef = useRef(onClose)
      busyRef.current = busy
      closeRef.current = onClose
      useModalFocus(dialogRef, firstRef, busyRef, closeRef)

      const parsedThreshold = Number(threshold)
      const thresholdValid = threshold !== '' && Number.isInteger(parsedThreshold) && parsedThreshold >= 5 && parsedThreshold <= 95
      const rangeValue = Number.isFinite(parsedThreshold) ? Math.min(95, Math.max(5, Math.round(parsedThreshold))) : 45
      const promptTooLong = customPrompt.length > 4000
      const summaryIncomplete = Boolean(summaryProvider) !== Boolean(summaryModel)
      const invalid = !thresholdValid || promptTooLong || summaryIncomplete
      const presets = Array.isArray(initial.presets) ? initial.presets : []
      const hasPresetChoices = presets.length > 0 && !initial.presetsError
      const presetMissing = Boolean(managerPreset) && !presets.some((preset) => preset.id === managerPreset)
      const defaultModelText = initial.defaultModel ? `${initial.defaultModel.provider} / ${initial.defaultModel.model}` : ''
      const providers = Array.isArray(initial.providers) ? initial.providers : []
      const selectedProvider = providers.find((provider) => provider.id === summaryProvider) ?? null
      const selectedProviderModels = Array.isArray(selectedProvider?.models) ? selectedProvider.models : []
      const providerMissing = Boolean(summaryProvider) && !selectedProvider
      const modelMissing = Boolean(summaryModel) && !selectedProviderModels.some((model) => model.id === summaryModel)

      function submit() {
        if (busy || invalid) return
        onSave({
          similarityThreshold: parsedThreshold / 100,
          showMergeClues: showClues,
          dataDir: dataDir.trim(),
          managerPreset: managerPreset.trim(),
          summaryProvider: summaryProvider.trim(),
          summaryModel: summaryProvider.trim() ? summaryModel.trim() : '',
          customPrompt: customPrompt.trim(),
        })
      }

      return h('div', {
        className: 'mj-overlay',
        onMouseDown: (event) => { if (event.target === event.currentTarget && !busy) onClose() },
      },
      h('section', {
        ref: dialogRef, tabIndex: -1, className: 'mj-dialog mj-settings-dialog', role: 'dialog', 'aria-modal': true,
        'aria-labelledby': 'mj-settings-title',
      },
      h('div', { className: 'mj-dialog-head' },
        h('h2', { id: 'mj-settings-title' }, t('settings.title')),
        h('button', { type: 'button', className: 'mj-dialog-close', 'aria-label': t('settings.close'), disabled: busy, onClick: onClose }, '×')),
      h('p', { className: 'mj-dialog-lead' }, t('settings.lead')),
      h('div', { className: 'mj-field' },
        h('label', { className: 'mj-field-label', htmlFor: 'mj-setting-threshold' },
          h('span', null, t('settings.threshold')),
          h('span', { className: 'mj-field-count' }, `${threshold || '—'}%`)),
        h('div', { className: 'mj-settings-range-row' },
          h('input', {
            ref: firstRef, type: 'range', className: 'mj-settings-range', min: 5, max: 95, step: 1,
            value: rangeValue, disabled: busy, 'aria-label': t('settings.threshold'),
            onChange: (event) => setThreshold(event.target.value),
          }),
          h('input', {
            id: 'mj-setting-threshold', type: 'number', className: 'mj-settings-number', min: 5, max: 95, step: 1,
            value: threshold, disabled: busy, inputMode: 'numeric', 'aria-invalid': thresholdValid ? 'false' : 'true',
            onChange: (event) => setThreshold(event.target.value),
          })),
        !thresholdValid ? h('span', { className: 'mj-field-error', role: 'alert' }, t('settings.thresholdInvalid')) : null,
        h('span', { className: 'mj-hint' }, t('settings.thresholdHint'))),
      h('div', { className: 'mj-field' },
        h('label', { className: 'mj-settings-toggle' },
          h('input', {
            type: 'checkbox', checked: showClues, disabled: busy,
            onChange: (event) => setShowClues(event.target.checked),
          }),
          h('span', { className: 'mj-settings-toggle-text' },
            h('strong', null, t('settings.showClues')),
            h('span', null, t('settings.showCluesHint'))))),
      h('div', { className: 'mj-settings-grid' },
        h('div', { className: 'mj-field' },
          h('label', { className: 'mj-field-label', htmlFor: 'mj-setting-datadir' }, h('span', null, t('settings.dataDir'))),
          h('input', {
            id: 'mj-setting-datadir', type: 'text', value: dataDir, disabled: busy, maxLength: 1024, spellCheck: false,
            placeholder: t('settings.dataDirPlaceholder'), autoComplete: 'off',
            onChange: (event) => setDataDir(event.target.value),
          }),
          h('span', { className: 'mj-hint' }, t('settings.dataDirHint'))),
        h('div', { className: 'mj-field' },
          h('label', { className: 'mj-field-label', htmlFor: 'mj-setting-manager' }, h('span', null, t('settings.managerPreset'))),
          hasPresetChoices ? h('select', {
            id: 'mj-setting-manager', value: managerPreset, disabled: busy,
            onChange: (event) => setManagerPreset(event.target.value),
          },
          h('option', { value: '' }, t('settings.managerPresetPlaceholder')),
          presets.map((preset) => h('option', {
            key: preset.id, value: preset.id, disabled: Boolean(preset.broken) && preset.id !== managerPreset,
          }, `${preset.name !== preset.id ? `${preset.name} · ${preset.id}` : preset.id}${preset.broken ? ` · ${t('settings.presetBroken')}` : ''}`)),
          presetMissing ? h('option', { value: managerPreset }, `${managerPreset} · ${t('settings.presetMissing')}`) : null)
            : h('input', {
              id: 'mj-setting-manager', type: 'text', value: managerPreset, disabled: busy, maxLength: 200, spellCheck: false,
              placeholder: t('settings.managerPresetPlaceholder'), autoComplete: 'off',
              onChange: (event) => setManagerPreset(event.target.value),
            }),
          !hasPresetChoices ? h('span', { className: initial.presetsError ? 'mj-field-error' : 'mj-hint' }, t(initial.presetsError ? 'settings.presetsUnavailable' : 'settings.presetsEmpty')) : null,
          h('span', { className: 'mj-hint' }, t('settings.managerPresetHint')))),
      h('div', { className: 'mj-settings-model' },
        h('strong', null, t('settings.summaryModelLabel')),
        h('div', { className: 'mj-settings-grid' },
          h('div', { className: 'mj-field' },
            h('label', { className: 'mj-field-label', htmlFor: 'mj-summary-provider' }, h('span', null, t('settings.summaryProvider'))),
            h('select', {
              id: 'mj-summary-provider', value: summaryProvider, disabled: busy,
              onChange: (event) => {
                const next = event.target.value
                setSummaryProvider(next)
                if (!next) {
                  setSummaryModel('')
                  return
                }
                const info = providers.find((provider) => provider.id === next)
                const models = Array.isArray(info?.models) ? info.models : []
                setSummaryModel(models.length === 1 ? models[0].id : '')
              },
            },
            h('option', { value: '' }, initial.defaultModel ? t('settings.summaryFollowDefaultWith', { model: defaultModelText }) : t('settings.summaryFollowDefault')),
            providers.map((provider) => {
              const unavailable = Boolean(provider.modelsError) || !Array.isArray(provider.models) || provider.models.length === 0
              const label = `${provider.name !== provider.id ? `${provider.name} · ${provider.id}` : provider.id}${unavailable ? ` · ${t('settings.providerUnavailable')}` : ''}`
              return h('option', {
                key: provider.id, value: provider.id, disabled: unavailable && provider.id !== summaryProvider,
              }, label)
            }),
            providerMissing ? h('option', { value: summaryProvider }, `${summaryProvider} · ${t('settings.providerMissing')}`) : null)),
          h('div', { className: 'mj-field' },
            h('label', { className: 'mj-field-label', htmlFor: 'mj-summary-model' }, h('span', null, t('settings.summaryModel'))),
            h('select', {
              id: 'mj-summary-model', value: summaryProvider ? summaryModel : '__default__', disabled: busy || !summaryProvider,
              onChange: (event) => setSummaryModel(event.target.value),
            },
            !summaryProvider
              ? h('option', { value: '__default__' }, initial.defaultModel ? `${initial.defaultModel.model} · ${t('settings.followingDshDefault')}` : t('settings.summaryFollowDefault'))
              : [
                h('option', { key: '__pick', value: '' }, t('settings.summaryPickModel')),
                ...selectedProviderModels.map((model) => h('option', { key: model.id, value: model.id },
                  model.name !== model.id ? `${model.name} · ${model.id}` : model.id)),
                modelMissing && summaryModel ? h('option', { key: '__missing', value: summaryModel }, `${summaryModel} · ${t('settings.modelMissing')}`) : null,
              ]))),
        summaryIncomplete ? h('div', { className: 'mj-field-error', role: 'alert' }, t('settings.summaryIncomplete')) : null,
        h('span', { className: 'mj-hint' }, t('settings.summaryModelHint')),
        providers.length === 0 && !initial.providersError ? h('span', { className: 'mj-hint' }, t('settings.providersEmpty')) : null,
        initial.providersError ? h('span', { className: 'mj-field-error' }, t('settings.providersUnavailable')) : null),
      h('div', { className: 'mj-field' },
        h('label', { className: 'mj-field-label', htmlFor: 'mj-setting-prompt' },
          h('span', null, t('settings.customPrompt')),
          h('span', { className: 'mj-field-count' }, t('settings.count', { count: customPrompt.length, max: 4000 }))),
        h('textarea', {
          id: 'mj-setting-prompt', className: 'mj-settings-prompt', value: customPrompt, disabled: busy, maxLength: 4000,
          rows: 6, placeholder: t('settings.customPromptPlaceholder'), spellCheck: false,
          'aria-invalid': promptTooLong ? 'true' : 'false',
          onChange: (event) => setCustomPrompt(event.target.value),
        }),
        promptTooLong ? h('span', { className: 'mj-field-error', role: 'alert' }, t('settings.promptTooLong')) : null,
        h('span', { className: 'mj-hint' }, t('settings.customPromptHint'))),
      error ? h('div', { className: 'mj-dialog-error', role: 'alert' }, error) : null,
      h('div', { className: 'mj-dialog-actions' },
        h('button', { type: 'button', className: 'mj-btn', disabled: busy, onClick: onClose }, t('dialog.cancel')),
        h('button', { type: 'button', className: 'mj-btn mj-btn-primary', disabled: busy || invalid, onClick: submit }, busy ? t('settings.saving') : t('settings.save')))))
    }

    function MemoryPage(props) {
      const t = props?.t ?? ((key) => key)
      const openSession = typeof props?.openSession === 'function' ? props.openSession : null
      const [snapshot, setSnapshot] = useState(null)
      const [loading, setLoading] = useState(true)
      const [loadError, setLoadError] = useState(null)
      const [tab, setTab] = useState('catalog')
      const [query, setQuery] = useState('')
      const [filter, setFilter] = useState('all')
      const [tagFilter, setTagFilter] = useState('all')
      const [selected, setSelected] = useState(() => new Set())
      const [expanded, setExpanded] = useState(() => new Set())
      const [dialog, setDialog] = useState(null)
      const [dialogError, setDialogError] = useState(null)
      const [dialogBusy, setDialogBusy] = useState(false)
      const [pendingBusy, setPendingBusy] = useState('')
      const [previewing, setPreviewing] = useState('')
      const [markBusy, setMarkBusy] = useState('')
      const [refreshBusy, setRefreshBusy] = useState('')
      const [toast, setToast] = useState(null)
      const [deleteTarget, setDeleteTarget] = useState(null)
      const [deleting, setDeleting] = useState(false)
      const [deleteError, setDeleteError] = useState('')
      const [importDialog, setImportDialog] = useState(null)
      const [importing, setImporting] = useState(false)
      const [importError, setImportError] = useState('')
      const [backupBusy, setBackupBusy] = useState(false)
      const [historyOpen, setHistoryOpen] = useState(false)
      const [settingsOpen, setSettingsOpen] = useState(false)
      const [settingsBusy, setSettingsBusy] = useState(false)
      const [settingsError, setSettingsError] = useState('')
      const [profileDraft, setProfileDraft] = useState('')
      const [profileDirty, setProfileDirty] = useState(false)
      const [profileSaving, setProfileSaving] = useState(false)
      const [profileGenerating, setProfileGenerating] = useState(false)
      const [profileError, setProfileError] = useState('')
      const importInputRef = useRef(null)
      const toastTimer = useRef(null)
      const cluesEnabled = snapshot?.cluesEnabled !== false
      const profileBusy = profileSaving || profileGenerating

      function notify(message, tone = 'success') {
        setToast({ message, tone })
        clearTimeout(toastTimer.current)
        toastTimer.current = setTimeout(() => setToast(null), tone === 'error' ? 7000 : 3500)
      }

      useEffect(() => {
        let alive = true
        ;(async () => {
          try {
            const state = await api('state', {})
            if (!alive) return
            setSnapshot(state)
            setLoadError(null)
          } catch (error) {
            if (alive) setLoadError(error)
          } finally {
            if (alive) setLoading(false)
          }
        })()
        return () => {
          alive = false
          clearTimeout(toastTimer.current)
        }
      }, [])

      useEffect(() => {
        setSelected(new Set())
      }, [query, filter, tagFilter, tab])

      useEffect(() => {
        if (!cluesEnabled && filter === 'suggested') setFilter('all')
      }, [cluesEnabled, filter])

      useEffect(() => {
        if (!profileDirty && snapshot?.profile) setProfileDraft(snapshot.profile.content ?? '')
      }, [profileDirty, snapshot?.profile?.content, snapshot?.profile?.updatedAt])

      function applySnapshot(next) {
        setSnapshot(next)
        setSelected((previous) => {
          const valid = new Set(next.cards.map((card) => card.id))
          const filtered = new Set([...previous].filter((id) => valid.has(id)))
          return filtered.size === previous.size ? previous : filtered
        })
        setExpanded((previous) => {
          const valid = new Set(next.cards.filter((card) => card.kind === 'group').map((card) => card.id))
          const filtered = new Set([...previous].filter((id) => valid.has(id)))
          return filtered.size === previous.size ? previous : filtered
        })
      }

      async function refresh(silent = false) {
        setLoading(true)
        try {
          const next = await api('state', {})
          applySnapshot(next)
          setLoadError(null)
          if (!silent) notify(t('toast.loaded'))
        } catch (error) {
          if (snapshot == null) setLoadError(error)
          else notify(errorMessage(t, error), 'error')
        } finally {
          setLoading(false)
        }
      }

      const cards = snapshot?.cards ?? []
      const suggestions = snapshot?.suggestions ?? []
      const pendingItems = snapshot?.pending ?? []
      const reflections = snapshot?.reflections ?? []
      const allTags = useMemo(() => [...new Set(cards.flatMap((card) => card.tags ?? []))]
        .sort((left, right) => left.localeCompare(right, undefined, { numeric: true })), [cards])

      useEffect(() => {
        if (tagFilter !== 'all' && !allTags.includes(tagFilter)) setTagFilter('all')
      }, [allTags, tagFilter])

      const cardsById = useMemo(() => new Map(cards.map((card) => [card.id, card])), [cards])
      const suggestedIds = useMemo(() => new Set(suggestions.flatMap((item) => item.cardIds)), [suggestions])
      const visibleCards = useMemo(() => {
        const needle = query.trim().toLocaleLowerCase()
        return cards
          .filter((card) => !needle || cardSearchText(card).includes(needle))
          .filter((card) => {
            if (tagFilter !== 'all' && !(card.tags ?? []).includes(tagFilter)) return false
            if (filter === 'starred') return card.starred
            if (filter === 'review') return card.needsReview || card.stale
            if (filter === 'stale') return card.stale
            if (filter === 'suggested') return suggestedIds.has(card.id)
            return true
          })
          .slice()
          .sort((a, b) => Number(b.starred) - Number(a.starred) || b.updatedAt - a.updatedAt)
      }, [cards, query, filter, tagFilter, suggestedIds])

      function toggleSelected(cardId) {
        setSelected((previous) => {
          const next = new Set(previous)
          if (next.has(cardId)) next.delete(cardId)
          else next.add(cardId)
          return next
        })
      }

      function toggleExpanded(cardId) {
        setExpanded((previous) => {
          const next = new Set(previous)
          if (next.has(cardId)) next.delete(cardId)
          else next.add(cardId)
          return next
        })
      }

      async function markCard(card, mark) {
        if (markBusy) return
        setMarkBusy(`${card.id}:${mark}`)
        try {
          const next = await api('mark', { cardId: card.id, mark, value: !card[mark] })
          applySnapshot(next)
          const key = mark === 'starred'
            ? (card.starred ? 'toast.starOff' : 'toast.starOn')
            : (card.needsReview ? 'toast.reviewOff' : 'toast.reviewOn')
          notify(t(key))
        } catch (error) {
          notify(errorMessage(t, error), 'error')
        } finally {
          setMarkBusy('')
        }
      }

      async function saveCardTags(card, tags) {
        try {
          const next = await api('set-tags', { cardId: card.id, tags })
          applySnapshot(next)
          notify(t('card.tagsSaved'))
          return true
        } catch (error) {
          notify(errorMessage(t, error), 'error')
          return false
        }
      }

      async function confirmDeleteCard() {
        if (!deleteTarget || deleting) return
        setDeleting(true)
        setDeleteError('')
        try {
          const next = await api('delete-card', { cardId: deleteTarget.id })
          applySnapshot(next)
          setDeleteTarget(null)
          notify(t('toast.deleted'))
        } catch (error) {
          setDeleteError(errorMessage(t, error))
        } finally {
          setDeleting(false)
        }
      }

      async function backupNow() {
        if (backupBusy) return
        setBackupBusy(true)
        try {
          const backup = await api('backup', {})
          const now = new Date()
          const pad = (value) => String(value).padStart(2, '0')
          const filename = `memory-journal-backup-${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}-${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}.json`
          downloadJson(filename, backup)
          notify(t('backup.done'))
        } catch (error) {
          notify(errorMessage(t, error), 'error')
        } finally {
          setBackupBusy(false)
        }
      }

      function chooseImportFile() {
        if (backupBusy) return
        importInputRef.current?.click()
      }

      async function handleImportFile(event) {
        const file = event.target.files?.[0]
        event.target.value = ''
        if (!file) return
        if (file.size > 5 * 1024 * 1024) {
          notify(t('import.fileTooBig'), 'error')
          return
        }
        setBackupBusy(true)
        try {
          let backup
          try {
            backup = JSON.parse(await file.text())
          } catch {
            notify(t('import.badFile'), 'error')
            return
          }
          const preview = await api('import-preview', { backup })
          setImportError('')
          setImportDialog({ backup, preview })
        } catch (error) {
          notify(errorMessage(t, error), 'error')
        } finally {
          setBackupBusy(false)
        }
      }

      async function confirmImport() {
        if (!importDialog || importing) return
        setImporting(true)
        setImportError('')
        try {
          const result = await api('import', { backup: importDialog.backup })
          applySnapshot(result.snapshot)
          setImportDialog(null)
          setQuery('')
          setFilter('all')
          setTagFilter('all')
          setSelected(new Set())
          setExpanded(new Set())
          setProfileDirty(false)
          setProfileDraft(result.snapshot.profile?.content ?? '')
          setProfileError('')
          notify(t('import.done'))
        } catch (error) {
          setImportError(errorMessage(t, error))
        } finally {
          setImporting(false)
        }
      }

      async function saveSettings(patch) {
        if (settingsBusy) return
        setSettingsBusy(true)
        setSettingsError('')
        let saved = false
        try {
          await api('save-settings', { settings: patch }, 45_000)
          saved = true
          setSettingsOpen(false)
          let next = null
          for (let attempt = 0; attempt < 10; attempt++) {
            try {
              next = await api('state', {}, 10_000)
              break
            } catch (error) {
              if (attempt === 9) throw error
              await new Promise((resolve) => setTimeout(resolve, 350))
            }
          }
          applySnapshot(next)
          notify(t('settings.saved'))
        } catch (error) {
          if (saved) notify(t('settings.savedReload'), 'error')
          else setSettingsError(errorMessage(t, error))
        } finally {
          setSettingsBusy(false)
        }
      }

      async function saveProfile() {
        if (profileBusy) return
        const content = profileDraft.trim()
        if (content.length > MAX_PROFILE_LENGTH) {
          setProfileError(t('profile.tooLong', { max: MAX_PROFILE_LENGTH }))
          return
        }
        setProfileSaving(true)
        setProfileError('')
        try {
          const next = await api('set-profile', { content }, 30_000)
          applySnapshot(next)
          setProfileDraft(next.profile?.content ?? '')
          setProfileDirty(false)
          notify(t('profile.saved'))
        } catch (error) {
          setProfileError(errorMessage(t, error))
        } finally {
          setProfileSaving(false)
        }
      }

      async function generateProfileDraft() {
        if (profileBusy) return
        if (profileDirty) {
          setProfileError(t('profile.generateDirty'))
          return
        }
        if (cards.length === 0 && !(snapshot?.profile?.content ?? '').trim()) {
          setProfileError(t('profile.generateNeedsMemories'))
          return
        }
        setProfileGenerating(true)
        setProfileError('')
        try {
          const result = await api('profile-draft', {}, 120_000)
          setProfileDraft(result.content ?? '')
          setProfileDirty(true)
          notify(t('profile.draftReady'))
        } catch (error) {
          setProfileError(errorMessage(t, error))
        } finally {
          setProfileGenerating(false)
        }
      }

      function discardProfileDraft() {
        if (profileBusy) return
        setProfileDraft(snapshot?.profile?.content ?? '')
        setProfileDirty(false)
        setProfileError('')
      }

      function openProposal(proposal, options = {}) {
        setDialogError(null)
        setDialog({
          proposal,
          title: proposal.title,
          summary: proposal.summary,
          tagsText: proposal.tags.join(', '),
          discardOnCancel: Boolean(options.discardOnCancel),
        })
      }

      async function reviewSuggestion(suggestion, left, right) {
        if (previewing) return
        setPreviewing(suggestion.key)
        try {
          const draft = mergeDraft([left, right], t('pending.fromUser'))
          const proposal = await api('preview-merge', {
            cardIds: suggestion.cardIds, title: draft.title, summary: draft.summary, tags: draft.tags, reason: draft.reason,
          })
          openProposal(proposal, { discardOnCancel: true })
        } catch (error) {
          notify(errorMessage(t, error), 'error')
        } finally {
          setPreviewing('')
        }
      }

      async function startManualMerge() {
        if (previewing) return
        const chosen = [...selected].map((id) => cardsById.get(id)).filter(Boolean)
        if (chosen.length < 2) {
          notify(t('a11y.mergeUnavailable'), 'error')
          return
        }
        setPreviewing('manual')
        try {
          const draft = mergeDraft(chosen, t('pending.fromUser'))
          const proposal = await api('preview-merge', {
            cardIds: chosen.map((card) => card.id),
            title: draft.title, summary: draft.summary, tags: draft.tags, reason: draft.reason,
          })
          openProposal(proposal, { discardOnCancel: true })
        } catch (error) {
          notify(errorMessage(t, error), 'error')
        } finally {
          setPreviewing('')
        }
      }

      async function reviewRefresh(card) {
        if (previewing) return
        setPreviewing(`refresh:${card.id}`)
        setRefreshBusy(card.id)
        try {
          const proposal = await api('preview-refresh', { groupCardId: card.id })
          openProposal(proposal, { discardOnCancel: true })
        } catch (error) {
          notify(errorMessage(t, error), 'error')
        } finally {
          setPreviewing('')
          setRefreshBusy('')
        }
      }

      async function dismissSuggestion(suggestion) {
        if (previewing) return
        setPreviewing(`dismiss:${suggestion.key}`)
        try {
          const next = await api('dismiss', { cardIds: suggestion.cardIds })
          applySnapshot(next)
          notify(t('toast.dismissed'))
        } catch (error) {
          notify(errorMessage(t, error), 'error')
        } finally {
          setPreviewing('')
        }
      }

      async function rejectPending(item) {
        if (pendingBusy) return
        setPendingBusy(item.id)
        try {
          const next = await api('reject', { proposalId: item.id })
          applySnapshot(next)
          notify(t('toast.rejected'))
        } catch (error) {
          notify(errorMessage(t, error), 'error')
        } finally {
          setPendingBusy('')
        }
      }

      async function closeDialog() {
        if (dialogBusy) return
        if (!dialog) return
        if (dialog.discardOnCancel) {
          setDialogBusy(true)
          try {
            const next = await api('reject', { proposalId: dialog.proposal.id })
            applySnapshot(next)
            setDialog(null)
            setDialogError(null)
          } catch (error) {
            if (error?.code === 'PENDING_MISSING') {
              setDialog(null)
              try { applySnapshot(await api('state', {})) } catch {}
            } else {
              setDialogError(errorMessage(t, error))
            }
          } finally {
            setDialogBusy(false)
          }
          return
        }
        setDialog(null)
        setDialogError(null)
      }

      async function confirmDialog() {
        if (!dialog || dialogBusy || !dialog.proposal.valid || Object.keys(validateDialog(t, dialog)).length > 0) return
        setDialogBusy(true)
        setDialogError(null)
        try {
          const result = await api('confirm', {
            proposalId: dialog.proposal.id,
            title: dialog.title,
            summary: dialog.summary,
            tags: uniqueTags(dialog.tagsText),
          })
          const merged = dialog.proposal.type === 'merge'
          applySnapshot(result.snapshot)
          setDialog(null)
          setSelected(new Set())
          notify(t(merged ? 'toast.merged' : 'toast.refreshed'))
        } catch (error) {
          const code = error?.code
          if (code === 'PENDING_STALE' || code === 'PENDING_EXPIRED' || code === 'PENDING_MISSING') {
            setDialog(null)
            notify(errorMessage(t, error), 'error')
            try { applySnapshot(await api('state', {})) } catch {}
          } else if (code === 'TIMEOUT' || code === 'NETWORK') {
            setDialog(null)
            notify(t('error.uncertain'), 'error')
            try { applySnapshot(await api('state', {})) } catch {}
          } else {
            setDialogError(errorMessage(t, error))
          }
        } finally {
          setDialogBusy(false)
        }
      }

      if (snapshot == null && loading) {
        return h('div', { className: 'mj-page' },
          h('style', null, CSS),
          h('div', { className: 'mj-loading', role: 'status', 'aria-label': t('sr.loading') },
            h('span', { className: 'mj-spinner', 'aria-hidden': true }),
            h('span', null, t('loading'))))
      }
      if (snapshot == null && loadError) {
        return h('div', { className: 'mj-page' },
          h('style', null, CSS),
          h('div', { className: 'mj-error-box', role: 'alert' },
            h('h2', null, t('page.title')),
            h('p', null, t('error.load', { message: loadError.message || t('error.unknown') })),
            h('div', null, h('button', {
              type: 'button', className: 'mj-btn mj-btn-primary', onClick: () => refresh(),
            }, t('retry')))))
      }

      const counts = snapshot.counts
      const tabs = [
        { id: 'catalog', label: t('tabs.catalog'), count: counts.cards },
        { id: 'profile', label: t('tabs.profile') },
        { id: 'pending', label: t('tabs.pending'), count: counts.pending + (counts.pendingInvalid ?? 0) },
        { id: 'notes', label: t('tabs.notes'), count: counts.reflections },
      ]
      const activeFilter = filter
      const noResults = visibleCards.length === 0 && (query.trim() !== '' || activeFilter !== 'all' || tagFilter !== 'all')
      const suggestedPairs = suggestions.map((suggestion) => {
        const left = cardsById.get(suggestion.cardIds[0])
        const right = cardsById.get(suggestion.cardIds[1])
        return left && right ? { suggestion, left, right } : null
      }).filter(Boolean)
      const dialogErrors = dialog ? validateDialog(t, dialog) : {}
      const modalOpen = Boolean(dialog || deleteTarget || importDialog || historyOpen || settingsOpen)

      const catalogView = h('div', { className: 'mj-panel', role: 'tabpanel', id: 'mj-panel-catalog', 'aria-labelledby': 'mj-tab-catalog' },
        counts.pending > 0 ? h('div', { className: 'mj-nudge' },
          h('span', null, t('catalog.pendingNudge', { count: counts.pending })),
          h('button', { type: 'button', className: 'mj-link-btn', onClick: () => setTab('pending') }, t('tabs.pending'))) : null,
        h('div', { className: 'mj-toolbar' },
          h('div', { className: 'mj-search' },
            h('input', {
              type: 'search', value: query, placeholder: t('filters.search'),
              'aria-label': t('filters.search'), onChange: (event) => setQuery(event.target.value),
            })),
          h('select', {
            className: 'mj-select', value: filter, 'aria-label': t('filters.label'),
            onChange: (event) => setFilter(event.target.value),
          },
          h('option', { value: 'all' }, t('filters.all')),
          h('option', { value: 'starred' }, t('filters.starred')),
          h('option', { value: 'review' }, t('filters.review')),
          h('option', { value: 'stale' }, t('filters.stale')),
          cluesEnabled ? h('option', { value: 'suggested' }, t('filters.suggested')) : null),
          allTags.length > 0 ? h('select', {
            className: 'mj-select', value: tagFilter, 'aria-label': t('filters.tagLabel'),
            onChange: (event) => setTagFilter(event.target.value),
          },
          h('option', { value: 'all' }, t('filters.allTags')),
          allTags.map((tag) => h('option', { key: tag, value: tag }, `#${tag}`))) : null),
        selected.size > 0 ? h('div', { className: 'mj-selection-bar', role: 'status' },
          h('strong', null, t('selection.count', { count: selected.size })),
          h('span', { className: 'mj-hint' }, selected.size < 2 ? t('selection.hint') : ''),
          h('span', { className: 'mj-spacer' }),
          h('button', {
            type: 'button', className: 'mj-btn mj-btn-primary mj-btn-small',
            disabled: selected.size < 2 || Boolean(previewing), onClick: startManualMerge,
          }, previewing === 'manual' ? t('dialog.saving') : t('selection.merge')),
          h('button', {
            type: 'button', className: 'mj-btn mj-btn-small mj-btn-ghost',
            disabled: Boolean(previewing), onClick: () => setSelected(new Set()),
          }, t('selection.clear'))) : null,
        cards.length === 0
          ? h(EmptyState, { icon: '✎', title: t('empty.title'), body: t('empty.body') })
          : noResults
            ? h(EmptyState, { icon: '⌕', title: t('noResults.title'), body: t('noResults.body') })
            : h('div', { className: 'mj-grid' },
              visibleCards.map((card) => h(Card, {
                key: card.id, card, t,
                selected: selected.has(card.id), expanded: expanded.has(card.id),
                suggested: suggestedIds.has(card.id),
                onToggleSelect: toggleSelected, onToggleSources: toggleExpanded,
                onMark: markCard, onRefresh: reviewRefresh,
                onSaveTags: saveCardTags, onFilterTag: setTagFilter,
                onOpenSession: openSession,
                onDelete: (card) => { setDeleteError(''); setDeleteTarget(card) },
                busyMark: Boolean(markBusy),
                busyRefresh: Boolean(refreshBusy),
              }))),
        cards.length > 0 ? h('div', { className: 'mj-hint' }, t('catalog.selectHint')) : null)

      const pendingView = h('div', { className: 'mj-panel', role: 'tabpanel', id: 'mj-panel-pending', 'aria-labelledby': 'mj-tab-pending' },
        h('div', { className: 'mj-section-head' },
          h('div', null, h('h2', null, t('suggestions.title')), h('p', null, t('suggestions.subtitle')))),
        !cluesEnabled
          ? h('div', { className: 'mj-hint' }, t('clues.disabled'))
          : suggestedPairs.length > 0
            ? h('div', { className: 'mj-grid' }, suggestedPairs.map(({ suggestion, left, right }) => h(SuggestionRow, {
              key: suggestion.key, t, suggestion, left, right,
              reviewing: Boolean(previewing),
              onReview: reviewSuggestion, onDismiss: dismissSuggestion,
            })))
            : h('div', { className: 'mj-hint' }, t('suggestions.none')),
        h('div', { className: 'mj-section-head', style: { marginTop: '8px' } },
          h('div', null, h('h2', null, t('pending.title')), h('p', null, t('pending.subtitle')))),
        pendingItems.length > 0
          ? h('div', { className: 'mj-grid' }, pendingItems.map((item) => h(PendingCard, {
            key: item.id, t, pending: item, busy: Boolean(pendingBusy),
            onOpen: (proposal) => openProposal(proposal, { discardOnCancel: proposal.createdBy === 'user' }),
            onReject: rejectPending,
          })))
          : h(EmptyState, { icon: '✓', title: t('pending.emptyTitle'), body: t('pending.emptyBody') }))

      const notesView = h('div', { className: 'mj-panel', role: 'tabpanel', id: 'mj-panel-notes', 'aria-labelledby': 'mj-tab-notes' },
        h('div', { className: 'mj-section-head' },
          h('div', null, h('h2', null, t('notes.title')), h('p', null, t('notes.subtitle')))),
        snapshot.reflectionsError
          ? h('div', { className: 'mj-dialog-invalid', role: 'alert' }, t('notes.loadError', { message: snapshot.reflectionsError.message }))
          : null,
        reflections.length > 0
          ? h('div', { className: 'mj-grid' }, reflections.slice().sort((a, b) => b.createdAt - a.createdAt).map((note) => h('article', {
            className: 'mj-note', key: note.id,
          },
          h('div', { className: 'mj-note-meta' },
            h('span', { className: 'mj-pill' }, t('notes.session', { id: shortSessionId(note.sessionId) })),
            h('span', null, timestampText(note.createdAt))),
          h('p', { className: 'mj-note-body' }, note.content))))
          : snapshot.reflectionsError ? null : h(EmptyState, { icon: '♡', title: t('notes.emptyTitle'), body: t('notes.emptyBody') }))

      const savedProfile = snapshot.profile?.content ?? ''
      const profileUpdatedAt = snapshot.profile?.updatedAt ?? 0
      const profileUpdatedByAssistant = snapshot.profile?.updatedBy === 'assistant'
      const canOrganizeProfile = cards.length > 0 || savedProfile.trim().length > 0
      const profileView = h('div', { className: 'mj-panel', role: 'tabpanel', id: 'mj-panel-profile', 'aria-labelledby': 'mj-tab-profile' },
        h('div', { className: 'mj-section-head' },
          h('div', null, h('h2', null, t('profile.title')), h('p', null, t('profile.subtitle')))),
        h('div', { className: 'mj-profile-card' },
          h('div', { className: 'mj-profile-banner' },
            h('strong', null, t('profile.defaultBadge')),
            h('span', null, t('profile.defaultHint'))),
          savedProfile && profileUpdatedAt > 0 ? h('div', { className: 'mj-hint' }, t(profileUpdatedByAssistant ? 'profile.updatedByAssistant' : 'profile.updated', { time: timestampText(profileUpdatedAt) })) : null,
          h('label', { className: 'mj-field-label', htmlFor: 'mj-profile-input' },
            h('span', null, t('profile.editorLabel')),
            h('span', { className: 'mj-field-count' }, t('settings.count', { count: profileDraft.length, max: MAX_PROFILE_LENGTH }))),
          h('textarea', {
            id: 'mj-profile-input', className: 'mj-profile-textarea', value: profileDraft, disabled: profileBusy,
            maxLength: MAX_PROFILE_LENGTH, spellCheck: false, placeholder: t('profile.placeholder'),
            onChange: (event) => { setProfileDraft(event.target.value); setProfileDirty(true); setProfileError('') },
          }),
          h('span', { className: 'mj-hint' }, t('profile.editorHint')),
          profileError ? h('div', { className: 'mj-dialog-invalid', role: 'alert' }, profileError) : null,
          h('div', { className: 'mj-profile-actions' },
            h('span', { className: 'mj-hint' }, profileDirty ? t('profile.unsaved') : t(savedProfile ? 'profile.savedState' : 'profile.emptyState')),
            h('span', { className: 'mj-spacer' }),
            h('button', {
              type: 'button', className: 'mj-btn', disabled: profileBusy || !profileDirty, onClick: discardProfileDraft,
            }, t('profile.discard')),
            h('button', {
              type: 'button', className: 'mj-btn', disabled: profileBusy || profileDirty || !canOrganizeProfile,
              title: profileDirty ? t('profile.generateDirty') : !canOrganizeProfile ? t('profile.generateNeedsMemories') : t('profile.generateHint'),
              onClick: generateProfileDraft,
            }, profileGenerating ? t('profile.generating') : t('profile.generate')),
            h('button', {
              type: 'button', className: 'mj-btn mj-btn-primary', disabled: profileBusy || !profileDirty, onClick: saveProfile,
            }, profileSaving ? t('profile.saving') : t('profile.save')))))

      return h('div', { className: 'mj-page' },
        h('style', null, CSS),
        h('div', { className: 'mj-shell', inert: modalOpen ? true : undefined, 'aria-hidden': modalOpen ? 'true' : undefined },
          h('header', { className: 'mj-header' },
            h('div', { className: 'mj-brand' },
              h('div', { className: 'mj-brand-mark' }, h(MemoryIcon, { size: 24 })),
              h('div', null,
                h('h1', null, t('page.title')),
                h('p', null, t('page.subtitle')))),
            h('div', { className: 'mj-actions' },
              h('button', {
                type: 'button', className: 'mj-btn', disabled: backupBusy || loading,
                onClick: () => setHistoryOpen(true),
              }, t('history.button')),
              h('button', {
                type: 'button', className: 'mj-btn', disabled: backupBusy || loading, onClick: backupNow,
              }, backupBusy ? t('backup.working') : t('backup.button')),
              h('button', {
                type: 'button', className: 'mj-btn', disabled: backupBusy || loading, onClick: chooseImportFile,
              }, t('backup.import')),
              h('input', {
                ref: importInputRef, type: 'file', accept: 'application/json,.json',
                style: { display: 'none' }, onChange: handleImportFile,
              }),
              snapshot?.settings ? h('button', {
                type: 'button', className: 'mj-btn', title: t('settings.tooltip'),
                onClick: () => { setSettingsError(''); setSettingsOpen(true) },
              }, t('settings.open')) : null,
              h('button', {
                type: 'button', className: 'mj-btn', disabled: loading, onClick: () => refresh(),
              }, loading ? t('refreshing') : t('refresh')))),
          h('div', { className: 'mj-stats' },
            h('div', { className: 'mj-stat' }, h('strong', null, counts.cards), h('span', null, t('stats.cards'))),
            h('div', { className: 'mj-stat' }, h('strong', null, counts.sessions), h('span', null, t('stats.sources'))),
            h('div', { className: 'mj-stat' }, h('strong', null, counts.starred), h('span', null, t('stats.starred'))),
            h('div', { className: 'mj-stat' }, h('strong', null, counts.pending), h('span', null, t('stats.pending')))),
          h('div', {
            className: 'mj-tabs', role: 'tablist', 'aria-label': t('tabs.label'),
            onKeyDown: (event) => {
              if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
              event.preventDefault()
              const current = tabs.findIndex((item) => item.id === tab)
              let next = current
              if (event.key === 'ArrowLeft') next = current <= 0 ? tabs.length - 1 : current - 1
              else if (event.key === 'ArrowRight') next = current === tabs.length - 1 ? 0 : current + 1
              else if (event.key === 'Home') next = 0
              else if (event.key === 'End') next = tabs.length - 1
              setTab(tabs[next].id)
              document.getElementById(`mj-tab-${tabs[next].id}`)?.focus?.()
            },
          },
            tabs.map((item) => h('button', {
              key: item.id, type: 'button', role: 'tab', id: `mj-tab-${item.id}`,
              'aria-selected': tab === item.id, 'aria-controls': `mj-panel-${item.id}`,
              tabIndex: tab === item.id ? 0 : -1,
              className: `mj-tab${tab === item.id ? ' is-active' : ''}`,
              onClick: () => setTab(item.id),
            }, item.label, item.count > 0 ? h('span', { className: 'mj-tab-count' }, item.count) : null))),
          tab === 'catalog' ? catalogView : tab === 'profile' ? profileView : tab === 'pending' ? pendingView : notesView,
          h('footer', { className: 'mj-footer' },
            h('div', null, t('footer.storage', { path: snapshot.dataDir, threshold: Math.round(snapshot.threshold * 100) })),
            h('div', null, t('footer.settings')))),
        dialog ? h(ConfirmDialog, {
          key: dialog.proposal.id, t, dialog, error: dialogError, fieldErrors: dialogErrors, busy: dialogBusy,
          onChange: (field, value) => setDialog((previous) => previous ? { ...previous, [field]: value } : previous),
          onCancel: closeDialog, onConfirm: confirmDialog,
        }) : null,
        deleteTarget ? h(DeleteCardDialog, {
          t, card: deleteTarget, busy: deleting, error: deleteError,
          onClose: () => { if (!deleting) { setDeleteTarget(null); setDeleteError('') } },
          onConfirm: confirmDeleteCard,
        }) : null,
        importDialog ? h(ImportDialog, {
          t, data: importDialog, busy: importing, error: importError,
          onClose: () => { if (!importing) { setImportDialog(null); setImportError('') } },
          onConfirm: confirmImport,
        }) : null,
        historyOpen ? h(HistoryDialog, {
          t,
          onClose: () => setHistoryOpen(false),
          onSnapshot: (next) => { applySnapshot(next); setSelected(new Set()) },
          onNotify: (message) => notify(message),
        }) : null,
        settingsOpen && snapshot?.settings ? h(SettingsDialog, {
          t, settings: snapshot.settings, busy: settingsBusy, error: settingsError,
          onClose: () => { if (!settingsBusy) { setSettingsOpen(false); setSettingsError('') } },
          onSave: saveSettings,
        }) : null,
        toast ? h('div', {
          className: `mj-toast${toast.tone === 'error' ? ' is-error' : ' is-success'}`,
          role: toast.tone === 'error' ? 'alert' : 'status',
        }, toast.message) : null)
    }

    function MemoryMenu({ t, sessionId, anchor, triggerRef, onClose, openJournal, openSession, onLockChange }) {
      const [snapshot, setSnapshot] = useState(null)
      const [loading, setLoading] = useState(true)
      const [loadError, setLoadError] = useState(null)
      const [reloadToken, setReloadToken] = useState(0)
      const [view, setView] = useState('list')
      const [busy, setBusy] = useState(false)
      const [summarizing, setSummarizing] = useState(false)
      const [actionError, setActionError] = useState('')
      const [summaryNotice, setSummaryNotice] = useState('')
      const menuRef = useRef(null)
      const locked = busy || summarizing
      const busyRef = useRef(locked)
      const closeRef = useRef(onClose)
      busyRef.current = locked
      closeRef.current = onClose

      useEffect(() => {
        onLockChange?.(locked)
      }, [locked, onLockChange])

      useEffect(() => () => onLockChange?.(false), [onLockChange])

      useEffect(() => {
        const previous = document.activeElement
        const timer = setTimeout(() => {
          const root = menuRef.current
          if (!root) return
          const first = root.querySelector('button:not([disabled]),input:not([disabled])')
          ;(first ?? root).focus?.()
        }, 0)
        const onKeyDown = (event) => {
          if (event.key === 'Escape' && !busyRef.current) {
            closeRef.current?.()
            return
          }
          if (event.key !== 'Tab') return
          const root = menuRef.current
          if (!root) return
          const items = [...root.querySelectorAll('button:not([disabled]),input:not([disabled])')]
            .filter((element) => element.getClientRects().length > 0)
          if (items.length === 0) {
            event.preventDefault()
            root.focus()
            return
          }
          const index = items.indexOf(document.activeElement)
          let next
          if (event.shiftKey) next = index <= 0 ? items.length - 1 : index - 1
          else next = index === -1 || index === items.length - 1 ? 0 : index + 1
          event.preventDefault()
          items[next].focus()
        }
        const onPointerDown = (event) => {
          if (busyRef.current) return
          if (menuRef.current?.contains(event.target) || triggerRef?.current?.contains(event.target)) return
          closeRef.current?.()
        }
        document.addEventListener('keydown', onKeyDown)
        document.addEventListener('pointerdown', onPointerDown, true)
        return () => {
          clearTimeout(timer)
          document.removeEventListener('keydown', onKeyDown)
          document.removeEventListener('pointerdown', onPointerDown, true)
          if (previous && document.contains(previous)) previous.focus?.()
        }
      }, [])

      useEffect(() => {
        let alive = true
        setLoading(true)
        setLoadError(null)
        setSnapshot(null)
        setView('list')
        api('state', { sessionId }).then((next) => {
          if (alive) setSnapshot(next)
        }).catch((error) => {
          if (alive) setLoadError(error)
        }).finally(() => {
          if (alive) setLoading(false)
        })
        return () => { alive = false }
      }, [reloadToken, sessionId])

      const cards = snapshot?.cards ?? []
      const selectedIds = snapshot?.selectedCardIds ?? []
      const selected = new Set(selectedIds)
      const activeCard = view !== 'list' ? cards.find((card) => card.id === view) ?? null : null
      const showingDetail = view !== 'list' && activeCard !== null

      async function saveSelection(nextIds) {
        if (busy || summarizing || !snapshot) return
        setBusy(true)
        setActionError('')
        try {
          const next = await api('set-selection', { sessionId, cardIds: nextIds })
          setSnapshot(next)
        } catch (error) {
          setActionError(errorMessage(t, error))
        } finally {
          setBusy(false)
        }
      }

      function toggleSelection(cardId, currentlyChecked) {
        if (busy || summarizing) return
        const nextIds = currentlyChecked ? selectedIds.filter((id) => id !== cardId) : [...selectedIds, cardId]
        if (nextIds.length > MAX_SELECTED_MEMORIES) {
          setActionError(t('picker.limit', { count: MAX_SELECTED_MEMORIES }))
          return
        }
        saveSelection(nextIds)
      }

      async function summarizeCurrentSession() {
        if (busy || summarizing || loading || !snapshot) return
        setSummarizing(true)
        setActionError('')
        setSummaryNotice('')
        try {
          const result = await api('summarize-current', { sessionId }, 120_000)
          setView('list')
          setSummaryNotice(t('picker.summaryDone', { title: result.title }))
          try {
            setSnapshot(await api('state', { sessionId }))
          } catch (error) {
            setActionError(errorMessage(t, error))
          }
        } catch (error) {
          setActionError(errorMessage(t, error))
        } finally {
          setSummarizing(false)
        }
      }

      let body
      if (showingDetail) {
        const checked = selected.has(activeCard.id)
        body = h('div', { className: 'mj-memory-detail' },
          h('button', {
            type: 'button', className: 'mj-memory-back', disabled: locked, onClick: () => { setView('list'); setActionError('') },
          }, `‹ ${t('picker.back')}`),
          h('h3', null, activeCard.title),
          h('div', { className: 'mj-memory-detail-meta' },
            h('span', null, t('card.sourceCount', { count: activeCard.sourceCount })),
            h('span', { className: 'mj-dot', 'aria-hidden': true }, '·'),
            h('span', null, t('card.updated', { time: timestampText(activeCard.updatedAt) })),
            activeCard.starred ? h('span', { className: 'mj-pill mj-pill-star' }, '★ ' + t('stats.starred')) : null,
            activeCard.needsReview ? h('span', { className: 'mj-pill mj-pill-warn' }, t('card.needsReview')) : null),
          activeCard.tags.length > 0 ? h('div', { className: 'mj-tags' }, activeCard.tags.map((tag) => h('span', { className: 'mj-tag', key: tag }, `#${tag}`))) : null,
          activeCard.stale ? h('div', { className: 'mj-stale-note' }, t('card.stale')) : null,
          h('label', { className: 'mj-memory-detail-toggle' },
            h('input', {
              type: 'checkbox', checked,
              disabled: locked || (!checked && selected.size >= MAX_SELECTED_MEMORIES),
              onChange: () => toggleSelection(activeCard.id, checked),
            }),
            h('span', null, t('picker.enableHere'))),
          openSession && activeCard.kind === 'session' ? h('button', {
            type: 'button', className: 'mj-btn mj-btn-small mj-btn-ghost', style: { alignSelf: 'flex-start' },
            onClick: () => { onClose(); openSession(activeCard.id.slice('session:'.length)) },
          }, t('card.openSession')) : null,
          h('div', { className: 'mj-memory-detail-section' },
            h('div', { className: 'mj-memory-detail-label' }, t('picker.detailSummary')),
            h('p', { className: 'mj-memory-detail-summary' }, activeCard.summary)),
          activeCard.kind === 'group' && activeCard.members.length > 0
            ? h('div', { className: 'mj-memory-detail-section' },
              h('div', { className: 'mj-memory-detail-label' }, t('picker.detailSources')),
              h('div', { className: 'mj-memory-detail-members' }, activeCard.members.map((member) => h('div', { className: 'mj-memory-detail-member', key: member.sessionId },
                h('strong', null, member.title, member.hasNewer ? ` · ${t('card.memberNewer')}` : ''),
                h('p', null, member.summary),
                openSession ? h('button', {
                  type: 'button', className: 'mj-btn mj-btn-small mj-btn-ghost',
                  onClick: () => { onClose(); openSession(member.sessionId) },
                }, t('card.openSession')) : null))))
            : null)
      } else if (loading) {
        body = h('div', { className: 'mj-memory-menu-state' },
          h('span', { className: 'mj-spinner', 'aria-hidden': true }), h('span', null, t('picker.loading')))
      } else if (loadError) {
        body = h('div', { className: 'mj-memory-menu-error', role: 'alert' },
          h('div', null, errorMessage(t, loadError)),
          h('div', { style: { marginTop: '8px' } }, h('button', {
            type: 'button', className: 'mj-btn mj-btn-small', onClick: () => setReloadToken((value) => value + 1),
          }, t('retry'))))
      } else if (cards.length === 0) {
        body = h(EmptyState, { icon: '✎', title: t('picker.emptyTitle'), body: t('picker.emptyBody') })
      } else {
        body = h('div', { className: 'mj-memory-menu-body' },
          cards.slice()
            .sort((a, b) => Number(b.starred) - Number(a.starred) || b.updatedAt - a.updatedAt)
            .map((card) => {
              const checked = selected.has(card.id)
              const subline = `${t('card.sourceCount', { count: card.sourceCount })}${card.tags.length ? ` · ${card.tags.map((tag) => `#${tag}`).join(' ')}` : ''}`
              return h('div', { className: `mj-memory-row${checked ? ' is-selected' : ''}`, key: card.id },
                h('input', {
                  type: 'checkbox', className: 'mj-memory-check', checked,
                  disabled: locked || (!checked && selected.size >= MAX_SELECTED_MEMORIES),
                  'aria-label': t('card.select', { title: card.title }),
                  onChange: () => toggleSelection(card.id, checked),
                }),
                h('button', {
                  type: 'button', className: 'mj-memory-main', disabled: locked,
                  onClick: () => { setView(card.id); setActionError('') },
                },
                h('span', { className: 'mj-memory-text' },
                  h('span', { className: 'mj-memory-title' }, card.title),
                  h('span', { className: 'mj-memory-sub' }, subline)),
                h('span', { className: 'mj-memory-chevron', 'aria-hidden': true }, '›')))
            }))
      }

      const showAllRow = !showingDetail && !loading && !loadError && openJournal
      const showSummaryRow = Boolean(snapshot) && !loadError
      return h('section', {
        ref: menuRef, tabIndex: -1, className: 'mj-memory-menu', role: 'dialog',
        'aria-label': t('picker.title'), style: {
          left: anchor.left, width: anchor.width,
          ...(anchor.above ? { bottom: anchor.bottom } : { top: anchor.top }),
          maxHeight: anchor.maxHeight,
        },
      },
      h('div', { className: 'mj-memory-menu-head' },
        h('div', null,
          h('strong', null, t('picker.title')),
          h('span', null, t('picker.subtitle'))),
        h('button', {
          type: 'button', className: 'mj-memory-close', 'aria-label': t('picker.close'),
          disabled: locked, onClick: onClose,
        }, '×')),
      body,
      actionError ? h('div', { className: 'mj-memory-menu-error', role: 'alert' }, actionError) : null,
      summaryNotice ? h('div', { className: 'mj-memory-notice', role: 'status' }, summaryNotice) : null,
      showSummaryRow ? h('button', {
        type: 'button', className: 'mj-memory-all mj-memory-summary', disabled: locked || loading,
        title: t('picker.summarizeHint'), onClick: summarizeCurrentSession,
      },
      h('span', { className: 'mj-memory-summary-icon', 'aria-hidden': true },
        summarizing ? h('span', { className: 'mj-spinner' }) : '✦'),
      h('span', null, summarizing ? t('picker.summarizing') : t('picker.summarize')),
      summarizing ? null : h('span', { className: 'mj-memory-chevron', 'aria-hidden': true }, '›')) : null,
      showAllRow ? h('button', {
        type: 'button', className: 'mj-memory-all', disabled: locked,
        onClick: () => { onClose(); openJournal() },
      },
      h(MemoryIcon, { size: 16 }),
      h('span', null, t('picker.openJournal')),
      h('span', { className: 'mj-memory-chevron', 'aria-hidden': true }, '›')) : null,
      snapshot ? h('div', { className: 'mj-memory-menu-footer' },
        h('span', null, t('picker.selected', { count: selected.size })),
        selected.size > 0 ? h('button', {
          type: 'button', className: 'mj-link-btn', disabled: locked, onClick: () => saveSelection([]),
        }, t('picker.clear')) : null) : null)
    }

    function ComposerMemoryPicker(props) {
      const t = props?.t ?? ((key) => key)
      const sessionId = typeof props?.sessionId === 'string' && props.sessionId ? props.sessionId : null
      const openJournal = typeof props?.openJournal === 'function' ? props.openJournal : null
      const openSession = typeof props?.openSession === 'function' ? props.openSession : null
      const triggerRef = useRef(null)
      const [open, setOpen] = useState(false)
      const [anchor, setAnchor] = useState(null)
      const [locked, setLocked] = useState(false)

      function measure() {
        const element = triggerRef.current
        if (!element || typeof window === 'undefined') return null
        const rect = element.getBoundingClientRect()
        const width = Math.min(380, Math.max(240, window.innerWidth - 24))
        const left = Math.min(Math.max(12, rect.left), Math.max(12, window.innerWidth - width - 12))
        const aboveSpace = rect.top - 12
        const belowSpace = window.innerHeight - rect.bottom - 12
        const above = aboveSpace >= 260 || aboveSpace >= belowSpace
        return {
          left, width, above,
          ...(above
            ? { bottom: Math.max(12, window.innerHeight - rect.top + 8), maxHeight: Math.max(180, aboveSpace - 4) }
            : { top: rect.bottom + 8, maxHeight: Math.max(180, belowSpace - 4) }),
        }
      }

      useEffect(() => {
        if (!open) return undefined
        const update = () => setAnchor(measure())
        window.addEventListener('resize', update)
        window.addEventListener('scroll', update, true)
        return () => {
          window.removeEventListener('resize', update)
          window.removeEventListener('scroll', update, true)
        }
      }, [open])

      if (!sessionId) return null

      function toggleOpen() {
        if (locked) return
        if (open) {
          setOpen(false)
          return
        }
        const next = measure()
        if (!next) return
        setAnchor(next)
        setOpen(true)
      }

      return h(React.Fragment, null,
        h('style', null, CSS),
        h('button', {
          ref: triggerRef, type: 'button', className: `mj-picker-trigger${open ? ' is-open' : ''}`,
          title: locked ? t('picker.summarizing') : t('picker.triggerTitle'), 'aria-haspopup': 'dialog', 'aria-expanded': open,
          disabled: locked,
          onClick: toggleOpen,
        },
        h(MemoryIcon, { size: 15 }),
        h('span', null, t('picker.trigger')),
        h('span', { className: 'mj-picker-trigger-caret', 'aria-hidden': true }, open ? '⌃' : '⌄')),
        open && anchor && typeof document !== 'undefined'
          ? ReactDOM.createPortal(h(MemoryMenu, {
            t, sessionId, anchor, triggerRef, onClose: () => setOpen(false), openJournal, openSession, onLockChange: setLocked,
          }), document.body)
          : null)
    }

    return {

      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'memory-journal: locale dictionaries')
        const t = ctx.locale.bind(NS)
        let layout
        try { layout = ctx.get('layout') } catch {}
        const openJournal = layout && typeof layout.selectPanel === 'function'
          ? () => layout.selectPanel(PANEL_ID)
          : undefined
        let uiWorkspace
        try { uiWorkspace = ctx.get('uiWorkspace') } catch {}
        const openSession = uiWorkspace && typeof uiWorkspace.openSession === 'function'
          ? (sessionId) => uiWorkspace.openSession(sessionId)
          : undefined
        ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
          name: 'sidebar.panellist',
          id: PANEL_ID,
          order: 40,
          label: () => t('nav'),
        }, MemoryIcon))
        ctx.slots.inject('main', () => ctx.slots.register({
          name: 'main',
          key: PANEL_ID,
          inject: () => ({
            t,
            ...(openSession ? { openSession } : {}),
          }),
        }, MemoryPage))
        ctx.slots.inject('conversation.input.left', () => ctx.slots.register({
          name: 'conversation.input.left',
          id: 'memory-journal.picker',
          order: 15,
          label: () => t('picker.trigger'),
          inject: () => ({
            t,
            ...(openJournal ? { openJournal } : {}),
            ...(openSession ? { openSession } : {}),
          }),
        }, ComposerMemoryPicker))
      },
    }
  },
})
