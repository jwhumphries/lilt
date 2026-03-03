# Code Review Fixes Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Fix all bugs and issues identified in the comprehensive code review across CI, backend, frontend, and dev environment.

**Architecture:** Targeted fixes across the full stack — no new features, just correctness, security, and reliability improvements. Each task is a self-contained fix that can be committed independently.

**Tech Stack:** Rails 8 API, React/TypeScript SPA, Dagger CI, Docker Compose

---

### Task 1: Fix `authenticate_request!` missing return (Critical — Backend)

**Files:**
- Modify: `api/app/controllers/application_controller.rb:19`

**Step 1: Write the fix**

Change line 19 from:
```ruby
render_unauthorized unless @current_user
```
to:
```ruby
return render_unauthorized unless @current_user
```

**Step 2: Run tests to verify nothing breaks**

Run: `cd api && bundle exec rspec spec/requests/`
Expected: All request specs pass (the existing specs already test unauthorized access patterns).

**Step 3: Commit**

```
fix: add missing return in authenticate_request!

Without the return, controller actions execute after rendering 401,
causing DoubleRenderError or nil-user operations.
```

---

### Task 2: Delete conflicting `api/.github/` directory (Critical — CI)

**Files:**
- Delete: `api/.github/workflows/ci.yml`
- Delete: `api/.github/dependabot.yml`

**Step 1: Remove the directory**

```bash
git rm -r api/.github/
```

**Step 2: Verify root CI is unaffected**

```bash
cat .github/workflows/ci.yml  # should still exist
```

**Step 3: Commit**

```
fix: remove conflicting api/.github/ CI workflow

Rails-generated workflow references non-existent actions/checkout@v6
and runs in parallel with the real Dagger-based CI pipeline.
Dependabot config also points to wrong directory. Renovate handles
dependency updates at the root level.
```

---

### Task 3: Align Dagger SDK version with engine version (Critical — CI)

**Files:**
- Modify: `dagger.json:3`

The `go.mod` SDK is at `v0.19.11` and CI uses `v0.20.0`. Since upgrading the Go SDK requires running `dagger develop` (which regenerates code), the simpler fix is to downgrade `dagger.json` and `ci.yml` to match the SDK.

**Step 1: Update dagger.json**

Change `engineVersion` from `"v0.20.0"` to `"v0.19.11"`.

**Step 2: Update ci.yml**

Change all three `version: '0.20.0'` entries to `version: '0.19.11'` (lines 21, 35, 44).

**Step 3: Commit**

```
fix: align Dagger engine version with SDK (v0.19.11)

dagger.json said v0.20.0 but go.mod SDK is v0.19.11.
The mismatch causes module load failures.
```

---

### Task 4: Add ID validation to `lines#reorder` (Critical — Backend)

**Files:**
- Modify: `api/app/controllers/api/v1/lines_controller.rb:32-43`

**Step 1: Add validation**

Add the same pre-flight check that `stanzas#reorder` has. After line 36 (`end`), before the transaction block, add:

```ruby
expected = @stanza.lines.pluck(:id).to_set
unless ids.length == expected.size && ids.map(&:to_i).to_set == expected
  return render json: { error: 'ids must contain exactly the stanza line IDs' },
                status: :unprocessable_content
end
```

Also optimize the transaction body to avoid N+1 selects by using a pre-loaded map:

```ruby
line_map = @stanza.lines.index_by(&:id)
ActiveRecord::Base.transaction do
  ids.each_with_index do |id, index|
    line_map[id.to_i].update!(position: index + 1)
  end
end
```

**Step 2: Run tests**

Run: `cd api && bundle exec rspec spec/requests/api/v1/lines_spec.rb`
Expected: PASS

**Step 3: Commit**

```
fix: validate line IDs in reorder and eliminate N+1 queries

Without validation, submitting a subset of IDs corrupts positions.
Also replaces per-item find with a pre-loaded map.
```

