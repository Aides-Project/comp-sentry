import assert from 'node:assert/strict'
import { test } from 'node:test'
import card from '../component/widgets/sentry.json' with { type: 'json' }
import connector from '../component/connectors/sentry.json' with { type: 'json' }
import english from '../component/locales/en.json' with { type: 'json' }
import chinese from '../component/locales/zh-Hans.json' with { type: 'json' }
import cases from './fixtures/contracts.json' with { type: 'json' }

const [summary] = connector.operations.filter(op => op.id === 'trend')
const responses = cases.filter(row =>
  row.operation === 'trend' && row.caller === 'widget' && row.output && row.expect === 'accept')

test('The Sentry widget reads a single weekly comparison from the selected project', () => {
  assert.equal(card.presentationVersion, 4)
  assert.equal(card.target, 'sentry')
  assert.deepEqual(card.configuration, {
    type: 'object', additionalProperties: false, required: ['resource'],
    properties: { resource: {
      ...summary.input.properties.resource, title: '@l10n:tile.resource', description: '@l10n:tile.hint'
    } }
  })
  assert.equal(card.configuration.properties.resource.format, 'resource')
  assert.ok(!Object.hasOwn(card.configuration.properties.resource, 'default'))
  assert.deepEqual(card.dataSources, [{
    id: 'trend', operation: 'trend', name: '@l10n:tile.check',
    input: { resource: '$state.resource', days: '7' }
  }])
  assert.ok(summary.input.properties.days.enum.includes(card.dataSources[0].input.days))
  assert.deepEqual(connector.operations.filter(op => op.availability.includes('widget')), [summary])
  assert.equal(summary.connection, 'sentry')
  assert.deepEqual(summary.resources, ['project'])
  assert.deepEqual(summary.effects, ['read', 'outbound'])
  assert.deepEqual(summary.execution, {
    adapter: 'host', version: 1, capability: 'service', action: 'read', profile: { id: 'sentry' }
  })
})

test('Only the native foreground card renders results, with no chat, actions or timer', () => {
  assert.deepEqual(Object.keys(card).sort(), [
    'accessibility', 'configuration', 'dataSources', 'emptyState', 'errorState',
    'layout', 'presentationVersion', 'size', 'target', 'title', 'widgetPresentation'
  ])
  assert.equal(card.title, '@l10n:widget.sentry.name')
  assert.equal(card.accessibility, '@l10n:tile.access')
  assert.equal(card.emptyState, '@l10n:tile.empty')
  assert.equal(card.errorState, '@l10n:tile.error')
  assert.deepEqual(card.layout, [
    { type: 'text', text: '@l10n:tile.coverage' },
    { type: 'text', text: '@l10n:tile.upgrade' }
  ])
  for (const op of ['issues', 'detail']) {
    assert.ok(cases.some(row => row.operation === op && row.caller === 'widget' && row.expect === 'deny'))
  }
})

test('All three widget sizes preview a localized weekly comparison without a project', () => {
  assert.equal(card.size, 'medium')
  const { version, variants, sample } = card.widgetPresentation
  assert.equal(version, 1)
  assert.deepEqual(variants, { small: { maxRows: 1 }, medium: { maxRows: 3 }, large: { maxRows: 6 } })
  assert.equal(sample.rows.length, 3)
  for (const [copy, unit] of [[english, 'issues'], [chinese, '个问题']]) {
    const counts = sample.rows.map(row => {
      assert.deepEqual(Object.keys(row).sort(), ['title', 'value'])
      const label = ref => copy[ref.replace(/^@l10n:/, '')]
      assert.ok(label(row.title)?.trim())
      const [count, suffix] = label(row.value).split(' ')
      assert.equal(suffix, unit)
      return count
    })
    assert.deepEqual(counts, ['12', '9', '+3'])
    assert.equal(Number(counts[0]) - Number(counts[1]), Number(counts[2]))
  }
})

test('Comparison rows contain only complete counts and a signed change', () => {
  const { items } = summary.output.properties
  assert.equal(items.maxItems, 1)
  assert.equal(items.items.additionalProperties, false)
  assert.deepEqual(Object.keys(items.items.properties).sort(), ['current', 'delta', 'previous'])
  assert.deepEqual([...items.items.required].sort(), ['current', 'delta', 'previous'])
  for (const { input, output } of responses) {
    assert.equal(output.source, 'sentry')
    assert.equal(output.resource, input.resource)
    assert.deepEqual(output.resource.split('/').slice(0,3), [output.organization, output.project, output.environment])
    assert.equal(output.days, 7)
    assert.equal(Date.parse(output.end) - Date.parse(output.start), 7 * 86400000)
    assert.ok(Date.parse(output.fetched) >= Date.parse(output.end))
    if (output.status === 'ok') {
      assert.equal(output.items.length, 1)
      const [{ current, previous, delta }] = output.items
      assert.equal(current - previous, delta)
    } else {
      assert.deepEqual(output.items, [])
    }
  }
})

test('A forbidden response carries no counts, detail or fallback operation', () => {
  const failure = responses.find(row => row.output.status === 'forbidden')
  assert.ok(failure)
  assert.deepEqual(failure.output.items, [])
  const envelope = [
    'days', 'end', 'environment', 'fetched', 'items', 'organization', 'project',
    'resource', 'source', 'start', 'status'
  ]
  assert.deepEqual(Object.keys(failure.output).sort(), envelope)
  assert.deepEqual([...summary.output.required].sort(), envelope)
  assert.deepEqual(Object.keys(summary.output.properties).sort(), [...envelope, 'retryAfter'].sort())
  assert.equal(summary.output.additionalProperties, false)
  assert.equal(card.dataSources.length, 1)
  assert.ok(!Object.hasOwn(card, 'refresh'))
  assert.ok(!Object.hasOwn(card, 'actions'))
  const retry = responses.find(row => row.output.status === 'rateLimited')
  assert.ok(retry.output.retryAfter > 0)
  assert.deepEqual(retry.output.items, [])
  const success = responses.find(row => row.output.status === 'ok' && row.output.items[0]?.current === 0)
  assert.ok(success)
  assert.equal(success.output.resource, failure.output.resource)
  assert.notDeepEqual(success.output.items, failure.output.items)
})
