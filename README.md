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
