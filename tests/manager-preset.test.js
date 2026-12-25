import test from 'node:test'
import assert from 'node:assert/strict'
import {
  MANAGER_TOOLS,
  createPresetTracker,
  installManagerPresetPolicy,
} from '../src/manager-preset.js'

test('an empty manager preset keeps the current conversation agents in charge', () => {
  const tracker = createPresetTracker('')
  assert.equal(tracker.active, false)
  assert.equal(tracker.allowsAgent('any-agent'), true)
  assert.equal(tracker.allowsPreset('standard'), true)
})

test('a named preset only allows matching agents and can be updated live', () => {
  const tracker = createPresetTracker(' memory-keeper ')
  assert.equal(tracker.active, true)
  tracker.set('a', 'standard')
  tracker.set('b', 'memory-keeper')
  assert.equal(tracker.allowsAgent('a'), false)
  assert.equal(tracker.allowsPreset('memory-keeper'), true)
  assert.equal(tracker.allowsAgent('b'), true)
  assert.equal(tracker.allowsAgent('unknown'), false)
  tracker.set('a', 'memory-keeper')
  assert.equal(tracker.allowsAgent('a'), true)
  tracker.remove('b')
  assert.equal(tracker.allowsAgent('b'), false)
})

test('policy denies manager-only tools for other presets and lifts the deny when the preset changes', () => {
  const tracker = createPresetTracker('memory-keeper')
  const agents = new Map([['a', { id: 'a', session: { id: 'a' }, ctx: { tools: { restrict: () => spies.a = true } } }]])
  const spies = { a: false, offCalls: 0 }
  let restrictionDisposer = null
  agents.get('a').ctx.tools.restrict = (filter) => {
    assert.deepEqual(filter.deny, MANAGER_TOOLS)
    spies.a = true
    restrictionDisposer = () => { spies.a = false; spies.offCalls++ }
    return restrictionDisposer
  }
  const handlers = new Map()
  const policy = installManagerPresetPolicy({
    agents: { list: () => [...agents.values()], get: (id) => agents.get(id) },
    agentPresets: { presetForSession: () => 'standard', composedPreset: () => null },
    on: (event, handler) => { handlers.set(event, handler); return () => {} },
    tracker,
    logger: { warn() {} },
  })
  assert.equal(spies.a, true)
  assert.equal(tracker.allowsAgent('a'), false)
  handlers.get('agent-preset/selected')('a', 'memory-keeper')
  assert.equal(spies.a, false)
  assert.equal(spies.offCalls, 1)
  assert.equal(tracker.allowsAgent('a'), true)
  handlers.get('agent-preset/selected')('a', 'standard')
  assert.equal(spies.a, true)
  policy.dispose()
  assert.equal(spies.a, false)
})

test('a new agent is restricted according to its recorded or composed preset', () => {
  const tracker = createPresetTracker('memory-keeper')
  let denied = 0
  const handlers = new Map()
  const policy = installManagerPresetPolicy({
    agents: { list: () => [], get: () => undefined },
    agentPresets: {
      presetForSession: (session) => session.preset,
      composedPreset: () => null,
    },
    on: (event, handler) => { handlers.set(event, handler); return () => {} },
    tracker,
    logger: { warn() {} },
  })
  const agent = {
    id: 'new', session: { id: 'new', preset: 'standard' },
    ctx: { tools: { restrict: () => { denied += 1; return () => { denied -= 1 } } } },
  }
  handlers.get('agent/created')({ agent })
  assert.equal(denied, 1)
  assert.equal(tracker.allowsAgent('new'), false)
  handlers.get('agent/disposed')({ agent })
  assert.equal(denied, 0)
  policy.dispose()
})
