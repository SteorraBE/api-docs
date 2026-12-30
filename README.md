# Steorra Plugin API 1.2

[Live documentation](https://api-docs-xi.vercel.app/) · [Plugins](https://api-docs-xi.vercel.app/plugins/) · [Timings viewer](https://api-docs-xi.vercel.app/timings/)

## Deploy on Vercel

Import [SteorraBE/api-docs](https://github.com/SteorraBE/api-docs) into Vercel. Leave Root Directory at the repository root (`.`). For the standalone ZIP, extract it first and use the directory containing `vercel.json` as the project root.

Choose the Other preset, leave the build command empty, and deploy. The configuration serves the prebuilt `public` directory at the domain root. Keep the API kits and JARs in `public/downloads` alongside their license. The static documentation works without credentials. Enable plugin submissions and staff reviews using the setup below.

See [Vercel build settings](https://vercel.com/docs/builds/configure-a-build).

## Plugin directory setup

The [plugin directory](https://api-docs-xi.vercel.app/plugins/) uses the Node.js function in `api/plugins.js`. Deploy the repository root, including `api/` and `public/`. A static preview shows the layout and form with submissions disabled.

1. [Register a GitHub OAuth app](https://github.com/settings/applications/new) with homepage `https://api-docs-xi.vercel.app` and callback `https://api-docs-xi.vercel.app/api/plugins/`. Keep the trailing slash on the callback. Use the same production domain throughout.
2. Create a dedicated [Upstash Redis database](https://console.upstash.com/). Use its REST URL and read/write REST token. Keep eviction disabled to retain reviews.
3. In Vercel, open the project settings and add the following production environment variables. Keep credentials out of source control, frontend assets and chat.
4. Redeploy and sign in from Plugins. Check that the owner sees the **Staff** tab. Test a submission with a separate account. Check visibility while signed out before and after approval.

| Variable | Value |
| --- | --- |
| `PLUGIN_SITE_ORIGIN` | `https://api-docs-xi.vercel.app` without a trailing slash |
| `PLUGIN_OWNER_ID` | Your numeric GitHub user ID |
| `PLUGIN_STAFF_IDS` | Optional comma-separated numeric GitHub user IDs |
| `GITHUB_CLIENT_ID` | GitHub OAuth app client ID |
| `GITHUB_CLIENT_SECRET` | GitHub OAuth app secret |
| `UPSTASH_REDIS_REST_URL` | Dedicated database REST URL |
| `UPSTASH_REDIS_REST_TOKEN` | Dedicated database REST token |

Find the numeric `id` at `https://api.github.com/users/USERNAME`. Update the staff allowlist and redeploy to grant or revoke access. Roles are checked server-side on each request. Both staff and owner can approve, reject and unpublish. Any signed-in GitHub user can submit. Sessions expire after eight hours. The function uses the GitHub token to identify the user and stores only the user ID and login in the session.

### Browsing projects and profiles

Use **Discover** for plugins and **Creators** for profiles. Press `/` to search or `Ctrl+K` to search the docs. The address bar keeps the active search, category, API, sort, layout and results page so you can share a filtered view. Search terms are included in copied links. A filtered card opens the matching version. The **Saved** tab uses local browser storage on this device. Bookmarks survive sign-out and do not sync across devices.

Open a project to view its overview, supported API versions, tagged source, JAR and approval dates. The Installation tab includes setup steps and a copyable checksum when available. The submission form previews the listing and overview as you type. Overviews accept up to 1,200 characters of Markdown, including headings, lists, emphasis, HTTP(S) links and fenced code blocks. Raw HTML and embedded images are disabled. Paragraphs starting with a slash still display as copyable commands. Short descriptions stay plain text. Select a version to share its link. To update your own project, choose **Submit new version** and provide another GitHub Releases JAR from the same repository. Staff review the new submission separately.

Sign in and select your handle to edit your display name and short bio. The site stores these fields in Redis under your GitHub user ID. It displays unreviewed profile text alongside your GitHub handle and avatar. A profile is public only while it has at least one approved release. Your private submissions and review notes stay out of the public profile.

For a local design preview, serve the public folder on localhost and open `/plugins/?preview=1`. This shows labeled sample listings when the API is unconfigured. Downloads and sign-in are disabled in the preview.

### Staff dashboard

Open [Staff](https://api-docs-xi.vercel.app/plugins/#staff) after signing in with an allowlisted account. The owner and staff have the same moderation controls. Manage membership through the Vercel allowlist.

- **Review queue** shows pending releases oldest first. Inspect the source, release asset, version history and any comparison with the currently approved tag.
- **Published** lets you unpublish one version at a time. Other approved versions remain available.
- **Profiles** lists submitters with published projects. Hide or restore custom names and bios with a private reason. The latest decision remains visible to staff. The GitHub identity, avatar and projects stay visible. Editing hidden text does not restore it.
- **History** shows reviewed releases with their decision timeline. Search by project, handle, repository, tag or reviewer and filter by status.

Decision messages are visible to the submitter. Private notes are visible to staff only. Each release allows up to 20 private notes of up to 240 characters. If another reviewer changes a release, refresh and read the latest decision before acting.

For an isolated demo on a local static server, open `/plugins/?preview=1#staff`. Changes in this preview live only in the current page and reset on reload. The demo requires an unconfigured API and a loopback hostname.

### Reviewing releases

Open the tagged source and release, check the submitter, inspect the code, and verify the JAR and API version before approving. Anyone can submit a public release. The submitter may differ from the original author. The service checks the release asset ID and available digest again when approving. Direct GitHub links can change after approval. Prefer immutable releases and compare the downloaded file against the displayed digest. The service does not scan or execute uploaded code.

Rejections and removals need a reason that the submitter can read. Approved releases appear immediately after refresh. Each version has its own review decision. Approved versions from the same GitHub user ID, repository and plugin name share one project page. The most recently approved release appears first. To replace a release at the same URL, unpublish it before resubmission. The service retains review history and limits the directory to 1,000 total submissions including archived decisions. Each user has 12 submission attempts per hour. GitHub public API rate limits also apply.

## Shared reports

For automatic report loading, set `timings-viewer-url` in the server’s `steorra.yml` to the full viewer address, such as `https://api-docs-xi.vercel.app/timings/`, then restart Steorra. `/timings paste` uploads the report to mclo.gs and returns the viewer URL with `?id=` and the paste ID. Anyone with that link can read the report while the paste is available. For private analysis, use `/timings report` and paste the text manually.

## Local preview

From the project root containing `vercel.json`, run `python -m http.server 8136 --bind 127.0.0.1 --directory public` and visit http://127.0.0.1:8136/. Use HTTP so root-relative links and search work.

## Edit and rebuild

Use Python 3.11 or later. Edit guides in `guides.py`, templates in `build.py`, and assets in `public/assets`. From this repository run

```sh
python -m pip install -r requirements.txt
python build.py
```

This uses the checked-in API index, event notes and plugin kit. Commit the generated `public/` files with your changes. The deployment ZIP is written to `dist/`.

## Refresh from SteorraBE

Clone [SteorraBE](https://github.com/SteorraBE/SteorraBE) and [Network](https://github.com/SteorraBE/Network) as sibling directories. Check out the server tag and the Network commit listed in its `build.json`. Build the server with JDK 21. Run `python build.py --refresh --server ../SteorraBE` from the docs checkout, replacing the path if needed. This updates the symbols, converter palette, plugin downloads and site. Maintain `events.md` and `worlds.md` here. Use `--refresh-api` to skip the converter refresh. Review removed types for obsolete reference pages before publishing.

## World converter

The [converter](public/converter/index.html) runs in a dedicated browser worker. Serve `public/` over HTTP and visit `/converter/`. World data stays on the user's device. The converter exports Overworld terrain and a suggested spawn. Review the output report for substitutions and skipped data before installing a world.

The Java reader supports raw and compressed Anvil regions, including legacy block IDs and both packed and padded palettes. The Bedrock reader follows the active LevelDB manifest, reads table files and journals and resolves each subchunk by sequence number. It supports [Bedrock subchunk formats 8 and 9](https://team-lodestone.github.io/Documentation/Bedrock/LevelDB_Output_Array_Formats/Subchunk_Format). See the [LevelDB table format](https://github.com/google/leveldb/blob/main/doc/table_format.md) for the underlying storage layout.

The server refresh also runs `ExportPalette.java` to export Steorra's registered block states. Browser assets include [fflate 0.8.2](https://github.com/101arrowz/fflate) and legacy Java block mappings from [PrismarineJS minecraft-data](https://github.com/PrismarineJS/minecraft-data). The corresponding licenses are bundled under `public/assets/converter/`.

## API changes

Create or edit `changes/next.md` for unreleased plugin changes. Use `changes/1.2.0.md` as an example for a published version. Run `python build.py` to regenerate the Changes page, navigation and search index. The page uses these local notes and requires no GitHub connection.

Use `## Commands` or another topic heading to group changes. Start entries with `### Added | Event | ItemConsumedEvent`. Older files without topics are grouped under Plugin API. The first field accepts Added, Changed, Removed or Existing. The second field supplies the category filter. Keep the third field stable to preserve links. Explain the behaviour, timing, failure conditions and migration steps.

For searchable declarations, save the new rows from the release's `symbols.tsv` compared with the previous tag in `changes/<version>.tsv`, omitting the package column. Generate both indexes using the same ApiIndex doclet. Append the exact owner as the fourth heading field on one entry per owner, such as `### Added | Method | CommandNode.of | CommandNode`. The build checks that each owner appears exactly once. Describe removals and behavioural changes in the Markdown even when no new signature exists.
