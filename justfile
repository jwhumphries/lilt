# List available commands
default:
    @just --list

# ── CI / quality ─────────────────────────────────────────────────────────────

# Run all checks (lint + tests) in parallel via Dagger
check:
    dagger call check --source .

# Auto-fix lint issues for both api and client
fix:
    dagger call fix-api --source . export --path ./api
    dagger call fix-client --source . export --path ./client/src

# Build production artifacts
build:
    dagger call build-api --source .
    dagger call build-client --source . export --path ./client/dist

# ── Local dev ────────────────────────────────────────────────────────────────

# Build and start all dev services (foreground)
dev:
    docker compose up --build

# Start all dev services in the background
up:
    docker compose up --build -d

# Stop all dev services
down:
    docker compose down

# Tail logs (optionally pass a service name: just logs api)
logs service="":
    docker compose logs -f {{service}}

# Open a Rails console
console:
    docker compose exec api bundle exec rails console

# Run pending database migrations
migrate:
    docker compose exec api bundle exec rails db:migrate

# Seed the database
seed:
    docker compose exec api bundle exec rails db:seed
