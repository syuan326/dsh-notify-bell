import { defineTool } from '@deepseek-ai/dsh-tools'
import Schema from '@deepseek-ai/schemastery'
import { NotificationStore, buildNotifyConfig } from './store.js'

export const name = 'dsh-notify-bell'
export const inject = ['tools']

export const Config = Schema.object({
  dshHome: Schema.string().description('可选，显式指定 DSH_HOME 目录（留空自动读取 DSH_HOME 或 ~/.dsh）'),
  storePath: Schema.string().description('可选，通知持久化 JSON 文件路径（默认 $DSH_HOME/storages/dsh-notify-bell.json）'),
  maxItems: Schema.number().default(200).description('最多保留的通知条数（默认 200）'),
  retentionDays: Schema.number().default(30).description('已读通知自动清理保留天数（默认 30）'),
  notifyOnJobSettled: Schema.boolean()
    .default(true)
    .description('后台定时任务/作业（job/settled）结束时自动推送一条通知'),
  notifyOnlyJobFailure: Schema.boolean()
    .default(false)
    .description('仅在后台作业失败时推送通知（需开启 notifyOnJobSettled）'),
})

function sendJson(res, statusCode, data) {
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  })
  res.end(JSON.stringify(data))
}

async function readJsonBody(req, maxBytes = 64 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let total = 0
    req.on('data', (chunk) => {
      total += chunk.length
      if (total > maxBytes) {
        reject(new Error('Request body too large'))
        req.destroy()
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (chunks.length === 0) return resolve({})
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')))
      } catch {
        reject(new Error('Invalid JSON body'))
      }
    })
    req.on('error', reject)
  })
}

function escapeCell(value) {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}

