# Friction log

## `npm ci` fails on a fresh checkout

`npm ci` stops with "package.json and package-lock.json are in sync" errors (verified: `chokidar@3.6.0`, `glob-parent@5.1.2`, `readdirp@3.6.0` and `picomatch@2.3.2` are missing from `package-lock.json`). Contributors and CI must fall back to `npm install`, which rewrites the lockfile, and nothing checks that the lockfile stays in sync.

## `npm audit --omit=dev` reports high `parse5` and `domutils` advisories

`parse5` 8.0.x, and `domutils` through `linkedom` → `htmlparser2@10` and `svgtofont` → `cheerio`, are reported. Bumping `parse5` to 8.1.1 and `linkedom` to 0.18.15 (verified) makes the Cloudflare Pages build fail: the `lazy-entity-tables` plugin in `vite.config.ts` patches exact source strings inside `node_modules/parse5` and `node_modules/linkedom/node_modules/dom-serializer/node_modules/entities`, and those strings no longer match ("expected one match ... found 0 / found 2"). The versions stay pinned until the plugin is updated together with the bump; no fixed `domutils` release exists within the declared ranges of its dependents.

## Full `tsc` needs more than the default Node heap

`npm run check:ts` ran out of memory at the default ~2 GB heap in an 8 GB sandbox (verified). Running `node --max-old-space-size=7000 node_modules/typescript/bin/tsc --noEmit` succeeds. The script has no heap setting.
