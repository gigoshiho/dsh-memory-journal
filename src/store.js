import { randomUUID as nodeRandomUUID } from 'node:crypto'
import { promises as fs, readFileSync } from 'node:fs'
import path from 'node:path'
import {
  JournalError,
  emptyJournal,
  validateJournal,
  recordObservation as recordObservationIn,
  createMergeProposal,
  createRefreshProposal,
  confirmProposal as confirmProposalIn,
  rejectProposal as rejectProposalIn,
  setCardMark,
  setCardTags,
  setSessionSelection,
  selectedCardIds,
  setProfile as setProfileIn,
  deleteCard as deleteCardIn,
  dismissSuggestion as dismissSuggestionIn,
  listCards,
  pendingViews,
  suggestionsFor,
  DEFAULT_SUGGESTION_THRESHOLD,
  DEFAULT_MAX_SUGGESTIONS,
  cleanSummary,
  MAX_SUMMARY,
} from './domain.js'
import { renderCatalog } from './catalog.js'

export { JournalError }

const NOTES_SCHEMA_VERSION = 1
export const BACKUP_FORMAT = 'dsh-memory-journal-backup'
export const BACKUP_VERSION = 1
const MAX_BACKUP_BYTES = 5 * 1024 * 1024
const PENDING_NOTE = '尚未合并，等待用户在“记忆手账 → 待合并”里确认；只有确认后才会改变，原来的总结会保留在来源里。'
const REFRESH_NOTE = '尚未更新合并稿，等待用户在“记忆手账”里确认后才刷新来源快照。'

function makeError(code, message, options = {}) {
  const error = new JournalError(code, message)
  if (options.cause !== undefined) error.cause = options.cause
  if (options.committed === true) error.committed = true
  return error
}

function errorCode(error) {
  return typeof error?.code === 'string' ? error.code : ''
}

function cleanNoteContent(value) {
  if (typeof value !== 'string') throw makeError('INVALID_INPUT', '批注内容必须是文字')
  const trimmed = value.trim()
  if (!trimmed) throw makeError('INVALID_INPUT', '批注不能是空白')
  if (trimmed.length > MAX_SUMMARY) throw makeError('INVALID_INPUT', `批注最多 ${MAX_SUMMARY} 个字符`)
  return trimmed
}

function cleanNoteSession(value) {
  if (typeof value !== 'string') throw makeError('INVALID_INPUT', 'sessionId 必须是字符串')
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > 240) throw makeError('INVALID_INPUT', 'sessionId 无效')
  return trimmed
}

function validateNotes(raw) {
  if (!raw || typeof raw !== 'object' || raw.schemaVersion !== NOTES_SCHEMA_VERSION || !Array.isArray(raw.notes)) {
    throw makeError('NOTES_CORRUPT', '小批注文件格式不受支持，原文件已保留')
  }
  for (const note of raw.notes) {
    if (!note || typeof note.id !== 'string' || typeof note.sessionId !== 'string'
      || typeof note.content !== 'string' || typeof note.createdAt !== 'number') {
      throw makeError('NOTES_CORRUPT', '小批注文件里有损坏的记录，原文件已保留')
    }
  }
  return raw.notes
}

function parseBackupPayload(payload) {
  if (!payload || typeof payload !== 'object' || payload.format !== BACKUP_FORMAT || payload.version !== BACKUP_VERSION) {
    throw makeError('INVALID_BACKUP', '这不是受支持的“记忆手账”备份文件')
  }
  let journal
  try {
    journal = validateJournal(structuredClone(payload.journal))
  } catch (error) {
    throw makeError('INVALID_BACKUP', `备份里的手账无效：${error.message}`, { cause: error })
  }
  if (!Array.isArray(payload.reflections)) throw makeError('INVALID_BACKUP', '备份里没有可识别的小批注列表')
  let notes
  try {
    notes = validateNotes({ schemaVersion: NOTES_SCHEMA_VERSION, notes: structuredClone(payload.reflections) })
  } catch (error) {
    throw makeError('INVALID_BACKUP', `备份里的小批注无效：${error.message}`, { cause: error })
  }
  return { journal, notes }
}

/**
 * Create the local journal store. All mutations are serialized; the journal
 * and notes are independent files with independent corruption handling.
 */
