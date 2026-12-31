import { JournalError } from './store.js'

export const BRIDGE_PREFIX = '/api/memory-journal'
const MAX_BODY_BYTES = 64 * 1024

function writeJson(res, status, body) {
  const payload = JSON.stringify(body)
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'referrer-policy': 'no-referrer',
  })
  res.end(payload)
}

async function readJsonBody(req, maxBytes = MAX_BODY_BYTES) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > maxBytes) return { tooLarge: true }
    chunks.push(chunk)
  }
  try {
    const parsed = JSON.parse(Buffer.concat(chunks).toString('utf8'))
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return { invalid: true }
    return { value: parsed }
  } catch {
    return { invalid: true }
  }
}

/**
 * The host WebServer owns admission (routes declare auth: 'required') and
 * hands an admitted request its live Peer. Do not run the credential flow a
 * second time here: the default local GUI is already trusted by DSH and can
 * open without a password, while a second connection.admit() call may lack
 * the connection.authentication context and fail with a false 503.
 *
 * This helper only adds a same-origin browser fence and fails closed if a
 * handler is reached without a host-admitted Peer.
 */
export function authorizeBridgeRequest(request, peer) {
  if (!peer) return { ok: false, status: 503 }
  const headers = request.headers ?? {}
  if (typeof headers.host !== 'string') return { ok: false, status: 403 }
  let host
  try {
    host = new URL(`http://${headers.host}`)
  } catch {
    return { ok: false, status: 403 }
  }
  if (headers['sec-fetch-site'] === 'cross-site') return { ok: false, status: 403 }
  if (headers.origin !== undefined) {
    try {
      if (new URL(headers.origin).host !== host.host) return { ok: false, status: 403 }
    } catch {
      return { ok: false, status: 403 }
    }
  }
  return { ok: true }
}

function errorStatus(error) {
  switch (error.code) {
    case 'INVALID_INPUT':
    case 'INVALID_BACKUP':
      return 400
    case 'SETTINGS_REJECTED':
      return 409
    case 'CARD_NOT_FOUND':
    case 'GROUP_MISSING':
    case 'PENDING_MISSING':
      return 404
    case 'PENDING_STALE':
    case 'PENDING_EXPIRED':
      return 409
    case 'HISTORY_UNAVAILABLE':
    case 'SETTINGS_UNAVAILABLE':
      return 503
    case 'SUMMARY_FAILED':
      return 502
    default:
      return 500
  }
}

function errorResponse(error) {
  const known = error instanceof JournalError
  return {
    ok: false,
    error: {
      code: known ? error.code : 'INTERNAL',
      message: known ? error.message : '操作没有完成，请重试；如果一直失败，请查看 DSH 日志。',
      committed: error?.committed === true,
    },
  }
}

function authError(status) {
  return {
    ok: false,
    error: {
      code: status === 401 || status === 403 ? 'UNAUTHORIZED' : 'UNAVAILABLE',
      message: status === 401 || status === 403
        ? '请求必须来自同一个 DSH 界面'
        : '界面会话尚未就绪，请刷新 DSH 后再试',
    },
  }
}

/**
 * All operations are POST JSON. The confirm route is registered here for the
 * user-facing panel only and is never wrapped as an agent tool.
 */
export function createBridgeRoutes(store, options) {
  const history = options?.history
  const settings = options?.settings
  const profile = options?.profile
  const readSettingsView = async () => (typeof settings?.readPage === 'function' ? settings.readPage() : settings?.read?.())
  const LARGE_ROUTES = new Set(['import', 'import-preview'])
  const actions = {
    state: async (body) => {
      const snapshot = await store.getSnapshot(body.sessionId)
      return settings ? { ...snapshot, settings: await readSettingsView() } : snapshot
    },
    ...(settings ? {
      settings: async () => readSettingsView(),
      'save-settings': async (body) => settings.save(body.settings),
    } : {}),
    'preview-merge': async (body) => store.previewMerge({
      cardIds: body.cardIds,
      title: body.title,
      summary: body.summary,
      tags: body.tags,
      reason: body.reason,
    }),
    'preview-refresh': async (body) => store.previewRefresh(body.groupCardId),
    confirm: async (body) => store.confirmProposal(body.proposalId, {
      title: body.title,
      summary: body.summary,
      tags: body.tags,
    }),
    reject: async (body) => store.rejectProposal(body.proposalId),
    mark: async (body) => store.setMark(body.cardId, body.mark, body.value),
    'set-tags': async (body) => store.setTags(body.cardId, body.tags),
    'set-selection': async (body) => store.setSelection(body.sessionId, body.cardIds),
    'set-profile': async (body) => store.setProfile(body.content),
    ...(profile ? { 'profile-draft': async () => profile.suggest() } : {}),
    'delete-card': async (body) => store.deleteCard(body.cardId),
    backup: async () => store.exportBackup(),
    'import-preview': async (body) => store.previewImport(body.backup),
    import: async (body) => store.importBackup(body.backup),
    dismiss: async (body) => store.dismissSuggestion(body.cardIds),
    ...(history ? {
      'history-list': async () => history.list(),
      'summarize-session': async (body) => history.summarize(body.sessionId),
      'summarize-current': async (body) => history.summarizeCurrent(body.sessionId),
    } : {}),
  }

  return Object.entries(actions).map(([name, run]) => ({
    kind: 'exact',
    path: `${BRIDGE_PREFIX}/${name}`,
    auth: 'required',
    handler: async (req, res, peer) => {
      const auth = authorizeBridgeRequest(req, peer)
      if (!auth.ok) {
        writeJson(res, auth.status, authError(auth.status))
        return
      }
      if (req.method !== 'POST') {
        writeJson(res, 405, { ok: false, error: { code: 'METHOD_NOT_ALLOWED', message: '只接受 POST' } })
        return
      }
      const parsed = await readJsonBody(req, LARGE_ROUTES.has(name) ? 5 * 1024 * 1024 : MAX_BODY_BYTES)
      if (parsed.tooLarge) {
        writeJson(res, 413, { ok: false, error: { code: 'BODY_TOO_LARGE', message: '请求内容过大' } })
        return
      }
      if (parsed.invalid) {
        writeJson(res, 400, { ok: false, error: { code: 'BAD_JSON', message: '请求不是有效的 JSON 对象' } })
        return
      }
      try {
        const value = await run(parsed.value)
        writeJson(res, 200, { ok: true, value })
      } catch (error) {
        const response = errorResponse(error)
        if (!(error instanceof JournalError)) {
          try { options?.onError?.(error) } catch {}
        }
        writeJson(res, errorStatus(error), response)
      }
    },
  }))
}
