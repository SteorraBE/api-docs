# Event coverage

Register listeners with `PluginContext.listen(EventType.class, listener)`. Events run synchronously on the action's thread. `EventBus` dispatches by exact class. A listener can cancel a pre-change event with `setCancelled(true)`; cancellation prevents the associated action. Completion events are notifications and cancellation has no effect. An exception from a listener cancels the event and is logged.

The API classes below are available in `com.jaiden.steorra.api.event`. **Reserved** means the class can be used to compile a plugin, but Steorra does not fire it yet. Plugins must not rely on a reserved event for protection or gameplay rules.

## Player

| Event | Status and current firing point |
| --- | --- |
| `PlayerJoinEvent` | Active, after player initialization |
| `PlayerQuitEvent` | Active before removal and save. Check `serverStopping()` before applying disconnect penalties. If the penalty kills the player, `dropInventory()` requests death loot before removal. |
| `ItemConsumedEvent` | Fires after the player eats food or drinks a potion. `item()` contains one consumed item. Cancellation cannot restore it. |
| `PlayerPvPDamageEvent` | Cancellable before player melee, arrows, Thorns reflection or hostile splashes. `projectile()` includes arrows and potions. `potion()` identifies the splash variant and returns null for other attacks. Use `reflected()` to distinguish Thorns damage. Cancel timed splashes explicitly because their direct damage is already zero. |
| `PlayerPvPHitEvent` | Notification after PvP damage is applied and before a possible death event. Cancelled hits and timed splash applications do not fire it. `projectile()` includes arrows and instant Harming. Use `arrow()` to identify arrows. |
| `PlayerLoginEvent` | Active after authentication. Call `deny(message)` to reject the login with a client message. |
| `PlayerChatEvent` | Active, cancellable and message can be changed, before ordinary chat broadcast |
| `PlayerCommandEvent` | Active, cancellable and command can be changed, before command dispatch |
| `PlayerMoveEvent` | Active, cancellable, after movement validation and before position update |
| `PlayerTeleportEvent` | Active, cancellable, for the built in `/spawn` teleport |
| `PlayerDeathEvent` | Fires after lethal damage. `shouldDropInventory()` initially reflects the inverse of `world.keep-inventory` (default `true`). Override it with `dropInventory()` or `keepInventory()`. The last override wins. Use `disconnect(message)` to disconnect after cleanup. |
| `PlayerRespawnEvent` | Active, after player respawn |
| `PlayerDamageEvent` | Active, cancellable and damage can be changed, before health loss |
| `PlayerHealEvent` | Active, cancellable, before food regeneration heals health |
| `PlayerItemUseEvent` | Active, cancellable, for validated Bedrock item use packets including block use and food |
| `PlayerItemDropEvent` | Active, cancellable, for validated inventory transaction drops |
| `PlayerItemPickupEvent` | Active, cancellable, before a nearby world drop enters player inventory |
| `PlayerArmorChangeEvent` | Active, cancellable, for validated inventory transactions changing armor slots |
| `PlayerWorldChangeEvent` | Cancellable before travel preparation for world commands, plugins and portals. Check `netherPortal()` to identify Nether portal travel. A request does not guarantee arrival. |
| `WorldLifecycleEvent` | Reports a completed plugin world operation. Read `world()` and `action()` for LOAD, SAVE or UNLOAD. Cancellation cannot undo it. |

Movement cancellation corrects the player's position; other actions in the same Bedrock input packet may already have been processed. `PlayerDamageEvent.cause()` is currently a text cause. `PlayerTeleportEvent` does not cover the respawn relocation, which has its own notification.

Plugins can register a `World` through `PluginServer.registerWorld(world)` and request travel with
`PluginServer.transferPlayer(player, world)`. The future reports whether the client request was sent;
the server switches worlds after the Bedrock dimension acknowledgment. Worlds must use distinct
vanilla dimension IDs (0 Overworld, 1 Nether, 2 End) for travel between them. Travel between two
worlds sharing a dimension ID is not supported. Register destination worlds during plugin startup
so saved player locations resolve on reconnect. A destination world uses its own block storage at
`worlds/<world UUID>/building-storage.dat`; the configured default world keeps its existing path.

## Blocks

| Event | Status and current firing point |
| --- | --- |
| `BlockBreakCompleteEvent` | Active, after player mining, creative breaking, or bucket fluid pickup |
| `BlockPlaceCompleteEvent` | Active, after player placement, planting, or bucket fluid placement |
| `BlockExplodeEvent` | Active, cancellable, before a TNT explosion changes blocks |
| `BlockBurnEvent` | Active, cancellable, before scheduled fire destroys a flammable block |
| `BlockSpreadEvent` | Active, cancellable, before scheduled fluid or fire spreads into air |
| `FluidFlowEvent` | Active, cancellable, before scheduled fluid replacement, including water source renewal |
| `BlockPhysicsEvent` | Active, cancellable, before scheduled falling block movement |
| `PlayerSignEditEvent` | Cancellable before saving front text. Check `player()`, `world()` and `position()` for permissions. Compare `before()` and `after()` for newline-separated text. |
| `BlockGrowEvent` | Active, cancellable, before each scheduled crop stage and bone meal application |

