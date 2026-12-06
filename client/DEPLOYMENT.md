# Deployment

The app and its API (`../backend`) are deployed together, to one Azure Web App: the API serves the built app from its
`wwwroot`, next to `/api` and `/hubs`. It is one origin, so `environment.prod.ts` uses the relative `/api`. The one-time
Azure setup and the app settings the API needs are in the [root README](../README.md#deploying).

## How a release happens

Every push to `main` runs `.github/workflows/deploy.yml`, except a push that changes only `.md` files. It runs both CIs,
builds the app, publishes the API with `dist/ng6-quiz` in its `wwwroot`, wakes the Web App, deploys, and waits for
`/health` to answer. A pull request that touches `client/` runs `client-ci.yml` only: lint, unit tests, production build.

Database migrations run when the API starts. If they fail, the API logs it as critical and starts anyway, so after a
release with a migration check the Web App's log stream, not only `/health`.

Tests run under the `ChromeHeadlessCI` launcher in `src/karma.conf.js`; plain `ChromeHeadless` cannot start its sandbox
on a GitHub runner. The workflows install npm 12 because `package-lock.json` is produced by npm 12 and npm 10 builds a
different tree from it — regenerate the lock with `npx npm@12 install`, not an older npm.

## How the app is served

`ClientAppHosting.cs` in the API answers any path that is not a file, `/api` or `/hubs` with `index.html` — the app is a
SPA with client-side routing, so anything else would 404 on a page refresh. Caching is split three ways because only some
of the output is content-hashed:

| Path | Cache-Control | Why |
|---|---|---|
| `*.js`, `*.css` at the root, `media/**` | `public, max-age=31536000, immutable` | Hashed by the esbuild builder — a change is always a new URL |
| `assets/**` and everything else | `no-cache` | Copied verbatim with stable names; a translation fix must appear without a rename |
| `index.html` | `no-cache, no-store` | Names the current hashed bundles; caching it pins users to an old deploy |

## Starting a new environment

A new database holds only the platform administrator, and only if `PlatformAdministratorOptions__Password` was set before
the first start. The platform administrator creates each school (Platform console → New organization), whose
administrator signs in with the password shown once and builds the school: structure, teachers, families, quizzes. The
same console's Admin password rescues a school whose only administrator forgot theirs.

## Local development

Run the API locally (see the README): the development build points at `http://localhost:4401/api`. An empty database
starts with only the platform administrator (`platform@quizmasterpro.local` / `@dminP@$$w0rd`); the demo school is
opt-in (`SeedOptions__DemoSchool=true`). Nothing local can touch production data.

In production the API creates the platform administrator on first start only if `PlatformAdministratorOptions__Password`
is set (and `__Email`, if not the default). Set it from a secret, sign in, and change the password.

## Pre-deploy checklist

```bash
npm run lint                                          # must be 0 errors
npm test -- --watch=false --browsers=ChromeHeadless
npm run build                                         # must be warning-free
```

and, in `../backend`, `dotnet test` (needs Docker) and `tests/smoke/smoke.sh` against a freshly seeded database.

## Known risks

**No staging environment.** A second API + database for rehearsing releases is the real fix.

**Backups are the database's.** Azure SQL Database takes them automatically, but keeps them 7 days by default: check that
the retention is long enough, and try a restore before you need one.

**Mobile numbers are unique platform-wide.** `EmailBuilder` builds `{mobile}@mobile.local` sign-in emails without a
school namespace, so the second school to register a given number is refused. Namespacing it needs the school known *at
sign-in* (a picker or per-school addresses) and would change existing accounts' sign-in, so it is a migration.

**No end-to-end test.** Nothing automated exercises sign-in → take quiz → see result in a browser (the Angular 6
Protractor scaffold was removed: Protractor is end-of-life); the backend's smoke suite covers the API side of it.

**~146 accessibility lint warnings.** Real findings — labels not associated with inputs, click handlers on
non-focusable elements. They are warnings so new work can be gated now; the count is the tracker. Don't add more.