---

### Task 5: Optimize `stanzas#reorder` to eliminate N+1 queries (High — Backend)

**Files:**
- Modify: `api/app/controllers/api/v1/stanzas_controller.rb:43-47`

**Step 1: Replace find-per-item with pre-loaded map**

```ruby
stanza_map = @document.stanzas.index_by(&:id)
ActiveRecord::Base.transaction do
  ids.each_with_index do |id, index|
    stanza_map[id.to_i].update!(position: index + 1)
  end
end
```

**Step 2: Move render outside transaction in `duplicate`**

```ruby
def duplicate
  new_stanza = ActiveRecord::Base.transaction do
    s = @stanza.dup
    s.position = @document.stanzas.maximum(:position).to_i + 1
    s.save!
    copy_lines(@stanza, s)
    s
  end
  render json: { stanza: StanzaBlueprint.render_as_hash(new_stanza) }, status: :created
rescue ActiveRecord::RecordInvalid => e
  render json: { errors: e.record.errors.full_messages }, status: :unprocessable_content
end
```

**Step 3: Run tests**

Run: `cd api && bundle exec rspec spec/requests/api/v1/stanzas_spec.rb`
Expected: PASS

**Step 4: Commit**

```
fix: eliminate N+1 in stanzas#reorder and move render out of transaction
```

---

### Task 6: Add `:logout` to skip_before_action (High — Backend)

**Files:**
- Modify: `api/app/controllers/api/v1/auth_controller.rb:8-9`

**Step 1: Add :logout to the skip list**

Change:
```ruby
skip_before_action :authenticate_request!,
                   only: %i[signup login omniauth_callback refresh exchange]
```
to:
```ruby
skip_before_action :authenticate_request!,
                   only: %i[signup login omniauth_callback refresh exchange logout]
```

**Step 2: Run tests**

Run: `cd api && bundle exec rspec spec/requests/api/v1/auth_spec.rb`
Expected: PASS

**Step 3: Commit**

```
fix: allow logout without valid access token

Users with expired tokens couldn't log out, leaving the refresh
cookie permanently in the browser.
```

---

### Task 7: Enable `force_ssl` in production (High — Backend)

**Files:**
- Modify: `api/config/environments/production.rb:23-30`

**Step 1: Uncomment SSL config**

```ruby
# Assume all access to the app is happening through a SSL-terminating reverse proxy.
config.assume_ssl = true

# Force all access to the app over SSL, use Strict-Transport-Security, and use secure cookies.
config.force_ssl = true

# Skip http-to-https redirect for the default health check endpoint.
config.ssl_options = { redirect: { exclude: ->(request) { request.path == "/up" } } }
```

**Step 2: Commit**

```
fix: enable force_ssl in production

Without this, JWT access tokens are transmitted in plaintext.
```

---

### Task 8: Fix `refreshToken` to use non-intercepted client (Critical — Frontend)

**Files:**
- Modify: `client/src/api/client.ts:19` (export refreshClient)
- Modify: `client/src/api/auth.ts:27-28`

**Step 1: Export refreshClient from client.ts**

Change line 19:
```ts
const refreshClient = axios.create({baseURL: '/api/v1', withCredentials: true});
```
to:
```ts
export const refreshClient = axios.create({baseURL: '/api/v1', withCredentials: true});
```

**Step 2: Update auth.ts to use refreshClient**

Change:
```ts
export const refreshToken = (): Promise<AuthResponse> =>
  client.post('/auth/refresh').then(r => r.data);
```
to:
```ts
export const refreshToken = (): Promise<AuthResponse> =>
  refreshClient.post('/auth/refresh').then(r => r.data);
```

Update the import at the top:
```ts
import client, {refreshClient} from './client';
```

**Step 3: Run tests**

Run: `cd client && bun run test --run`
Expected: PASS

**Step 4: Commit**

