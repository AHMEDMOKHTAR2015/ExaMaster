# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

ExaMaster (called QuizMaster / QuizMasterPro in the code) is a multi-tenant quiz and homework platform for schools:
a .NET 10 API on SQL Server in `backend/`, and an Angular 20 app in `client/`. This file covers what spans the two.
Read the one for the side you are changing before you change it:

- `backend/CLAUDE.md`: layers, slices, naming, guardrails.
- `backend/src/Services/QuizMaster/CLAUDE.md`: the domain model, tenancy, sign-in, realtime and security rules of the
  one service there is.
- `client/CLAUDE.md`: services, role strategies, the quiz-taking flow, styling, i18n.

## Commands

Run from `backend/`:

```bash
docker compose up -d sqlserver                                  # SQL Server on localhost:1433
dotnet run --project src/Services/QuizMaster/QuizMaster.API     # http://localhost:4401, migrates on start; Swagger at https://localhost:4451/swagger
SeedOptions__DemoSchool=true dotnet run --project src/Services/QuizMaster/QuizMaster.API   # + a demo school
dotnet build QuizMasterPro.sln
dotnet test                                                     # needs Docker: QuizMaster.API.Tests starts its own SQL Server
dotnet test tests/QuizMaster.Domain.Tests                       # no Docker, no database
dotnet test tests/QuizMaster.Domain.Tests --filter "FullyQualifiedName~QuizGraderTests"    # one class (or one test)
bash tests/smoke/smoke.sh                                       # against a running API with the demo school, on a FRESH database
dotnet tool restore                                             # once, for dotnet ef
dotnet ef migrations add Name -p src/Services/QuizMaster/QuizMaster.Persistence -s src/Services/QuizMaster/QuizMaster.API
```

Run from `client/`, with the API already running for `npm start`:

```bash
npm start                                                       # http://localhost:4200, calls http://localhost:4401/api
npm run build                                                   # production build, to dist/ng6-quiz
npm run lint                                                    # must be 0 errors; the 146 warnings are known, add none
npm test -- --watch=false --browsers=ChromeHeadless
npx ng test --include='**/grade-quiz.spec.ts' --watch=false --browsers=ChromeHeadless      # one spec
```

An empty database holds only the platform administrator (`platform@quizmasterpro.local` / `@dminP@$$w0rd` in
Development). The demo school's accounts (`admin@`, `teacher@`, `parent@`, `student@demo-school.local`) use the password
`password`.

`package-lock.json` is written by npm 12, and CI installs npm 12 to read it. Change dependencies with
`npx npm@12 install`; the npm that ships with Node 22 builds a different tree and breaks `npm ci`.

## How a feature crosses the stack

Most features touch both sides, in this order:

1. `QuizMaster.Domain/{Area}`: the rule, as an aggregate method, with a test in `tests/QuizMaster.Domain.Tests`.
2. `QuizMaster.Persistence`: entity configuration and a migration. CI fails on a model change without its migration.
3. `QuizMaster.Application/Features/{Area}/{Operation}/`: command or query, validator, handler. DTOs are in `Dtos/`.
4. `QuizMaster.API/Endpoints/{Area}/{Operation}Endpoint.cs`, **registered by hand** in
   `Endpoints/XEndpointRegistration.cs`. An endpoint missing there is a 404.
5. `client/src/app/services/api/api-models.ts`: the API's shape. Then the mapper beside it, the app's type in `models/`,
   and the service that calls `ApiClient`.
6. The component, with its text in both `en.json` and `ar.json` (`client/src/assets/i18n/`).

No client code is generated from the API: `api-models.ts` is kept in step by hand, and nothing fails to compile when a
DTO changes. Enums travel as their names, over HTTP and on the teaching-room hub.

## Rules written on both sides

Change these together:

| Rule | Backend | Client |
|---|---|---|
| Grading and question weights | `QuizMaster.Domain/Grading` (the one that counts) | `shared/grade-quiz.ts`, `shared/question-scoring.ts` |
| One Time Join lock key (`homework:12`, `teacher:5`, `bank:3`) | `Domain/AttemptLocks/AttemptScope.cs` | `shared/quiz-attempt-scope.ts` |
| SignalR message names | constants in `API/Realtime/*Hub.cs` | `services/realtime/` |
| Size limit of a rich-text field (512 KB) | `Domain/Questions/HtmlText.cs` | `shared/explain-question.ts` |
| Minimum password length | `Features/Accounts/_Shared/PasswordPolicy.cs` | `shared/password-policy.ts` |
| External hosts and scripts (CSP) | `API/Security/SecurityHeadersMiddleware.cs` | `index.html`, anything loaded from another host |

## Invariants that need both sides

- **The server decides; the client displays.** Tenant, roles and permissions are read from the database on every
  request. The client never sends an organization id, and its guards and role strategies only choose what to show: a new
  permission needs its rule in the API as well.
- **No answer reaches a student before grading.** Students load a *sitting* (`SittingDto`), which has no field for an
  answer, and post what they did to `POST /submissions`. Never give a student screen a staff DTO.
- **Error messages are written once, in the API,** for people to read. The client shows `error.message` as it is.
- **Nothing polls.** The server sends a signal and the client re-reads through the API. A count that must stay live needs
  a new signal, not a timer.

## Production

Both sides run as one Azure Web App: the deploy copies `client/dist/ng6-quiz` into the API's `wwwroot`, and
`ClientAppHosting.cs` serves it with its cache headers and the `index.html` fallback. So the production build uses the
relative `/api`, and CORS matters only in development.

- **Every push to `main` deploys** once both CIs pass (`.github/workflows/deploy.yml`), except a push that changes only
  `.md` files. Pull requests run only the CI of the side they change.
- **Migrations run when the app starts**, against the production database. If that fails, the app logs it as critical
  and starts anyway, so `/health` answering does not prove the migration was applied.
- **One instance only.** SignalR groups and the teaching rooms' connection list are in memory.
- One-time Azure setup and the required app settings are in `README.md`.
