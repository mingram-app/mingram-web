# Friction log

## `npm ci` fails on a fresh checkout

On the previous `master` lockfile, `npm ci` stopped with "package.json and package-lock.json are in sync" errors (verified: `chokidar@3.6.0`, `glob-parent@5.1.2`, `readdirp@3.6.0` and `picomatch@2.3.2` were missing from the lockfile). Contributors and CI must fall back to `npm install`, which rewrites the lockfile. The lockfile is refreshed together with the `parse5` / `linkedom` bump, but nothing checks that it stays in sync.

## `npm audit --omit=dev` still reports high `domutils` advisories

`domutils` 3.2.2 is pulled in by `linkedom` → `htmlparser2@10` and by `svgtofont` → `cheerio`. No fixed release exists within their declared ranges, so only `npm audit fix --force` (a breaking downgrade of `linkedom`) is offered. Re-check when `htmlparser2` or `linkedom` ships a release depending on `domutils` ≥ 4.1.

## Full `tsc` needs more than the default Node heap

`npm run check:ts` ran out of memory at the default ~2 GB heap in an 8 GB sandbox (verified). Running `node --max-old-space-size=7000 node_modules/typescript/bin/tsc --noEmit` succeeds. The script has no heap setting.
