import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const DAY_MS = 86_400_000
const VALID_LEVELS = new Set(['info', 'success', 'warn', 'error'])
const MAX_KEY_LENGTH = 160

function normalizeKey(value) {
  if (value === undefined || value === null) return ''
  const key = String(value).trim()
  if (!key) return ''
  if (key.length > MAX_KEY_LENGTH) throw new Error(`通知去重 key 不能超过 ${MAX_KEY_LENGTH} 个字符`)
  return key
}

function resolveLevel(value, fallback = 'info') {
  if (value === undefined || value === null || value === '') return fallback
  const level = String(value).trim().toLowerCase()
  return VALID_LEVELS.has(level) ? level : 'info'
}

function resolveDeliverAt(input, now, fallback) {
  const fallbackAt = Number.isFinite(Number(fallback)) ? Number(fallback) : now
  if (input.deliverAt !== undefined && input.deliverAt !== null && input.deliverAt !== '') {
    const parsed = typeof input.deliverAt === 'number' ? input.deliverAt : Date.parse(String(input.deliverAt))
    if (Number.isFinite(parsed)) return parsed
  }
  if (input.delayMinutes !== undefined && input.delayMinutes !== null && input.delayMinutes !== '') {
    const minutes = Number(input.delayMinutes)
    if (Number.isFinite(minutes) && minutes > 0) return now + Math.round(minutes * 60_000)
  }
  return fallbackAt
}

export function resolveDshHome(config = {}) {
  return path.resolve(config?.dshHome || process.env.DSH_HOME || path.join(os.homedir(), '.dsh'))
}

export function buildNotifyConfig(raw = {}) {
  const dshHome = resolveDshHome(raw)
  return {
    dshHome,
    storePath: raw.storePath
      ? path.resolve(raw.storePath)
      : path.join(dshHome, 'storages', 'dsh-notify-bell.json'),
    maxItems: Math.max(20, Math.min(1000, Number(raw.maxItems) || 200)),
    retentionDays: Math.max(1, Math.min(365, Number(raw.retentionDays) || 30)),
    notifyOnJobSettled: raw.notifyOnJobSettled !== false,
    notifyOnlyJobFailure: Boolean(raw.notifyOnlyJobFailure),
  }
}

export function computeNotificationStatus(item, now = Date.now()) {
  if (item.readAt) return 'read'
  const wakeAt = Number(item.snoozedUntil || item.deliverAt || 0)
  if (wakeAt > now) return 'snoozed'
  return 'unread'
}

export class NotificationStore {
  constructor(config) {
    this.config = config
    this.items = []
    this.loaded = false
    this.writeQueue = Promise.resolve()
  }

  async ensureLoaded() {
    if (this.loaded) return
    try {
      const raw = await fs.readFile(this.config.storePath, 'utf8')
      const parsed = JSON.parse(raw)
      if (Array.isArray(parsed?.items)) {
        this.items = parsed.items.filter((x) => x && typeof x.id === 'string' && typeof x.title === 'string')
      }
    } catch {
      this.items = []
    }
    this.loaded = true
  }

  async persist(now = Date.now()) {
    const pruneBefore = now - this.config.retentionDays * DAY_MS
    this.items = this.items
      .filter((item) => {
        if (!item.readAt) return true
        return Number(item.readAt) >= pruneBefore
      })
      .slice(0, this.config.maxItems)

    const payload = JSON.stringify(
      {
        version: 1,
        updatedAt: Date.now(),
        items: this.items,
      },
      null,
      2,
    )

    const run = async () => {
      await fs.mkdir(path.dirname(this.config.storePath), { recursive: true })
      const tmp = `${this.config.storePath}.${process.pid}.tmp`
      await fs.writeFile(tmp, payload, 'utf8')
      await fs.rename(tmp, this.config.storePath)
    }

    this.writeQueue = this.writeQueue.then(run, run)
    await this.writeQueue
  }

  async push(input = {}, now = Date.now()) {
    await this.ensureLoaded()
    const title = String(input.title || '').trim()
    if (!title) throw new Error('通知标题 title 不能为空')

    const level = resolveLevel(input.level)
    const deliverAt = resolveDeliverAt(input, now, now)
    const key = normalizeKey(input.key)

    const item = {
      id: `ntf_${crypto.randomUUID().slice(0, 12)}`,
      title: title.slice(0, 160),
      body: String(input.body || '').trim().slice(0, 2000),
      level,
      source: String(input.source || 'agent').trim().slice(0, 64),
      sessionId: input.sessionId ? String(input.sessionId).trim().slice(0, 120) : '',
      ...(key ? { key } : {}),
      createdAt: now,
      deliverAt,
      snoozedUntil: deliverAt > now ? deliverAt : null,
      readAt: null,
    }

    this.items.unshift(item)
    await this.persist(now)
    return this.decorate(item, now)
  }