export function apply(ctx, rawConfig = {}) {
  const config = buildNotifyConfig(rawConfig)
  const log = ctx.logger?.(name) ?? console
  const store = new NotificationStore(config)

  // 暴露给其他 DSH 插件（例如个人空间日程/待办提醒）的主机服务。
  if (typeof ctx.provide === 'function') {
    const service = {
      push: (input) => store.push(input),
      upsert: (input) => store.upsert(input),
      removeByKey: (key, options) => store.removeByKey(key, options),
      snapshot: () => store.snapshot(),
      markRead: (id, read) => store.markRead(id, read),
      markAllRead: () => store.markAllRead(),
      snooze: (id, options) => store.snooze(id, options),
      remove: (id) => store.remove(id),
      clearRead: () => store.clearRead(),
    }
    ctx.effect?.(() => ctx.provide('notifyBell', service))
  }

  // 可选监听后台作业完成事件，自动推送铃铛通知
  if (config.notifyOnJobSettled && typeof ctx.on === 'function') {
    try {
      const dispose = ctx.on('job/settled', (job, outcome) => {
        try {
          const failed = Boolean(
            outcome?.error ||
              outcome?.status === 'failed' ||
              outcome?.ok === false ||
              job?.status === 'failed',
          )
          if (config.notifyOnlyJobFailure && !failed) return
          const jobName = String(job?.name || job?.title || job?.id || '后台任务')
          const detail = failed
            ? String(outcome?.error?.message || outcome?.error || '执行失败，请检查日志')
            : String(outcome?.summary || '已完成')
          store
            .push({
              title: `${failed ? '任务失败' : '任务完成'}：${jobName}`,
              body: detail,
              level: failed ? 'error' : 'success',
              source: 'job',
              sessionId: job?.sessionId || '',
            })
            .catch(() => {})
        } catch {
          // never break host event pipeline
        }
      })
      if (typeof dispose === 'function') ctx.effect?.(() => dispose)
    } catch {
      // event optional on host runtime
    }
  }

  // 1. 推送通知（立即或定时延后到达）
  ctx.tools.register(
    defineTool({
      name: 'notify_push',
      description:
        '向 DSH 右上角通知铃铛推送一条通知（支持立即提醒或通过 delayMinutes/deliverAt 定时到达）；有未读通知时铃铛会自动开始动态摇动。',
      parameters: {
        title: {
          type: 'string',
          description: '必填，通知标题（简短清晰）。',
        },
        body: {
          type: 'string',
          description: '可选，通知正文详情。',
        },
        level: {
          type: 'string',
          description: '可选级别："info"（默认）、"success"、"warn"、"error"。',
        },
        source: {
          type: 'string',
          description: '可选来源标识（如 "schedule"、"ops"、"agent"）。',
        },
        sessionId: {
          type: 'string',
          description: '可选关联会话 ID。',
        },
        key: {
          type: 'string',
          description: '可选，稳定去重键：同一 key 再次推送会更新原通知（保留已读/延后状态）而不新增。',
        },
        delayMinutes: {
          type: 'number',
          description: '可选，延迟多少分钟后才弹出提醒（期间处于已延后状态，到点自动摇铃）。',
        },
        deliverAt: {
          type: 'string',
          description: '可选，精确 ISO 提醒时间（如 "2026-12-23T18:00:00+08:00"）。',
        },
      },
      output: {
        schema: { type: 'string' },
        render: (_args, value) => [{ type: 'text', text: value }],
      },
      async execute(args) {
        const input = {
          title: args?.title,
          body: args?.body,
          level: args?.level,
          source: args?.source || 'agent',
          sessionId: args?.sessionId,
          key: args?.key,
          delayMinutes: args?.delayMinutes,
          deliverAt: args?.deliverAt,
        }
        const item = args?.key ? await store.upsert(input) : await store.push(input)
        const statusHint =
          item.status === 'snoozed'
            ? `已排期，将于 ${new Date(item.wakeAt).toLocaleString()} 摇铃提醒`
            : '已送达顶部铃铛（未读）'
        return `已创建通知 \`${item.id}\`：**${item.title}**（${statusHint}）`
      },
    }),
  )

  // 2. 查看通知列表
  ctx.tools.register(
    defineTool({
      name: 'notify_list',
      description: '查看通知铃铛中的未读、已延后或已读通知列表。',
      parameters: {
        status: {
          type: 'string',
          description: '可选过滤："unread"、"snoozed"、"read" 或 "all"（默认 "all"）。',
        },
        limit: {
          type: 'integer',
          description: '最多返回条数，默认 20。',
        },
      },
      output: {
        schema: { type: 'string' },
        render: (_args, value) => [{ type: 'text', text: value }],
      },
      async execute(args) {
        const snap = await store.snapshot()
        const filter = args?.status && args.status !== 'all' ? String(args.status) : null
        const limit = Math.max(1, Math.min(100, Number(args?.limit) || 20))
        const list = snap.items.filter((x) => (!filter ? true : x.status === filter)).slice(0, limit)

        const lines = [
          `### 通知中心（未读 ${snap.unreadCount} · 已延后 ${snap.snoozedCount} · 已读 ${snap.readCount}）`,
          '',
        ]
        if (list.length === 0) {
          lines.push('当前没有符合条件的通知。')
          return lines.join('\n')
        }
        lines.push(
          '| ID | 状态 | 级别 | 标题 | 时间 |',
          '| --- | --- | --- | --- | --- |',
          ...list.map((n) => {
            const label = n.status === 'unread' ? '未读' : n.status === 'snoozed' ? '已延后' : '已读'
            const dt = new Date(n.wakeAt || n.createdAt).toISOString().replace('T', ' ').slice(0, 16)
            return `| \`${escapeCell(n.id)}\` | ${label} | ${escapeCell(n.level)} | ${escapeCell(n.title)} | ${dt} |`
          }),
        )
        return lines.join('\n')
      },
    }),
  )

  // 3. 标记已读 / 延后 / 全部已读
  ctx.tools.register(
    defineTool({
      name: 'notify_ack',
      description: '对通知执行标记已读、延后（Snooze）、全部已读或删除操作。',
      parameters: {
        action: {
          type: 'string',
          description: '必填："read"、"unread"、"snooze"、"read_all" 或 "delete"。',
        },
        id: {
          type: 'string',
          description: '目标通知 ID（action 不为 read_all 时必填）。',
        },
        snoozeMinutes: {
          type: 'number',
          description: '当 action 为 "snooze" 时延后的分钟数，默认 30。',
        },
      },
      output: {
        schema: { type: 'string' },
        render: (_args, value) => [{ type: 'text', text: value }],
      },
      async execute(args) {
        const action = String(args?.action || '').trim()
        if (action === 'read_all') {
          const res = await store.markAllRead()
          return `已将 ${res.updatedCount} 条未读通知全部标记为已读。`
        }
        const id = String(args?.id || '').trim()
        if (!id) throw new Error('必须提供通知 id')
        if (action === 'read' || action === 'unread') {
          const item = await store.markRead(id, action === 'read')
          return `已将通知 \`${item.id}\` 标记为${action === 'read' ? '已读' : '未读'}。`
        }
        if (action === 'snooze') {
          const item = await store.snooze(id, { minutes: args?.snoozeMinutes || 30 })
          return `已延后通知 \`${item.id}\`，将于 ${new Date(item.wakeAt).toLocaleString()} 重新提醒。`
        }
        if (action === 'delete') {
          await store.remove(id)
          return `已删除通知 \`${id}\`。`
        }
        throw new Error(`不支持的 action：${action}`)
      },
    }),
  )

  // 4. 注册受鉴权 HTTP API，供顶部铃铛前端交互
  if (typeof ctx.inject === 'function') {
    ctx.inject(['webServer'], (webCtx) => {
      const dispose = webCtx.webServer.register({
        kind: 'prefix',
        path: '/api/dsh-notify-bell',
        auth: 'required',
        handler: async (req, res) => {
          try {
            const url = new URL(req.url || '/', 'http://127.0.0.1')
            const pathname = url.pathname

            if (req.method === 'GET' && pathname === '/api/dsh-notify-bell/list') {
              sendJson(res, 200, { ok: true, data: await store.snapshot() })
              return
            }

            if (req.method === 'POST' && pathname === '/api/dsh-notify-bell/push') {
              const body = await readJsonBody(req)
              const input = {
                title: body?.title,
                body: body?.body,
                level: body?.level,
                source: body?.source || 'manual',
                sessionId: body?.sessionId,
                key: body?.key,
                delayMinutes: body?.delayMinutes,
                deliverAt: body?.deliverAt,
              }
              const item = body?.key ? await store.upsert(input) : await store.push(input)
              sendJson(res, 200, { ok: true, data: { item, snapshot: await store.snapshot() } })
              return
            }

            if (req.method === 'POST' && pathname === '/api/dsh-notify-bell/read') {
              const body = await readJsonBody(req)
              const id = String(body?.id || '').trim()
              if (!id) {
                sendJson(res, 400, { ok: false, error: '缺少通知 id' })
                return
              }
              const read = body?.read !== false
              const item = await store.markRead(id, read)
              sendJson(res, 200, { ok: true, data: { item, snapshot: await store.snapshot() } })
              return
            }

            if (req.method === 'POST' && pathname === '/api/dsh-notify-bell/read-all') {
              const result = await store.markAllRead()
              sendJson(res, 200, { ok: true, data: { result, snapshot: await store.snapshot() } })
              return
            }

            if (req.method === 'POST' && pathname === '/api/dsh-notify-bell/snooze') {
              const body = await readJsonBody(req)
              const id = String(body?.id || '').trim()
              if (!id) {
                sendJson(res, 400, { ok: false, error: '缺少通知 id' })
                return
              }
              const item = await store.snooze(id, {
                minutes: body?.minutes,
                until: body?.until,
              })
              sendJson(res, 200, { ok: true, data: { item, snapshot: await store.snapshot() } })
              return
            }

            if (req.method === 'POST' && pathname === '/api/dsh-notify-bell/delete') {
              const body = await readJsonBody(req)
              const id = String(body?.id || '').trim()
              if (!id) {
                sendJson(res, 400, { ok: false, error: '缺少通知 id' })
                return
              }
              await store.remove(id)
              sendJson(res, 200, { ok: true, data: { snapshot: await store.snapshot() } })
              return
            }

            if (req.method === 'POST' && pathname === '/api/dsh-notify-bell/clear-read') {
              const result = await store.clearRead()
              sendJson(res, 200, { ok: true, data: { result, snapshot: await store.snapshot() } })
              return
            }

            sendJson(res, 404, { ok: false, error: 'Not Found' })
          } catch (err) {
            sendJson(res, 500, {
              ok: false,
              error: err instanceof Error ? err.message : String(err),
            })
          }
        },
      })

      if (typeof dispose === 'function') {
        webCtx.effect?.(() => dispose)
      }
    })
  }

  log.info(`[${name}] loaded (storePath=${config.storePath})`)
}
