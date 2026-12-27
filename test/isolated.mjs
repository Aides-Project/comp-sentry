// Explicit integration test for an unsigned local ZIP and a disposable debug workspace.
// No live connection credentials, browser flow, models, platform requests or existing user profile.
import assert from 'node:assert/strict'
import { spawn, execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { isAbsolute, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'

const { AIDES_COMPONENT_CLI: cli, AIDES_DEBUG_SERVER: server } = process.env
const zip = process.argv[2]
assert(zip && isAbsolute(cli) && isAbsolute(server))
const { manageRequest, checkInstallation, planWidgetPlacement, checkWidgetPlacement } =
  await import(new URL('./lib/isolated.mts', pathToFileURL(cli)))
const run = (...args) => JSON.parse(execFileSync(process.execPath, [cli, ...args]))
assert.equal(run('verify', zip, zip + '.sha256').ok, true)
const { manifest, hostRequirements } = run('inspect', zip)
assert.equal(manifest.id, 'sentry')
assert.deepEqual(hostRequirements, { service: 1, ecosystemServices: 2, serviceGroups: 1, widgetPresentation: 1 })

const listener = createServer().listen(0, '127.0.0.1')
await once(listener, 'listening')
const port = listener.address().port
listener.close()
await once(listener, 'close')
const home = realpathSync(mkdtempSync(join(tmpdir(), 'sentry-check-')))
const data = join(home, 'workspace')
const env = {
  PATH: '/usr/bin:/bin:/usr/sbin:/sbin', HOME: home, TMPDIR: home,
  AIDES_DATA_DIR: data, AIDES_TEST_COMPONENT_ROOT: data, AIDES_MODEL_CACHE_DIR: join(home, 'models'),
  AIDES_HOST: '127.0.0.1', AIDES_PORT: String(port)
}
const child = spawn(server, ['serve'], { cwd: home, env, stdio: 'ignore' })
const stopped = once(child, 'exit').catch(() => {})
const interrupt = () => child.kill('SIGTERM')
process.once('SIGINT', interrupt)
process.once('SIGTERM', interrupt)
let token
async function call(route, body, denied = false) {
  const reply = await fetch('http://127.0.0.1:' + port + '/api/v1/' + route, {
    method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined
  })
  const context = [route, body?.action, reply.status].join(' ')
  if (denied) {
    assert.ok([400, 403, 409, 422].includes(reply.status), context)
    return reply.status
  }
  assert.ok(reply.ok, context)
  return reply.json()
}

try {
  for (let i = 0; ; i++) {
    assert(i < 100 && child.pid && child.exitCode === null && child.signalCode === null)
    if (await call('health').then(v => v.status === 'ok', () => false)) break
    await delay(100)
  }
  const helper = (...args) => execFileSync(server, args, { env, cwd:home, encoding:'utf8' }).trim()
  const host = await call('pair', { name:'Local test', code:helper('invite') })
  const peer = await call('pair', { name:'Paired test', code:helper('invite') })
  assert(host.token && peer.token && host.deviceID !== peer.deviceID)
  token = host.token
  const area = randomUUID().toUpperCase()
  await call('areas', { name: 'Synthetic issue review', icon: 'book', id: area })
  const api = (action, fields, denied) =>
    call('components/manage', manageRequest(action, fields, hostRequirements), denied)
  const catalog = () => api('catalog', { area, localeCapability: 3 })
  const change = async (action, fields, denied) => api(action, { revision: (await catalog()).revision, ...fields }, denied)
  const { workspaceID } = await catalog()
  const registration = await call('device-files', { action:'register', workspace:workspaceID,
    localProof: helper('desktop-proof', workspaceID, host.deviceID),
    profile: { id:host.deviceID, alias:'Local test', enabled:true, version:1, lastSeen:new Date().toISOString() } })
  assert.equal(registration.board.host, host.deviceID)
  const initial = await catalog()
  assert.equal(initial.installations.length, 0)
  const install = manageRequest('install', { revision: initial.revision, zip: readFileSync(zip).toString('base64') }, hostRequirements)
  const legacy = structuredClone(install)
  delete legacy.hostCapabilities.serviceGroups
  const incompatible = await call('components/manage', legacy, true)
  assert.equal((await catalog()).installations.length, 0)
  const { installation, generation } = await call('components/manage', install)
  checkInstallation(await catalog(), hostRequirements, installation, generation)
  const membership = { area, installation, generation, workspaceID }
  await change('join', membership)
  const [installed] = (await catalog()).installations
  const entry = manifest.id
  const read = path => JSON.parse(readFileSync(new URL('../component/' + path, import.meta.url)))
  // Preview needs neither a connection nor a project. Only negotiated clients see it.
  const [widget] = manifest.widgets
  const { size, widgetPresentation } = read(widget.entry)
  assert.deepEqual(installed.widgetTemplates, { [widget.id]: { size, widgetPresentation } })
  for (const lang of ['en', 'zh-Hans']) {
    const copy = read('locales/' + lang + '.json')
    for (const row of widgetPresentation.sample.rows) for (const ref of Object.values(row)) {
      const key = ref.slice('@l10n:'.length)
      assert.ok(copy[key])
      assert.equal(installed.locales[lang][key], copy[key])
    }
  }
  const older = structuredClone(manageRequest('catalog', { area, localeCapability: 3 }, hostRequirements))
  delete older.hostCapabilities.widgetPresentation
  const [fallback] = (await call('components/manage', older)).installations
  assert.equal(fallback.widgetTemplates, undefined)
  assert.equal(fallback.hostRequirements.widgetPresentation, undefined)
  const source = read(manifest.connectors[0].entry)
  const ops = source.operations.map(op => op.id).sort()
  const purposes = installed.connectors[entry].purposeUses
  assert.deepEqual(Object.keys(purposes).sort(), ops)
  for (const allowed of Object.values(purposes)) assert.deepEqual(allowed, ['display'])
  const scopes = ['event.read']
  for (const principal of [peer, host]) {
    token = principal.token
    const auth = await api('oauthProfiles', { workspaceID, installation, entry })
    assert.deepEqual(auth.manualScopes, scopes)
    assert.equal(auth.profiles.length, 0)
  }

  const resource = '12/34/production/team/web/space/my-app/dpl_test/' + 'a'.repeat(40)
  const account = { workspaceID, installation, entry, name: 'Synthetic project', declaration: entry,
    method: 'token', subject: '12', origin: source.connections[0].origin, scopes }
  const synth = () => 'synthetic-' + randomUUID()
  for (const invalid of [{ scopes:['event.write'] }, { scopes:['event.read','project.releases'] },
    { subject:'project' }, { subject:'0' }, { origin:'https://example.invalid' }]) {
    await change('connect', { ...account, secret:synth(), ...invalid }, true)
  }
  const { connection } = await change('connect', { ...account, secret:synth() })
  const other = await change('connect', { ...account, subject:'56', secret:synth() })
  assert(connection && other.connection && connection !== other.connection)
  const accounts = await catalog()
  for (const id of [connection,other.connection]) {
    const visible = accounts.connections.find(item => item.id === id)
    assert.equal(visible.name, account.name)
    assert.deepEqual(visible.serviceOperations, ops)
  }
  assert.ok(!JSON.stringify(accounts).includes('synthetic-'))
  const base = { area, installation, enabled:true }
  const access = { ...base, entry, kind:'connector', resources:[resource], connection,
    operations:ops, dataPurposes:['display'] }
  for (const bad of [{ operations:['resolve'] }, { resources:[] }, { connection:randomUUID().toUpperCase() }]) {
    await change('bind', { binding:{...access,...bad} }, true)
  }
  assert.equal((await catalog()).bindings.length, 0)
  // Only read the host's local catalog and pages while synthetic accounts are connected.
  await change('bind', { binding:access })
  const [connector] = (await catalog()).bindings
  assert.equal(connector.connection, connection)
  assert.deepEqual([...connector.operations].sort(), ops)
  assert.deepEqual(installed.languages, ['en', 'zh-Hans'])
  const locales = Object.fromEntries(installed.languages.map(lang => [lang, read('locales/' + lang + '.json')]))
  for (const [lang, copy] of Object.entries(locales)) {
    for (const kind of ['connector', 'view', 'skill', 'widget']) {
      const key = kind + '.' + manifest[kind + 's'][0].id + '.name'
      assert.equal(installed.locales[lang][key], copy[key])
    }
    assert.equal(installed.locales[lang]['connector.sentry.resourceHint'], copy['connector.sentry.resourceHint'])
  }
  const pages = []
  for (const kind of ['view', 'widget']) {
    const surface = manifest[kind + 's'][0]
    const grant = { ...base, kind, entry: surface.id, connector: connector.id }
    await change('bind', { binding: grant }, true)
    await change('bind', { binding: { ...grant, configuration: { resource } } })
    const snapshot = await catalog()
    const row = snapshot.bindings.find(b => b.kind === kind)
    assert.equal(row.connector, connector.id)
    assert.equal(row.configuration.resource, resource)
    const scope = { area, binding: row.id, version: row.version, presentationVersion: 4 }
    if (kind === 'widget') {
      const placement = planWidgetPlacement(snapshot, row, randomUUID().toUpperCase())
      if (placement) {
        assert.equal(await api('page', scope, true), 403)
        const receipt = await api('widgetLayout', placement)
        checkWidgetPlacement(await catalog(), placement, receipt)
        console.log('Hidden widget access denied before verified dashboard placement.')
      }
    }
    for (const principal of [peer, host]) {
      token = principal.token
      const { page } = await api('page', scope)
      const expected = read(surface.entry)
      if (kind === 'widget') delete expected.widgetPresentation
      assert.deepEqual(page, expected)
      const live = await catalog()
      const [active] = live.installations
      const linked = live.connections.find(c => c.id === connection)
      assert(live.accountAccess[linked.id])
      assert.deepEqual(linked.serviceOperations, ops)
      assert.equal(linked.method, 'token')
      assert.equal(linked.origin, source.connections[0].origin)
      assert.equal(linked.installation, installation)
      assert.equal(linked.declaration, entry)
      assert.equal(row.connectorVersion, connector.version)
      assert.deepEqual(connector.resources, [resource])
      const refs = [...JSON.stringify(page).matchAll(/@l10n:([a-zA-Z0-9_.-]+)/g)]
      for (const [lang, copy] of Object.entries(locales)) {
        for (const [,key] of refs) assert.equal(active.locales[lang][key], copy[key], lang + ' ' + key)
      }
    }
    const requests = (kind === 'widget' ? ['trend'] : ops).map(operation => {
      const input = { resource, days:'7' }
      if (operation === 'issues') Object.assign(input, { version:'', page:'1' })
      if (operation === 'detail') Object.assign(input, { version:'', id:'77' })
      return { ...scope, operation, input, source:operation,
        readOnly:kind === 'widget', timeZone:'UTC', locale:'zh-Hans' }
    })
    pages.push({ ...scope, requests })
  }
  console.log('Both clients loaded the verified View, Widget and localized labels. Missing resources refused.')
  console.log('Both paired clients saw only event.read. Five invalid registrations and three invalid bindings denied.')
  await change('disconnect', { workspaceID, connection })
  const remaining = (await catalog()).connections
  assert.ok(!remaining.some(item => item.id === connection))
  assert.deepEqual(remaining.find(item => item.id === other.connection).serviceOperations, ops)
  await change('disconnect', { workspaceID, connection:other.connection })
  console.log('Revocation kept a separate, same-name organization intact.')
  for (const principal of [peer, host]) {
    token = principal.token
    for (const request of pages.flatMap(page => page.requests)) {
      await api('invoke', { ...request, requestID: randomUUID().toUpperCase() }, true)
    }
  }
  for (const page of pages) {
    await change('remove', { binding: page.binding })
    assert.equal(await api('page', { area, binding: page.binding, version: page.version, presentationVersion: 4 }, true), 403)
  }
  await change('remove', { binding: connector.id })
  await change('bind', { binding: { ...base, kind: 'skill', entry } })
  assert.deepEqual((await catalog()).bindings.map(row => row.kind), ['skill'])
  console.log('All four revoked reads denied on both clients, removed pages inaccessible, Skill independent of Sentry access.')
  await change('leave', membership)
  await change('uninstall', { installation })
  const final = await catalog()
  assert.equal(final.installations.length, 0)
  assert.equal(final.bindings.length, 0)
  console.log({ id: manifest.id, incompatible, uninstalled: true })
} finally {
  if (child.exitCode === null && child.signalCode === null && child.pid) {
    child.kill('SIGTERM')
    const timer = setTimeout(() => child.kill('SIGKILL'), 5000)
    await stopped
    clearTimeout(timer)
  }
  rmSync(home, { recursive: true, force: true })
}