```
fix: use non-intercepted client for refreshToken

Using the intercepted client caused a double refresh request on cold
start when the cookie was expired.
```

---

### Task 9: Guard against findIndex returning -1 in editorStore (Critical — Frontend)

**Files:**
- Modify: `client/src/store/editorStore.ts:74-76` and `167-169`

**Step 1: Fix addLine**

Change:
```ts
if (afterLineId !== undefined) {
  const idx = lines.findIndex(l => l.id === afterLineId);
  lines.splice(idx + 1, 0, line);
}
```
to:
```ts
if (afterLineId !== undefined) {
  const idx = lines.findIndex(l => l.id === afterLineId);
  if (idx === -1) lines.push(line);
  else lines.splice(idx + 1, 0, line);
}
```

**Step 2: Fix moveLineToStanza**

Change:
```ts
if (afterLineId !== undefined) {
  const idx = lines.findIndex(l => l.id === afterLineId);
  lines.splice(idx + 1, 0, moved);
}
```
to:
```ts
if (afterLineId !== undefined) {
  const idx = lines.findIndex(l => l.id === afterLineId);
  if (idx === -1) lines.push(moved);
  else lines.splice(idx + 1, 0, moved);
}
```

**Step 3: Run tests**

Run: `cd client && bun run test --run`
Expected: PASS

**Step 4: Commit**

```
fix: guard against findIndex -1 in addLine and moveLineToStanza

When afterLineId wasn't found, splice(0, 0, line) inserted at the
beginning instead of appending to the end.
```

---

### Task 10: Fix handleLogout to call API logout endpoint (High — Frontend)

**Files:**
- Modify: `client/src/pages/DocumentsPage.tsx:3,45-48`

**Step 1: Import logout and update handler**

Add `logout` to the import on line 3. The `deleteDocument` import stays:
```ts
import {listDocuments, createDocument, deleteDocument} from '../api/documents';
```

Add a new import:
```ts
import {logout} from '../api/auth';
```

Change handleLogout:
```ts
const handleLogout = async () => {
  try {
    await logout();
  } finally {
    clearAuth();
    void navigate('/login');
  }
};
```

**Step 2: Fix the listDocuments error handling in useEffect**

Change:
```ts
useEffect(() => {
  void listDocuments()
    .then(r => setDocuments(r.documents))
    .finally(() => setLoading(false));
}, []);
```
to:
```ts
useEffect(() => {
  void listDocuments()
    .then(r => setDocuments(r.documents))
    .catch(() => setError('Failed to load documents. Please try again.'))
    .finally(() => setLoading(false));
}, []);
```

**Step 3: Run tests**

Run: `cd client && bun run test --run`
Expected: PASS (may need to update DocumentsPage.test.tsx mock)

**Step 4: Commit**

```
fix: call logout API on sign out and handle document list errors

Without the API call, the refresh cookie persisted and silently
re-authenticated the user on next visit. Also surfaces load errors
instead of showing an empty state.
```

---

### Task 11: Add error handling to StanzaBlock.handleDeleteStanza (High — Frontend)

**Files:**
- Modify: `client/src/components/editor/StanzaBlock.tsx:51-54`

**Step 1: Add try/catch**

Change:
```ts
const handleDeleteStanza = async () => {
  await deleteStanza(documentId, stanza.id);
  removeStanza(stanza.id);
};
```
to:
```ts
const handleDeleteStanza = async () => {
  try {
    await deleteStanza(documentId, stanza.id);
    removeStanza(stanza.id);
  } catch {
    // API failure — stanza not removed from local state, UI stays consistent.
  }
};
```

**Step 2: Commit**

```
fix: add error handling to handleDeleteStanza

Without try/catch, a failed API call left the stanza removed from
local state but still on the server.
```

---

### Task 12: Add cancellation to AnalyzeMode useEffect (High — Frontend)

**Files:**
- Modify: `client/src/components/editor/AnalyzeMode.tsx:79-101`

