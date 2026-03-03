# Lilt — Project Specification

## Overview

A smart, web-based text editor designed specifically for writing lyrics and poetry. The app provides a clean, distraction-free writing environment with a powerful analysis layer that surfaces phonetic and structural information about the text in real time. Built as a Rails API backend with a React frontend.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | Ruby on Rails (API mode) |
| Frontend | React (SPA) |
| Database | PostgreSQL |
| Authentication | Devise + OmniAuth (Google, GitHub) |
| Auth tokens | JWT |
| Drag and drop | dnd-kit |
| Word phonetics | CMU Pronouncing Dictionary / Datamuse API |
| Rhyme detection | Datamuse API |
| Deployment target | Fly.io preferred |

---

## Editor Modes

The editor has three distinct modes. Only one mode is active at a time, toggled via a mode switcher in the UI.

### Write Mode
- Clean, distraction-free text editor
- The **line** is the atomic unit of the editor (each line is its own discrete element/component)
- Plain text only — no rich text formatting
- Scratchpad sidebar for parking alternate lines or ideas without losing them
- Auto-save with debounce (saves a few seconds after the user stops typing)

### Reorder Mode
- Lines are displayed as visually distinct draggable blocks
- Drag and drop to reorder lines within a stanza (via dnd-kit)
- Drag and drop to reorder entire stanzas within a document
- Drag a line across stanza boundaries to move it to a different stanza
- Toggling back to Write mode preserves the new order

### Analyze Mode
- A toggle panel allows the user to enable/disable individual overlays independently
- Syllable counts per word displayed **below** each word inline
- Syllable count per line displayed in the line gutter
- Word count per line displayed in the line gutter
- Rhyme detection on line-ending words (via Datamuse API)
- Rhyme scheme display — color-coded by rhyme group (e.g. AABB, ABAB)
- Alliteration highlighting — words in a line sharing the same starting phoneme are highlighted

---

## Feature List

### MVP

**Authentication**
- Email/password registration and login via Devise
- OAuth login via Google and GitHub via OmniAuth
- JWT tokens for SPA session persistence
- Basic account settings (update email, display name, username, password)
- Account deletion

**Document Management**
- Create, read, update, delete documents
- Document title (editable), optional description
- Optional user-defined rhyme scheme field (e.g. "ABAB") for the document
- Auto-save (debounced)
- Document dashboard listing all user documents with title, tag(s), word count, line count, last updated
- Tag documents with user-defined tags (many-to-many)

**Stanzas**
- Stanzas are first-class objects, not just visual separators
- Each stanza has an optional title (e.g. "Verse 1", "Chorus", "Bridge")
- Stanzas have an explicit position order within a document
- Create, rename, delete, reorder stanzas
- Duplicate a stanza (copies all lines, inserts immediately after original)

**Lines**
- Each line belongs to a stanza and has an explicit position
- Create, edit, delete, reorder lines within a stanza
- Move a line from one stanza to another

**Word Cache**
- Global `words` table acting as a read-through cache for phonetic data
- On cache miss: call Datamuse/CMU API, store result, return data
- On cache hit: return stored data directly (fast local DB lookup)
- Cache stores: syllable count, stress pattern, phonemes
- `cached_at` timestamp allows stale entries to be refreshed

**Analysis — MVP Overlays**
- Syllable count per word (inline, below each word)
- Syllable count per line (gutter)
- Word count per line (gutter)
- Rhyme detection on line endings
- Rhyme scheme display (color-coded, auto-detected)
- Alliteration highlighting

---

### Phase 2

**Enhanced Analysis**
- Stressed syllable display per word (using CMU phoneme stress markers)
- Meter detection per line (iambic, trochaic, etc.)
- Near-rhyme / slant rhyme detection (Datamuse `rel_nry`)
- Configurable rhyme scheme — user defines expected pattern, deviations are flagged

**Document Management**
- Folders or collections for grouping documents
- Line-level undo/redo history
- Export to plain text and PDF

**Editor**
- Stanza-level drag and drop (reorder whole stanzas in Reorder mode — MVP has this, Phase 2 refines it)
- Line annotations / inline notes

---

### Phase 3 (AI Layer)

Feed the empirical phonetic data gathered in earlier phases into an AI layer for assisted writing features.

- Rhyme suggestions for a selected line ending (uses phoneme data + document context)
- Alternate line suggestions based on current meter and rhyme scheme
- Syllable-aware line completion
- Mood/tone analysis of the full document