  /**
   * Insert or update by caller-provided `key`.
   * - Same deliverAt: preserve read/snooze state and the original notification id.
   * - Changed deliverAt: re-arm by clearing read/snooze state.
   * - No key: behaves like push().
   */
  async upsert(input = {}, now = Date.now()) {
    const key = normalizeKey(input.key)
    if (!key) return this.push(input, now)
    await this.ensureLoaded()
    const existing = this.items.find((x) => x.key === key)
    if (!existing) return this.push({ ...input, key }, now)

    const title = String(input.title ?? existing.title ?? '').trim()
    if (!title) throw new Error('通知标题 title 不能为空')

    const deliverAt = resolveDeliverAt(input, now, existing.deliverAt)
    const next = {
      title: title.slice(0, 160),
      body: input.body !== undefined ? String(input.body || '').trim().slice(0, 2000) : existing.body,
      level: resolveLevel(input.level, existing.level),
      source: input.source !== undefined ? String(input.source || 'agent').trim().slice(0, 64) : existing.source,
      sessionId: input.sessionId !== undefined ? String(input.sessionId || '').trim().slice(0, 120) : existing.sessionId,
      deliverAt,
    }

    const deliverChanged = next.deliverAt !== existing.deliverAt
    let changed = deliverChanged
    for (const field of ['title', 'body', 'level', 'source', 'sessionId']) {
      if (existing[field] !== next[field]) {
        existing[field] = next[field]
        changed = true
      }
    }
    if (deliverChanged) {
      existing.deliverAt = next.deliverAt
      existing.snoozedUntil = existing.deliverAt > now ? existing.deliverAt : null
      existing.readAt = null
    }
    if (changed) await this.persist(now)
    return this.decorate(existing, now)
  }

  decorate(item, now = Date.now()) {
    const status = computeNotificationStatus(item, now)
    const wakeAt = status === 'snoozed' ? Number(item.snoozedUntil || item.deliverAt || 0) : null
    return {
      ...item,
      status,
      wakeAt,
    }
  }

  async snapshot(now = Date.now()) {
    await this.ensureLoaded()
    const decorated = this.items.map((item) => this.decorate(item, now))

    // 排序：活跃未读（按最新到期/创建时间倒序） -> 已延后（按最快到期升序） -> 已读（按时间倒序）
    const rank = { unread: 0, snoozed: 1, read: 2 }
    decorated.sort((a, b) => {
      if (rank[a.status] !== rank[b.status]) return rank[a.status] - rank[b.status]
      if (a.status === 'snoozed') return (a.wakeAt || 0) - (b.wakeAt || 0)
      const timeA = Math.max(a.createdAt || 0, a.deliverAt || 0, a.snoozedUntil || 0)
      const timeB = Math.max(b.createdAt || 0, b.deliverAt || 0, b.snoozedUntil || 0)
      return timeB - timeA
    })

    let unreadCount = 0
    let snoozedCount = 0
    let readCount = 0
    let nextWakeAt = null

    for (const item of decorated) {
      if (item.status === 'unread') unreadCount += 1
      else if (item.status === 'snoozed') {
        snoozedCount += 1
        if (item.wakeAt && (nextWakeAt === null || item.wakeAt < nextWakeAt)) {
          nextWakeAt = item.wakeAt
        }
      } else {
        readCount += 1
      }
    }

    return {
      now,
      unreadCount,
      snoozedCount,
      readCount,
      totalCount: decorated.length,
      nextWakeAt,
      items: decorated,
    }
  }

  async markRead(id, read = true, now = Date.now()) {
    await this.ensureLoaded()
    const target = this.items.find((x) => x.id === id)
    if (!target) throw new Error(`未找到通知：${id}`)
    target.readAt = read ? now : null
    if (!read) {
      target.snoozedUntil = null
      target.deliverAt = Math.min(target.deliverAt || now, now)
    }
    await this.persist(now)
    return this.decorate(target, now)
  }

  async markAllRead(now = Date.now()) {
    await this.ensureLoaded()
    let changed = 0
    for (const item of this.items) {
      if (computeNotificationStatus(item, now) === 'unread') {
        item.readAt = now
        changed += 1
      }
    }
    if (changed > 0) await this.persist(now)
    return { updatedCount: changed }
  }

  async snooze(id, opts = {}, now = Date.now()) {
    await this.ensureLoaded()
    const target = this.items.find((x) => x.id === id)
    if (!target) throw new Error(`未找到通知：${id}`)

    let untilMs = null
    if (opts.until !== undefined && opts.until !== null && opts.until !== '') {
      const parsed = typeof opts.until === 'number' ? opts.until : Date.parse(String(opts.until))
      if (Number.isFinite(parsed) && parsed > now) untilMs = parsed
    }
    if (!untilMs) {
      const minutes = Math.max(1, Math.min(30 * 1440, Number(opts.minutes) || 30))
      untilMs = now + Math.round(minutes * 60_000)
    }

    target.readAt = null
    target.snoozedUntil = untilMs
    await this.persist(now)
    return this.decorate(target, now)
  }

  async remove(id, now = Date.now()) {
    await this.ensureLoaded()
    const idx = this.items.findIndex((x) => x.id === id)
    if (idx === -1) throw new Error(`未找到通知：${id}`)
    const [removed] = this.items.splice(idx, 1)
    await this.persist(now)
    return removed
  }

  /**
   * Remove notifications carrying a stable key. With onlyPending, delivered or
   * already-read notifications are kept; only not-yet-due (snoozed) items go.
   */
  async removeByKey(key, opts = {}, now = Date.now()) {
    await this.ensureLoaded()
    const normalized = normalizeKey(key)
    if (!normalized) return { removedCount: 0 }
    const onlyPending = Boolean(opts?.onlyPending)
    const before = this.items.length
    this.items = this.items.filter((item) => {
      if (item.key !== normalized) return true
      if (onlyPending && computeNotificationStatus(item, now) !== 'snoozed') return true
      return false
    })
    const removedCount = before - this.items.length
    if (removedCount > 0) await this.persist(now)
    return { removedCount }
  }

  async clearRead(now = Date.now()) {
    await this.ensureLoaded()
    const before = this.items.length
    this.items = this.items.filter((x) => !x.readAt)
    const removedCount = before - this.items.length
    if (removedCount > 0) await this.persist(now)
    return { removedCount }
  }
}
