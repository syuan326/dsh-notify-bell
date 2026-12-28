import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'

const source = readFileSync(new URL('./client.js', import.meta.url), 'utf8')
const interval = 5000

function setup(hidden = false) {
  const window = new EventTarget()
  const document = Object.assign(new EventTarget(), { hidden })
  const navigator = { onLine: true }
  const requests = []
  const timers = new Set()
  const slots = new Map()
  const cleanups = []
  const snapshots = new Map()
  const updates = []
  const react = {
    createElement: (type, props, ...children) => ({ type, props, children }),
    useState: initial => [initial, () => {}],
    useMemo: fn => fn(),
    useCallback: fn => fn,
    useEffect() {},
    useSyncExternalStore(subscribe, get) {
      if (!snapshots.has(get)) {
        snapshots.set(get, get())
        cleanups.push(subscribe(() => {
          const next = get()
          if (!Object.is(next, snapshots.get(get))) updates.push(next)
          snapshots.set(get, next)
        }))
      }
      return get()
    },
  }
  let plugin
  window.__ModuleLoader__ = { load({ factory }) { plugin = factory(() => react) } }
  document.getElementById = () => null
  document.createElement = () => ({})
  document.head = { appendChild() {} }
  runInNewContext(source, {
    window, document, navigator, AbortController,
    Date: class extends Date { static now() { return 1000 } }, performance: { now: () => 0 },
    setTimeout(fn, ms) { const id = { fn, ms }; timers.add(id); return id },
    clearTimeout(id) { timers.delete(id) },
    fetch: (_, { signal }) => new Promise((resolve, reject) => {
      requests.push({ signal, resolve, reject })
      signal.addEventListener('abort', () => reject(signal.reason))
    }),
  })
  plugin.apply({
    effect(fn) { cleanups.push(fn()) },
    slots: {
      inject(name, fn) { fn() },
      register({ name }, component) { slots.set(name, component) },
    },
  })
  const dispose = () => cleanups.reverse().forEach(fn => fn())
  return {
    requests, timers, dispose, slots, updates,
    visible(value) { document.hidden = !value; document.dispatchEvent(new Event('visibilitychange')) },
    online(value) { navigator.onLine = value; window.dispatchEvent(new Event(value ? 'online' : 'offline')) },
    focus() { window.dispatchEvent(new Event('focus')) },
    async reply(data = {}) {
      requests.at(-1).resolve({ ok: true, json: async () => ({ ok: true, data }) })
      await new Promise(setImmediate)
    },
    tick(ms) {
      assert.equal(timers.size, 1)
      const [timer] = timers
      assert.equal(timer.ms, ms)
      timers.delete(timer)
      timer.fn()
    },
  }
}

test('visibility, focus, reconnect, single flight and disposal', async () => {
  assert.match(source, /ctx.effect\(startPolling\)/)
  assert.doesNotMatch(source, /setInterval\(/)
  const app = setup(true)
  app.focus(); app.online(false); app.online(true)
  assert.equal(app.requests.length, 0)
  assert.equal(app.timers.size, 0)
  app.visible(true)
  const count = app.requests.length
  assert.equal(count, 1)
  app.focus()
  assert.equal(app.requests.length, count)
  await app.reply({ nextWakeAt: 3000 })
  app.focus()
  assert.equal(app.requests.length, count)
  app.tick(2400)
  app.online(false)
  assert.equal(app.requests.at(-1).signal.aborted, true)
  assert.equal(app.timers.size, 0)
  app.online(true)
  assert.equal(app.requests.length, count + 2)
  app.dispose()
  assert.equal(app.requests.at(-1).signal.aborted, true)
  app.visible(false); app.visible(true); app.focus()
  await new Promise(setImmediate)
  assert.equal(app.timers.size, 0)
  assert.equal(app.requests.length, count + 2)
})

test('timeout and failures back off, success restores cadence', async () => {
  const app = setup()
  app.tick(15000)
  await new Promise(setImmediate)
  app.tick(interval * 2)
  app.requests.at(-1).reject(new Error('network'))
  await new Promise(setImmediate)
  app.tick(interval * 4)
  await app.reply()
  app.tick(interval)
  await app.reply()
  app.visible(false)
  assert.equal(app.timers.size, 0)
  app.visible(true)
  assert.equal(app.requests.length, 5)
  app.visible(false)
  assert.equal(app.requests.at(-1).signal.aborted, true)
  await new Promise(setImmediate)
  assert.equal(app.timers.size, 0)
  app.dispose()
  assert.equal(app.timers.size, 0)
})

test('native bell and overlay share one poll, publish only visible changes and keep latest items', async () => {
  assert.doesNotMatch(source, /MutationObserver|querySelectorAll|getBoundingClientRect|requestAnimationFrame/)
  const app = setup()
  const bell = app.slots.get('conversation.session.header.utilities')
  const panel = app.slots.get('shell.overlay')
  const click = () => bell().props.onClick({ preventDefault() {}, stopPropagation() {} })
  assert.equal(panel(), null)
  assert.equal(bell().props['aria-expanded'], false)
  const snap = { now: 1000, unreadCount: 101, snoozedCount: 0, readCount: 0, items: [] }
  await app.reply(snap)
  assert.match(bell().props.className, /ringing/)
  assert.equal(bell().children[1].children[0], '99+')
  assert.deepEqual(app.updates, [101])
  app.tick(interval)
  const updated = { ...snap, items: [{ id: 'msg', status: 'unread', title: '最新内容', createdAt: 1000 }] }
  await app.reply(updated)
  assert.deepEqual(app.updates, [101])
  app.tick(interval)
  click()
  assert.equal(app.requests.length, 3)
  assert.equal(bell().props['aria-expanded'], true)
  assert.match(JSON.stringify(panel()), /最新内容/)
  app.updates.length = 0
  await app.reply({ ...structuredClone(updated), now: 8000 })
  assert.deepEqual(app.updates, [])
  app.tick(interval)
  const changed = structuredClone(updated)
  changed.items[0].title = '已修改'
  await app.reply(changed)
  assert.deepEqual(app.updates, [changed])
  const backdrop = panel()
  backdrop.props.onMouseDown({ target: backdrop, currentTarget: backdrop })
  assert.equal(panel(), null)
  app.tick(interval)
  await app.reply({ ...snap, unreadCount: 0 })
  assert.doesNotMatch(bell().props.className, /ringing/)
  assert.equal(bell().children[1], null)
  app.dispose()
})
