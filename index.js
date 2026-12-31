import os from 'node:os'
import path from 'node:path'
import { createJournalStore } from './src/store.js'
import { createMemoryTools } from './src/tools.js'
import { composeMemoryPrompt } from './src/prompt.js'
import { createBridgeRoutes } from './src/bridge.js'
import { Config, normalizeConfig, resolveSummarySelection } from './src/config.js'
import { createPresetTracker, installManagerPresetPolicy } from './src/manager-preset.js'
import { createHistoryService } from './src/history.js'
import { createSettingsGateway } from './src/settings.js'
import { createProfileService } from './src/profile.js'

export { Config }

function dataDirectory(config) {
  if (typeof config?.dataDir === 'string' && config.dataDir.trim()) {
    const configured = config.dataDir.trim()
    if (path.isAbsolute(configured)) return path.resolve(configured)
    const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
    return path.resolve(home, configured)
  }
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
  return path.join(home, 'memory-journal')
}

function safeDispose(disposers) {
  for (const dispose of disposers.reverse()) {
    try { dispose?.() } catch {}
  }
}

export function apply(ctx, config = {}) {
  const settings = normalizeConfig(config)
  const managerTracker = createPresetTracker(settings.managerPreset)
  const store = createJournalStore({
    rootDir: dataDirectory(settings),
    threshold: settings.similarityThreshold,
    maxSuggestions: settings.showMergeClues ? undefined : 0,
  })
  const logger = ctx.logger?.('memory-journal')
  const settingsGateway = createSettingsGateway({ ctx, settings })

  ctx.inject(['systemPrompt', 'tools', 'agents', 'agentPresets'], (sctx) => {
    sctx.effect(() => {
      const disposers = []
      try {
        disposers.push(sctx.systemPrompt.section({
          name: 'memory-journal',
          order: 700,
          interpolate: false,
          text: () => composeMemoryPrompt(settings.customPrompt, store.getProfileSync().content),
        }))
        for (const tool of createMemoryTools(store, {
          canManage: (exec) => managerTracker.allowsAgent(exec?.agent?.id),
        })) {
          disposers.push(sctx.tools.register(tool))
        }
        const policy = installManagerPresetPolicy({
          agents: sctx.agents,
          agentPresets: sctx.agentPresets,
          on: (event, handler) => sctx.on(event, handler),
          tracker: managerTracker,
          logger,
        })
        disposers.push(() => policy.dispose())
      } catch (error) {
        safeDispose(disposers)
        throw error
      }
      return () => safeDispose(disposers)
    }, 'memory-journal: prompt and tools')
  })

  ctx.inject(['webServer', 'sessionQuery', 'llm', 'agentDefaultModel'], (sctx) => {
    sctx.effect(() => {
      const history = createHistoryService({
        store,
        getSessionQuery: () => sctx.get('sessionQuery'),
        getLlm: () => sctx.get('llm'),
        getModelSelection: () => resolveSummarySelection(settings, sctx.get('agentDefaultModel')?.currentSelection?.()),
        customPrompt: settings.customPrompt,
      })
      const profile = createProfileService({
        store,
        getLlm: () => sctx.get('llm'),
        getModelSelection: () => resolveSummarySelection(settings, sctx.get('agentDefaultModel')?.currentSelection?.()),
        customPrompt: settings.customPrompt,
      })
      const routes = createBridgeRoutes(store, {
        history,
        profile,
        settings: settingsGateway,
        onError: (error) => logger?.warn?.('bridge operation failed: %s', error?.message ?? error),
      })
      const disposers = []
      try {
        for (const route of routes) disposers.push(sctx.webServer.register(route))
      } catch (error) {
        safeDispose(disposers)
        throw error
      }
      return () => safeDispose(disposers)
    }, 'memory-journal: authenticated panel bridge')
  })
}