**Step 1: Add cancelled flag**

Change:
```ts
useEffect(() => {
  if (!document) return;

  const unique = new Set<string>();
  for (const stanza of document.stanzas) {
    for (const line of stanza.lines) {
      for (const word of line.content.split(/\s+/).filter(Boolean)) {
        unique.add(word.toLowerCase());
      }
    }
  }

  if (unique.size === 0) return;

  setLoading(true);
  void analyzeWords([...unique])
    .then(({words}) => {
      setPhonetics(words);
      const {scheme, colors} = computeRhymeScheme(document.stanzas, words);
      setRhymeScheme(scheme, colors);
    })
    .finally(() => setLoading(false));
}, [document, setPhonetics, setRhymeScheme, setLoading]);
```
to:
```ts
useEffect(() => {
  if (!document) return;

  const unique = new Set<string>();
  for (const stanza of document.stanzas) {
    for (const line of stanza.lines) {
      for (const word of line.content.split(/\s+/).filter(Boolean)) {
        unique.add(word.toLowerCase());
      }
    }
  }

  if (unique.size === 0) return;

  let cancelled = false;
  setLoading(true);
  void analyzeWords([...unique])
    .then(({words}) => {
      if (cancelled) return;
      setPhonetics(words);
      const {scheme, colors} = computeRhymeScheme(document.stanzas, words);
      setRhymeScheme(scheme, colors);
    })
    .finally(() => {
      if (!cancelled) setLoading(false);
    });
  return () => {
    cancelled = true;
  };
}, [document, setPhonetics, setRhymeScheme, setLoading]);
```

**Step 2: Run tests**

Run: `cd client && bun run test --run`
Expected: PASS

**Step 3: Commit**

```
fix: cancel stale analyzeWords request on unmount

Without cancellation, navigating away from Analyze mode could write
stale phonetics data to the store.
```

---

### Task 13: Add error handling to WriteMode.handleNewStanza (High — Frontend)

**Files:**
- Modify: `client/src/components/editor/WriteMode.tsx:9-18`

**Step 1: Add try/catch**

Change:
```ts
const handleNewStanza = async () => {
  const {stanza} = await createStanza(document.id);
  const {line} = await createLine(document.id, stanza.id);
  addStanza({...stanza, lines: [line]});
  setTimeout(() => {
    window.document
      .querySelector<HTMLTextAreaElement>(`[data-line-id="${line.id}"]`)
      ?.focus();
  }, 0);
};
```
to:
```ts
const handleNewStanza = async () => {
  try {
    const {stanza} = await createStanza(document.id);
    const {line} = await createLine(document.id, stanza.id);
    addStanza({...stanza, lines: [line]});
    setTimeout(() => {
      window.document
        .querySelector<HTMLTextAreaElement>(`[data-line-id="${line.id}"]`)
        ?.focus();
    }, 0);
  } catch {
    // API failure — stanza may have been created on server without a line.
    // Next document load will reconcile state.
  }
};
```

**Step 2: Commit**

```
fix: add error handling to handleNewStanza
```

---

### Task 14: Fix SortableStanza label to use array index (High — Frontend)

**Files:**
- Modify: `client/src/components/editor/SortableStanza.tsx:12-14,44`
- Modify: `client/src/components/editor/ReorderMode.tsx:125-127`

**Step 1: Add index prop to SortableStanza**

Change the Props interface:
```ts
interface Props {
  stanza: Stanza;
  index: number;
}
```

Change the component signature:
```ts
export default function SortableStanza({stanza, index}: Props) {
```

Change the label:
```ts
{stanza.title ?? `Stanza ${index + 1}`}
```

**Step 2: Pass index from ReorderMode**

Change:
```tsx
{document.stanzas.map(stanza => (
  <SortableStanza key={stanza.id} stanza={stanza} />
))}
```
to:
```tsx
{document.stanzas.map((stanza, idx) => (
  <SortableStanza key={stanza.id} stanza={stanza} index={idx} />
))}
```

