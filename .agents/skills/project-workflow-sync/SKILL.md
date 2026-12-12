---
name: project-workflow-sync
description: |
  End-to-end task pipeline for PinNote: isolated Git worktree under /tmp, pre-commit gates, commit with [PRM-XXX], push straight to main, then status sync (Prompt_Archive webhook, status.md row, coding.md, Google Sheet, internal techblog) without exposing secrets, and worktree cleanup. Use when starting a coding task, before committing/pushing, and before ending a session. Triggers: "commit", "push", "deploy", "worktree", "status.md", "PRM-", "Shipkit", "kết thúc task".
---

# project-workflow-sync — quy trình từ lúc nhận task tới lúc dọn xong

Luật đầy đủ nằm trong `AGENTS.md`, các mục: worktree `/tmp`, Đồng bộ trạng thái PRM + `status.md`,
`coding.md`, Google Sheet, Prompt-ID, Internal Techblog, link cuối task. Skill này là thứ tự thi hành.

## 0. Nhiều task trong một tin nhắn

Làm **tuần tự** (RULE-TASK-SEQUENTIAL). Xong task nào báo "Task N hoàn thành" rồi mới sang task sau.

## 1. Mở worktree riêng

```bash
SLUG=prm-xxx-ten-ngan                     # chữ thường, không dấu
git fetch origin
git worktree add -b feat/$SLUG /tmp/pinnote-wt-$SLUG origin/main
cd /tmp/pinnote-wt-$SLUG && bun install --frozen-lockfile
```

- Tạo từ `origin/main`, không từ `HEAD` của repo chính (có thể chứa commit chưa push).
- Không symlink `node_modules`. Không đặt worktree ở Desktop, thư mục home hay trong thư mục dự án.

## 2. Cổng trước commit (trong worktree)

```bash
npx tsc --noEmit
node scripts/audit-locale.mjs <files đã sửa>
npm run arch:sync            # chỉ khi đổi route/bảng/binding; commit kèm
node scripts/sync-architecture.mjs --check
npm run build:cloudflare
```

Trước commit còn phải chạy `npm run coding:update -- --title-vi=… --title-en=… --summary-vi=… --summary-en=…`
và thêm dòng vào Google Sheet `Claude-Prompt Collection` (`gsheets mutate batch`, chỉ append).

## 3. Commit và push

```bash
git add <đúng các file của task>          # không dùng git add -A
git commit -m "feat(scope): mô tả [PRM-XXX]"
git fetch origin && git rebase origin/main
git push origin HEAD:main                 # thẳng main, không PR
```

Kiểm chứng nhẹ: `curl -s -o /dev/null -w '%{http_code}' https://shday.app/<route>`. Không `gh run watch`.

## 4. Đồng bộ trạng thái (không lộ secret)

Webhook `Prompt_Archive` (khi task có `PRM-XXX`). Token đi qua stdin, không nằm trên dòng lệnh:

```bash
jq -n --arg t "$PRM_SECRET_TOKEN" --arg id PRM-XXX --arg r SUCCESS \
      --arg s "Claude Code" --arg c "$(git rev-parse --short HEAD)" \
      '{token:$t, prompt_id:$id, result:$r, source:$s, commit:$c}' \
  | curl -sS -L --max-time 20 -H 'content-type: application/json' --data @- "$PRM_WEBHOOK_URL"
```

- Không dùng `-X POST`: Apps Script trả 302, POST bị ép cả bước redirect → HTTP 405. `--data` + `-L` là đủ.
  `{"ok":false,"error":"Prompt ID not found"}` = tab `Prompt_Archive` chưa có dòng của mã đó.

- `result` nhận `SUCCESS`, `PARTIAL` hoặc `FAILED`. `source` là `Claude Code`, `Codex`, `OpenCode`, `Cursor`, `Kilo` hoặc `Terminal`.
- Shipkit dùng cùng cách với `$SHIPKIT_WEBHOOK_URL` / `$SHIPKIT_SECRET_TOKEN`, payload
  `{token, sheetName: "Shipkit", rows: [[…]]}`. Ưu tiên CLI local `gsheet-log` nếu máy có.
- Biến môi trường chưa đặt hoặc webhook lỗi thì **không chặn task**; ghi "chưa đồng bộ Sheet: <lý do>".
- Không bao giờ `echo`, in hay ghi URL/token vào repo, log, `status.md` hay báo cáo.

`status.md`: chèn **một dòng** ngay dưới `<!-- STATUS-LOG:START -->` (mới nhất lên trên):

```bash
TZ=Asia/Ho_Chi_Minh date '+%Y-%m-%d %H:%M +07:00'   # cột thời gian
git rev-parse --short HEAD                          # cột commit
```

Định dạng dòng: `| <giờ> | PRM-XXX | <tóm tắt> | SUCCESS | <hash> | Claude Code |`. Commit
`docs(status): … [PRM-XXX] [skip ci]` rồi push. Sau đó publish Internal Techblog
(`node scripts/publish-internal-techblog.mjs …`) và dọn dữ liệu test do chính mình tạo trên D1.

## 5. Dọn worktree (bắt buộc, chạy từ repo chính)

```bash
git worktree remove --force /tmp/pinnote-wt-$SLUG
git merge-base --is-ancestor feat/$SLUG origin/main && git branch -D feat/$SLUG
git worktree prune
git worktree list && git status --short
```

Task bị dừng hoặc hủy: vẫn xóa worktree, **giữ nhánh**, ghi `PARTIAL`/`FAILED`. Chỉ dọn worktree
do chính mình tạo; worktree của phiên khác thì chỉ liệt kê trong báo cáo.

## 6. Báo cáo cuối task

Báo cáo bằng tiếng Việt, gồm: bảng ASCII (Hạng mục | Trạng thái | Tiến | ETA GMT+7), khung `GHI CHÚ`
khi có blocker, **khối LINK** (production, link nội bộ ghi rõ chỉ Admin, API, commit, Actions run),
và dòng "Cloudflare DB liên quan" (hoặc "Không có DB nào bị chạm").