---

## Database Schema

### users
| Column | Type | Notes |
|---|---|---|
| id | primary key | |
| email | string | unique, indexed |
| encrypted_password | string | Devise |
| username | string | unique, indexed |
| display_name | string | public-facing name |
| provider | string | OAuth provider (e.g. "google") |
| uid | string | OAuth user id |
| created_at | datetime | |
| updated_at | datetime | |

### documents
| Column | Type | Notes |
|---|---|---|
| id | primary key | |
| user_id | foreign key → users | indexed |
| title | string | default: "Untitled" |
| description | text | optional |
| rhyme_scheme | string | optional, user-defined (e.g. "ABAB") |
| created_at | datetime | |
| updated_at | datetime | |

### stanzas
| Column | Type | Notes |
|---|---|---|
| id | primary key | |
| document_id | foreign key → documents | indexed |
| title | string | optional (e.g. "Chorus") |
| position | integer | indexed, order within document |
| created_at | datetime | |
| updated_at | datetime | |

### lines
| Column | Type | Notes |
|---|---|---|
| id | primary key | |
| stanza_id | foreign key → stanzas | indexed |
| content | text | raw text of the line |
| position | integer | indexed, order within stanza |
| created_at | datetime | |
| updated_at | datetime | |

### words (cache table)
| Column | Type | Notes |
|---|---|---|
| id | primary key | |
| word | string | unique, indexed, lowercase normalized |
| syllable_count | integer | |
| stress_pattern | string | e.g. "0 1 0" (1 = primary stress) |
| phonemes | string | space-separated CMU phoneme string |
| cached_at | datetime | for staleness checks |

### tags
| Column | Type | Notes |
|---|---|---|
| id | primary key | |
| user_id | foreign key → users | indexed |
| name | string | unique per user (scoped uniqueness) |
| color | string | optional hex color for UI |
| created_at | datetime | |
| updated_at | datetime | |

### document_tags (join table)
| Column | Type | Notes |
|---|---|---|
| id | primary key | |
| document_id | foreign key → documents | indexed |
| tag_id | foreign key → tags | indexed |

**Relationships summary:**
- `User` has many `Documents`, has many `Tags`
- `Document` belongs to `User`, has many `Stanzas`, has many `Tags` through `DocumentTags`
- `Stanza` belongs to `Document`, has many `Lines`
- `Line` belongs to `Stanza`
- `Words` table is global (no user/document association) — shared cache

**Note on position columns:** Use the `acts_as_list` gem on both `Stanza` and `Line` to manage position ordering automatically.

---

## API Design

All endpoints are prefixed with `/api/v1`. All protected endpoints require a `Bearer <JWT>` Authorization header.

### Authentication

| Method | Path | Description |
|---|---|---|
| POST | /auth/signup | Register with email/password, returns JWT |
| POST | /auth/login | Login with email/password, returns JWT |
| DELETE | /auth/logout | Invalidate token |
| GET | /auth/:provider | Initiate OAuth flow |
| GET | /auth/:provider/callback | OAuth callback, returns JWT |

### Users

| Method | Path | Description |
|---|---|---|
| GET | /users/me | Return current user profile |
| PATCH | /users/me | Update username, display_name, email |
| PATCH | /users/me/password | Change password |
| DELETE | /users/me | Delete account |

### Documents

| Method | Path | Description |
|---|---|---|
| GET | /documents | List all documents (id, title, description, word count, line count, updated_at, tags) |
| POST | /documents | Create a new document |
| GET | /documents/:id | Fetch full document with stanzas, lines, and tags (single request) |
| PATCH | /documents/:id | Update title, description, rhyme_scheme |
| DELETE | /documents/:id | Delete document and cascade stanzas/lines |

### Stanzas

| Method | Path | Description |
|---|---|---|
| POST | /documents/:document_id/stanzas | Create a new stanza |
| PATCH | /documents/:document_id/stanzas/:id | Update title or position |
| DELETE | /documents/:document_id/stanzas/:id | Delete stanza and its lines |
| PATCH | /documents/:document_id/stanzas/reorder | Bulk reorder — accepts ordered array of stanza ids |
| POST | /documents/:document_id/stanzas/:id/duplicate | Duplicate stanza and all lines |

### Lines

