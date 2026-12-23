import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { NotificationStore, buildNotifyConfig } from './store.js'

test('dsh-notify-bell: push, unread/snooze/wake lifecycle, mark read & persistence', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-notify-test-'))
  const config = buildNotifyConfig({ dshHome: root })
  const store = new NotificationStore(config)

  const t0 = 1_760_000_000_000
  const n1 = await store.push({ title: '备份已完成', body: '校验通过', level: 'success' }, t0)
  const n2 = await store.push({ title: '检查证书到期', delayMinutes: 30, level: 'warn' }, t0)

  assert.equal(n1.status, 'unread')
  assert.equal(n2.status, 'snoozed')

  let snap = await store.snapshot(t0)
  assert.equal(snap.unreadCount, 1)
  assert.equal(snap.snoozedCount, 1)
  assert.equal(snap.readCount, 0)

  // 延后 n1 15 分钟 -> 活跃未读清零（铃铛恢复静态）
  await store.snooze(n1.id, { minutes: 15 }, t0)
  snap = await store.snapshot(t0 + 60_000)
  assert.equal(snap.unreadCount, 0)
  assert.equal(snap.snoozedCount, 2)

  // 16 分钟后 n1 到期唤醒 -> 重新变为活跃未读（铃铛摇动）
  snap = await store.snapshot(t0 + 16 * 60_000)
  assert.equal(snap.unreadCount, 1)
  assert.equal(snap.items[0].id, n1.id)

  // 31 分钟后 n2 也到期，全部已读 -> 清空已读
  snap = await store.snapshot(t0 + 31 * 60_000)
  assert.equal(snap.unreadCount, 2)

  const ack = await store.markAllRead(t0 + 31 * 60_000)
  assert.equal(ack.updatedCount, 2)

  // 重新实例化验证持久化落盘
  const reloaded = new NotificationStore(config)
  const snapReloaded = await reloaded.snapshot(t0 + 32 * 60_000)
  assert.equal(snapReloaded.unreadCount, 0)
  assert.equal(snapReloaded.readCount, 2)

  const cleared = await reloaded.clearRead()
  assert.equal(cleared.removedCount, 2)
  assert.equal((await reloaded.snapshot(t0 + 33 * 60_000)).totalCount, 0)

  await fs.rm(root, { recursive: true, force: true })
})

test('dsh-notify-bell: keyed upsert keeps state and removeByKey only drops pending items', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'dsh-notify-key-'))
  const config = buildNotifyConfig({ dshHome: root })
  const store = new NotificationStore(config)
  const t0 = 1_760_000_000_000

  // Create a future keyed reminder.
  const first = await store.upsert(
    { key: 'workspace:planner:personal:t1:0', title: '待办提醒：交报告', deliverAt: t0 + 60_000 },
    t0,
  )
  assert.equal(first.key, 'workspace:planner:personal:t1:0')
  assert.equal(first.status, 'snoozed')
  const id = first.id

  // Updating same key and same deliverAt preserves id and read state.
  await store.markRead(id, true, t0)
  const updated = await store.upsert(
    { key: 'workspace:planner:personal:t1:0', title: '待办提醒：交最终报告', deliverAt: t0 + 60_000 },
    t0 + 1_000,
  )
  assert.equal(updated.id, id)
  assert.equal(updated.title, '待办提醒：交最终报告')
  assert.equal(updated.status, 'read')

  // Changing deliverAt re-arms the reminder.
  const rearmed = await store.upsert(
    { key: 'workspace:planner:personal:t1:0', title: '待办提醒：交最终报告', deliverAt: t0 + 120_000 },
    t0 + 2_000,
  )
  assert.equal(rearmed.id, id)
  assert.equal(rearmed.status, 'snoozed')
  assert.equal(rearmed.wakeAt, t0 + 120_000)

  // removeByKey with onlyPending removes only snoozed items.
  const delivered = await store.push({ key: 'workspace:planner:personal:t2:0', title: '已到期提醒' }, t0)
  assert.equal(delivered.status, 'unread')
  const removed = await store.removeByKey('workspace:planner:personal:t1:0', { onlyPending: true }, t0 + 3_000)
  assert.equal(removed.removedCount, 1)
  let snap = await store.snapshot(t0 + 3_000)
  assert.ok(!snap.items.some((item) => item.key === 'workspace:planner:personal:t1:0'))
  assert.ok(snap.items.some((item) => item.id === delivered.id))

  // Default removeByKey drops every matching keyed item.
  const removedAll = await store.removeByKey('workspace:planner:personal:t2:0', {}, t0 + 4_000)
  assert.equal(removedAll.removedCount, 1)
  snap = await store.snapshot(t0 + 4_000)
  assert.equal(snap.totalCount, 0)

  await fs.rm(root, { recursive: true, force: true })
})
