The following addition is planned for Steorra 1.2.1. Compile against the matching plugin API JAR. The released 1.2.0 kit does not contain this event.

### Added | Event | PlayerInteractEntityEvent

`PlayerInteractEntityEvent(SteorraPlayer player, long targetRuntimeId, String entityType, Action action, int slot, int itemId)`

Listen for main-hand interactions after Steorra verifies the selected slot, target visibility and reach. Use `player()`, `targetRuntimeId()` and `entityType()` to identify the interaction. The runtime ID is temporary. Use `slot()` and `itemId()` to inspect the held item.

- `INTERACT` covers ordinary entity use.
- `ITEM_INTERACT` covers using an item on an entity.
- `NPC_OPEN` covers opening a custom entity through the NPC interaction packet.

Call `setCancelled(true)` to prevent built-in feeding. Attacks continue to use damage events.