| Method | Path | Description |
|---|---|---|
| POST | /documents/:document_id/stanzas/:stanza_id/lines | Create a new line |
| PATCH | /documents/:document_id/stanzas/:stanza_id/lines/:id | Update content or position |
| DELETE | /documents/:document_id/stanzas/:stanza_id/lines/:id | Delete a line |
| PATCH | /documents/:document_id/stanzas/:stanza_id/lines/reorder | Bulk reorder lines within a stanza |
| PATCH | /documents/:document_id/lines/:id/move | Move line to a different stanza |

### Tags

| Method | Path | Description |
|---|---|---|
| GET | /tags | List all tags for current user |
| POST | /tags | Create a new tag |
| PATCH | /tags/:id | Update tag name or color |
| DELETE | /tags/:id | Delete tag and all associations |
| POST | /documents/:document_id/tags | Apply a tag to a document |
| DELETE | /documents/:document_id/tags/:tag_id | Remove a tag from a document |

### Analysis

| Method | Path | Description |
|---|---|---|
| GET | /analyze/words | Accepts `words` param (comma-separated). Returns phonetic data for each word. Triggers cache population for misses. |
| GET | /analyze/rhymes | Accepts `word` param. Proxies to Datamuse `rel_rhy`. Returns rhyming words. |

**Analysis endpoint notes:**
- `/analyze/words` is designed for bulk calls. When entering Analyze mode, the frontend collects all unique words in the document and sends them in a single request. The response is a map of `word → { syllable_count, stress_pattern, phonemes }`.
- Reorder endpoints (`/reorder`) accept a JSON body of `{ ids: [1, 3, 2, 4] }` representing the new order. Rails updates all positions in a single transaction.
- `GET /documents/:id` returns the complete document tree (metadata + stanzas + lines + tags) in a single response to avoid cascading requests on editor load.

---

## Key Implementation Notes

### Word Cache Strategy
1. Frontend enters Analyze mode → collects all unique words in document
2. Single POST to `/analyze/words` with all words
3. Rails checks `words` table for each word
4. Cache hits → return stored data immediately
5. Cache misses → call Datamuse/CMU API, store in `words` table, return data
6. Frontend receives a complete word → phonetic data map and renders overlays

### Rhyme Scheme Detection
- Rhyme scheme analysis is on-demand (not real-time) due to API call cost
- Extract the last word of each line across the document
- Call `/analyze/rhymes` for each unique line-ending word
- Group lines by rhyme family and assign scheme letters (A, B, C...)
- Color-code lines by their assigned letter in the UI

### Drag and Drop
- Use `dnd-kit` for all drag and drop interactions
- On drag end, send a single bulk reorder request (not one request per position change)
- Optimistically update the UI before the API call resolves
- Roll back on API error

### Auto-save
- Debounce save calls — fire 2 seconds after the user stops typing
- Save at the line level (PATCH the individual line's content) rather than saving the whole document on every keystroke
- Show a subtle "Saving..." / "Saved" indicator in the UI

### JWT Auth with React SPA
- Store JWT in memory (not localStorage) for security — use a React context/store
- Use an httpOnly refresh token cookie for session persistence across page reloads
- Axios interceptor handles attaching the Bearer token to every request

---

## Suggested Rails Gems

| Gem | Purpose |
|---|---|
| devise | Authentication |
| omniauth-google-oauth2 | Google OAuth |
| omniauth-github | GitHub OAuth |
| jwt | JWT token generation/validation |
| acts_as_list | Position management for stanzas and lines |
| rack-cors | CORS for React SPA |
| blueprinter or fast_jsonapi | JSON serialization |
| faraday | HTTP client for Datamuse API calls |
| pagy | Pagination for document list |

---

## Suggested React Libraries

| Library | Purpose |
|---|---|
| dnd-kit | Drag and drop (Reorder mode) |
| axios | HTTP client |
| zustand or redux toolkit | Global state management |
| react-router-dom | Client-side routing |
| tailwindcss | Styling |

---

## Development Phases

### Phase 1 — MVP
Rails project setup → Database schema & migrations → Devise + OmniAuth auth → JWT integration → Documents/Stanzas/Lines CRUD → React project setup → Auth flow (login/signup) → Document dashboard → Write mode editor → Reorder mode with dnd-kit → Word cache + Datamuse integration → Analyze mode overlays → Tags

### Phase 2
Stressed syllable display → Meter detection → Near-rhyme detection → Configurable rhyme schemes → Folders/collections → Line-level undo/redo → Export (text, PDF)

### Phase 3
AI integration — rhyme suggestions, line completion, meter-aware suggestions using phonetic data from Phase 1/2 as grounding context for the AI layer
