# Plugin API 1.2 — persistent worlds

Set `api-version: '1.2'` in plugin.yml. API 1.0 and 1.1 descriptors continue to load. Compile against the 1.2 kit with provided scope. The starter in the source tree points at the server Maven artifact, so use the packaged kit when the matching server release is unpublished.

## Create or reopen a world

Each plugin gets a service through `getContext().worlds()`. Use the same plugin name across upgrades. Its data folder name identifies the owner. The registry is shared across plugins, and stored definitions are scoped to the owner.

```java
import com.jaiden.steorra.api.event.WorldLifecycleEvent;
import com.jaiden.steorra.api.plugin.Plugin;
import com.jaiden.steorra.api.world.WorldService;

public final class Arena extends Plugin {
    public Arena() { super("Arena"); }

    @Override public void onEnable() {
        var api = getContext();
        var worlds = api.worlds();
        api.listen(WorldLifecycleEvent.class, event ->
                System.out.println(event.action() + " " + event.world().name()));
        var exists = worlds.stored().stream().anyMatch(d -> d.name().equalsIgnoreCase("arena"));
        var load = exists ? worlds.open("arena")
                : worlds.create("arena", 42L, WorldService.Preset.FLAT);
        load.whenComplete((world, error) -> {
            if (!api.isOpen()) return;
            if (error != null) System.err.println("Arena unavailable " + error);
            else System.out.println("Arena ready " + world.id());
        });
    }
}
```

Use `loaded()` for the current server snapshot and `stored()` for your saved definitions. Each definition has a UUID, name, seed, generator ID and spawn. The service compares names case-insensitively. Choose 1–32 ASCII letters, digits, hyphens or underscores and start with a letter or digit. A world name must be unused. Reopening an active definition returns its existing instance. Creation with a duplicate name fails.

## Terrain and migration

Built-ins include `FLAT`, `SURVIVAL_FLAT`, `OVERWORLD` and `VOID`. The server uses its own block registry, storage, versioned Overworld generation and spawn search. A void world needs a landing platform before travel. Call `world.safeLanding(feet)` when checking a destination and use the existing `api.server().transferPlayer(player, world)` for inter-world travel. The existing cancellable player world change event still applies.

For custom terrain, call `createCustom(name, seed, "example:arena", spawn, generator)`. Pass the same generator implementation to `open(name, generator)` after restart. A `WorldGenerator` must be safe on chunk preparation threads. Use the supplied generation context and chunk. Changing the algorithm can create terrain seams. The definition stores the ID only. If the providing plugin is disabled, existing chunks remain available and generation of missing chunks fails until the plugin binds a generator again. Unload custom worlds before disabling their provider when possible.

Each definition lives in `worlds/<uuid>/plugin-world.properties` beside existing terrain and gameplay data. Back up the entire worlds and plugins directories together while stopped. For existing MultiWorld saves, `adoptLegacy(name, seed, preset)` uses the original case-sensitive name and seed to derive the UUID and reuses the existing folder. Use this only with trusted metadata. Missing folders are possible for never-modified worlds. A different seed can point at a different save. Leave the original metadata intact. Do not configure the same world again in steorra.yml.

## Operations and lifecycle

| Method | Result |
| --- | --- |
| `state(name)` | ABSENT, LOADING, READY, SAVING, CLOSING, CLOSED or FAILED |
| `save(world)` | Snapshots dirty chunks, waits for disk writes and saves building storage. The world stays loaded. |
| `unload(world)` | Flushes the owned world, checks occupancy again, saves gameplay state and closes the provider. The files remain available to reopen. |
| `open(name)` | Opens an existing built-in definition and returns the registered world. |

Only the owner can unload a plugin world. The default world, server-managed worlds, active players, queued transfers and retained chunk tickets block unload. Balance every `retainChunk` with `releaseChunk`. Stop using old object references after unload and obtain the new instance from `open`. A second operation on a busy name fails. A failed creation with no registered world reports FAILED. A refused operation on a loaded world leaves it READY.

During initial plugin enable, requests run inline before the network accepts connections. At runtime, registry changes, snapshot submission, building storage saves and lifecycle notifications run on the tick thread. Terrain preparation and waiting on the provider flush run on workers. The final unload checks and close may still block. Do not call `join()` or `get()` on the tick thread. Runtime futures normally finish on that thread. Immediate validation failures, late continuations and cancellation may run on the calling thread. Use `api.sync` when a continuation needs tick-thread ownership.

At runtime the server admits up to 34 world operations across all plugins. Two workers handle preparation and up to 32 jobs wait in the worker queue. Handle `RejectedExecutionException` by retrying later with a limit. Avoid repeated submissions on the same tick.

Cancelling before commit skips registration or closure. Already queued writes can finish. Disabling the plugin cancels pending futures and leaves registered worlds under server ownership. Reopen stored worlds on enable. Capture the context and check `isOpen()` before sending messages. Inspect the exceptional result to distinguish a rejected request from I/O failure.

Listen for `WorldLifecycleEvent` with actions LOAD, SAVE and UNLOAD. These post-operation notifications apply to service requests, not background autosaves or server shutdown. Reopening an active instance emits no duplicate LOAD. Event cancellation cannot undo completed work. SAVE covers explicit saves. UNLOAD reports a closed instance after its final save.

## MultiWorld 1.1.0

Only operators, console and users with `multiworld.admin` have access. Run `/mw stored`, `/mw unload arena` and `/mw load arena` to manage persistent worlds. Wait for each command to complete before issuing the next one. The plugin auto-opens its built-in definitions on enable. Hiding a world from its picker leaves it loaded. No command deletes terrain.
