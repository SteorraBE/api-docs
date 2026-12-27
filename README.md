# Steorra Plugin API 1.1

[Live documentation](https://api-docs-xi.vercel.app/) · [Timings viewer](https://api-docs-xi.vercel.app/timings/)

## Deploy on Vercel

Import [SteorraBE/api-docs](https://github.com/SteorraBE/api-docs) into Vercel. Leave Root Directory at the repository root (`.`). For the standalone ZIP, extract it first and use the directory containing `vercel.json` as the project root.

Choose the Other preset, leave the build command empty, and deploy. The configuration serves the prebuilt `public` directory at the domain root. Keep both files in `public/downloads` alongside their license. No secrets, database, or server process are required.

See [Vercel build settings](https://vercel.com/docs/builds/configure-a-build).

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

Clone [SteorraBE](https://github.com/SteorraBE/SteorraBE) with its Network submodule and build it with JDK 21. Run `python build.py --refresh --server ../SteorraBE` from the docs checkout, replacing the path if needed. This updates the symbols, event notes, plugin downloads and site. Review removed types for obsolete reference pages before publishing.

## World converter

The [converter](public/converter/index.html) runs in a dedicated browser worker. Serve `public/` over HTTP and visit `/converter/`. World data stays on the user's device. The converter exports Overworld terrain and a suggested spawn. Review the output report for substitutions and skipped data before installing a world.

The Java reader supports raw and compressed Anvil regions, including legacy block IDs and both packed and padded palettes. The Bedrock reader follows the active LevelDB manifest, reads table files and journals and resolves each subchunk by sequence number. It supports [Bedrock subchunk formats 8 and 9](https://team-lodestone.github.io/Documentation/Bedrock/LevelDB_Output_Array_Formats/Subchunk_Format). See the [LevelDB table format](https://github.com/google/leveldb/blob/main/doc/table_format.md) for the underlying storage layout.

The server refresh also runs `ExportPalette.java` to export Steorra's registered block states. Browser assets include [fflate 0.8.2](https://github.com/101arrowz/fflate) and legacy Java block mappings from [PrismarineJS minecraft-data](https://github.com/PrismarineJS/minecraft-data). The corresponding licenses are bundled under `public/assets/converter/`.
