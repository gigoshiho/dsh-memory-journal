import { createRequire } from 'node:module'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

export const DEFAULT_CONFIG = Object.freeze({
  similarityThreshold: 0.45,
  showMergeClues: true,
  dataDir: '',
  managerPreset: '',
  summaryProvider: '',
  summaryModel: '',
  customPrompt: '',
})

/**
 * Find the host's schemastery even when DSH_* variables are absent from the
 * loader process. Absolute CJS candidates cover desktop profiles and the
 * packaged Electron app; package-name resolution covers the remaining hosts.
 */
export function loadSchemastery(env = process.env, runtime = {}) {
  const failures = []
  const execPath = runtime.execPath ?? process.execPath
  const resourcesPath = 'resourcesPath' in runtime ? runtime.resourcesPath : process.resourcesPath
  const homedir = runtime.homedir ?? os.homedir()
  const profile = typeof env.DSH_PROFILE === 'string' && env.DSH_PROFILE.trim() ? env.DSH_PROFILE.trim() : 'desktop'
  const files = []
  const bases = []
  const addFile = (file) => { if (typeof file === 'string' && file.trim() && !files.includes(file)) files.push(file) }
  const addBase = (base) => { if (typeof base === 'string' && base.trim() && !bases.includes(base)) bases.push(base) }

  if (typeof env.DSH_INSTALL_DIR === 'string' && env.DSH_INSTALL_DIR.trim()) {
    addBase(path.join(env.DSH_INSTALL_DIR, 'package.json'))
    addFile(path.join(env.DSH_INSTALL_DIR, '..', 'schemastery', 'lib', 'index.cjs'))
  }
  if (typeof env.DSH_PROFILE_DIR === 'string' && env.DSH_PROFILE_DIR.trim()) {
    addBase(path.join(env.DSH_PROFILE_DIR, 'package.json'))
    addFile(path.join(env.DSH_PROFILE_DIR, 'node_modules', '@deepseek-ai', 'schemastery', 'lib', 'index.cjs'))
  }
  if (typeof env.DSH_HOME === 'string' && env.DSH_HOME.trim()) {
    addFile(path.join(env.DSH_HOME, 'profiles', profile, 'node_modules', '@deepseek-ai', 'schemastery', 'lib', 'index.cjs'))
  }
  if (typeof homedir === 'string' && homedir.trim()) {
    addFile(path.join(homedir, '.dsh', 'profiles', profile, 'node_modules', '@deepseek-ai', 'schemastery', 'lib', 'index.cjs'))
  }
  const profileRoots = []
  if (typeof env.DSH_HOME === 'string' && env.DSH_HOME.trim()) profileRoots.push(path.join(env.DSH_HOME, 'profiles'))
  if (typeof homedir === 'string' && homedir.trim()) profileRoots.push(path.join(homedir, '.dsh', 'profiles'))
  for (const root of profileRoots) {
    try {
      for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
        if (entry.isDirectory()) addFile(path.join(root, entry.name, 'node_modules', '@deepseek-ai', 'schemastery', 'lib', 'index.cjs'))
      }
    } catch {}
  }
  if (typeof resourcesPath === 'string' && resourcesPath.trim()) {
    addFile(path.join(resourcesPath, 'app.asar', 'dsh', 'node_modules', '@deepseek-ai', 'schemastery', 'lib', 'index.cjs'))
  }
  if (typeof execPath === 'string' && execPath.trim()) {
    addFile(path.join(path.dirname(execPath), 'resources', 'app.asar', 'dsh', 'node_modules', '@deepseek-ai', 'schemastery', 'lib', 'index.cjs'))
  }

  const localRequire = createRequire(import.meta.url)
  for (const file of files) {
    try {
      const loaded = localRequire(file)
      const z = loaded?.default ?? loaded
      if (typeof z?.object === 'function' && typeof z?.number === 'function') return z
    } catch (error) {
      failures.push(`${file}: ${error?.message ?? String(error)}`)
    }
  }
  for (const base of bases) {
    try {
      const requireFromHost = createRequire(base)
      const loaded = requireFromHost('@deepseek-ai/schemastery')
      const z = loaded?.default ?? loaded
      if (typeof z?.object === 'function' && typeof z?.number === 'function') return z
    } catch (error) {
      failures.push(`${base}: ${error?.message ?? String(error)}`)
    }
  }
  throw new Error(`记忆手账无法加载 DSH 的 schemastery，设置表单不可用：${failures.slice(0, 4).join(' | ') || '未找到运行时路径'}`)
}

/**
 * Native DSH plugin settings. The Plugin Manager renders these fields from the
 * exported schema; changing them restarts the plugin through the normal loader.
 * If the host cannot supply schemastery, only the settings form is lost; the
 * plugin's tools, bridge, and journal still load.
 */
