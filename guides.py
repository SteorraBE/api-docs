from pathlib import Path
from zipfile import ZipFile

with ZipFile(Path(__file__).parent/'public/downloads/Steorra-API-1.2-Plugin-Kit.zip') as kit:
    starter='Steorra-API-1.2-Plugin-Kit/src/main/'
    example=kit.read(starter+'java/com/example/myplugin/MyPlugin.java').decode('utf8').replace('\r\n','\n')
    descriptor=kit.read(starter+'resources/plugin.yml').decode('utf8').replace('\r\n','\n')
groups=[
 ('Getting started',[('','Overview','compass'),('quickstart','Quickstart','rocket'),('structure','Project structure','folder-tree'),('lifecycle','Plugin lifecycle','refresh-cw')]),
 ('Core concepts',[('commands','Commands','square-terminal'),('events','Events','zap'),('permissions','Permissions','shield-check'),('tasks','Scheduling','clock-3'),('dependencies','Dependencies','puzzle')]),
 ('Game features',[('players','Players & worlds','earth'),('worlds','Persistent worlds','layers'),('items','Items & blocks','box'),('entities','Entities','rabbit'),('screens','Inventories & forms','panels-top-left'),('data','Persistent data','database')]),
 ('Resources',[('reference','API reference','book-open'),('examples','Examples','code-xml'),('migration','Migration to 1.2','layers')])]
