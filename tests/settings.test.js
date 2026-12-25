import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_CONFIG } from '../src/config.js'
import { settingsView, validateSettingsPatch, createSettingsGateway } from '../src/settings.js'

test('settings view exposes all five in-page fields with defaults', () => {
  assert.deepEqual(settingsView({}), { ...DEFAULT_CONFIG })
  const view = settingsView({ similarityThreshold: 0.45, showMergeClues: true, dataDir: '', managerPreset: '', customPrompt: '' })
  assert.equal(view.similarityThreshold, 0.45)
  assert.equal(view.customPrompt, '')
})

test('settings patch accepts valid values, trims text, and keeps the percent value in range', () => {
  assert.deepEqual(validateSettingsPatch({ similarityThreshold: 0.45 }), { similarityThreshold: 0.45 })
  assert.deepEqual(validateSettingsPatch({ showMergeClues: false }), { showMergeClues: false })
  assert.deepEqual(validateSettingsPatch({
    dataDir: '  C:\\Memory  ', managerPreset: '  memory-keeper ', customPrompt: '  多记设计取舍。  ',
  }), { dataDir: 'C:\\Memory', managerPreset: 'memory-keeper', customPrompt: '多记设计取舍。' })
  assert.equal(validateSettingsPatch({ similarityThreshold: 0.455 }).similarityThreshold, 0.46)
})

test('settings patch rejects unknown, missing, out-of-range, and mistyped values', () => {
  const bad = [
    null, [], {}, { unknown: 1 }, { similarityThreshold: 0.04 }, { similarityThreshold: 0.96 }, { similarityThreshold: '45' },
    { similarityThreshold: Number.NaN }, { showMergeClues: 'false' }, { dataDir: 5 }, { managerPreset: [] },
    { customPrompt: 'a'.repeat(4001) },
  ]
  for (const input of bad) assert.throws(() => validateSettingsPatch(input), (error) => error.code === 'INVALID_INPUT')
})

test('settings gateway reads the active config and saves through DSH configEditor', async () => {
  const current = { similarityThreshold: 0.45, showMergeClues: true, dataDir: '', managerPreset: '', customPrompt: '', untouched: 'keep' }
  const entry = { id: 'memory-journal' }
  let next = null
  const ctx = {
    fiber: { entry },
    get: (name) => name === 'configEditor' ? {
      edit: async (target, change) => {
        assert.equal(target, entry)
        next = change({ ...current })
      },
    } : undefined,
  }
  const gateway = createSettingsGateway({ ctx, settings: current })
  assert.equal(gateway.read().customPrompt, '')
  const result = await gateway.save({ similarityThreshold: 0.55, showMergeClues: false, customPrompt: '只记重要决定。' })
  assert.equal(result.saved, true)
  assert.equal(result.settings.similarityThreshold, 0.55)
  assert.equal(next.similarityThreshold, 0.55)
  assert.equal(next.customPrompt, '只记重要决定。')
  assert.equal(next.untouched, 'keep')
})

test('settings gateway fails clearly without configEditor and wraps loader rejections', async () => {
  const settings = { ...DEFAULT_CONFIG }
  await assert.rejects(createSettingsGateway({ ctx: {}, settings }).save({ customPrompt: '测试' }), (error) => error.code === 'SETTINGS_UNAVAILABLE')
  const ctx = {
    fiber: { entry: {} },
    get: () => ({ edit: async () => { throw new Error('higher layer overrides') } }),
  }
  await assert.rejects(createSettingsGateway({ ctx, settings }).save({ customPrompt: '测试' }), (error) => error.code === 'SETTINGS_REJECTED' && error.message.includes('higher layer overrides'))
})

test('settings page view lists imported DSH agent presets and the current DSH default model', async () => {
  const ctx = {
    get(name) {
      if (name === 'agentPresets') {
        return {
          list: async () => [
            { id: 'chat', name: '聊天代理', description: '日常对话', order: 2 },
            { id: 'keeper', name: '记忆整理', description: '专门整理记忆', order: 1 },
            { id: 'broken-one', broken: 'missing plugin' },
          ],
        }
      }
      if (name === 'agentDefaultModel') return { currentSelection: () => ({ provider: 'deepseek', model: 'deepseek-chat' }) }
      return undefined
    },
  }
  const settings = { ...DEFAULT_CONFIG, managerPreset: 'keeper' }
  const page = await createSettingsGateway({ ctx, settings }).readPage()
  assert.equal(page.managerPreset, 'keeper')
  assert.deepEqual(page.presets.map((preset) => preset.id), ['keeper', 'chat', 'broken-one'])
  assert.equal(page.presets[0].name, '记忆整理')
  assert.equal(page.presets[2].broken, 'missing plugin')
  assert.deepEqual(page.defaultModel, { provider: 'deepseek', model: 'deepseek-chat' })
  assert.equal(page.presetsError, null)
})

test('settings page view falls back cleanly when DSH registries are unavailable', async () => {
  const failing = {
    get(name) {
      if (name === 'agentPresets') return { list: async () => { throw new Error('registry offline') } }
      return undefined
    },
  }
  const page = await createSettingsGateway({ ctx: failing, settings: { ...DEFAULT_CONFIG } }).readPage()
  assert.deepEqual(page.presets, [])
  assert.match(page.presetsError, /registry offline/)
  assert.equal(page.defaultModel, null)
  const missing = await createSettingsGateway({ ctx: {}, settings: { ...DEFAULT_CONFIG } }).readPage()
  assert.deepEqual(missing.presets, [])
  assert.ok(missing.presetsError)
})
