# Check for 0.8.47: Kanban boards and dependency links (two DIFFERENT accounts)

Status of this version: Planner-tested only. Nothing counts as working until you have seen it on both devices.

1. A creates a new Kanban board. Within about a minute B sees it. The Cloud screen on A does NOT say "not shared yet".
2. B renames the board. A sees the new name. A tries to rename another board to the same name in other letters (for example "Roadmap" and "roadmap"): it is refused with a clear message.
3. A archives the board. B sees it archived. B un-archives it. A sees it active again.
4. A adds a column, renames a column, moves a column. B sees the same columns. B removes an EMPTY column. A sees it gone.
5. A card sits in a column: removing that column is NOT allowed for now (the app keeps it on the device and says so).
6. A deletes an empty board. B sees it gone. The main board cannot be deleted.
7. Move a card to another board or column: this is NOT shared yet by design. The Cloud screen says so (no red conflict). The other device still shows the card where it was.
8. Link two tasks (task depends on another). Both devices show the link. A changes the link type (for example finish-to-start to start-to-start) and the lag. B sees both.
9. A changes the type and B changes the lag at the same time. Afterwards both devices show BOTH changes.

Write down for each step: as described, not as described, or unclear, and what you saw.
