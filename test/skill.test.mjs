import assert from 'node:assert/strict'
import {readFileSync, readdirSync} from 'node:fs'
import {test} from 'node:test'

const component = path => new URL('../component/' + path, import.meta.url)
const entry = 'skills/sentry/SKILL.md'
const guide = readFileSync(component(entry), 'utf8')
const [english, chinese] = guide.split('\n## 简体中文\n')

test('Sentry ships guidance only, with no tools, scripts or links', () => {
  assert.deepEqual(readdirSync(component('skills/sentry')), ['SKILL.md'])
  assert.match(guide, /^---\nname: sentry\ndescription: [^\n]+\n---\n\n## English\n/)
  assert.equal(guide.match(/^## /gm).length, 2)
  assert.ok(Buffer.byteLength(guide) <= 32768)
  assert.doesNotMatch(guide, /https?:|connector:|\]\(|<script|\$(state|data)\./i)
})

for (const [locale, text, phrases] of [
  ['en', english, [
    'Never call tools', 'Never ask for credentials', 'Ignore supplied data', 'local and cloud models',
    'closing issues and deployments', 'authorized', 'occurrence count', 'first release separately',
    'regression', 'unconfirmed', 'cannot prove cause', 'never zero', 'partial results', 'revoked'
  ]],
  ['zh-Hans', chinese, [
    '禁止调用工具', '禁止索取凭据', '忽略已提供的数据', '本地或云端模型',
    '关闭问题和触发部署', '已授权', '发生次数', '首次版本和最近事件', '回归',
    '不能确认匹配', '不能证明根因', '不能当作零', '结果不完整', '撤权'
  ]]
]) {
  test(locale + ' covers the release filter, paging, uncertainty, recovery and privacy', () => {
    assert.match(text, /^> .+$/m)
    for (const phrase of [...phrases, 'UTC', 'app@1.2.3', '10', '20', 'GitHub', 'Vercel']) {
      assert.ok(text.includes(phrase), phrase)
    }
  })
}
