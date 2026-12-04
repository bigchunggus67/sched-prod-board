---
id: SCHED-4515
title: Ack asks to confirm, naming the incident id
status: done
plan: R2b
---

Product's decision after the step-one recording (00:13: a click meant for INC-9366 acked INC-6345, because a
new incident landed at the top and moved the rows under the pointer).

- New incidents stay live at the top (R1) and Ack stays on the row (R2).
- Clicking Ack opens a confirm (`data-testid="confirm"`) that names the incident id of the row that got the
  click, with its severity, service, region and summary. `confirm-ack` sends `api.ack(id)` for that id and marks
  the row acked; `confirm-cancel` (or Escape) closes it and sends nothing.

Acceptance: a click that lands on a row that just moved shows that row's id in the confirm; cancel sends no
ack; picking the meant row and confirming acks exactly that incident.
