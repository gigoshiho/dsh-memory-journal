import { JournalError } from './domain.js'
import { normalizeConfig } from './config.js'

const ALLOWED_FIELDS = new Set([
  'similarityThreshold', 'showMergeClues', 'dataDir', 'managerPreset',
  'summaryProvider', 'summaryModel', 'customPrompt',
])
const MAX_PROMPT_LENGTH = 4000
const MAX_PATH_LENGTH = 1024
const MAX_PRESET_LENGTH = 200
const MAX_PROVIDER_LENGTH = 200
const MAX_MODEL_LENGTH = 240
const MODEL_CATALOG_TIMEOUT_MS = 3500

/** Settings view sent to the in-page settings dialog. Contains no secrets. */
export function settingsView(settings) {
  return { ...normalizeConfig(settings) }
}

function describePresets(presets) {
  if (!Array.isArray(presets)) return []
  return presets
    .filter((preset) => preset && typeof preset.id === 'string' && preset.id.trim())
    .map((preset) => ({
      id: preset.id.trim(),
      name: typeof preset.name === 'string' && preset.name.trim() ? preset.name.trim() : preset.id.trim(),
      description: typeof preset.description === 'string' ? preset.description.trim().slice(0, 300) : '',
      broken: typeof preset.broken === 'string' && preset.broken.trim() ? preset.broken.trim().slice(0, 300) : null,
      order: Number.isFinite(preset.order) ? preset.order : 0,
    }))
    .sort((left, right) => Number(Boolean(left.broken)) - Number(Boolean(right.broken))
      || left.order - right.order || left.name.localeCompare(right.name))
}

function describeModels(models) {
  if (!Array.isArray(models)) return []
  return models
    .filter((model) => model && typeof model.id === 'string' && model.id.trim())
    .map((model) => ({
      id: model.id.trim(),
      name: typeof model.name === 'string' && model.name.trim() ? model.name.trim() : model.id.trim(),
      description: typeof model.description === 'string' ? model.description.trim().slice(0, 300) : '',
    }))
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('读取模型列表超时')), ms)
    Promise.resolve(promise).then(
      (value) => { clearTimeout(timer); resolve(value) },
      (error) => { clearTimeout(timer); reject(error) },
    )
  })
}

/**
 * Validate the partial settings patch sent by the plugin page. The native DSH
 * settings form and this in-page dialog both write the same plugin config.
 */
export function validateSettingsPatch(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new JournalError('INVALID_INPUT', '设置内容无效')
  }
  const keys = Object.keys(input)
  if (keys.length === 0 || keys.some((key) => !ALLOWED_FIELDS.has(key))) {
    throw new JournalError('INVALID_INPUT', '包含不支持的设置项')
  }
  const patch = {}
  if (Object.hasOwn(input, 'similarityThreshold')) {
    const value = input.similarityThreshold
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0.05 || value > 0.95) {
      throw new JournalError('INVALID_INPUT', '相似阈值必须在 5% 到 95% 之间')
    }
    patch.similarityThreshold = Math.round(value * 100) / 100
  }
  if (Object.hasOwn(input, 'showMergeClues')) {
    if (typeof input.showMergeClues !== 'boolean') {
      throw new JournalError('INVALID_INPUT', '显示合并线索必须是开启或关闭')
    }
    patch.showMergeClues = input.showMergeClues
  }
  if (Object.hasOwn(input, 'dataDir')) {
    if (typeof input.dataDir !== 'string') throw new JournalError('INVALID_INPUT', '数据目录必须是文字路径')
    const value = input.dataDir.trim()
    if (value.length > MAX_PATH_LENGTH || value.includes('\0')) {
      throw new JournalError('INVALID_INPUT', `数据目录最多 ${MAX_PATH_LENGTH} 个字符，且不能包含空字符`)
    }
    patch.dataDir = value
  }
  if (Object.hasOwn(input, 'managerPreset')) {
    if (typeof input.managerPreset !== 'string') throw new JournalError('INVALID_INPUT', '管理代理预设 id 必须是文字')
    const value = input.managerPreset.trim()
    if (value.length > MAX_PRESET_LENGTH) throw new JournalError('INVALID_INPUT', `管理代理预设 id 最多 ${MAX_PRESET_LENGTH} 个字符`)
    patch.managerPreset = value
  }
  const hasSummaryProvider = Object.hasOwn(input, 'summaryProvider')
  const hasSummaryModel = Object.hasOwn(input, 'summaryModel')
  if (hasSummaryProvider !== hasSummaryModel) {
    throw new JournalError('INVALID_INPUT', '总结模型的提供方与模型必须成对选择，或一起留空跟随 DSH 默认模型')
  }
  if (hasSummaryProvider) {
    if (typeof input.summaryProvider !== 'string' || typeof input.summaryModel !== 'string') {
      throw new JournalError('INVALID_INPUT', '总结模型提供方和模型 id 必须是文字')
    }
    const provider = input.summaryProvider.trim()
    const model = input.summaryModel.trim()
    if (provider.length > MAX_PROVIDER_LENGTH) throw new JournalError('INVALID_INPUT', `模型提供方 id 最多 ${MAX_PROVIDER_LENGTH} 个字符`)
    if (model.length > MAX_MODEL_LENGTH) throw new JournalError('INVALID_INPUT', `模型 id 最多 ${MAX_MODEL_LENGTH} 个字符`)
    if ((provider && !model) || (!provider && model)) {
      throw new JournalError('INVALID_INPUT', '请同时选择提供方和模型，或把代理改回跟随 DSH 默认模型')
    }
    patch.summaryProvider = provider
    patch.summaryModel = model
  }
  if (Object.hasOwn(input, 'customPrompt')) {
    if (typeof input.customPrompt !== 'string') throw new JournalError('INVALID_INPUT', '自定义提示词必须是文字')
    const value = input.customPrompt.trim()
    if (value.length > MAX_PROMPT_LENGTH) throw new JournalError('INVALID_INPUT', `自定义提示词最多 ${MAX_PROMPT_LENGTH} 个字符`)
    patch.customPrompt = value
  }
  return patch
}

