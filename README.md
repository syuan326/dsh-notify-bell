# dsh-notify-bell

DeepSeek Harness notification center plugin with a top-right animated bell indicator.

- Tools: `notify_push`, `notify_list`, `notify_ack`
- Top-right Bell UI: registers the bell button into the official `conversation.session.header.utilities` slot (right side of the conversation header), so mounting follows DSH's own header layout. Switches automatically from a static bell to a gently ringing bell with unread badge whenever active unread notifications exist.
- Supports mark-read / unread, mark-all-read, quick snooze (`15m`, `1h`, `3h`, `tomorrow 09:00`), quick manual reminder creation, and optional automatic notifications on background `job/settled` events.
- Storage: `$DSH_HOME/storages/dsh-notify-bell.json` (atomic writes) with authenticated `/api/dsh-notify-bell/*` routes (`auth: 'required'`).