**Step 3: Run tests**

Run: `cd client && bun run test --run`
Expected: PASS

**Step 4: Commit**

```
fix: use array index for stanza label instead of server position

After drag-reorder, stanza.position wasn't updated locally, so labels
showed the old position numbers.
```

---

### Task 15: Fix FixClient to export full directory (High — CI)

**Files:**
- Modify: `.dagger/main.go:90`
- Modify: `justfile:14`

**Step 1: Fix main.go**

Change:
```go
Directory("/app/src")
```
to:
```go
Directory("/app")
```

**Step 2: Fix justfile**

Change:
```
dagger call fix-client --source . export --path ./client/src
```
to:
```
dagger call fix-client --source . export --path ./client
```

**Step 3: Commit**

```
fix: export full client directory from FixClient

Only exporting src/ silently dropped ESLint fixes to config files.
```

---

### Task 16: Fix Dockerfile COPY vendor line (High — CI)

**Files:**
- Modify: `api/Dockerfile:39`

**Step 1: Remove the vendor COPY**

The project doesn't use bundle vendoring. The `vendor/` directory only contains a `.keep` file. Under strict BuildKit mode (`check=error=true`), `COPY vendor/* ./vendor/` will fail if vendor is empty on the Docker context (which it will be since `.keep` is empty and the glob may not match).

Change lines 38-40 from:
```dockerfile
# Install application gems
COPY vendor/* ./vendor/
COPY Gemfile Gemfile.lock ./
```
to:
```dockerfile
# Install application gems
COPY Gemfile Gemfile.lock ./
```

**Step 2: Commit**

```
fix: remove COPY vendor/* from Dockerfile

The project doesn't use bundle vendoring. This line fails under
strict BuildKit mode when vendor/ is empty.
```

---

### Task 17: Fix Renovate config (Medium — CI)

**Files:**
- Modify: `.github/renovate.json:6,8`

**Step 1: Fix baseBranches key and remove minimumReleaseAge override**

Change:
```json
"baseBranchPatterns": ["main"],
"ignorePaths": [".dagger/**"],
"minimumReleaseAge": null,
```
to:
```json
"baseBranches": ["main"],
"ignorePaths": [".dagger/**"],
```

**Step 2: Commit**

```
fix: correct Renovate config keys

baseBranchPatterns is not valid (should be baseBranches).
Removed minimumReleaseAge: null to inherit the safety buffer
from the shared config.
```

---

### Task 18: Add rate limiting for analyze/words (Medium — Backend)

**Files:**
- Modify: `api/config/initializers/rack_attack.rb`

**Step 1: Add throttle rule**

Append to the file:
```ruby
Rack::Attack.throttle('analyze/words', limit: 10, period: 60) do |req|
  req.ip if req.post? && req.path == '/api/v1/analyze/words'
end
```

**Step 2: Commit**

```
fix: rate-limit analyze/words endpoint

Each call can trigger 100+ external Datamuse requests. Without a
throttle, an authenticated user can flood the external API.
```

---

### Task 19: Fix index.html title and favicon reference (Medium — Frontend)

**Files:**
- Modify: `client/index.html:5,7`

**Step 1: Update title and remove Vite favicon**

Change:
```html
<link rel="icon" type="image/svg+xml" href="/vite.svg" />
```
to (remove the line — no custom favicon yet):
```html

```

Change:
```html
<title>client</title>
```
to:
```html
<title>Lilt</title>
```

**Step 2: Commit**

```
fix: set page title to Lilt and remove Vite placeholder favicon
```

---

### Task 20: Run full CI check (Verification)

**Step 1: Run lint + tests**

Run: `just check`
Expected: All four jobs pass (TestApi, LintApi, TestClient, LintClient)

If any failures, fix them before the final commit.