/**
 * Thin gateway over DSH's configEditor. edit() validates and persists the
 * complete row through the normal Loader path; ordinary fields then restart
 * this plugin so the store, prompt, preset gate, and bridge pick up changes.
 */
export function createSettingsGateway({ ctx, settings }) {
  return {
    read() {
      return settingsView(settings)
    },
    /**
     * Settings for the in-page dialog plus live DSH options: registered Agent
     * presets, imported model providers with their advertised models, and the
     * current default model. No credentials or API keys are read or returned.
     */
    async readPage() {
      let presets = []
      let presetsError = null
      try {
        const registry = ctx?.get?.('agentPresets')
        if (registry && typeof registry.list === 'function') {
          presets = describePresets(await registry.list())
        } else {
          presetsError = 'DSH preset registry is unavailable'
        }
      } catch (error) {
        presetsError = error?.message ?? String(error)
      }
      let defaultModel = null
      try {
        const selection = ctx?.get?.('agentDefaultModel')?.currentSelection?.()
        if (selection && typeof selection.provider === 'string' && selection.provider
          && typeof selection.model === 'string' && selection.model) {
          defaultModel = { provider: selection.provider, model: selection.model }
        }
      } catch {}
      let providers = []
      let providersError = null
      try {
        const llm = ctx?.get?.('llm')
        if (llm && typeof llm.listProviders === 'function' && typeof llm.listModels === 'function') {
          const infos = llm.listProviders()
          const rows = await Promise.all((Array.isArray(infos) ? infos : [])
            .filter((info) => info && typeof info.id === 'string' && info.id.trim())
            .map(async (info) => {
              let models = []
              let modelsError = null
              try {
                models = describeModels(await withTimeout(llm.listModels(info.id), MODEL_CATALOG_TIMEOUT_MS))
              } catch (error) {
                modelsError = error?.message ?? String(error)
              }
              return {
                id: info.id.trim(),
                name: typeof info.name === 'string' && info.name.trim() ? info.name.trim() : info.id.trim(),
                models,
                modelsError,
              }
            }))
          providers = rows.sort((left, right) => left.name.localeCompare(right.name) || left.id.localeCompare(right.id))
        } else {
          providersError = 'DSH model provider service is unavailable'
        }
      } catch (error) {
        providersError = error?.message ?? String(error)
      }
      return { ...settingsView(settings), presets, presetsError, defaultModel, providers, providersError }
    },
    async save(patch) {
      const validated = validateSettingsPatch(patch)
      const entry = ctx?.fiber?.entry
      const editor = ctx?.get?.('configEditor')
      if (!entry || !editor || typeof editor.edit !== 'function') {
        throw new JournalError('SETTINGS_UNAVAILABLE', '当前 DSH 无法保存插件设置，请稍后重试或在插件页设置中修改')
      }
      try {
        await editor.edit(entry, (current) => ({ ...current, ...validated }))
      } catch (error) {
        const wrapped = new JournalError('SETTINGS_REJECTED', `设置没有保存：${error?.message ?? 'DSH 拒绝了这次修改'}`)
        wrapped.cause = error
        throw wrapped
      }
      return { saved: true, settings: { ...settingsView(settings), ...validated } }
    },
  }
}
