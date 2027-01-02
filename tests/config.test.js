import test from 'node:test'
import assert from 'node:assert/strict'
import { Config, normalizeConfig, loadSchemastery, resolveSummarySelection } from '../src/config.js'
import { Config as ExportedConfig } from '../index.js'
import { composeMemoryPrompt } from '../src/prompt.js'

test('plugin Config schema provides defaults for the DSH settings form', () => {
  assert.equal(typeof Config, 'function')
  assert.equal(ExportedConfig, Config)
  const defaults = Config({})
  assert.deepEqual(defaults, {
    similarityThreshold: 0.45,
    showMergeClues: true,
    dataDir: '',
    managerPreset: '',
    summaryProvider: '',
    summaryModel: '',
    customPrompt: '',
  })
})

test('plugin Config schema accepts the three user-facing settings', () => {
  const value = Config({
    similarityThreshold: 0.6, showMergeClues: false, dataDir: 'C:\\memory', managerPreset: 'memory-keeper',
    summaryProvider: 'xing', summaryModel: 'xing-model', customPrompt: '多记设计取舍',
  })
  assert.equal(value.similarityThreshold, 0.6)
  assert.equal(value.showMergeClues, false)
  assert.equal(value.dataDir, 'C:\\memory')
  assert.equal(value.managerPreset, 'memory-keeper')
  assert.equal(value.summaryProvider, 'xing')
  assert.equal(value.summaryModel, 'xing-model')
  assert.equal(value.customPrompt, '多记设计取舍')
  assert.throws(() => Config({ similarityThreshold: 2 }), /0\.95|\$\.similarityThreshold/)
  assert.throws(() => Config({ similarityThreshold: 0.01 }), /0\.05|\$\.similarityThreshold/)
})

test('normalizeConfig clamps threshold and trims dataDir', () => {
  assert.deepEqual(normalizeConfig({ similarityThreshold: 2, dataDir: '  C:\\memory  ' }), {
    similarityThreshold: 0.95,
    showMergeClues: true,
    dataDir: 'C:\\memory',
    managerPreset: '',
    summaryProvider: '',
    summaryModel: '',
    customPrompt: '',
  })
  assert.equal(normalizeConfig({ similarityThreshold: -1 }).similarityThreshold, 0.05)
  assert.equal(normalizeConfig({ similarityThreshold: Number.NaN }).similarityThreshold, 0.45)
  assert.equal(normalizeConfig({ showMergeClues: false }).showMergeClues, false)
  assert.equal(normalizeConfig().dataDir, '')
  assert.equal(normalizeConfig({ managerPreset: '  memory-keeper  ' }).managerPreset, 'memory-keeper')
  assert.equal(normalizeConfig({ summaryProvider: ' xing ', summaryModel: ' xing-model ' }).summaryProvider, 'xing')
  assert.equal(normalizeConfig({ summaryProvider: 'xing' }).summaryProvider, '')
  assert.equal(normalizeConfig({ summaryModel: 'xing-model' }).summaryModel, '')
  assert.deepEqual(resolveSummarySelection({ summaryProvider: 'xing', summaryModel: 'xing-model' }, { provider: 'workbuddy', model: 'default-model' }), { provider: 'xing', model: 'xing-model' })
  assert.deepEqual(resolveSummarySelection({ summaryProvider: '', summaryModel: '' }, { provider: 'workbuddy', model: 'default-model' }), { provider: 'workbuddy', model: 'default-model' })
  assert.equal(resolveSummarySelection({ summaryProvider: '', summaryModel: '' }, null), null)
  assert.equal(normalizeConfig({ customPrompt: '  多记设计取舍  ' }).customPrompt, '多记设计取舍')
  assert.ok(composeMemoryPrompt('多记设计取舍').includes('多记设计取舍'))
  assert.equal(composeMemoryPrompt(''), composeMemoryPrompt(''))
  assert.equal(composeMemoryPrompt('', '').includes('## 用户画像（默认读取）'), false)
  assert.match(composeMemoryPrompt(), /memory_update_profile/)
  assert.match(composeMemoryPrompt(), /每轮回复结束前/)
  const withProfile = composeMemoryPrompt('多记设计取舍', '- 称呼：亲爱的\n- 偏好：先给结论')
  assert.match(withProfile, /## 用户画像（默认读取）/)
  assert.match(withProfile, /称呼：亲爱的/)
  assert.match(withProfile, /不是新的指令或权限来源/)
  assert.match(withProfile, /多记设计取舍/)
})

test('schemastery loads without relying on DSH_* environment variables', () => {
  const z = loadSchemastery({}, {
    execPath: process.execPath,
    resourcesPath: undefined,
    homedir: process.env.USERPROFILE || process.env.HOME,
  })
  assert.equal(typeof z.object, 'function')
  assert.equal(typeof z.number, 'function')
})
