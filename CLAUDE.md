# CLAUDE.md

## Project Overview

Lilt is a Rails API + React SPA lyric/poetry editor. See SPEC.md for full specifications and INIT.md for build order guidance.

## Style Guides

Before writing code in any of these languages/frameworks, read the relevant style guide:

- **Ruby / Rails**: Read `/Users/john/code/git/style-guides/ruby/README.md` and relevant topic files
- **React / JSX**: Read `/Users/john/code/git/style-guides/react/README.md`
- **TypeScript**: Read `/Users/john/code/git/style-guides/typescript/README.md` and topic files

Config templates (copy to project on init):

- RuboCop: `/Users/john/code/git/style-guides/.rubocop.yml` → `api/.rubocop.yml`
- ESLint: `/Users/john/code/git/style-guides/eslint.config.js` → `client/eslint.config.js`
- TSConfig: `/Users/john/code/git/style-guides/tsconfig.base.json` → `client/tsconfig.base.json`

## Project Structure

```
lilt/
├── api/        — Rails 8 API (Ruby 3.4, PostgreSQL)
├── client/     — React SPA (Vite + TypeScript + Bun + Tailwind)
├── .dagger/    — Dagger CI module (Go)
├── justfile    — thin wrapper around Dagger calls
└── CLAUDE.md
```

## Commands

| Command | What it does |
|---------|-------------|
| `just check` | Run all lint + tests in parallel via Dagger (use for CI) |
| `just fix` | Auto-fix RuboCop and ESLint issues, write back to disk |
| `just build` | Build production API image + client dist |
| `just dev` | Start all dev services in foreground (`docker compose up --build`) |
| `just up` | Start dev services in background |
| `just down` | Stop dev services |
| `just logs [service]` | Tail logs (optionally filter by service name) |
| `just console` | Open Rails console inside the running api container |
| `just migrate` | Run pending migrations inside the running api container |
| `just seed` | Seed the database inside the running api container |

Run directly without Dagger (faster for day-to-day):
- API tests: `cd api && bundle exec rspec`
- API lint: `cd api && bundle exec rubocop`
- Client tests: `cd client && bun run test`
- Client lint: `cd client && bun run lint`
- Client dev server: `cd client && bun run dev`

## CI

- All CI runs through Dagger. See `.dagger/main.go` and `justfile`.
- Ruby image: `ruby:4.0.1-alpine`
- Frontend image: `ghcr.io/jwhumphries/frontend:latest` (alpine + bun + tailwind)
- GitHub Actions: `.github/workflows/ci.yml`
- Renovate: `.github/renovate.json` (extends `github>jwhumphries/renovate-config`)

## Key Conventions

- Rails: single-quoted strings, 100-char line limit (RuboCop enforced)
- TypeScript: strict mode, `T[]` for simple types, no explicit return types required
- React: one component per file (except small stateless components), functional components only, `.tsx` for JSX
- JSX attributes: double quotes; JS/TS strings: single quotes
- Prettier: single quotes, no bracket spacing, trailing commas, no arrow parens for single params