export function createJournalStore(options) {
  if (!options || typeof options.rootDir !== 'string' || !options.rootDir.trim()) {
    throw makeError('INVALID_INPUT', 'rootDir is required')
  }
  const rootDir = path.resolve(options.rootDir)
  const journalFile = path.join(rootDir, 'journal.json')
  const catalogFile = path.join(rootDir, 'catalog.md')
  const reflectionsDir = path.join(rootDir, 'reflections')
  const notesFile = path.join(reflectionsDir, 'notes.json')
  const now = typeof options.now === 'function' ? options.now : Date.now
  const randomUUID = typeof options.randomUUID === 'function' ? options.randomUUID : nodeRandomUUID
  const threshold = Number.isFinite(options.threshold)
    ? Math.min(1, Math.max(0, options.threshold))
    : DEFAULT_SUGGESTION_THRESHOLD
  const maxSuggestions = Number.isInteger(options.maxSuggestions) && options.maxSuggestions >= 0
    ? Math.min(50, options.maxSuggestions)
    : DEFAULT_MAX_SUGGESTIONS

  let state
  let notesCache
  let lastJournalRaw = null
  let lastNotesRaw = null
  let initialized = false
  let tail = Promise.resolve()

  function serialize(operation) {
    const run = tail.then(operation, operation)
    tail = run.then(() => undefined, () => undefined)
    return run
  }

  async function writeAtomic(file, content) {
    await fs.mkdir(path.dirname(file), { recursive: true })
    const temp = `${file}.${process.pid}.${randomUUID()}.tmp`
    try {
      await fs.writeFile(temp, content, 'utf8')
      await fs.rename(temp, file)
    } catch (error) {
      try { await fs.unlink(temp) } catch {}
      throw error
    }
  }

  async function readFileOrNull(file) {
    try {
      return await fs.readFile(file, 'utf8')
    } catch (error) {
      if (errorCode(error) === 'ENOENT') return null
      throw error
    }
  }

  async function assertJournalUnchanged() {
    let current
    try {
      current = await fs.readFile(journalFile, 'utf8')
    } catch (error) {
      if (errorCode(error) !== 'ENOENT') throw makeError('JOURNAL_IO', '无法核对记忆文件，未写入', { cause: error })
      current = null
    }
    if (current !== lastJournalRaw) {
      if (current !== null) {
        try { validateJournal(JSON.parse(current)) } catch (error) {
          throw makeError('JOURNAL_CORRUPT', '记忆文件在本次打开后被外部改动并已损坏，原文件已保留', { cause: error })
        }
      }
      throw makeError('JOURNAL_CONFLICT', '记忆文件在本次打开后已被其他程序更新或移走，未覆盖它；请刷新或重新启用插件后再试')
    }
  }

  async function writeJournalAndCatalog(next) {
    await assertJournalUnchanged()
    const serialized = `${JSON.stringify(next, null, 2)}\n`
    try {
      await writeAtomic(journalFile, serialized)
    } catch (error) {
      throw makeError('JOURNAL_IO', '记忆文件写入失败，原文件未被替换', { cause: error })
    }
    lastJournalRaw = serialized
    state = next
    try {
      await writeAtomic(catalogFile, renderCatalog(next, now()))
    } catch (error) {
      throw makeError('CATALOG_IO', '记忆已保存，但大目录文件更新失败', { cause: error, committed: true })
    }
  }

  async function ensureInitialized() {
    if (initialized) return
    try {
      await fs.mkdir(rootDir, { recursive: true })
    } catch (error) {
      throw makeError('JOURNAL_IO', '无法创建记忆目录', { cause: error })
    }
    let raw
    try {
      raw = await fs.readFile(journalFile, 'utf8')
    } catch (error) {
      if (errorCode(error) !== 'ENOENT') {
        throw makeError('JOURNAL_IO', '无法读取记忆文件', { cause: error })
      }
      const initial = emptyJournal(now())
      await writeJournalAndCatalog(initial)
      initialized = true
      return
    }
    try {
      const parsed = JSON.parse(raw)
      state = validateJournal(parsed)
      lastJournalRaw = raw
    } catch (error) {
      if (error instanceof JournalError) {
        throw makeError('JOURNAL_CORRUPT', `记忆文件无法读取或格式已变化，原文件已保留：${error.message}`, { cause: error })
      }
      throw makeError('JOURNAL_CORRUPT', '记忆文件不是有效 JSON，原文件已保留', { cause: error })
    }
    initialized = true
    try {
      await fs.access(catalogFile)
    } catch (error) {
      if (errorCode(error) !== 'ENOENT') throw makeError('JOURNAL_IO', '无法检查大目录文件', { cause: error })
      try {
        await writeAtomic(catalogFile, renderCatalog(state, now()))
      } catch (writeError) {
        throw makeError('CATALOG_IO', '大目录文件无法创建', { cause: writeError })
      }
    }
  }

  async function readNotes() {
    if (notesCache !== undefined) return notesCache
    let raw
    try {
      raw = await fs.readFile(notesFile, 'utf8')
    } catch (error) {
      if (errorCode(error) === 'ENOENT') {
        notesCache = []
        lastNotesRaw = null
        return notesCache
      }
      throw makeError('NOTES_IO', '无法读取小批注文件', { cause: error })
    }
    try {
      notesCache = validateNotes(JSON.parse(raw))
      lastNotesRaw = raw
    } catch (error) {
      if (error instanceof JournalError) throw error
      throw makeError('NOTES_CORRUPT', '小批注文件不是有效 JSON，原文件已保留', { cause: error })
    }
    return notesCache
  }

  async function writeNotes(next) {
    const payload = { schemaVersion: NOTES_SCHEMA_VERSION, notes: next }
    const serialized = `${JSON.stringify(payload, null, 2)}\n`
    let current
    try {
      current = await fs.readFile(notesFile, 'utf8')
    } catch (error) {
      if (errorCode(error) !== 'ENOENT') throw makeError('NOTES_IO', '无法核对小批注文件，未写入', { cause: error })
      current = null
    }
    if (current !== lastNotesRaw) {
      if (current !== null) {
        try { validateNotes(JSON.parse(current)) } catch (error) {
          throw makeError('NOTES_CORRUPT', '小批注文件被外部改动并已损坏，原文件已保留', { cause: error })
        }
      }
      throw makeError('NOTES_CONFLICT', '小批注文件已被其他程序更新，未覆盖它；请重新打开手账后再试')
    }
    try {
      await writeAtomic(notesFile, serialized)
    } catch (error) {
      throw makeError('NOTES_IO', '小批注写入失败，原文件未被替换', { cause: error })
    }
    lastNotesRaw = serialized
    notesCache = next
  }

  function buildSnapshot(notes, reflectionsError = null, sessionId) {
    const at = now()
    const cards = listCards(state)
    const suggestions = suggestionsFor(state, threshold, maxSuggestions)
    const pending = pendingViews(state, at)
    const validPending = pending.filter((item) => item.valid).length
    const result = {
      cards,
      suggestions,
      pending,
      reflections: notes.map((note) => ({ ...note })),
      reflectionsError,
      profile: { content: state.profile?.content ?? '', updatedAt: state.profile?.updatedAt ?? 0, updatedBy: state.profile?.updatedBy ?? 'manual' },
      counts: {
        cards: cards.length,
        groups: state.groups.length,
        sessions: Object.keys(state.observations).length,
        starred: cards.filter((card) => card.starred).length,
        needsReview: cards.filter((card) => card.needsReview).length,
        stale: cards.filter((card) => card.stale).length,
        pending: validPending,
        pendingInvalid: pending.length - validPending,
        suggestions: suggestions.length,
        reflections: notes.length,
      },
      threshold,
      cluesEnabled: maxSuggestions > 0,
      dataDir: rootDir,
      updatedAt: state.updatedAt,
    }
    if (typeof sessionId === 'string' && sessionId) {
      result.sessionId = sessionId
      result.selectedCardIds = selectedCardIds(state, sessionId)
    }
    return result
  }

  async function snapshotUnsafe(sessionId) {
    let notes = []
    let reflectionsError = null
    try {
      notes = await readNotes()
    } catch (error) {
      reflectionsError = {
        code: error instanceof JournalError ? error.code : 'NOTES_IO',
        message: error?.message ?? '小批注文件暂时无法读取',
      }
    }
    return buildSnapshot(notes, reflectionsError, sessionId)
  }

  function proposalNote(type) {
    return type === 'refresh' ? REFRESH_NOTE : PENDING_NOTE
  }

  function pendingView(proposal) {
    const view = pendingViews({ ...state, pending: [proposal] }, now())[0]
    return { ...view, note: proposalNote(view.type) }
  }

  async function commitChanged(next) {
    if (next === state) return
    await writeJournalAndCatalog(next)
  }

  return {
    getJournalPath() {
      return journalFile
    },

    /**
     * Synchronous profile view for the per-step system-prompt provider. Uses
     * the live in-memory journal once initialized, and otherwise reads and
     * validates the file on disk without waiting for the async store queue.
     */
    getProfileSync() {
      if (initialized) return { content: state.profile?.content ?? '', updatedAt: state.profile?.updatedAt ?? 0, updatedBy: state.profile?.updatedBy ?? 'manual' }
      try {
        const parsed = validateJournal(JSON.parse(readFileSync(journalFile, 'utf8')))
        return { content: parsed.profile?.content ?? '', updatedAt: parsed.profile?.updatedAt ?? 0, updatedBy: parsed.profile?.updatedBy ?? 'manual' }
      } catch {
        return { content: '', updatedAt: 0, updatedBy: 'manual' }
      }
    },

    async init() {
      return serialize(async () => {
        await ensureInitialized()
        return snapshotUnsafe()
      })
    },

    async getSnapshot(sessionId) {
      return serialize(async () => {
        await ensureInitialized()
        return snapshotUnsafe(sessionId)
      })
    },

    async recordObservation(sessionId, input) {
      return serialize(async () => {
        await ensureInitialized()
        const result = recordObservationIn(state, { ...(input ?? {}), sessionId }, now())
        if (result.changed) await writeJournalAndCatalog(result.state)
        return {
          observation: result.observation,
          created: result.created,
          changed: result.changed,
          cardId: `session:${sessionId}`,
        }
      })
    },

    async previewMerge(input) {
      return serialize(async () => {
        await ensureInitialized()
        const result = createMergeProposal(state, { ...(input ?? {}), createdBy: 'user' }, now(), `p_${randomUUID()}`)
        await writeJournalAndCatalog(result.state)
        return pendingView(result.proposal)
      })
    },

    async proposeMerge(input) {
      return serialize(async () => {
        await ensureInitialized()
        const result = createMergeProposal(state, { ...(input ?? {}), createdBy: 'agent' }, now(), `p_${randomUUID()}`)
        await writeJournalAndCatalog(result.state)
        return pendingView(result.proposal)
      })
    },

    async previewRefresh(groupCardId) {
      return serialize(async () => {
        await ensureInitialized()
        const result = createRefreshProposal(state, { groupCardId, createdBy: 'user' }, now(), `r_${randomUUID()}`)
        await writeJournalAndCatalog(result.state)
        return pendingView(result.proposal)
      })
    },

    async confirmProposal(proposalId, edits) {
      return serialize(async () => {
        await ensureInitialized()
        const result = confirmProposalIn(state, {
          proposalId,
          title: edits?.title,
          summary: edits?.summary,
          tags: edits?.tags,
        }, now(), `g_${randomUUID()}`)
        await writeJournalAndCatalog(result.state)
        return { group: result.group, snapshot: await snapshotUnsafe() }
      })
    },

    async rejectProposal(proposalId) {
      return serialize(async () => {
        await ensureInitialized()
        const next = rejectProposalIn(state, proposalId, now())
        await writeJournalAndCatalog(next)
        return snapshotUnsafe()
      })
    },

    async setMark(cardId, mark, value) {
      return serialize(async () => {
        await ensureInitialized()
        const next = setCardMark(state, { cardId, mark, value }, now())
        await commitChanged(next)
        return snapshotUnsafe()
      })
    },

    async setTags(cardId, tags) {
      return serialize(async () => {
        await ensureInitialized()
        const next = setCardTags(state, { cardId, tags }, now())
        await commitChanged(next)
        return snapshotUnsafe()
      })
    },

    async setSelection(sessionId, cardIds) {
      return serialize(async () => {
        await ensureInitialized()
        const next = setSessionSelection(state, { sessionId, cardIds }, now())
        await commitChanged(next)
        return snapshotUnsafe(sessionId)
      })
    },

    async setProfile(content, updatedBy = 'manual') {
      return serialize(async () => {
        await ensureInitialized()
        const next = setProfileIn(state, content, now(), updatedBy)
        await commitChanged(next)
        return snapshotUnsafe()
      })
    },

    async updateProfile(content, updatedBy = 'manual') {
      return serialize(async () => {
        await ensureInitialized()
        const next = setProfileIn(state, content, now(), updatedBy)
        const changed = next !== state
        if (changed) await commitChanged(next)
        return { changed, profile: { ...state.profile } }
      })
    },

    async deleteCard(cardId) {
      return serialize(async () => {
        await ensureInitialized()
        const next = deleteCardIn(state, { cardId }, now())
        await writeJournalAndCatalog(next)
        return snapshotUnsafe()
      })
    },

    async getMemoryCoverage() {
      return serialize(async () => {
        await ensureInitialized()
        return {
          sessionIds: Object.keys(state.observations),
          deletedSessionIds: Object.keys(state.deletedSessions ?? {}),
        }
      })
    },

    async exportBackup() {
      return serialize(async () => {
        await ensureInitialized()
        const notes = await readNotes()
        return {
          format: BACKUP_FORMAT,
          version: BACKUP_VERSION,
          exportedAt: new Date(now()).toISOString(),
          journal: structuredClone(state),
          reflections: structuredClone(notes),
        }
      })
    },

    async previewImport(payload) {
      return serialize(async () => {
        await ensureInitialized()
        const parsed = parseBackupPayload(payload)
        let currentNotes = []
        try { currentNotes = await readNotes() } catch {}
        return {
          backup: {
            cards: listCards(parsed.journal).length,
            sessions: Object.keys(parsed.journal.observations).length,
            groups: parsed.journal.groups.length,
            notes: parsed.notes.length,
          },
          current: {
            cards: listCards(state).length,
            sessions: Object.keys(state.observations).length,
            notes: currentNotes.length,
          },
          willClear: ['pending', 'selections'],
          maxBytes: MAX_BACKUP_BYTES,
        }
      })
    },

    async importBackup(payload) {
      return serialize(async () => {
        await ensureInitialized()
        const parsed = parseBackupPayload(payload)
        await assertJournalUnchanged()
        const oldState = state
        const oldLastJournalRaw = lastJournalRaw
        const oldNotesCache = notesCache
        const oldLastNotesRaw = lastNotesRaw
        const oldJournalRaw = await readFileOrNull(journalFile)
        const oldCatalogRaw = await readFileOrNull(catalogFile)
        const oldNotesRaw = await readFileOrNull(notesFile)
        const at = Math.max(Math.trunc(now()), state.updatedAt + 1, parsed.journal.updatedAt ?? 0)
        const imported = structuredClone(parsed.journal)
        imported.pending = []
        imported.selections = {}
        imported.revision = state.revision + 1
        imported.createdAt = parsed.journal.createdAt ?? state.createdAt
        imported.updatedAt = at
        validateJournal(imported)
        const safetyDir = path.join(rootDir, 'backups', `import-safety-${new Date(at).toISOString().replace(/[:.]/g, '-')}-${randomUUID().slice(0, 8)}`)
        try {
          await fs.mkdir(safetyDir, { recursive: true })
          for (const [name, raw] of [['journal.json', oldJournalRaw], ['catalog.md', oldCatalogRaw], ['notes.json', oldNotesRaw]]) {
            if (raw !== null) await fs.writeFile(path.join(safetyDir, name), raw, 'utf8')
          }
        } catch (error) {
          throw makeError('BACKUP_IO', '无法先备份当前手账，导入已中止', { cause: error })
        }
        const serializedNotes = `${JSON.stringify({ schemaVersion: NOTES_SCHEMA_VERSION, notes: parsed.notes }, null, 2)}\n`
        try {
          await writeAtomic(notesFile, serializedNotes)
          notesCache = parsed.notes
          lastNotesRaw = serializedNotes
          await writeJournalAndCatalog(imported)
          return { snapshot: await snapshotUnsafe(), safetyBackupDir: safetyDir }
        } catch (error) {
          let rollbackFailed = false
          try {
            for (const [file, raw] of [[journalFile, oldJournalRaw], [catalogFile, oldCatalogRaw], [notesFile, oldNotesRaw]]) {
              if (raw === null) await fs.unlink(file).catch(() => {})
              else await writeAtomic(file, raw)
            }
          } catch {
            rollbackFailed = true
          }
          state = oldState
          lastJournalRaw = oldLastJournalRaw
          notesCache = oldNotesCache
          lastNotesRaw = oldLastNotesRaw
          error.message = rollbackFailed
            ? `${error.message}（自动回滚失败；当前备份保存在 ${safetyDir}）`
            : `${error.message}（已回滚到导入前的手账）`
          throw error
        }
      })
    },

    async dismissSuggestion(cardIds) {
      return serialize(async () => {
        await ensureInitialized()
        const next = dismissSuggestionIn(state, cardIds, now())
        await commitChanged(next)
        return snapshotUnsafe()
      })
    },

    async addReflection(input) {
      return serialize(async () => {
        try {
          await fs.mkdir(reflectionsDir, { recursive: true })
        } catch (error) {
          throw makeError('NOTES_IO', '无法创建小批注目录', { cause: error })
        }
        const sessionId = cleanNoteSession(input?.sessionId)
        const content = cleanNoteContent(input?.content)
        const notes = await readNotes()
        const previous = notes.reduce((latest, note) => Math.max(latest, note.createdAt), 0)
        const at = Math.max(Math.trunc(now()), previous + 1)
        const note = { id: `n_${randomUUID()}`, sessionId, content, createdAt: at }
        await writeNotes([...notes, note])
        return { ...note }
      })
    },

    async listReflections() {
      return serialize(async () => {
        const notes = await readNotes()
        return notes.map((note) => ({ ...note }))
      })
    },
  }
}
