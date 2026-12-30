# dsh-notify-bell

DeepSeek Harness notification center plugin with a top-right animated bell indicator.

- Tools: `notify_push`, `notify_list`, `notify_ack`
- Top-right Bell UI: registers the bell button into the official `conversation.session.header.utilities` slot (right side of the conversation header), so mounting follows DSH's own header layout. Switches automatically from a static bell to a gently ringing bell with expanding ripple rings and unread badge whenever active unread notifications exist.
- Supports mark-read / unread, mark-all-read, quick snooze (`15m`, `1h`, `3h`, `tomorrow 09:00`), quick manual reminder creation, and optional automatic notifications on background `job/settled` events.
- Storage: `$DSH_HOME/storages/dsh-notify-bell.json` (atomic writes) with authenticated `/api/dsh-notify-bell/*` routes (`auth: 'required'`).
- Host service for other plugins: `ctx.provide('notifyBell', …)` exposes `push`, `upsert`, `removeByKey`, `snapshot`, `markRead`, `markAllRead`, `snooze`, `remove`, and `clearRead`. `upsert({ key, … })` updates a keyed notification in place while preserving its id/read/snooze state when the schedule is unchanged; changing `deliverAt` re-arms it. `removeByKey(key, { onlyPending: true })` withdraws only not-yet-delivered items.
- Built-in consumer: `@syuan326/dsh-personal-workspace` mirrors planner event/task `reminder_minutes` into keyed notifications through this service (when installed), so reminders ring in the bell at the configured lead time.
