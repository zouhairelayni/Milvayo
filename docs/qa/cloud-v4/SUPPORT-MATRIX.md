# What the v4 cloud shares today (support matrix)

Generated from `tests/cloud/support-contract.test.cjs` (0.8.36). Plain words: **Sent** = other devices get it. **NOT shared yet** = it stays on the device that made it (shown as "not shared yet" since 0.8.35); the rest of an edit still goes. **Local only** = bookkeeping that is never sent on purpose. Status of this document: Planner-tested only; it describes the sender's plan, not what a device showed.

When support is added, change the table in the test on purpose and regenerate this page.

| Kind | Edit | Today |
|---|---|---|
| tasks | create | Sent |
| tasks | edit title | Sent |
| tasks | delete | Sent |
| tasks | move | Sent |
| tasks | move and edit together | Sent |
| tasks | remove a field | Kept on the device; cannot arise from the app (0.8.56 test) |
| tasks | edit dependencies | Sent |
| tasks | move two at once | NOT shared yet |
| comments | create | Sent |
| comments | edit | NOT shared yet |
| comments | delete (0.8.55, author or manager) | Sent |
| timeEntries | create | Sent |
| timeEntries | edit | NOT shared yet |
| timeEntries | delete (0.8.55, author or manager) | Sent |
| canvas.objects | create | Sent |
| canvas.objects | create linked (0.8.43) | Sent |
| canvas.objects | join a group / leave a group (0.8.43) | Sent |
| canvas.objects | change a linked source (0.8.43) | Sent |
| canvas.objects | create inside a group (0.8.43) | Sent |
| canvas.objects | move | Sent |
| canvas.objects | edit text | Sent |
| canvas.objects | edit unknown property | NOT shared yet |
| canvas.objects | delete | Sent |
| canvas.objects | reorder | NOT shared yet |
| canvas.connectors | create | Sent |
| canvas.connectors | edit label | Sent |
| canvas.connectors | delete | Sent |
| canvas.threads | create (0.8.44) | Sent |
| canvas.threads | reply / resolve (0.8.44) | Sent |
| canvas.threads | move (0.8.56, through undo/redo) | Sent |
| canvas.threads | delete on its own (0.8.56, manager level, through undo/redo) | Sent |
| canvases | counter/viewport only (bookkeeping) | Local only |
| canvases | rename (0.8.41) | Sent |
| canvases | create board (0.8.42) | Sent |
| canvases | archive (0.8.41) | Sent |
| canvases | delete board (0.8.42; archived first, up to 99 items per call) | Sent |
| projects | create | NOT shared yet |
| projects | edit settings: name, code, description, colour, version, goal, status, budget, tools, governance, scheduling, label colours, Power-Ups, Kanban views (0.8.48) | Sent |
| projects | archive / recover (0.8.48; manager only; the last active project is refused) | Sent |
| projects | create (0.8.49; manager only; with its main board and work breakdown root) | Sent |
| projects | delete (0.8.49; manager only, archived first, in chunks; 0.8.50: also removed from portfolios and programs) | Sent |
| portfolios | create, edit, delete (0.8.50; workspace manager only) | Sent |
| programs | create, edit, delete (0.8.50; workspace manager only) | Sent |
| projects | edit task configuration: workflow, task types, custom fields (0.8.52; manager only; the server checks every task against it) | Sent |
| projects | edit automation rules or any other property the cloud does not take | NOT shared yet |
| projects | delete | NOT shared yet |
| governance.risks | create (0.8.45) | Sent |
| governance.risks | edit (0.8.45) | Sent |
| governance.risks | delete (0.8.45) | Sent |
| governance.wbs | create (0.8.45) | Sent |
| governance.wbs | edit (0.8.45) | Sent |
| governance.wbs | delete (0.8.45) | Sent |
| governance.budget.lines | create (0.8.45) | Sent |
| governance.budget.lines | edit (0.8.45) | Sent |
| governance.budget.lines | delete (0.8.45) | Sent |
| governance.docs | create (0.8.45) | Sent |
| governance.docs | edit (0.8.45) | Sent |
| governance.docs | delete (0.8.45) | Sent |
| phases | create (0.8.46) | Sent |
| phases | edit (0.8.46) | Sent |
| phases | delete (0.8.46) | Sent |
| releases | create (0.8.46) | Sent |
| releases | edit (0.8.46) | Sent |
| releases | delete (0.8.46) | Sent |
| schemas | create (0.8.46) | Sent |
| schemas | edit (0.8.46) | Sent |
| schemas | delete (0.8.46) | Sent |
| apiContracts | create (0.8.46) | Sent |
| apiContracts | edit (0.8.46) | Sent |
| apiContracts | delete (0.8.46) | Sent |
| playbooks | create (0.8.46) | Sent |
| playbooks | edit (0.8.46) | Sent |
| playbooks | delete (0.8.46) | Sent |
| changelog | create (0.8.46) | Sent |
| changelog | edit (0.8.46) | Sent |
| changelog | delete (0.8.46) | Sent |
| savedViews | create (0.8.46) | Sent |
| savedViews | edit (0.8.46) | Sent |
| savedViews | delete (0.8.46) | Sent |
| resources | create (0.8.46) | Sent |
| resources | edit (0.8.46) | Sent |
| resources | delete (0.8.46) | Sent |
| reminders | create (0.8.46) | Sent |
| reminders | edit (0.8.46) | Sent |
| reminders | delete (0.8.46) | Sent |
| sprints | create while planned (0.8.46) | Sent |
| sprints | create already started (0.8.46) | NOT shared yet |
| sprints | edit name, goal, dates while planned (0.8.46) | Sent |
| sprints | start (0.8.54, managers only) | Sent (`startSprint`) |
| sprints | finish (0.8.54, managers only; cards cleared in steps of 90) | Sent (`finishSprint`) |
| sprints | the app's own history entries on an active sprint | Not sent (the server writes its own) |
| sprints | rename or re-date a started sprint | NOT shared yet (fixed by the app too) |
| sprints | delete while planned (0.8.46) | Sent |
| boards (Kanban) | create (0.8.47) | Sent |
| boards (Kanban) | rename, archive, un-archive (0.8.47) | Sent |
| boards (Kanban) | edit columns (0.8.47; a column with cards in it is refused by the server) | Sent |
| boards (Kanban) | delete (0.8.47; refused while cards sit on it) | Sent |
| boards (Kanban) | delete a board, or remove a column, that cards still sit on, in the same edit (0.8.51: the card moves are sent first) | Sent |
| tasks | move a card to another board or column; create a card in a column (0.8.51) | Sent |
| tasks | put in, move between or take out of a planned or the ACTIVE sprint (0.8.53, 0.8.54) | Sent (the server adds the history entry) |
| tasks | put in a finished sprint, or change a sprint that is being finished | NOT shared yet (the cloud refuses it) |
| tasks | set, change or clear the phase or the release (0.8.58) | Sent |
| tasks | change parent | NOT shared yet |
| dependencies (links) | edit type and lag (0.8.47) | Sent |
| dependencies (links) | create, delete | follows the task's "depends on" (Sent there) |
| portfolios | create | NOT shared yet |
| portfolios | edit | NOT shared yet |
| portfolios | delete | NOT shared yet |
| programs | create | NOT shared yet |
| programs | edit | NOT shared yet |
| programs | delete | NOT shared yet |

## Not shared yet, in plain words
- Comments: editing or deleting one (adding works). Time entries: editing or deleting one (adding works).
- Canvas: moving or deleting a comment thread on its own, changing the stacking order list; editing a diagram's nodes or a drawing's points.
- Sprints: starting or finishing one (it also rewrites its tasks). Automations and their history stay on each device on purpose.
- Projects: creating or deleting a project. Automation rules of a project (by design).
- Tasks: removing a field entirely (editing it is fine). Moving several tasks at once is split into single moves by the journal (works).

Ask for each one separately if you need it shared; each needs a new server call and its own approval and test.
