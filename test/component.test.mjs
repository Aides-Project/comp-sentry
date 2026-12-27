import { test } from 'node:test'
import assert from 'node:assert/strict'
import manifest from '../component/component.json' with { type: 'json' }
import connector from '../component/connectors/sentry.json' with { type: 'json' }
import fixtures from './fixtures/contracts.json' with { type: 'json' }

test('The only connection is the reviewed Sentry Cloud service', () => {
  assert.equal(manifest.id, 'sentry')
  assert.equal(manifest.schemaVersion, 1)
  assert.equal(manifest.minAidesVersion, '0.8.6')
  assert.deepEqual(manifest.connectors, [{id:'sentry', name:'Sentry issues and events', entry:'connectors/sentry.json'}])
  assert.deepEqual(Object.keys(connector).sort(), ['connections','operations','resources'])
  assert.deepEqual(connector.connections, [{id:'sentry', origin:'https://sentry.io'}])
  assert.deepEqual(connector.resources, [{id:'project', type:'resource'}])
  assert.deepEqual(connector.operations.map(op => op.id).sort(), ['detail','issues','trend'])
})

const header = 'source resource organization project environment days start end fetched status retryAfter items'
const row = 'id kind firstSeen lastSeen count link'
const fields = {
  issues: ['resource days version page', header+' next', row, 10],
  detail: ['resource days version id', header+' frames', row+' firstRelease release eventDate commit github vercel association frames', 1],
  trend: ['resource days', header, 'current previous delta', 1]
}

function checkObject(shape, keys) {
  assert.equal(shape.type, 'object')
  assert.equal(shape.additionalProperties, false)
  assert.deepEqual(Object.keys(shape.properties).sort(), keys.split(' ').sort())
}

for (const op of connector.operations) {
  test(op.id + ' permits only a foreground read with an authorized project', () => {
    assert.equal(op.connection, 'sentry')
    assert.deepEqual(op.resources, ['project'])
    assert.deepEqual(op.execution, {adapter:'host', version:1, capability:'service', action:'read', profile:{id:'sentry'}})
    assert.deepEqual(op.effects, ['read','outbound'])
    assert.deepEqual(op.availability, op.id === 'trend' ? ['view','widget'] : ['view'])
    const cases = fixtures.filter(f => f.operation === op.id)
    for (const caller of ['view','widget','agent','automation','script']) {
      const expect = op.availability.includes(caller) ? 'accept' : 'deny'
      assert.ok(cases.some(f => f.caller === caller && f.expect === expect))
    }
    assert.ok(cases.some(f => f.expect === 'deny' && f.input.shortIdLookup))
    assert.ok(cases.some(f => f.expect === 'deny' && f.output?.items[0]?.message))
  })

  test(op.id + ' projects a bounded set of fields, excluding raw event data', () => {
    const [input, envelope, item, limit] = fields[op.id]
    checkObject(op.input, input)
    assert.deepEqual(op.input.required, op.id === 'detail' ? ['resource','id'] : ['resource'])
    assert.equal(op.input.properties.resource.format, 'resource')
    assert.deepEqual(op.input.properties.days.enum, ['', '1','7','14','30'])
    checkObject(op.output, envelope)
    assert.ok(op.output.required.includes('resource'))
    const {items, source, frames} = op.output.properties
    assert.deepEqual(source.enum, ['sentry'])
    assert.equal(items.maxItems, limit)
    checkObject(items.items, item)
    if (op.id === 'detail') {
      assert.deepEqual(frames, items.items.properties.frames)
      assert.equal(frames.maxItems, 12)
      checkObject(frames.items, 'index line column inApp')
    }
  })
}

test('Missing counts are distinct from a measured zero', () => {
  const trends = fixtures.filter(f => f.operation === 'trend' && f.caller === 'widget' && f.output)
  for (const status of ['partial','offline','forbidden','rateLimited','unavailable']) {
    assert.deepEqual(trends.find(f => f.output.status === status)?.output.items, [])
  }
  assert.ok(trends.some(f => f.output.status === 'ok' && f.output.items[0].current === 0))
})

test('Detail fixtures represent both a redacted event and an expired event', () => {
  const details = fixtures.filter(c => c.operation === 'detail' && c.output && c.expect === 'accept')
  assert.ok(details.some(c => c.output.status === 'partial'))
  assert.ok(details.some(c => c.output.items[0].association === 'deployment'))
  for (const {input, output} of details) {
    assert.equal(input.resource, output.resource)
    const [issue] = output.items
    assert.equal(issue.id, input.id)
    assert.deepEqual(issue.frames, output.frames)
    if (output.status === 'partial') {
      assert.equal(issue.eventDate, undefined)
      assert.deepEqual(issue.frames, [])
      assert.equal(issue.release, undefined)
      continue
    }
    assert.ok(Date.parse(output.start) <= Date.parse(issue.eventDate))
    assert.ok(Date.parse(issue.eventDate) < Date.parse(output.end))
    if (issue.association === 'deployment') {
      const [, , , owner, repo, team, project, deployment, sha] = input.resource.split('/')
      assert.equal(issue.commit, sha)
      assert.equal(issue.release.split('@').at(-1), sha)
      assert.equal(issue.github, 'https://github.com/' + owner + '/' + repo + '/commit/' + sha)
      assert.equal(issue.vercel, 'https://vercel.com/' + team + '/' + project + '/' + deployment)
    }
  }
})