guides={
'worlds':('Create, reopen and unload worlds with API 1.2.',Path('worlds.md').read_text(encoding='utf8').split('\n',1)[1]),
'quickstart':('Start with the Java 21 kit and run your first command on a local Steorra server.', '''Use the [Steorra v1.2.2](https://github.com/SteorraBE/SteorraBE/releases/tag/v1.2.2) kit for Bedrock 1.26.70 (protocol 2259). Keep `api-version` at `1.2` in `plugin.yml`. The [v1.2.2 additions](/changes/#v1.2.2) require the matching server release. For v0.1.19 use the [API 1.1 kit](/downloads/Steorra-API-1.1-Plugin-Kit.zip) or [1.1 JAR](/downloads/steorra-api-1.1.jar).

If your plugin supports an older server, compile against the oldest version you support.

| Server | Plugin kit | API additions |
| --- | --- | --- |
| [v1.2.2 (latest)](/changes/#v1.2.2) | [v1.2.2 kit](/downloads/Steorra-API-1.2-Plugin-Kit.zip) | Typed commands, temporary effects and consumption notifications |
| [v1.2.1](/changes/#v1.2.1) | [v1.2.1 kit](https://github.com/SteorraBE/SteorraBE/releases/download/v1.2.1/Steorra-API-1.2-Plugin-Kit.zip) | Player interactions with entities |
| [v1.2.0](/changes/#v1.2.0) | [v1.2.0 kit](https://github.com/SteorraBE/SteorraBE/releases/download/v1.2.0/Steorra-API-1.2-Plugin-Kit.zip) | Persistent plugin worlds |

## 1. Open the starter
[Download the plugin kit](/downloads/Steorra-API-1.2-Plugin-Kit.zip) and extract it. Open the folder containing `pom.xml` in IntelliJ IDEA. Set the project SDK and Maven runner to JDK 21, then reload the Maven project.

The kit includes a local Maven repository with the API and its sources. Leave the dependency scope set to `provided` so the server supplies the classes at runtime. Maven may download its standard build plugins on the first build.

## 2. Check the descriptor
Open `src/main/resources/plugin.yml`. The value of `main` must match the package and class in your Java file.

```yaml
'''+descriptor+'''```

## 3. Build and install
Run this in the folder that contains `pom.xml`.

```bash
mvn package
```

Copy `target/my-plugin-1.0.0.jar` into the server's `plugins/` folder. Start or restart Steorra. Look for `Loaded plugin: MyPlugin` in the console.

## 4. Try the command
Enter `hello` in the console to see the API version. Join with a Bedrock client and run `/hello` to open the greeting menu. After selecting a greeting, the plugin stores your choice by UUID.

[Read the complete example](/examples/) or [add a command](/commands/).

> If the plugin fails to load, check the server's API version, confirm that `plugin.yml` is at the root of the built JAR, and remove any duplicate copy of the same plugin.'''),
'structure':('Keep your plugin descriptor, code and runtime data in the right places.', '''## Starter layout
```text
my-plugin/
├── pom.xml
├── repo/
├── src/main/
│   ├── java/com/example/myplugin/MyPlugin.java
│   └── resources/plugin.yml
└── target/my-plugin-1.0.0.jar
```

Maven compiles your Java classes and puts resources at the root of the JAR. Keep `repo/` beside the kit's POM. Only the built plugin JAR goes in the server's `plugins/` folder.

## Rename a plugin
Change the package declaration, class name, constructor and `super("MyPlugin")` together. Update `name` and `main` in the descriptor. Choose a simple name containing letters, numbers, underscores or hyphens. The plugin name also determines its data folder.

## Use an existing project
For an IntelliJ project without Maven, [download the compile JAR](/downloads/steorra-api-1.2.jar) and add it as a provided library. In a Maven project, use the kit's `repo/` and copy its repository declaration into your POM. The Maven version identifies the kit build (`1.2.2`). The descriptor identifies the API version (`1.2`).

```xml
<dependency>
    <groupId>com.jaiden.steorra</groupId>
    <artifactId>steorra-api</artifactId>
    <version>1.2.2</version>
    <scope>provided</scope>
</dependency>
```

## Runtime files
Use `getContext().dataFolder()` for plugin-specific files. Keep writable data outside the JAR so upgrades preserve it. See [persistent data](/data/).'''),
'lifecycle':('A plugin has an initialization phase, a running phase and a cleanup phase.', '''## Enable a plugin
Extend [Plugin](/reference/Plugin/) with a public no-argument constructor. Pass your plugin name to `super`. Steorra binds [PluginContext](/reference/PluginContext/) before `onLoad()`. Wait until then to call `getContext()`.

| Hook | Responsibilities |
| --- | --- |
| `onLoad()` | Read configuration and prepare local state. |
| `onEnable()` | Register listeners, permissions, commands and native items. |
| `onTick()` | Run small pieces of work on the server tick thread. |
| `onDisable()` | Stop work that relies on the running server. |

## Release resources
Context registrations return a [PluginRegistration](/reference/PluginRegistration/). Call `close()` to unregister early. Use `onClose` to release resources that you manage yourself.

```java
var api = getContext();
var cache = new java.util.concurrent.ConcurrentHashMap<String, String>();
api.onClose(cache::clear);
```

On disable, the context cancels outstanding tasks and screens, removes registrations in reverse order, removes owned entities and flushes metadata. Required dependencies stay available until their consumers disable.

## Observe lifecycle changes
[PluginLifecycleEvent](/reference/PluginLifecycleEvent/) reports enabled, disabling and failed stages. These notifications cannot veto the change. A failed dependency prevents its required consumers from starting.'''),
'commands':('Register a command, read its arguments and reply to the sender.', '''## Register a command
Place this inside `onEnable()`. Import `CommandNode` and `CommandContext` from `com.jaiden.steorra.api.command`.

```java
var api = getContext();
api.permission("example.online", true);
api.command(new CommandNode("online", "Show the player count", "example.online") {
    @Override public void execute(CommandContext context) {
        int count = api.server().onlinePlayers().size();
        context.getSender().sendMessage("Online players: " + count);
    }
});
```

Players enter `/online`. Console users enter `online`. Use a unique command label. Registration rejects a label or alias already in use.

## Handle input
[CommandContext](/reference/CommandContext/) supplies `getArgs()` and `getSender()`. Arguments exclude the command name. Check array length before indexing. Override `getUsage()` if the command accepts arguments.

## Typed arguments and selectors

For Steorra 1.2.2, import `CommandNode`, `CommandOverload`, `CommandParameter` and `CommandTargets` from `com.jaiden.steorra.api.command`. Add this inside `onEnable()`. Run `/whois @s` in game or `whois Alice` in the console.

```java
var target = CommandParameter.required("target", CommandParameter.Type.PLAYER);
getContext().permission("example.whois", true);
getContext().command(CommandNode.of("whois", "Show a player's name", "example.whois",
    java.util.List.of(new CommandOverload(target)), context -> {
        var sender = context.getSender();
        try {
            var player = CommandTargets.online(sender).single(context.argument("target"));
            sender.sendMessage(player.username());
        } catch (IllegalArgumentException error) {
            sender.sendMessage(error.getMessage());
        }
    }));
```

A `PLAYER` parameter captures the argument. [CommandTargets](/reference/CommandTargets/) resolves it against connected, initialized players. Use `select()` for multiple matches. The `@s` selector needs a player sender.

Put required arguments before optional ones and give each a unique name. A `TEXT` argument takes all remaining words and must come last. A `POSITION` takes three coordinates. Resolve it with [CommandContext](/reference/CommandContext/).`position()` using the sender's origin, yaw and pitch.

## Player-only commands
A console [CommandSender](/reference/CommandSender/) has a null `playerId()`. Check that ID before looking up an online player. A player may leave before an asynchronous action completes. See the [welcome menu](/examples/) for both paths.'''),
'events':('React to server activity and decide which player actions should proceed.', '''## Register a listener
Import [PlayerChatEvent](/reference/PlayerChatEvent/) from `com.jaiden.steorra.api.event`. This listener prevents one exact message from reaching chat.

```java
var api = getContext();
api.listen(PlayerChatEvent.class, event -> {
    if (event.message().equalsIgnoreCase("blocked")) {
        event.setCancelled(true);
    }
});
```

## Understand dispatch
[EventBus](/reference/EventBus/) dispatches by exact event class. A listener executes synchronously on the calling thread, which may be a network thread. Keep it short. Once a listener cancels an event, a later listener cannot undo that cancellation.

## Pick the right event
| Before an action | After or during an action |
| --- | --- |
| [PlayerLoginEvent](/reference/PlayerLoginEvent/) can deny entry. | [PlayerJoinEvent](/reference/PlayerJoinEvent/) signals initialization. |
| [PlayerBlockPlaceEvent](/reference/PlayerBlockPlaceEvent/) can reject edits. | [BlockPlaceCompleteEvent](/reference/BlockPlaceCompleteEvent/) reports completed edits. |
| [PlayerBlockBreakEvent](/reference/PlayerBlockBreakEvent/) can prevent a break. | [BlockBreakCompleteEvent](/reference/BlockBreakCompleteEvent/) describes the removed block. |

Cancellation has no effect on completion notifications. [Browse all event classes](/reference/#event).

## Consumption and combat in 1.2.2

Cancel [ItemConsumeEvent](/reference/ItemConsumeEvent/) to prevent consumption. Listen to [ItemConsumedEvent](/reference/ItemConsumedEvent/) to count successful uses. This example runs after the inventory change. Import `com.jaiden.steorra.api.event.ItemConsumedEvent`.

```java
getContext().listen(ItemConsumedEvent.class, event -> {
    var player = event.player();
    System.out.println(player.username() + " consumed material " + event.item().materialIndex());
});
```

[PlayerPvPDamageEvent](/reference/PlayerPvPDamageEvent/) exposes `reflected()` for Thorns damage before a hit. After a hit, use [PlayerPvPHitEvent](/reference/PlayerPvPHitEvent/).`arrow()` to separate arrows from instant Harming potions. For damage to a mob, [EntityDamageEvent](/reference/EntityDamageEvent/).`attackerId()` can be null.

## World lifecycle in 1.2
[WorldLifecycleEvent](/reference/WorldLifecycleEvent/) reports successful service operations. Read `action()` for `LOAD`, `SAVE` or `UNLOAD`. Use [PlayerWorldChangeEvent](/reference/PlayerWorldChangeEvent/) to cancel a travel request before preparation. [See the listener example](/changes/#v1.2.0-worldlifecycleevent).

## New in 1.1
Use [PlayerGameModeChangeEvent](/reference/PlayerGameModeChangeEvent/) and [PlayerHotbarChangeEvent](/reference/PlayerHotbarChangeEvent/) to intercept changes. Cancelling [PlayerScreenSelectEvent](/reference/PlayerScreenSelectEvent/) suppresses a selection result. [CustomBlockEvent](/reference/CustomBlockEvent/) reports placement and removal.'''),
'permissions':('Set a default for a plugin action and let administrators override it per account.', '''## Declare a node
Use a lowercase, dotted identifier. The `steorra.` namespace is reserved. A default of `false` limits access to operators and accounts with an explicit grant.

```java
var api = getContext();
api.permission("example.rewards", false);
```

Pass the same node to [CommandNode](/reference/CommandNode/) for automatic checks. For a non-command action, call `api.server().hasPermission(player, "example.rewards")` immediately before the action.

## Manage access
From the server console, replace `123` with the player's Xbox ID. You can also use the name of an online player.

```text
permission grant xuid:123 example.rewards
permission list xuid:123
permission deny xuid:123 example.rewards
permission unset xuid:123 example.rewards
```

Operators have full access. For other players, an exact account rule wins over a wildcard such as `example.*`. The plugin default applies if no rule matches. Removing a registration drops its default while account overrides persist.'''),
'tasks':('Keep slow work away from the tick thread and return results safely.', '''## Run on a later tick
A tick delay counts completed server ticks. At 20 TPS, a delay of 20 ticks takes about one second.

```java
var api = getContext();
var pending = api.later(() -> api.server().broadcast("Ready!"), 20);
```

Call `pending.cancel(false)` if the action becomes unnecessary. Use `sync(Runnable)` to queue work without a tick delay.

## Return a result
For a file read, use `supplyAsync`. Keep the result handler off live game state until you submit work back to the scheduler.

```java
var api = getContext();
var file = api.dataFolder().resolve("motd.txt");
api.supplyAsync(() -> java.nio.file.Files.readString(file))
    .thenAccept(text -> {
        if (api.isOpen()) api.sync(() -> api.server().broadcast(text.strip()));
    })
    .exceptionally(error -> {
        System.err.println(error.getMessage());
        return null;
    });
```

## Repeating work
`repeatAsync(task, 20)` runs on the worker pool at a fixed interval of 1,000 ms. Worker intervals use 50 ms per tick. They can drift from game ticks under load.

> Never wait on a future from a command, event listener or tick. Cancellation is cooperative. Check for interruption in long-running tasks.'''),
'dependencies':('Load providers before their consumers and keep optional integrations independent.', '''## Declare dependencies
Use exact descriptor names. These names are examples and require corresponding plugin JARs.

```yaml
name: Rewards
main: example.Rewards
version: 1.0.0
api-version: '1.2'
dependencies: [Economy]
optional-dependencies: [Chat]
```

Missing, cyclic or failed required dependencies prevent the consumer from enabling. Optional dependencies load first when possible. If optional dependencies form a cycle, one side may be unavailable at startup.

## Look up a provider
```java
var api = getContext();
var economy = api.dependency("Economy").orElseThrow();
api.dependency("Chat").ifPresent(chat -> System.out.println(chat.getName()));
```

Compile against a provider's public interfaces separately. Steorra exposes classes from declared, enabled providers through their class loaders. Avoid bundling a second copy of a provider's classes. Keep optional integration types out of mandatory initialization paths.'''),
'players':('Find online players, transfer them between worlds and show a sidebar.', '''## Work with online players
[PluginServer](/reference/PluginServer/) provides online player snapshots and lookups by UUID. Use the player's UUID for persistent identifiers. This is a simple welcome sidebar.

```java
var api = getContext();
api.listen(PlayerJoinEvent.class, event -> {
    var joined = event.player();
    api.server().showSidebar(joined.uniqueId(),
        new Sidebar("Welcome", List.of(joined.username(), joined.world().name())));
});
```

A [Sidebar](/reference/Sidebar/) has a nonblank title and up to 15 lines. Call `clearSidebar(player.uniqueId())` when it's no longer needed.

## Temporary effects in 1.2.2

Use a distinct source key for each feature. With an online `player` and `com.jaiden.steorra.api.player.TemporaryEffects` imported, grant Speed II while a player is inside a course.

```java
player.temporaryEffects().replace("myplugin:course",
    java.util.Map.of(TemporaryEffects.Type.SPEED, 2));
```

When the player leaves, call `player.temporaryEffects().replace("myplugin:course", java.util.Map.of())`. Also remove the source on plugin shutdown. [TemporaryEffects](/reference/TemporaryEffects/) accepts levels 1 through 4 and uses the highest active level for each type. Calling `clear()` removes every source, including those owned by other plugins.

## Change worlds
Look up the destination with `api.server().world("arena")` just before the transfer. Handle an empty result if the world is unavailable. The server manages the lifetime of each [World](/reference/World/). Leave it open when your plugin finishes using it.

Pass the destination to [transferPlayer](/reference/PluginServer/#transferPlayer) and check the boolean result of the returned future. The server calls [WorldManager.isRegistered](/reference/WorldManager/#isRegistered) for you. If the world was unloaded and replaced, a transfer using the old reference resolves to `false` even when the replacement has the same UUID. Look up the world again before retrying.

## World rules
Read `world.rules()` for the border radius, daylight and weather cycles, fire ticks, fall damage and natural regeneration. Changes through `world.setRules(...)` affect the whole world. Apply changes on the tick thread. See [WorldRules](/reference/WorldRules/).'''),
'items':('Build item stacks and give ordinary blocks a persistent plugin identity.', '''## Give a reward
Use [ItemBuilder](/reference/ItemBuilder/) from `com.jaiden.steorra.api.item`. This example assumes an online `player` and an enabled plugin context named `api`.

```java
var reward = ItemBuilder.of("minecraft:diamond")
    .name("Season reward")
    .lore(List.of("Season 1"))
    .glow(true)
    .newUniqueId()
    .build();
api.server().giveItem(player, reward).thenAccept(left -> {
    if (left.count() > 0) System.out.println("Reward did not fit");
});
```

Check the returned remainder before marking a reward as delivered. A unique instance ID limits the stack to one.

## Register a native item
Register during enable, before the native item registry freezes. Use a unique namespace for the item ID. The generated resource pack uses a placeholder texture. Restart the server to change definitions.

```java
api.registerItem("example:token", "minecraft:diamond", 16);
var token = ItemBuilder.of("minecraft:diamond").customId("example:token").build();
```

## Define a custom block
```java
var ore = api.registerBlock("example:ore", "minecraft:stone");
var stack = ore.item().name("Sky ore").build();
```

[CustomBlock](/reference/CustomBlock/) uses its base block's appearance and mechanics. The plugin stores identity by world and position. Use `ore.matches(world, position)` to distinguish it from ordinary stone. Removing the block clears the marker.

`ore.place(world, position)` requires air inside the border. Check protection rules first because this is a direct plugin edit. Drops follow the base material unless you customize them.'''),
'entities':('Spawn a plugin-controlled actor and handle movement, health and removal.', '''## Define and spawn
Use [PluginEntity.Type](/reference/PluginEntity.Type/) to pair a namespaced identifier with a supported appearance and maximum health. This example uses a loaded world named `world`.

```java
var type = new PluginEntity.Type("example:guard", "minecraft:zombie", 75);
api.spawn(type, world, 4.5f, 65f, 4.5f).ifPresent(entity -> {
    api.later(() -> entity.move(5.5f, 65f, 4.5f, 90f), 20);
    api.later(entity::close, 1200);
});
```

Spawn returns an empty result if there is no valid standing position in a loaded chunk or a spawn listener cancels the action. Movement also validates the position and world border.

## Control behavior
Choose `minecraft:cow`, `minecraft:chicken` or `minecraft:zombie`. Set maximum health from 1 to 2,048. The appearance supplies a model and size. Your plugin controls movement and behavior. Custom actors have no automatic breeding, vanilla AI or default loot.

## Observe and remove
Read `entity.state()` for current health, coordinates and yaw. The result is empty after removal. Listen to [EntityDamageEvent](/reference/EntityDamageEvent/) and filter by `entityType()` for your custom ID. Entities are transient. Closing the context removes any remaining actors.'''),
'screens':('Collect a button choice or open a 27-slot inventory for one or more players.', '''## Open a form
Use [PluginScreen.Form](/reference/PluginScreen.Form/) with a title, body and one to 64 buttons. The future returns an optional zero-based index.

```java
var menu = new PluginScreen.Form("Travel", "Choose a destination", List.of("Spawn", "Home"));
api.show(player, menu).thenAccept(choice -> choice.ifPresent(index ->
    api.server().sendMessage(player.uniqueId(), menu.buttons().get(index))));
```

A dismissed or unavailable screen returns an empty result. Wait for the current screen to close before opening another. The server ignores replies for a different form ID.

## Show a chest menu
Pass a nearby, unpaired chest position. The displayed inventory is separate from the chest's physical contents.

```java
var menu = new CustomInventory(true);
menu.set(4, ItemBuilder.of("minecraft:diamond").name("Rewards").build());
api.show(player, new PluginScreen.Chest(position, menu))
    .thenAccept(choice -> choice.ifPresent(slot ->
        api.server().sendMessage(player.uniqueId(), "Selected slot " + slot)));
```

## Editable inventories
Pass `false` to [CustomInventory](/reference/CustomInventory/) to allow transfers. Share the same inventory object across viewers. Transfers use the server's normal transaction checks. Closing an editable inventory returns an empty result.

> Editable contents live in memory. Save important items before shutdown. The underlying chest never receives these items automatically.'''),
'data':('Keep plugin state across restarts without writing your own file format.', '''## Save a value
[PluginData](/reference/PluginData/) stores strings under your plugin's data folder. Use a player UUID in each key so a name change preserves the association.

```java
var data = api.data();
String key = "greeting." + player.uniqueId();
data.put(key, "Welcome back");
String message = data.get(key).orElse("Welcome");
api.server().sendMessage(player.uniqueId(), message);
```

## Manage storage
`get` returns an optional string. Use `remove` to delete a key and `snapshot` for an immutable copy. Keys must be nonblank and at most 256 characters. Values can contain up to 65,536 characters. Reserve the `block.` prefix for custom block identity.

## Durability
Metadata flushes on autosave, backup and disable. Call `flush()` when you must persist a change sooner. It performs file I/O. For larger datasets use `api.dataFolder()` with a storage format suited to the data. The file is `plugins/<name>/metadata.properties`.'''),
'migration':('Move a plugin from API 1.0 or 1.1 to the API 1.2.', '''## Check compatibility
Steorra 1.2.2 accepts `1.0`, `1.1` and `1.2`. Steorra 0.1.19 rejects a 1.2 descriptor. Omitting `api-version` selects `1.0`. Unsupported versions fail before the plugin class is initialized. A plugin's own `version` is independent of the API version.

## Upgrade a project
1. Compile against [the 1.2 kit](/downloads/Steorra-API-1.2-Plugin-Kit.zip) with Java 21.
2. Set `api-version: '1.2'` in the plugin descriptor.
3. Declare providers that share classes with your plugin. Mark nonessential integrations as optional.
4. Move task and registration ownership into [PluginContext](/reference/PluginContext/).
5. Test startup, disable and a clean restart with the plugins you depend on.

## World lifecycle and travel
Use [WorldService](/reference/WorldService/) instead of opening provider files in your plugin. Keep the same plugin name. For a legacy MultiWorld save use its exact original name, seed and preset with `adoptLegacy`. Reopen definitions on enable and release references after `UNLOAD`. See the [complete example](/worlds/).

Wait for `transferPlayer` to return true before charging players. A cancelled move, failed preparation, timeout or unsafe destination returns false. A full world queue fails the operation exceptionally. Retry later with a limit.

## Server data
Stop the old server and archive the whole installation first. Format 13 player records preserve potion durations. Earlier builds cannot open them. To roll back, stop the server and restore the full old snapshot into an empty directory.

## Earlier entry points
Explore [forms and inventories](/screens/), [custom actors](/entities/), [block identities](/items/), [metadata](/data/) and [permission defaults](/permissions/). Native item definitions are fixed at startup. Restart after changing them.'''),
'examples':('Build a welcome menu that remembers each player’s last selection.', '''## Complete plugin
The example is included in the [downloadable kit](/downloads/Steorra-API-1.2-Plugin-Kit.zip). Run `/hello` in game to choose a greeting, or `hello` in the console to check the API version.

```java
'''+example+'''```

## Plugin descriptor
Save this as `src/main/resources/plugin.yml`.

```yaml
'''+descriptor+'''```

## More examples
- [Register a player count command](/commands/)
- [Listen for a chat message](/events/)
- [Display a welcome sidebar](/players/)
- [Build a read-only rewards menu](/screens/)
- [Spawn and move a guard](/entities/)
- [Read a file asynchronously](/tasks/)''')}
