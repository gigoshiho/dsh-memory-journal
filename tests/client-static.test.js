import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const client = readFileSync(path.join(root, 'client.js'), 'utf8')
const manifest = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'))

function dictionaryKeys(block) {
  return [...block.matchAll(/^\s+(?:'([^']+)'|([A-Za-z][\w.]*))\s*:/gm)].map((match) => match[1] || match[2])
}

test('the client registers under the manifest package name and uses no Harness Client imports', () => {
  assert.match(client, new RegExp(`id:\\s*'${manifest.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}'`))
  assert.equal(client.includes('@deepseek-ai/dsh-client'), false)
  assert.equal(client.includes('dangerouslySetInnerHTML'), false)
  assert.match(client, /name:\s*'sidebar\.panellist'/)
  assert.match(client, /name:\s*'main'/)
  assert.match(client, /conversation\.input\.left/)
  assert.match(client, /set-selection/)
  assert.match(client, /mj-memory-menu/)
  assert.match(client, /summarize-current/)
  assert.match(client, /picker\.summarize/)
  assert.match(client, /set-profile/)
  assert.match(client, /profile-draft/)
  assert.match(client, /profile\.defaultBadge/)
})

test('every visible translation call exists in both dictionaries, with no duplicate keys', () => {
  const zhBlock = client.slice(client.indexOf('const zh = {'), client.indexOf('const en = {'))
  const enBlock = client.slice(client.indexOf('const en = {'), client.indexOf('const CSS = ['))
  const zh = dictionaryKeys(zhBlock)
  const en = dictionaryKeys(enBlock)
  const calls = [...new Set([...client.matchAll(/\bt\('([^']+)'/g)].map((match) => match[1]))]
  assert.deepEqual([...zh].sort(), [...en].sort())
  assert.equal(new Set(zh).size, zh.length)
  assert.equal(new Set(en).size, en.length)
  for (const key of calls) {
    assert.ok(zh.includes(key), `zh missing ${key}`)
    assert.ok(en.includes(key), `en missing ${key}`)
  }
})

test('interface styles contain no hardcoded colours or raw HTML rendering', () => {
  const css = client.slice(client.indexOf('const CSS = ['), client.indexOf('].join(\'\')'))
  assert.equal(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/.test(css), false)
  assert.match(css, /--dsw-alias-bg-base/)
  assert.match(css, /--dsw-alias-label-primary/)
  assert.equal(client.includes('innerHTML'), false)
})
