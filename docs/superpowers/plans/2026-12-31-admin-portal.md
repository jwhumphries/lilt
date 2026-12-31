# Admin portal and storage limits: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: superpowers:executing-plans, inline.

**Goal:** `/admin` for one admin (traffic, users, usage, sign-up switch) and
limits on what is stored and written.

**Architecture:** Limits are checked inside the repository's write transactions,
from a `Limits` value on `Repo`. Visits are counted in memory and written once a
minute. The admin routes sit behind `RequireAdmin`, which answers like an unknown
route. The page is its own lazy chunk.

**Tech stack:** Go, Echo v5, GORM/SQLite, React 19, TanStack Query, plain SVG.

**Spec:** `docs/superpowers/specs/2026-12-31-admin-portal-design.md`

## Global constraints

- Limits, answers and messages: the tables in the spec. Server messages keep the
  house style: lower case, no full stop, "problem: what to do".
- Only `internal/repository` imports gorm. No new dependencies. Few comments.
- No admin route returns a title, text, scratchpad, description or tag.
- `LILT_ADMIN_EMAIL` never appears in `fly.toml` or any other file with a value.
- No bun or node on the host: frontend checks run in the app-base-dev image.

## Review focus

- A save refused in the middle of a conflict still answers 409, not a limit.
- Repeating a create with the same `clientKey` at the limit returns the document.
- Deleting an account must not give back the site's writing or sign-ups for today.
- Documents from before the upgrade count towards stored text.
- An admin who changes to an address not yet confirmed keeps, then loses, access.

### Task 1: Limits in the repository

Files: create `internal/repository/limits.go`, `limits_test.go`,
`internal/model/usage.go`; modify `documents.go`, `tags.go`, `users.go`,
`repository.go`, `sessions.go`, `internal/model/document.go`.

Produces:
- `type AccountLimits struct{Documents int; StoredBytes, DayBytes int64}`
- `type Limits struct{Confirmed, Unconfirmed AccountLimits; Tags, DaySignups int; DatabaseBytes, DayBytes, MinWrite int64}`,
  `DefaultLimits`, field `Repo.Limits`
- `type LimitError struct{Reason LimitReason; Max int64; Unconfirmed bool}`, reasons
  `LimitDocuments, LimitStored, LimitTags, LimitDay, LimitSiteDay, LimitSiteFull`;
  `ErrSignupsClosed`
- `(r *Repo) SignupsAllowed(ctx) (bool, error)`, `SignupsOpen(ctx) (bool, error)`,
  `SetSignupsOpen(ctx, bool) error`
- models `SiteDay{Day, Visits, Visitors, Signups, Bytes}`, `UserDay{UserID, Day,
  Saves, Bytes}`, `Setting{Name, Value}`, `Document.Size`

- [ ] Tests first: each limit just under, at and over; growing refused and
  shrinking allowed at a size limit; shrinking refused at a day limit; deleting
  always allowed; day limits free again the next day; 20 parallel creates with
  room for 5 make 5 (file database); conflict before limit; `clientKey` repeat;
  deleted account gives nothing back; old documents get a size on opening;
  sign-ups stop at the day's number, at a full site and by the switch, which
  survives reopening; purge drops `user_days` older than 400 days.
- [ ] Watch them fail, implement, `go test ./internal/repository` passes, commit.

### Task 2: Limits in the API

Files: `internal/handlers/{errors,documents,account,signin,api}.go`, tests in
`internal/handlers/limits_test.go`; `cmd/lilt/server.go`.

- [ ] Tests: status and message for every `LimitReason` as in the spec; 403 for a
  closed sign-up; `/api/features` follows `SignupsAllowed`; 31st quick change is
  429, reads are not limited; with mail off the unconfirmed limits do not apply.
- [ ] Implement: `rateLimit(rate, burst, key)`; `API.SignupsOpen` stays as the outer
  lock. Commit.

### Task 3: Counting visits

Files: create `internal/handlers/visits.go`, `visits_test.go`,
`internal/repository/usage.go`, `usage_test.go`; modify `cmd/lilt/server.go`.

Produces: POST `/api/visit`; `(a *API) FlushVisits(ctx) error`;
`Repo.AddVisits(ctx, day string, visits, visitors int) error`;
`Repo.MarkActive(ctx, userID uint) error`.

- [ ] Tests: counts a visit and a first visit; always 204, also for bad bodies and
  over the rate limit, which is separate from the sign-in one; the admin is not
  counted but is active; nothing is written before a flush; a failed flush keeps
  the counts.
- [ ] Implement, flush every minute and on shutdown. Commit.

### Task 4: Admin routes

Files: create `internal/handlers/admin.go`, `admin_test.go`; modify `config.go`,
`me.go`, `signin.go`, `passkeys.go`, `usage.go`.

Produces JSON:
- stats `{users:{total,new,active}, visitorsToday, days:[{day,visits,visitors,signups}],
  storage:{used,limit}, written:{used,limit}, signups:{open,locked,today,limit}}`;
  `days` ends today and starts at the first counted day, at most 30 back
- users `[{id,email,emailVerified,createdAt,lastActive|null,activeDays,documents,words,bytes}]`
- user JSON gains `admin`

- [ ] Tests: the access table (signed out, other user, unconfirmed admin address,
  no setting, admin in other letter case); numbers for a known set of rows; no
  document text in either answer; the switch, locked is 409; `admin` in every
  answer that has a user; config rejects a value that is not an address.
- [ ] Implement, commit.

### Task 5: The editor says why

Files: `frontend/src/storage/documentStore.ts`, `commands/documents.ts`,
`components/documents/problems.ts`, `hooks/useStartPage.ts`, their tests.

- [ ] Tests: 429 and 503 from Lilt show `Not saved yet: <reason>. Your text is kept
  in this browser.` and are retried; 502 without a body is still "Offline";
  New document, Duplicate and the browser draft show the reason.
- [ ] Implement, commit.

### Task 6: The page and the visit sender

Files: create `frontend/src/api/{admin,visit}.ts`, `pages/AdminRoute.tsx`,
`components/admin/{Admin,DayChart,SignupSwitch,UserTable}.tsx`, tests; modify
`App.tsx`, `main.tsx`, `api/types.ts`, `commands/account.ts`.

- [ ] Tests: others see "Page not found" and nothing is requested; "Admin" in the
  palette for the admin only; numbers, charts with arrow keys and a table for
  screen readers; sorting; the switch, its failure and its locked state; a visit
  is sent once per load and again on a new day, `first` once a day.
- [ ] Implement, commit.

### Task 7: Finish

- [ ] SPEC.md; load test over many users, with backup growth against counted
  bytes; look at the page in a browser, light, dark and narrow; existing browser
  suites; `dagger check`; one fresh reviewer; fixes; pull request.