The existing `PlayerBlockBreakEvent`, `PlayerBlockPlaceEvent`, and `PlayerBlockInteractEvent` are cancellable pre-change hooks. Completion events fire only after a successful action. Fire currently responds to fire blocks present in the world; player ignition and broader vanilla fire rules are still pending.

## Entities

| Event | Status and current firing point |
| --- | --- |
| `EntitySpawnEvent` | Active, cancellable, before a mob is added |
| `EntityDamageEvent` | Cancellable before a mob loses health. `attackerId()` returns a UUID when available and null otherwise. |
| `EntityDeathEvent` | Active, after lethal mob damage |
| `EntityDespawnEvent` | Active, after mob removal |
| `EntityTargetEvent` | Active, cancellable, when a zombie selects a new player target |
| `EntityExplodeEvent` | Active, cancellable, before primed TNT detonates |
| `PlayerInteractEntityEvent` | Fires for a validated main-hand interaction with a visible, reachable player or mob. `action()` distinguishes `INTERACT`, `ITEM_INTERACT` and `NPC_OPEN` for custom entities. Cancel to prevent built-in feeding. Attacks use the damage events. |
| `PlayerThrowEvent` | Fires for pearls and splash potions. Cancel when `launched()` is false to prevent use. When true, the throw has succeeded and the event is informational. |
| `ProjectileHitEvent` | Active, cancellable, before an arrow, pearl or splash potion hits a block, mob or player |
| `SpawnerSpawnEvent` | Active, cancellable, before a configured mob spawner creates a mob |

Entity events currently cover mobs managed by `MobManager`. The separate `PlayerDamageEvent` and `PlayerDeathEvent` cover player health and death.

TNT is now a separate primed entity. Its fuse lasts 80 ticks, is saved with building storage, and can be triggered by flint and steel, nearby fire, or another explosion. `EntityExplodeEvent` fires first; cancelling it stops the explosion. `BlockExplodeEvent` fires with the proposed affected block positions; cancelling it stops block destruction and explosion damage. TNT explosion block resistance and damage are initial approximations of Bedrock behavior. Creepers and other explosive entities do not fire these events yet.

Bows draw on item use and fire arrows on release. Survival shots wear the bow and require an arrow. Infinity preserves that arrow. Arrows use gravity, air drag and water drag. Cancelling `ProjectileHitEvent` lets the shot continue to the next collision. Arrows disappear on impact or after 1,200 ticks. Embedded arrows and pickup are unimplemented. Arrows, pearls and splash potions share a server limit of 256 active projectiles.

Mob spawners now run while a player is within 16 blocks. They try up to four spawns after an initial 20 tick delay and then wait 200–800 ticks. A local cap of six mobs of the configured type and a global cap of 128 mobs apply. `SpawnerSpawnEvent` includes the spawner and proposed spawn coordinates; cancellation skips that attempt. The default configured mob is zombie. Steorra currently supports zombie, cow, and chicken spawner types. Spawner settings and remaining delay persist in building storage. The client does not yet receive a rotating mob block entity display, and imported spawner block entity NBT is not read.

## Inventory

| Event | Status and current firing point |
| --- | --- |
| `InventoryOpenEvent` | Active, cancellable, before a personal or block container opens |
| `InventoryCloseEvent` | Active, when a personal or block container closes |
| `InventoryTransactionEvent` | Active, cancellable, after transaction validation and before changes commit |
| `InventoryPickupEvent` | Active, cancellable, before a nearby world drop enters player inventory |
| `InventoryMoveItemEvent` | Active, cancellable, for transfers between player inventory slots in a validated transaction |
| `HopperTransferEvent` | Cancellable before a hopper push, pull or loose item pickup. Use `action()`, `world()`, `source()`, `destination()` and `item()` to check both ends of a transfer. For `PICKUP`, the source is the block above the hopper. |
| `ItemCraftEvent` | Active, cancellable, for validated crafting output transactions |
| `ItemConsumeEvent` | Cancellable before eating food or drinking a potion. Use `ItemConsumedEvent` to observe success. |

`InventoryTransactionEvent.before()` and `after()` describe the player's active inventory; they do not include chest contents or armor slots. The more specific inventory events run after transaction validation and before commit. `InventoryPickupEvent` and `PlayerItemPickupEvent` describe the same pickup at different API levels. `InventoryMoveItemEvent` currently covers direct player slot transfers, not container automation or every possible transaction shape.
