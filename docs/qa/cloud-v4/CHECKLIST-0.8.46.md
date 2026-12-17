# Check for 0.8.46: simple project lists (two DIFFERENT accounts)

Status of this version: Planner-tested only. Nothing counts as working until you have seen it on both devices.

1. A adds a phase, a release and a resource. Within about a minute B sees all three. The Cloud screen on A does NOT say "not shared yet".
2. B edits the release (version and notes) and the phase name. A sees the changes.
3. A and B edit DIFFERENT boxes of the same release at the same time. Afterwards both devices show both changes.
4. A adds a schema, an API contract, a playbook and a changelog entry. B sees them. B deletes one (manager). A sees it gone.
5. A saves a view (filters) on the task list. B sees the saved view.
6. A sets a reminder on a task. B sees it. B marks it done. A sees it done. A deletes the task: the reminder is gone on both.
7. A creates a sprint and renames it. B sees it. B deletes it (while still planned). A sees it gone.
8. A STARTS a sprint. This is NOT shared yet by design: the Cloud screen says so, nothing breaks, B still sees it as planned.
9. A new item appears at the END of its list on both devices. Swapping the order of items is not shared yet (expected).

Write down for each step: as described, not as described, or unclear, and what you saw.
