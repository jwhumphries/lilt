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

## Rails Commands

- Run tests: `just test-api` (or from `api/`: `bundle exec rspec`)
- Lint: `just lint-api` (or from `api/`: `bundle exec rubocop`)
- Console: `cd api && rails console`
- DB migrate: `cd api && rails db:migrate`

## React Commands

- Run tests: `just test-client` (or from `client/`: `bun run test`)
- Lint: `just lint-client` (or from `client/`: `bun run lint`)
- Dev server: `cd client && bun run dev`
- Build: `just build-client`

## CI

- All CI runs through Dagger. See `.dagger/main.go` and `justfile`.
- Ruby image: `ruby:3.4-alpine`
- Frontend image: `ghcr.io/jwhumphries/frontend:latest` (alpine + bun + tailwind)
- GitHub Actions: `.github/workflows/ci.yml`
- Renovate: `.github/renovate.json` (extends `github>jwhumphries/renovate-config`)

## Key Conventions

- Rails: single-quoted strings, 100-char line limit (RuboCop enforced)
- TypeScript: strict mode, `T[]` for simple types, no explicit return types required
- React: one component per file (except small stateless components), functional components only, `.tsx` for JSX
- JSX attributes: double quotes; JS/TS strings: single quotes
- Prettier: single quotes, no bracket spacing, trailing commas, no arrow parens for single params
