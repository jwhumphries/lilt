# List available commands
default:
    @just --list

# Run Rails API tests
test-api:
    dagger call test-api --source .

# Run React client tests
test-client:
    dagger call test-client --source .

# Run all tests
test: test-api test-client

# Lint Rails API
lint-api:
    dagger call lint-api --source .

# Auto-fix RuboCop offenses in the Rails API (writes fixes back to api/)
fix-api:
    dagger call fix-api --source . export --path ./api

# Lint React client
lint-client:
    dagger call lint-client --source .

# Auto-fix ESLint issues in the React client (writes fixes back to client/src)
fix-client:
    dagger call fix-client --source . export --path ./client/src

# Lint everything
lint: lint-api lint-client

# Build React client (exports to client/dist)
build-client:
    dagger call build-client --source . export --path ./client/dist

# Run all checks (lint + test) in parallel via Dagger
check:
    dagger call check --source .

# ── Local dev (Docker Compose) ──────────────────────────────────────────────

# Build and start all dev services (foreground)
dev:
    docker compose up --build

# Start all dev services in the background
dev-up:
    docker compose up --build -d

# Stop all dev services
dev-down:
    docker compose down

# Tail logs from all services (or pass a service name: just dev-logs api)
dev-logs service="":
    docker compose logs -f {{service}}

# Open a Rails console
dev-console:
    docker compose exec api bundle exec rails console

# Run pending Rails migrations
dev-migrate:
    docker compose exec api bundle exec rails db:migrate

# Rebuild images without cache
dev-rebuild:
    docker compose build --no-cache

# Seed the dev database (creates test@test.com / password123)
dev-seed:
    docker compose exec api bundle exec rails db:seed
