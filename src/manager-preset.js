export const MANAGER_TOOLS = Object.freeze([
  'memory_record',
  'memory_reflect',
  'memory_propose_merge',
  'memory_update_profile',
])

export function normalizeManagerPreset(value) {
  return typeof value === 'string' ? value.trim() : ''
}

/**
 * Synchronous view of which live agents are allowed to manage memory. An empty
 * configured preset means every ordinary conversation agent (the default).
 */
export function createPresetTracker(managerPreset = '') {
  const desired = normalizeManagerPreset(managerPreset)
  const live = new Map()
  return {
    active: desired.length > 0,
    desired,
    set(agentId, preset) {
      if (typeof agentId !== 'string' || !agentId) return
      const normalized = normalizeManagerPreset(preset)
      if (normalized) live.set(agentId, normalized)
      else live.delete(agentId)
    },
    remove(agentId) {
      live.delete(agentId)
    },
    presetOf(agentId) {
      return live.get(agentId) ?? null
    },
    allowsPreset(preset) {
      return !desired || normalizeManagerPreset(preset) === desired
    },
    allowsAgent(agentId) {
      return !desired || live.get(agentId) === desired
    },
  }
}

function agentIdOf(agent) {
  return agent?.id ?? agent?.session?.id ?? null
}

/**
 * Keep the three write-side memory tools hidden from agents outside the chosen
 * preset. Queries and the composer memory picker are client/read-side features
 * and stay available everywhere. Tool execution also checks the same tracker,
 * so a failed per-agent restriction degrades to an explicit refusal, not access.
 */
export function installManagerPresetPolicy({ agents, agentPresets, on, tracker, logger }) {
  const restrictions = new Map()
  const teardown = []

  const release = (agentId) => {
    const dispose = restrictions.get(agentId)
    if (!dispose) return
    restrictions.delete(agentId)
    try { dispose() } catch {}
  }

  const readPreset = (agent) => {
    try {
      const recorded = agentPresets?.presetForSession?.(agent.session)
      if (recorded) return recorded
    } catch {}
    try {
      return agentPresets?.composedPreset?.(agent.ctx) ?? null
    } catch {
      return null
    }
  }

  const sync = (agent) => {
    const agentId = agentIdOf(agent)
    if (!agentId) return
    if (!tracker.active || tracker.allowsAgent(agentId)) {
      release(agentId)
      return
    }
    if (restrictions.has(agentId)) return
    try {
      const restrict = agent?.ctx?.tools?.restrict
      if (typeof restrict !== 'function') {
        logger?.warn?.('memory-journal: agent tools context missing; write tools will refuse at execution time')
        return
      }
      const dispose = restrict.call(agent.ctx.tools, { deny: [...MANAGER_TOOLS] })
      if (typeof dispose === 'function') restrictions.set(agentId, dispose)
    } catch (error) {
      logger?.warn?.('memory-journal: could not hide manager tools from this agent: %s', error?.message ?? error)
    }
  }

  const remember = (agent, preset) => {
    const agentId = agentIdOf(agent)
    if (!agentId) return
    tracker.set(agentId, preset === undefined ? readPreset(agent) : preset)
    sync(agent)
  }

  if (typeof on === 'function') {
    teardown.push(on('agent/created', (payload) => remember(payload?.agent ?? payload)))
    teardown.push(on('agent-preset/selected', (sessionId, preset) => {
      tracker.set(sessionId, preset)
      const agent = agents?.get?.(sessionId)
      if (agent) sync(agent)
    }))
    teardown.push(on('agent/disposed', (payload) => {
      const agentId = agentIdOf(payload?.agent ?? payload)
      if (!agentId) return
      release(agentId)
      tracker.remove(agentId)
    }))
  }

  try {
    for (const agent of agents?.list?.() ?? []) remember(agent)
  } catch (error) {
    logger?.warn?.('memory-journal: could not inspect existing agents: %s', error?.message ?? error)
  }

  return {
    dispose() {
      for (const dispose of teardown.reverse()) {
        try { dispose?.() } catch {}
      }
      for (const agentId of [...restrictions.keys()]) release(agentId)
    },
  }
}
