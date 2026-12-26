import { test } from 'node:test'
import assert from 'node:assert/strict'
import page from '../component/views/sentry.json' with { type: 'json' }
import connector from '../component/connector/sentry.json' with { type: 'json' }
import fixtures from './fixtures/contracts.json' with { type: 'json' }

const walk = nodes => nodes.flatMap(node => [node, ...walk(node.children ?? [])])
const controls = walk(page.layout)
const control = id => controls.find(node => node.id === id)
const action = id => page.actions.find(a => a.id === id)
const operation = id => connector.operations.find(op => op.id === id)
const block = (id, key = 'items') => page.layout.find(node =>
  node.type === 'result' && node.action === id && node.itemsKey === key)
const fixture = id => fixtures.find(f =>
  f.operation === id && f.expect === 'accept' && f.caller === 'view' && f.output).output
const keys = obj => Object.keys(obj).sort()

function parameters(id, draft) {
  const state = {...page.state, ...draft}
  return Object.fromEntries(Object.entries(action(id).input).map(([key, path]) => {
    assert.equal(path, '$state.' + key)
    assert.ok(Object.hasOwn(state, key))
    return [key, state[key]]
  }))
}

function project(node, output) {
  return (output[node.itemsKey] ?? []).map(row => Object.fromEntries(
    node.fields.filter(key => Object.hasOwn(row, key)).map(key => [key, row[key]])))
}

test('the host binds one resource and every request needs a manual action', () => {
  assert.equal(page.presentationVersion, 4)
  assert.deepEqual(keys(page.configuration.properties), ['resource'])
  assert.deepEqual(page.configuration.required, ['resource'])
  assert.equal(page.configuration.additionalProperties, false)
  const {title, description, ...shape} = page.configuration.properties.resource
  assert.deepEqual(shape, operation('issues').input.properties.resource)
  assert.equal(page.state.resource, '')
  assert.equal(control('resource').type, 'binding')
  assert.equal(controls.filter(node => node.id === 'resource').length, 1)
  for (const key of ['chat','refresh','dataSources','navigation','target']) assert.ok(!(key in page))
  assert.doesNotMatch(JSON.stringify(page), /https?:|\$(data|row|result)\./)
  assert.ok(!controls.some(node => node.reference || node.documents || node.target || node.source))
  assert.deepEqual(page.actions.map(a => a.id).sort(), connector.operations.map(op => op.id)
    .filter(id => block(id)).sort())
  for (const a of page.actions) {
    const op = operation(a.id)
    assert.equal(a.operation, a.id)
    assert.equal(op.execution.action, 'read')
    assert.ok(op.availability.includes('view'))
    assert.deepEqual(keys(a.input), keys(op.input.properties))
    assert.equal(controls.filter(n => n.type === 'button' && n.action === a.id).length, 1)
    for (const resource of ['12/34/production','12/35/qa']) assert.equal(parameters(a.id, {resource}).resource, resource)
  }
  for (const node of controls.filter(n => n.type === 'result')) {
    const rows = operation(node.action).output.properties[node.itemsKey]
    assert.equal(rows.type, 'array')
    assert.deepEqual(keys(node.columns), [...node.fields].sort())
    for (const key of node.fields) assert.ok(['integer','boolean','string'].includes(rows.items.properties[key].type))
  }
})

test('release search follows the connector day and page limits and keeps identifiers as strings', () => {
  const resource = '12/34/production'
  assert.deepEqual(parameters('issues', {resource}), {resource, days:'7', version:'', page:'1'})
  for (const key of ['days','page']) {
    assert.equal(control(key).type, 'picker')
    assert.deepEqual(control(key).options, operation('issues').input.properties[key].enum.filter(Boolean))
  }
  for (const days of control('days').options) for (const page of control('page').options) {
    const draft = {resource, days, version:'app@1.2.3', page}
    assert.deepEqual(parameters('issues', {...draft, id:'77'}), draft)
    assert.deepEqual(parameters('trend', draft), {resource, days})
  }
  const list = block('issues')
  assert.deepEqual(list.fields, ['id','kind','count','firstSeen','lastSeen','link'])
  assert.deepEqual(project(list, fixture('issues')), fixture('issues').items)
  assert.equal(list.columns.count.scale, 0)
  for (const key of ['firstSeen','lastSeen']) {
    assert.equal(list.columns[key].format, 'dateTime')
    assert.equal(list.columns[key].timeZone, 'UTC')
  }
})

test('trend keeps a measured zero separate from missing or revoked data', () => {
  const totals = block('trend')
  assert.deepEqual(totals.fields, ['current','previous','delta'])
  assert.equal(totals.columns.delta.signed, true)
  for (const key of totals.fields) assert.equal(totals.columns[key].scale, 0)
  assert.deepEqual(project(totals, fixture('trend')), [{current:3, previous:2, delta:1}])
  const trends = fixtures.filter(f => f.operation === 'trend' && f.expect === 'accept' && f.output)
  for (const status of ['partial','offline','rateLimited','forbidden','unavailable']) {
    assert.deepEqual(project(totals, trends.find(f => f.output.status === status).output), [])
  }
  assert.deepEqual(project(totals, trends.find(f => f.output.items[0]?.current === 0).output),
    [{current:0, previous:0, delta:0}])
})
