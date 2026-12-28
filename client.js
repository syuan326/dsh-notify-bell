window.__ModuleLoader__.load({
  id: 'dsh-notify-bell',
  factory: (require) => {
    var module = { exports: {} }
    var exports = module.exports

    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useCallback, useMemo, useSyncExternalStore } = React

    const PLUGIN_ID = 'dsh-notify-bell'
    const STYLE_ID = 'dsh-notify-bell-styles'
    const API_BASE = '/api/dsh-notify-bell'

    const CSS_TEXT = `
.dsh-nb-trigger {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: none;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--dsw-alias-label-secondary, var(--dsw-alias-text-secondary, rgba(107, 114, 128, 0.92)));
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
}

.dsh-nb-trigger:hover {
  background: var(--dsw-alias-interactive-bg-hover, rgba(127, 127, 127, 0.12));
  color: var(--dsw-alias-label-primary, var(--dsw-alias-text-primary, inherit));
}

.dsh-nb-trigger:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary, #3b82f6);
  outline-offset: 1px;
}

.dsh-nb-trigger.ringing {
  color: #ea580c;
  background: rgba(249, 115, 22, 0.1);
}

.dsh-nb-trigger.ringing:hover {
  background: rgba(249, 115, 22, 0.18);
  color: #c2410c;
}

.dsh-nb-bell-svg {
  display: block;
  transform-origin: 50% 18%;
}

.dsh-nb-trigger.ringing .dsh-nb-bell-svg {
  animation: dsh-nb-ring 2.2s ease-in-out infinite;
}

.dsh-nb-trigger.ringing .dsh-nb-clapper {
  transform-origin: 12px 19px;
  animation: dsh-nb-clapper-swing 2.2s ease-in-out infinite;
}

.dsh-nb-trigger.ringing::before,
.dsh-nb-trigger.ringing::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: 999px;
  border: 1.5px solid rgba(234, 88, 12, 0.55);
  pointer-events: none;
  animation: dsh-nb-ripple 2.2s ease-out infinite;
}

.dsh-nb-trigger.ringing::after {
  animation-delay: 1.1s;
}

@keyframes dsh-nb-ripple {
  0% {
    transform: scale(1);
    opacity: 0.75;
  }
  100% {
    transform: scale(11.25);
    opacity: 0;
  }
}

@keyframes dsh-nb-ring {
  0%, 58%, 100% { transform: rotate(0deg); }
  64% { transform: rotate(17deg); }
  70% { transform: rotate(-15deg); }
  76% { transform: rotate(12deg); }
  82% { transform: rotate(-9deg); }
  88% { transform: rotate(5deg); }
  94% { transform: rotate(-2deg); }
}

@keyframes dsh-nb-clapper-swing {
  0%, 58%, 100% { transform: translateX(0); }
  64% { transform: translateX(-1.2px); }
  70% { transform: translateX(1.2px); }
  76% { transform: translateX(-0.9px); }
  82% { transform: translateX(0.7px); }
  88% { transform: translateX(-0.4px); }
}

@media (prefers-reduced-motion: reduce) {
  .dsh-nb-trigger.ringing .dsh-nb-bell-svg,
  .dsh-nb-trigger.ringing .dsh-nb-clapper,
  .dsh-nb-trigger.ringing::before,
  .dsh-nb-trigger.ringing::after {
    animation: none;
  }
}

.dsh-nb-badge {
  position: absolute;
  top: 2px;
  right: 1px;
  min-width: 14px;
  height: 14px;
  padding: 0 3.5px;
  border-radius: 999px;
  background: #ef4444;
  color: #ffffff;
  font-size: 9.5px;
  font-weight: 700;
  line-height: 14px;
  text-align: center;
  box-shadow: 0 0 0 1.5px var(--dsw-alias-bg-elevated, #ffffff);
  pointer-events: none;
}

.dsh-nb-backdrop {
  position: fixed;
  inset: 0;
  z-index: 9650;
  background: transparent;
  font-family: inherit;
}

.dsh-nb-popover {
  --nb-bg: var(--dsw-alias-bg-elevated, #ffffff);
  --nb-surface: var(--dsw-alias-bg-layer, rgba(127, 127, 127, 0.06));
  --nb-surface-2: var(--dsw-alias-bg-subtle, rgba(127, 127, 127, 0.12));
  --nb-border: var(--dsw-alias-border-l3, var(--dsw-alias-border-default, rgba(127, 127, 127, 0.22)));
  --nb-text: var(--dsw-alias-label-primary, var(--dsw-alias-text-primary, #111827));
  --nb-text-2: var(--dsw-alias-label-secondary, var(--dsw-alias-text-secondary, rgba(107, 114, 128, 0.92)));
  --nb-accent: var(--dsw-alias-brand-primary, #3b82f6);
  --nb-accent-soft: rgba(59, 130, 246, 0.14);
  --nb-danger: #ef4444;
  --nb-danger-soft: rgba(239, 68, 68, 0.14);
  --nb-ok: #10b981;
  --nb-warn: #f59e0b;

  position: fixed;
  top: 50px;
  right: 18px;
  width: min(420px, calc(100vw - 24px));
  max-height: min(76vh, 620px);
  display: flex;
  flex-direction: column;
  background: var(--nb-bg);
  color: var(--nb-text);
  border: 1px solid var(--nb-border);
  border-radius: 14px;
  box-shadow: 0 16px 48px rgba(0, 0, 0, 0.22);
  overflow: hidden;
}

.dsh-nb-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 13px 16px 11px;
  border-bottom: 1px solid var(--nb-border);
}

.dsh-nb-title {
  margin: 0;
  font-size: 14.5px;
  font-weight: 650;
  display: inline-flex;
  align-items: center;
  gap: 7px;
}

.dsh-nb-head-actions {
  display: flex;
  align-items: center;
  gap: 5px;
}

.dsh-nb-tabs {
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 8px 14px;
  border-bottom: 1px solid var(--nb-border);
  background: var(--nb-surface);
}

.dsh-nb-tab {
  border: 1px solid transparent;
  background: transparent;
  color: var(--nb-text-2);
  padding: 4px 9px;
  border-radius: 7px;
  font: inherit;
  font-size: 12px;
  font-weight: 500;
  cursor: pointer;
}

.dsh-nb-tab:hover {
  color: var(--nb-text);
  background: var(--nb-surface-2);
}

.dsh-nb-tab.active {
  color: var(--nb-text);
  background: var(--nb-bg);
  border-color: var(--nb-border);
  font-weight: 600;
}

.dsh-nb-composer {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 10px 14px;
  border-bottom: 1px solid var(--nb-border);
  background: var(--nb-surface);
}

.dsh-nb-input,
.dsh-nb-textarea,
.dsh-nb-select {
  width: 100%;
  box-sizing: border-box;
  border: 1px solid var(--nb-border);
  border-radius: 8px;
  background: var(--nb-bg);
  color: var(--nb-text);
  font: inherit;
  font-size: 12.5px;
  padding: 6px 9px;
  outline: none;
}

.dsh-nb-input:focus,
.dsh-nb-textarea:focus,
.dsh-nb-select:focus {
  border-color: var(--nb-accent);
}

.dsh-nb-composer-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.dsh-nb-body {
  flex: 1 1 auto;
  overflow-y: auto;
  padding: 10px 12px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.dsh-nb-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border: 1px solid var(--nb-border);
  border-radius: 10px;
  background: var(--nb-surface);
}

.dsh-nb-card.is-unread {
  background: var(--nb-bg);
  border-color: rgba(249, 115, 22, 0.35);
}

.dsh-nb-card-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.dsh-nb-card-title-row {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  flex: 1;
}

.dsh-nb-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  flex: none;
}

.dsh-nb-dot.info { background: #3b82f6; }
.dsh-nb-dot.success { background: #10b981; }
.dsh-nb-dot.warn { background: #f59e0b; }
.dsh-nb-dot.error { background: #ef4444; }

.dsh-nb-card-title {
  font-size: 13px;
  font-weight: 600;
  line-height: 1.35;
  word-break: break-word;
}

.dsh-nb-card-time {
  font-size: 11px;
  color: var(--nb-text-2);
  white-space: nowrap;
  flex: none;
}

.dsh-nb-card-body {
  font-size: 12px;
  line-height: 1.5;
  color: var(--nb-text-2);
  white-space: pre-wrap;
  word-break: break-word;
  padding-left: 15px;
}

.dsh-nb-card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  flex-wrap: wrap;
  padding-left: 15px;
  margin-top: 2px;
}

.dsh-nb-tags {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 11px;
  color: var(--nb-text-2);
}

.dsh-nb-pill {
  padding: 1px 6px;
  border-radius: 999px;
  background: var(--nb-surface-2);
  font-size: 10.5px;
}

.dsh-nb-pill.snoozed {
  background: rgba(245, 158, 11, 0.16);
  color: #d97706;
}

.dsh-nb-actions {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.dsh-nb-snooze-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
  padding: 6px 0 0 15px;
  border-top: 1px dashed var(--nb-border);
}

.dsh-nb-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 25px;
  padding: 0 8px;
  border: 1px solid var(--nb-border);
  border-radius: 7px;
  background: var(--nb-bg);
  color: var(--nb-text);
  font: inherit;
  font-size: 11.5px;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
}

.dsh-nb-btn:hover:not(:disabled) {
  border-color: var(--nb-accent);
  background: var(--nb-accent-soft);
  color: var(--nb-accent);
}

.dsh-nb-btn.primary {
  background: var(--nb-accent);
  border-color: var(--nb-accent);
  color: #ffffff;
}

.dsh-nb-btn.primary:hover:not(:disabled) {
  opacity: 0.92;
  background: var(--nb-accent);
  color: #ffffff;
}

.dsh-nb-btn.danger:hover:not(:disabled) {
  border-color: var(--nb-danger);
  background: var(--nb-danger-soft);
  color: var(--nb-danger);
}

.dsh-nb-btn.icon-only {
  width: 26px;
  padding: 0;
}

.dsh-nb-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.dsh-nb-empty {
  padding: 34px 16px;
  text-align: center;
  color: var(--nb-text-2);
  font-size: 12.5px;
  line-height: 1.6;
}

.dsh-nb-err {
  margin: 8px 12px 0;
  padding: 7px 10px;
  border-radius: 8px;
  background: var(--nb-danger-soft);
  color: var(--nb-danger);
  font-size: 12px;
}

@media (max-width: 480px) {
  .dsh-nb-popover {
    right: 12px;
    box-sizing: border-box;
    max-height: calc(100dvh - 62px - env(safe-area-inset-bottom, 0px));
    overflow-y: auto;
  }
  .dsh-nb-header, .dsh-nb-tabs, .dsh-nb-head-actions { flex-wrap: wrap; }
  .dsh-nb-body { flex: none; overflow: visible; }
  .dsh-nb-btn, .dsh-nb-tab { min-height: 32px; }
  .dsh-nb-btn.icon-only { width: 32px; }
  .dsh-nb-input, .dsh-nb-textarea, .dsh-nb-select { font-size: 16px; min-width: 0; }
}
`

    function ensureStyles() {
      if (typeof document === 'undefined') return () => {}
      let el = document.getElementById(STYLE_ID)
      if (!el) {
        el = document.createElement('style')
        el.id = STYLE_ID
        el.textContent = CSS_TEXT
        document.head.appendChild(el)
      }
      return () => {
        const node = document.getElementById(STYLE_ID)
        if (node) node.remove()
      }
    }

    function fmtRelative(ms) {
      if (!ms || !Number.isFinite(ms)) return ''
      const diff = Date.now() - ms
      if (diff < 0) {
        const mins = Math.ceil(Math.abs(diff) / 60000)
        if (mins < 60) return `${mins} 分钟后`
        const hours = Math.ceil(mins / 60)
        if (hours < 24) return `${hours} 小时后`
        return new Date(ms).toLocaleString([], { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
      }
      const mins = Math.floor(diff / 60000)
      if (mins < 1) return '刚刚'
      if (mins < 60) return `${mins} 分钟前`
      const hours = Math.floor(mins / 60)
      if (hours < 24) return `${hours} 小时前`
      return new Date(ms).toLocaleDateString()
    }

    function tomorrowMorning9Ms() {
      const d = new Date()
      d.setDate(d.getDate() + 1)
      d.setHours(9, 0, 0, 0)
      return d.getTime()
    }

    // 轻量共享状态总线：同步顶部铃铛动画/角标与弹窗列表
    let sharedSnap = {
      now: Date.now(),
      unreadCount: 0,
      snoozedCount: 0,
      readCount: 0,
      totalCount: 0,
      nextWakeAt: null,
      items: [],
    }
    let popoverOpen = false
    const listeners = new Set()

    const getUnread = () => sharedSnap.unreadCount
    const getSnoozed = () => sharedSnap.snoozedCount
    const getOpen = () => popoverOpen
    let panelSnap = null
    const getPanel = () => panelSnap

    function notifyAll() {
      panelSnap = popoverOpen ? sharedSnap : null
      for (const fn of listeners) fn()
    }

    function subscribe(fn) {
      listeners.add(fn)
      return () => listeners.delete(fn)
    }

    // 关闭时只比较角标，不遍历列表。打开时忽略每次都变化的服务端 now，按分钟刷新相对时间。
    const itemFields = ['id', 'status', 'level', 'title', 'body', 'source', 'wakeAt', 'createdAt']
    function publishSnapshot(next) {
      const prev = sharedSnap
      sharedSnap = next // 即使内容相同也更新引用，防止写入前发起的 GET 覆盖写入结果。
      const countsChanged = prev.unreadCount !== next.unreadCount || prev.snoozedCount !== next.snoozedCount
      if (!popoverOpen) {
        if (countsChanged) notifyAll()
        return
      }
      if (countsChanged || prev.readCount !== next.readCount || prev.items.length !== next.items.length ||
          Math.floor(prev.now / 60000) !== Math.floor(next.now / 60000) ||
          next.items.some((item, i) => itemFields.some(key => item[key] !== prev.items[i][key]))) {
        notifyAll()
      }
    }

    function setPopoverOpen(next) {
      if (popoverOpen === next) return
      popoverOpen = next
      notifyAll()
      if (next) {
        refreshNotifications().catch(() => {})
      }
    }

    // 每个插件只维护一条请求链，槽位切换不重建轮询。
    let polling = false
    let timer = null
    let pending = null
    let failures = 0

    function canPoll() {
      return polling && !document.hidden && navigator.onLine !== false
    }

    function schedulePoll() {
      if (pending) return
      clearTimeout(timer)
      if (!canPoll()) return
      const interval = 5_000
      const wake = Number(sharedSnap?.nextWakeAt)
      const delay = failures ? Math.min(120_000, interval * 2 ** failures)
        : wake ? Math.min(interval, Math.max(1_000, wake - Date.now() + 400)) : interval
      timer = setTimeout(() => refreshNotifications().catch(() => {}), delay)
    }

    function startPolling() {
      polling = true
      failures = 0
      let lastResume = -Infinity
      function resume() {
        if (!canPoll()) {
          lastResume = -Infinity
          pending?.controller.abort()
          pending = null
          schedulePoll()
          return
        }
        const now = performance.now()
        if (now - lastResume < 500) return
        lastResume = now
        refreshNotifications().catch(() => {})
      }
      window.addEventListener('focus', resume)
      window.addEventListener('online', resume)
      window.addEventListener('offline', resume)
      document.addEventListener('visibilitychange', resume)
      resume()
      return () => {
        polling = false
        clearTimeout(timer)
        pending?.controller.abort()
        pending = null
        window.removeEventListener('focus', resume)
        window.removeEventListener('online', resume)
        window.removeEventListener('offline', resume)
        document.removeEventListener('visibilitychange', resume)
      }
    }

    async function refreshNotifications() {
      if (pending) return pending.promise
      if (!canPoll()) return sharedSnap
      clearTimeout(timer)
      const controller = new AbortController()
      const before = sharedSnap
      const request = { controller }
      pending = request
      timer = setTimeout(() => controller.abort(), 15_000)
      request.promise = fetch(`${API_BASE}/list`, { credentials: 'same-origin', signal: controller.signal })
        .then(async (resp) => {
          const json = await resp.json().catch(() => null)
          if (!resp.ok || !json?.ok) throw new Error(json?.error || `HTTP ${resp.status}`)
          if (pending !== request) return sharedSnap
          failures = 0
          // 请求期间写操作已返回更新的快照时，忽略旧 GET。
          if (before !== sharedSnap) return sharedSnap
          publishSnapshot(json.data)
          return json.data
        })
        .catch((err) => {
          if (pending === request) failures = Math.min(6, failures + 1)
          throw err
        })
        .finally(() => {
          if (pending !== request) return
          pending = null
          schedulePoll()
        })
      return request.promise
    }

    async function postNotifyApi(endpoint, payload = {}) {
      const resp = await fetch(`${API_BASE}${endpoint}`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await resp.json().catch(() => null)
      if (!resp.ok || !json?.ok) throw new Error(json?.error || `HTTP ${resp.status}`)
      if (json.data?.snapshot) {
        publishSnapshot(json.data.snapshot)
        schedulePoll()
      }
      return json.data
    }

    function NotificationPopoverOverlay() {
      const snap = useSyncExternalStore(subscribe, getPanel)
      const open = snap !== null
      const [tab, setTab] = useState('unread')
      const [snoozeTargetId, setSnoozeTargetId] = useState('')
      const [showComposer, setShowComposer] = useState(false)
      const [draftTitle, setDraftTitle] = useState('')
      const [draftBody, setDraftBody] = useState('')
      const [draftDelay, setDraftDelay] = useState('0')
      const [draftLevel, setDraftLevel] = useState('info')
      const [busyId, setBusyId] = useState('')
      const [errorMsg, setErrorMsg] = useState('')

      useEffect(() => {
        if (!open) {
          setSnoozeTargetId('')
          setErrorMsg('')
          return
        }
        const onKey = (e) => {
          if (e.key === 'Escape') {
            e.preventDefault()
            setPopoverOpen(false)
          }
        }
        window.addEventListener('keydown', onKey)
        return () => window.removeEventListener('keydown', onKey)
      }, [open])

      const items = snap?.items || []

      const visibleItems = useMemo(() => {
        if (tab === 'all') return items
        return items.filter((item) => item.status === tab)
      }, [items, tab])

      const runAction = useCallback(async (key, fn) => {
        setBusyId(key)
        setErrorMsg('')
        try {
          await fn()
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : String(err))
        } finally {
          setBusyId('')
        }
      }, [])

      const handleCreate = useCallback(async () => {
        const title = draftTitle.trim()
        if (!title) return
        await runAction('create', async () => {
          await postNotifyApi('/push', {
            title,
            body: draftBody.trim(),
            level: draftLevel,
            delayMinutes: Number(draftDelay) || 0,
            source: 'manual',
          })
          setDraftTitle('')
          setDraftBody('')
          setDraftDelay('0')
          setShowComposer(false)
          setTab(Number(draftDelay) > 0 ? 'snoozed' : 'unread')
        })
      }, [draftTitle, draftBody, draftLevel, draftDelay, runAction])

      if (!open) return null

      return h(
        'div',
        {
          className: 'dsh-nb-backdrop',
          onMouseDown: (e) => {
            if (e.target === e.currentTarget) setPopoverOpen(false)
          },
        },
        h(
          'div',
          {
            className: 'dsh-nb-popover',
            role: 'dialog',
            'aria-label': '通知中心',
          },
          // Header
          h(
            'div',
            { className: 'dsh-nb-header' },
            h(
              'h3',
              { className: 'dsh-nb-title' },
              '通知中心',
              snap.unreadCount > 0 && h('span', { className: 'dsh-nb-pill' }, `${snap.unreadCount} 未读`),
            ),
            h(
              'div',
              { className: 'dsh-nb-head-actions' },
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-nb-btn',
                  onClick: () => setShowComposer((v) => !v),
                },
                showComposer ? '收起' : '+ 提醒',
              ),
              snap.unreadCount > 0 &&
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-nb-btn',
                    disabled: Boolean(busyId),
                    onClick: () => runAction('read-all', () => postNotifyApi('/read-all')),
                  },
                  '全部已读',
                ),
              snap.readCount > 0 &&
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-nb-btn danger',
                    disabled: Boolean(busyId),
                    onClick: () => runAction('clear-read', () => postNotifyApi('/clear-read')),
                  },
                  '清已读',
                ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsh-nb-btn icon-only',
                  title: '关闭 (Esc)',
                  'aria-label': '关闭',
                  onClick: () => setPopoverOpen(false),
                },
                '✕',
              ),
            ),
          ),

          // Tabs
          h(
            'div',
            { className: 'dsh-nb-tabs' },
            [
              { id: 'unread', label: `未读 (${snap.unreadCount || 0})` },
              { id: 'snoozed', label: `已延后 (${snap.snoozedCount || 0})` },
              { id: 'read', label: `已读 (${snap.readCount || 0})` },
              { id: 'all', label: `全部 (${snap.totalCount || 0})` },
            ].map((t) =>
              h(
                'button',
                {
                  key: t.id,
                  type: 'button',
                  className: `dsh-nb-tab${tab === t.id ? ' active' : ''}`,
                  onClick: () => setTab(t.id),
                },
                t.label,
              ),
            ),
          ),

          // Quick reminder composer
          showComposer &&
            h(
              'div',
              { className: 'dsh-nb-composer' },
              h('input', {
                type: 'text',
                className: 'dsh-nb-input',
                placeholder: '提醒标题（如：检查部署日志 / 复核凭证）',
                value: draftTitle,
                onChange: (e) => setDraftTitle(e.target.value),
                onKeyDown: (e) => {
                  if (e.key === 'Enter') handleCreate()
                },
              }),
              h('textarea', {
                className: 'dsh-nb-textarea',
                rows: 2,
                placeholder: '补充说明（可选）',
                value: draftBody,
                onChange: (e) => setDraftBody(e.target.value),
              }),
              h(
                'div',
                { className: 'dsh-nb-composer-row' },
                h(
                  'select',
                  {
                    className: 'dsh-nb-select',
                    style: { flex: 1 },
                    value: draftDelay,
                    onChange: (e) => setDraftDelay(e.target.value),
                  },
                  h('option', { value: '0' }, '立即提醒'),
                  h('option', { value: '15' }, '15 分钟后'),
                  h('option', { value: '60' }, '1 小时后'),
                  h('option', { value: '180' }, '3 小时后'),
                ),
                h(
                  'select',
                  {
                    className: 'dsh-nb-select',
                    style: { width: '92px' },
                    value: draftLevel,
                    onChange: (e) => setDraftLevel(e.target.value),
                  },
                  h('option', { value: 'info' }, '普通'),
                  h('option', { value: 'success' }, '完成'),
                  h('option', { value: 'warn' }, '提醒'),
                  h('option', { value: 'error' }, '重要'),
                ),
                h(
                  'button',
                  {
                    type: 'button',
                    className: 'dsh-nb-btn primary',
                    disabled: Boolean(busyId) || !draftTitle.trim(),
                    onClick: handleCreate,
                  },
                  busyId === 'create' ? '保存中…' : '创建',
                ),
              ),
            ),

          errorMsg && h('div', { className: 'dsh-nb-err' }, errorMsg),

          // Body list
          h(
            'div',
            { className: 'dsh-nb-body' },
            visibleItems.length === 0
              ? h(
                  'div',
                  { className: 'dsh-nb-empty' },
                  tab === 'unread'
                    ? '暂无未读通知，铃铛已静音。'
                    : tab === 'snoozed'
                      ? '暂无延后中的通知。'
                      : '当前列表为空。',
                )
              : visibleItems.map((item) => {
                  const isSnoozeOpen = snoozeTargetId === item.id
                  const isUnread = item.status === 'unread'
                  const isSnoozed = item.status === 'snoozed'
                  return h(
                    'div',
                    {
                      key: item.id,
                      className: `dsh-nb-card${isUnread ? ' is-unread' : ''}`,
                    },
                    h(
                      'div',
                      { className: 'dsh-nb-card-top' },
                      h(
                        'div',
                        { className: 'dsh-nb-card-title-row' },
                        h('span', { className: `dsh-nb-dot ${item.level || 'info'}` }),
                        h('span', { className: 'dsh-nb-card-title' }, item.title),
                      ),
                      h(
                        'span',
                        {
                          className: 'dsh-nb-card-time',
                          title: new Date(item.wakeAt || item.createdAt).toLocaleString(),
                        },
                        isSnoozed ? fmtRelative(item.wakeAt) : fmtRelative(item.createdAt),
                      ),
                    ),
                    item.body && h('div', { className: 'dsh-nb-card-body' }, item.body),
                    h(
                      'div',
                      { className: 'dsh-nb-card-foot' },
                      h(
                        'div',
                        { className: 'dsh-nb-tags' },
                        item.source && h('span', { className: 'dsh-nb-pill' }, item.source),
                        isSnoozed && h('span', { className: 'dsh-nb-pill snoozed' }, '延后待提醒'),
                      ),
                      h(
                        'div',
                        { className: 'dsh-nb-actions' },
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'dsh-nb-btn',
                            disabled: Boolean(busyId),
                            onClick: () =>
                              runAction(`read:${item.id}`, () =>
                                postNotifyApi('/read', { id: item.id, read: item.status !== 'read' }),
                              ),
                          },
                          item.status === 'read' ? '标未读' : '已读',
                        ),
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'dsh-nb-btn',
                            disabled: Boolean(busyId),
                            onClick: () => setSnoozeTargetId(isSnoozeOpen ? '' : item.id),
                          },
                          '延后 ▾',
                        ),
                        h(
                          'button',
                          {
                            type: 'button',
                            className: 'dsh-nb-btn danger icon-only',
                            title: '删除',
                            disabled: Boolean(busyId),
                            onClick: () => runAction(`del:${item.id}`, () => postNotifyApi('/delete', { id: item.id })),
                          },
                          '✕',
                        ),
                      ),
                    ),
                    isSnoozeOpen &&
                      h(
                        'div',
                        { className: 'dsh-nb-snooze-row' },
                        [
                          { label: '15分钟', payload: { id: item.id, minutes: 15 } },
                          { label: '1小时', payload: { id: item.id, minutes: 60 } },
                          { label: '3小时', payload: { id: item.id, minutes: 180 } },
                          { label: '明早 9:00', payload: { id: item.id, until: tomorrowMorning9Ms() } },
                        ].map((opt) =>
                          h(
                            'button',
                            {
                              key: opt.label,
                              type: 'button',
                              className: 'dsh-nb-btn',
                              disabled: Boolean(busyId),
                              onClick: () =>
                                runAction(`snooze:${item.id}`, async () => {
                                  await postNotifyApi('/snooze', opt.payload)
                                  setSnoozeTargetId('')
                                }),
                            },
                            opt.label,
                          ),
                        ),
                      ),
                  )
                }),
          ),
        ),
      )
    }

    function BellIcon() {
      return h(
        'svg',
        {
          className: 'dsh-nb-bell-svg',
          width: 16,
          height: 16,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 2,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
        },
        h('path', { d: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9' }),
        h('path', { className: 'dsh-nb-clapper', d: 'M10.3 21a1.94 1.94 0 0 0 3.4 0' }),
      )
    }

    /**
     * 会话标题栏右侧（conversation.session.header.utilities 槽位）的通知铃铛按钮。
     * 挂载、重渲染与卸载由 DSH 的槽位渲染器负责，不再靠扫描 DOM 猜测顶栏位置。
     */
    function BellTrigger() {
      const unread = useSyncExternalStore(subscribe, getUnread)
      const snoozed = useSyncExternalStore(subscribe, getSnoozed)
      const open = useSyncExternalStore(subscribe, getOpen)
      const title =
        unread > 0
          ? `通知中心（${unread} 条未读${snoozed > 0 ? `，${snoozed} 条已延后` : ''}）`
          : snoozed > 0
            ? `通知中心（${snoozed} 条已延后待提醒）`
            : '通知中心（暂无未读）'

      return h(
        'button',
        {
          type: 'button',
          className: `dsh-nb-trigger${unread > 0 ? ' ringing' : ''}`,
          'aria-label': '通知中心',
          'aria-expanded': open,
          'aria-haspopup': 'dialog',
          title,
          onClick: (e) => {
            e.preventDefault()
            e.stopPropagation()
            setPopoverOpen(!open)
          },
        },
        h(BellIcon),
        unread > 0
          ? h('span', { className: 'dsh-nb-badge' }, unread > 99 ? '99+' : String(unread))
          : null,
      )
    }

    exports.name = PLUGIN_ID
    exports.inject = ['slots']
    exports.apply = function apply(ctx) {
      ctx.effect(startPolling)
      ctx.effect(ensureStyles)

      ctx.slots.inject('shell.overlay', () =>
        ctx.slots.register(
          {
            name: 'shell.overlay',
            id: `${PLUGIN_ID}-popover`,
            order: 55,
            label: '通知中心',
          },
          NotificationPopoverOverlay,
        ),
      )

      // 官方会话标题栏右侧操作区槽位（由 dsh-client-ui-conversation 声明）
      ctx.slots.inject('conversation.session.header.utilities', () =>
        ctx.slots.register(
          {
            name: 'conversation.session.header.utilities',
            id: `${PLUGIN_ID}-bell`,
            order: 50,
            label: '通知中心',
          },
          BellTrigger,
        ),
      )
    }

    return module.exports
  },
})
