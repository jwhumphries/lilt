// Lilt CI pipeline — runs tests, linting, and builds for the Rails API and React SPA.
package main

import (
	"context"
	"dagger/lilt/internal/dagger"

	"golang.org/x/sync/errgroup"
)

// Lilt is the Dagger CI module for the Lilt project.
type Lilt struct{}

// rubyContainer returns a Ruby Alpine container with the API source mounted and gems installed.
func (m *Lilt) rubyContainer(source *dagger.Directory) *dagger.Container {
	apiSrc := source.Directory("api")
	return dag.Container().
		From("ruby:4.0.1-alpine").
		WithMountedCache("/usr/local/bundle", dag.CacheVolume("lilt-bundle")).
		WithDirectory("/app", apiSrc).
		WithWorkdir("/app").
		WithExec([]string{"sh", "-c",
			"apk add --no-cache build-base postgresql-dev tzdata yaml-dev && gem install bundler && bundle install",
		})
}

// TestApi runs the RSpec test suite for the Rails API.
func (m *Lilt) TestApi(ctx context.Context, source *dagger.Directory) (string, error) {
	pg := dag.Container().
		From("postgres:17-alpine").
		WithEnvVariable("POSTGRES_PASSWORD", "postgres").
		WithEnvVariable("POSTGRES_USER", "postgres").
		AsService()

	return m.rubyContainer(source).
		WithEnvVariable("RAILS_ENV", "test").
		WithEnvVariable("DB_HOST", "postgres").
		WithEnvVariable("DB_USER", "postgres").
		WithEnvVariable("DB_PASSWORD", "postgres").
		WithServiceBinding("postgres", pg).
		WithExec([]string{"sh", "-c",
			"bundle exec rails db:create db:migrate && bundle exec rspec",
		}).
		Stdout(ctx)
}

// LintApi runs RuboCop on the Rails API.
func (m *Lilt) LintApi(ctx context.Context, source *dagger.Directory) (string, error) {
	return m.rubyContainer(source).
		WithExec([]string{"bundle", "exec", "rubocop"}).
		Stdout(ctx)
}

// FixApi runs RuboCop with --autocorrect on the Rails API and returns the fixed source.
func (m *Lilt) FixApi(source *dagger.Directory) *dagger.Directory {
	return m.rubyContainer(source).
		WithExec([]string{"sh", "-c", "bundle exec rubocop --autocorrect || true"}).
		Directory("/app")
}

// frontendContainer returns the frontend image with the client source mounted and deps installed.
func (m *Lilt) frontendContainer(source *dagger.Directory) *dagger.Container {
	clientSrc := source.Directory("client")
	return dag.Container().
		From("ghcr.io/jwhumphries/frontend:latest").
		WithMountedCache("/root/.bun/install/cache", dag.CacheVolume("lilt-bun")).
		WithDirectory("/app", clientSrc).
		WithWorkdir("/app").
		WithExec([]string{"bun", "install"})
}

// TestClient runs Vitest for the React SPA.
func (m *Lilt) TestClient(ctx context.Context, source *dagger.Directory) (string, error) {
	return m.frontendContainer(source).
		WithExec([]string{"bun", "run", "test", "--run"}).
		Stdout(ctx)
}

// LintClient runs ESLint on the React SPA.
func (m *Lilt) LintClient(ctx context.Context, source *dagger.Directory) (string, error) {
	return m.frontendContainer(source).
		WithExec([]string{"bun", "run", "lint"}).
		Stdout(ctx)
}

// FixClient runs ESLint --fix on the React SPA and returns the fixed src directory.
func (m *Lilt) FixClient(source *dagger.Directory) *dagger.Directory {
	return m.frontendContainer(source).
		WithExec([]string{"bun", "run", "lint", "--fix"}).
		Directory("/app/src")
}

// BuildClient builds the React SPA for production and returns the dist directory.
func (m *Lilt) BuildClient(ctx context.Context, source *dagger.Directory) *dagger.Directory {
	return m.frontendContainer(source).
		WithExec([]string{"bun", "run", "build"}).
		Directory("/app/dist")
}

// BuildApi builds the production Rails API Docker image.
func (m *Lilt) BuildApi(source *dagger.Directory) *dagger.Container {
	return source.Directory("api").DockerBuild()
}

// Check runs all lint and test tasks in parallel.
func (m *Lilt) Check(ctx context.Context, source *dagger.Directory) error {
	g, ctx := errgroup.WithContext(ctx)

	g.Go(func() error {
		_, err := m.TestApi(ctx, source)
		return err
	})
	g.Go(func() error {
		_, err := m.LintApi(ctx, source)
		return err
	})
	g.Go(func() error {
		_, err := m.TestClient(ctx, source)
		return err
	})
	g.Go(func() error {
		_, err := m.LintClient(ctx, source)
		return err
	})

	return g.Wait()
}
