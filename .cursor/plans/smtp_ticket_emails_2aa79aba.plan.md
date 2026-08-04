---
name: SMTP ticket emails
overview: "Wire SMTP sending from the existing Options config: a real Test Email with a manual recipient, then event emails for ticket created, assigned, and closed with the recipient rules you specified."
todos:
  - id: smtp-helper
    content: Add nodemailer + lib/email/smtp.ts loader/sender from smtp_configurations
    status: completed
  - id: test-email
    content: Add POST /api/smtp-configurations/test + Options UI manual recipient input
    status: completed
  - id: notify-helpers
    content: Add ticket notification helpers for created/assigned/closed with soft-fail
    status: completed
  - id: hook-created
    content: Hook POST /api/tickets and /api/tickets/guest after successful create
    status: completed
  - id: hook-assigned-closed
    content: Hook pickup/reassign/status in PATCH /api/tickets/[id] for assigned and closed
    status: completed
isProject: false
---

# SMTP ticket email implementation

## Current baseline
- Config UI + persistence already exist: [`components/dashboard/admin-options.tsx`](components/dashboard/admin-options.tsx), [`app/api/smtp-configurations/route.ts`](app/api/smtp-configurations/route.ts), table `smtp_configurations`.
- `Test Email` is a stub toast only.
- Ticket create / status / pickup / reassign routes do not send mail.

## Recipient rules (locked)
| Event | Recipients |
|---|---|
| Ticket raised | Customer who raised it + `admin_recipient_email` |
| Status becomes `assigned` | Assigned agent + customer |
| Status becomes `closed` | Admin recipient + customer + assigned agent (if any) |

No emails for `in_progress` or `escalated` in this pass.

## Architecture

```mermaid
flowchart TD
  optionsUI[AdminOptions] -->|PATCH| smtpApi[smtp-configurations API]
  optionsUI -->|POST test + to| testApi[smtp-configurations/test]
  smtpApi --> db[(smtp_configurations)]
  testApi --> sender[lib/email/send]
  createTicket[POST /api/tickets and guest] --> notify[lib/email/ticket-notifications]
  statusPatch[PATCH tickets id status pickup reassign] --> notify
  notify --> sender
  sender --> db
  sender --> smtpServer[SMTP server]
```

## 1. Add SMTP sender helper
- Add dependency: `nodemailer` (+ types).
- Add [`lib/email/smtp.ts`](lib/email/smtp.ts):
  - Load latest/active row from `smtp_configurations`.
  - Build transporter from host/port/username/password/`use_tls`.
  - `sendMail({ to, subject, text, html? })` using `from_name` / `from_email`.
  - Return clear errors if config missing or send fails.
- Never expose `smtp_password` to the client (already sanitized on GET).

## 2. Real Test Email (manual recipient)
- Add `POST /api/smtp-configurations/test`:
  - Admin-only.
  - Body: `{ to: string }` (required, validated email).
  - Subject/body: plain **TEST EMAIL from help desk**.
  - Uses saved SMTP config from DB (not form draft unless already saved).
- Update Options UI:
  - Add a text input for test recipient email.
  - Wire `Test Email` button to the new endpoint; show success/error toast.

## 3. Ticket notification helpers
- Add [`lib/email/ticket-notifications.ts`](lib/email/ticket-notifications.ts):
  - `notifyTicketCreated(ticket, customer)`
  - `notifyTicketAssigned(ticket, customer, agent)`
  - `notifyTicketClosed(ticket, customer, agent?)`
  - Deduplicate recipients (same email twice once).
  - Soft-fail: log/swallow errors so ticket APIs still succeed if SMTP fails.
  - Optionally respect existing flags `notify_ticket_created` / `notify_status_changed` as master switches for create vs assign/close; if flag off, skip that event.

## 4. Hook ticket raised
After successful insert in:
- [`app/api/tickets/route.ts`](app/api/tickets/route.ts) (`POST`)
- [`app/api/tickets/guest/route.ts`](app/api/tickets/guest/route.ts) (`POST`)

Send to customer email + `admin_recipient_email`. Include ticket number, subject, priority, short description, and link if a public/dashboard URL is available.

## 5. Hook assigned
Call assign notification when ticket becomes `assigned` from:
- `action: "pickup"` in [`app/api/tickets/[id]/route.ts`](app/api/tickets/[id]/route.ts)
- `action: "reassign"` (admin assigns agent; status set to `assigned`)
- `action: "status"` when new status is `assigned`

Recipients: assigned agent + customer.

## 6. Hook closed
When `action: "status"` sets status to `closed` (and any other close path that already uses that action):
- Recipients: admin recipient + customer + assigned agent (skip agent if null).

## 7. Email content (simple text first)
- Created: subject like `New ticket TKT-{n}: {subject}` — confirmation to customer, alert to admin.
- Assigned: `Ticket TKT-{n} assigned` — to customer + agent.
- Closed: `Ticket TKT-{n} closed` — to admin, customer, agent.

Keep templates plain text/HTML minimal; no rich design system work in this pass.

## Out of scope for this pass
- Emails for `in_progress` / `escalated`
- Reminder emails (`notify_reminder_sent` stays storage-only)
- Encrypting SMTP password at rest
- Background job queue (sends stay inline, soft-fail)

## Verification
- Save SMTP settings in Options.
- Send Test Email to a manually entered address; confirm delivery.
- Create a ticket (auth + guest); confirm customer + admin receive mail.
- Pickup/reassign; confirm customer + agent receive mail.
- Close ticket; confirm admin + customer + agent receive mail.
- Confirm ticket APIs still succeed if SMTP is misconfigured.
