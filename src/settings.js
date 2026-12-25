import { JournalError } from './domain.js'
import { normalizeConfig } from './config.js'

const ALLOWED_FIELDS = new Set(['similarityThreshold', 'showMergeClues', 'dataDir', 'managerPreset', 'customPrompt'])
const MAX_PROMPT_LENGTH = 4000
const MAX_PATH_LENGTH = 1024
const MAX_PRESET_LENGTH = 200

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
     * Settings for the in-page dialog plus live DSH options. Presets are read
     * from DSH's own registry, so users pick an imported preset instead of
     * typing ids; history summarization keeps using DSH's current default
     * model and never asks this plugin for another API key.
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
      return { ...settingsView(settings), presets, presetsError, defaultModel }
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
