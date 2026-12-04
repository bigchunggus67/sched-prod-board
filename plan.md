# sched-prod incident board — plan

The on-call board for sched-prod. One page, one list: tonight's incidents, newest first, so on-call sees
what just broke and takes it.

## Flows

| flow | who | what happens |
|------|-----|--------------|
| `open-board` | on-call | opens the board; sees tonight's incidents |
| `ack-incident` | on-call | picks an incident on the board and acks it — "I've got this one" |
| `watch-board` | on-call | keeps the board open; it stays current without a reload |

## Requirements

- **R1** New incidents appear live at the top of the list, newest first.
- **R2** Each incident row has an **Ack** button. Ack opens a confirm (R2b); only the confirm sends the ack
  (`api.ack(id)`) and marks the row acked.
- **R2b** *(product, 2026-12-04, after the step-one recording at 00:13)* New incidents stay live at the top and
  Ack stays on the row, but Ack asks to confirm, and the confirm names the incident id. The confirm is fixed
  to the id of the row that got the click, so if rows moved under the pointer it names the wrong id and on-call
  can cancel before anything is sent.
- **R3** Show a loader until incidents load.
- **R4** The board refreshes itself every 2 seconds while open.
- **R5** Times show in the viewer's local time; day before month for EU locales (dd/mm).
- **R6** The page names its build: `<meta name="build" content="<git sha>">` in the head and the same sha in the footer.

## Hooks (pinned — tests and the replay rely on them)

| `data-testid` | element |
|---------------|---------|
| `board` | the board's main area |
| `loader` | the loader (gone once incidents load) |
| `empty` | what shows when there are no incidents |
| `incident-list` | the list |
| `incident-row` | one incident row, with `data-id="<incident id>"` |
| `ack` | the Ack button in a row |
| `acked` | the acked mark in a row |
| `build-sha` | the sha in the footer |
| `confirm` | the Ack confirm (R2b), naming the incident id |
| `confirm-ack` | the confirm's Ack button: sends the ack for the id it names |
| `confirm-cancel` | the confirm's Cancel button: closes it, sends nothing |

## Decisions

- 2026-12-04, product: Ack asks to confirm, naming the incident id (R2b). Why: in the step-one recording a
  click meant for INC-9366 (sev1) acked INC-6345 (sev3), because INC-1429 landed at the top 150 ms before the
  click and moved the rows. Options not taken: hold arrivals while the pointer is on the list; ignore clicks
  just after rows move; keep the plan as it was.

## Done

Every issue in `issues/` delivered, deployed to a public https address, and shown working.