export const Config = (() => {
  try {
    const z = loadSchemastery()
    return z.object({
      similarityThreshold: z.number()
        .min(0.05)
        .max(0.95)
        .default(DEFAULT_CONFIG.similarityThreshold)
        .description('合并线索的相似度阈值（0.05–0.95，默认 0.45≈45%）。越低越容易给出线索；只是提示，不会自动合并。 / Similarity threshold for merge clues (0.05–0.95; default 0.45≈45%). Lower suggests more clues; never merges automatically.'),
      showMergeClues: z.boolean()
        .default(DEFAULT_CONFIG.showMergeClues)
        .description('是否在大目录与待合并页显示本机算出的相似线索。关闭不影响手动勾选两张卡合并。 / Show locally computed merge clues in the catalog and decision tab. Turning this off does not disable manual merging.'),
      dataDir: z.string()
        .default(DEFAULT_CONFIG.dataDir)
        .description('可选的记忆数据目录（绝对路径；相对路径按 DSH_HOME 解析）。留空使用 DSH_HOME/memory-journal。更改后会读取新目录，可能看起来像手账变空；不会搬运或删除原数据。请先把旧目录复制到新路径并确认，必要时可改回原路径。 / Optional data directory (absolute, or relative to DSH_HOME). Empty uses DSH_HOME/memory-journal. Changing it opens the new directory and can look like an empty journal; old data is neither moved nor deleted. Copy it first, verify the path, and switch back if needed.'),
      managerPreset: z.string()
        .default(DEFAULT_CONFIG.managerPreset)
        .description('记忆管理代理的 DSH Agent 预设 id（如 standard、chat、ptc、minimal 或你自建的预设）。留空 = 由当前对话代理整理（默认）。指定后，只有该预设的会话能写入、留批注和提议合并；其他会话仍可查询与引用已有记忆。 / DSH Agent preset id that may manage memory. Empty = the current conversation agent (default). When set, only sessions of that preset may record, reflect, or propose merges; other sessions can still recall and reference memory.'),
      summaryProvider: z.string()
        .default(DEFAULT_CONFIG.summaryProvider)
        .description('历史会话总结可选的 DSH 模型提供方 id（必须来自 DSH 已导入/已注册的提供方，并与 summaryModel 成对填写）。留空 = 跟随 DSH 当前默认模型，本插件不保存 API 密钥。 / Optional imported DSH provider id for summarizing past sessions; must be paired with summaryModel. Empty follows DSH’s current default model. This plugin stores no API key.'),
      summaryModel: z.string()
        .default(DEFAULT_CONFIG.summaryModel)
        .description('与 summaryProvider 成对的历史总结模型 id；留空跟随 DSH 当前默认模型。插件页设置提供从 DSH 已导入模型中选择的下拉项。 / Model id paired with summaryProvider for past-session summaries. Empty follows DSH’s current default model; the in-page settings choose from models imported in DSH.'),
      customPrompt: z.string()
        .default(DEFAULT_CONFIG.customPrompt)
        .description('可选的记忆整理自定义提示词，附加在固定说明之后，用来调整我记录时的风格和关注点（最多 4000 字）。它不能覆盖工具权限与“合并必须你确认”的边界。 / Optional extra memory instructions appended after the fixed prompt (max 4000 chars). They shape style and focus but never override tool permissions or user-approved merging.'),
    })
  } catch (error) {
    try { console.warn('[memory-journal] settings form unavailable:', error?.message ?? error) } catch {}
    return undefined
  }
})()

export function normalizeConfig(input) {
  const value = input && typeof input === 'object' ? input : {}
  const rawThreshold = Number(value.similarityThreshold)
  const similarityThreshold = Number.isFinite(rawThreshold)
    ? Math.min(0.95, Math.max(0.05, rawThreshold))
    : DEFAULT_CONFIG.similarityThreshold
  const rawProvider = typeof value.summaryProvider === 'string' ? value.summaryProvider.trim().slice(0, 200) : ''
  const rawModel = typeof value.summaryModel === 'string' ? value.summaryModel.trim().slice(0, 240) : ''
  const summaryProvider = rawProvider && rawModel ? rawProvider : ''
  const summaryModel = rawProvider && rawModel ? rawModel : ''
  return {
    similarityThreshold,
    showMergeClues: value.showMergeClues !== false,
    dataDir: typeof value.dataDir === 'string' ? value.dataDir.trim() : '',
    managerPreset: typeof value.managerPreset === 'string' ? value.managerPreset.trim() : '',
    summaryProvider,
    summaryModel,
    customPrompt: typeof value.customPrompt === 'string' ? value.customPrompt.trim().slice(0, 4000) : '',
  }
}

/**
 * Pick this plugin's chosen imported provider/model when both are present;
 * otherwise follow DSH's current default model selection.
 */
export function resolveSummarySelection(settings, fallback) {
  const provider = typeof settings?.summaryProvider === 'string' ? settings.summaryProvider.trim() : ''
  const model = typeof settings?.summaryModel === 'string' ? settings.summaryModel.trim() : ''
  if (provider && model) return { provider, model }
  if (fallback && typeof fallback.provider === 'string' && typeof fallback.model === 'string' && fallback.provider && fallback.model) {
    return { provider: fallback.provider, model: fallback.model }
  }
  return null
}
