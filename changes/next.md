**API 1.2 preview** adds persistent plugin worlds. Compile against the 1.2 kit and set `api-version: '1.2'` when using these additions. Use the [1.2 preview kit](/downloads/Steorra-API-1.2-Plugin-Kit.zip) for 0.2.0 builds or the [1.1 kit](/downloads/Steorra-API-1.1-Plugin-Kit.zip) for 0.1.19. Descriptors for 1.0 and 1.1 continue to load.

### Added | Event | WorldLifecycleEvent

`WorldLifecycleEvent(World world, Action action)`

Listen after a world operation succeeds. `world()` returns the affected `World`. `action()` returns a `WorldLifecycleEvent.Action` value.

- `LOAD` fires after a newly created or reopened world is registered. Opening an already loaded world reuses it.
- `SAVE` fires after an explicit `WorldService.save(world)` finishes. Use this to confirm a requested save.
- `UNLOAD` fires after the final save and close. Read the world's identity here and release cached references.

These are post-operation notifications. Cancelling the event cannot undo the operation. Register the listener before requesting a world during startup.

```java
getContext().listen(WorldLifecycleEvent.class, event -> {
    String name = event.world().name();
    switch (event.action()) {
        case LOAD -> System.out.println("Ready " + name);
        case SAVE -> System.out.println("Saved " + name);
        case UNLOAD -> System.out.println("Closed " + name);
    }
});
```

### Added | Method | PluginContext.worlds()

`WorldService worlds()`

Returns the service for the current plugin. Use it from `onEnable()` to open your worlds. Stored definitions belong to the plugin's data folder, so keep the plugin name stable across upgrades.

```java
var api = getContext();
var worlds = api.worlds();
boolean exists = worlds.stored().stream()
        .anyMatch(d -> d.name().equalsIgnoreCase("arena"));
var ready = exists ? worlds.open("arena")
        : worlds.create("arena", 42L, WorldService.Preset.FLAT);
ready.whenComplete((world, error) -> {
    if (!api.isOpen()) return;
    if (error != null) System.err.println(error.getMessage());
    else System.out.println(world.id());
});
```

### Added | Method | WorldService.create(String name, long seed, Preset preset)

Returns `CompletableFuture<World>`. Choose `OVERWORLD`, `FLAT`, `SURVIVAL_FLAT` or `VOID` from `WorldService.Preset`. A void world needs a platform before players can enter. Duplicate names fail even when the case differs.

World operations can complete inline during initial enable. At runtime, avoid `get()` and `join()` on the tick thread. Use `api.sync(...)` when a continuation needs the tick thread.

### Added | Method | WorldService.createCustom(String name, long seed, String generatorId, BlockPosition spawn, WorldGenerator generator)

Returns `CompletableFuture<World>`. Supply a stable namespaced generator ID and the generator implementation. Rebind the generator when reopening the world after a restart.

### Added | Method | WorldService.open(String name)

`CompletableFuture<World> open(String name, WorldGenerator generator)`

Both overloads return `CompletableFuture<World>`. Use the single argument for a stored preset. Pass a generator for custom terrain. Opening an active definition returns the existing instance.

### Added | Method | WorldService.adoptLegacy(String name, long seed, Preset preset)

Returns `CompletableFuture<World>`. Import an existing MultiWorld definition using its original case-sensitive name and seed. These determine the existing UUID folder. Back up the full world and plugin directories first.

### Added | Method | WorldService.loaded()

`List<World> loaded()` returns the server's currently registered worlds. Use this for a destination picker. Closed worlds stay out of this list.

### Added | Method | WorldService.stored()

`List<WorldService.Definition> stored()` returns this plugin's saved definitions, including closed worlds. Each record exposes `id()`, `name()`, `seed()`, `generator()` and `spawn()`. Use `id()` for stable references.

### Added | Method | WorldService.state(String name)

Returns `WorldService.State`. Handle `ABSENT`, `LOADING`, `READY`, `SAVING`, `CLOSING`, `CLOSED` and `FAILED`. Wait for the operation's future to distinguish a failed request from a world that remains usable.

### Added | Method | WorldService.save(World world)

Returns `CompletableFuture<Void>`. Wait for completion before reporting a successful save. The service flushes terrain writes and persists container data. Failed operations complete exceptionally.

### Added | Method | WorldService.unload(World world)

Returns `CompletableFuture<Void>`. Move players out and release chunk tickets first. Unloading fails for the default world, occupied worlds, pending transfers and active chunk users. Successful unload closes the world and preserves its files.

### Added | Method | World.safeLanding(BlockPosition feet)

Returns `boolean`. Check the player's feet position for support, collision space, heat, unsafe ground and world limits. A successful check describes the current terrain. Travel checks the destination again before committing.

### Added | Method | World.hasChunkUsers()

Returns `boolean`. A retained chunk can keep an empty world active. Use this to explain an unload refusal. The service rechecks at close time.

### Changed | Method | PluginServer.transferPlayer(SteorraPlayer player, World target)

Returns `CompletableFuture<Boolean>`. A cross-dimension move now completes after the client acknowledges it. The server prepares destination chunks and checks the landing first. Cancellation, unsafe terrain, failed loading, timeout or disconnect before commit return `false`. Charge for travel only after `true`.

```java
getContext().server().transferPlayer(player, target)
        .thenAccept(moved -> {
            if (moved) System.out.println("Arrived in " + target.name());
        });
```

### Changed | Event | PlayerWorldChangeEvent

`player()`, `from()` and `to()` identify a proposed move. The existing cancellable hook now runs before destination preparation for ordinary transfers and portal resolution. Use `setCancelled(true)` to deny travel. A listener firing does not guarantee arrival.

```java
getContext().listen(PlayerWorldChangeEvent.class, event -> {
    if (event.to().name().equalsIgnoreCase("maintenance")) {
        event.setCancelled(true);
    }
});
```

### Changed | Method | WorldManager.unload(String name, boolean save)

Direct unload now rejects the default world and worlds with outstanding chunk tickets. Prefer `WorldService.unload(world)` for plugin worlds so player checks, storage flushes and lifecycle events run together.

### Changed | Method | WorldManager.register(World world)

Registration rejects closed instances and case-insensitive name collisions. Resolve the existing instance before registering a replacement.

### Added | Method | World.retainedChunkCount()

Returns `int`. Count distinct chunk positions with at least one ticket. Multiple players sharing the same position count once. Spawn tickets can remain after the last player leaves.

### Changed | Method | PluginContext.worlds() queue limits

The server admits up to 34 world operations across all plugins. Two workers handle preparation and 32 more jobs can queue. Watch for `RejectedExecutionException` on the future and retry later with a limit. This also applies to creating, opening and unloading worlds.
