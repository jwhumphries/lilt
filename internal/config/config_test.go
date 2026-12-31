package config

import (
	"path/filepath"
	"strings"
	"testing"

	"github.com/spf13/afero"
)

// 32 bytes.
var testKey = strings.Repeat("A", 43) + "="

func defaults(change func(*Config)) Config {
	cfg := Config{
		Addr: ":8080", LogLevel: "info", DBPath: "/data/lilt.db",
		BaseURL: "http://localhost:8080", SMTPPort: 587,
	}
	if change != nil {
		change(&cfg)
	}
	return cfg
}

func TestLoad(t *testing.T) {
	tests := []struct {
		name    string
		env     map[string]string
		yaml    string
		want    Config
		wantErr string
	}{
		{
			name: "defaults",
			want: defaults(nil),
		},
		{
			name: "environment overrides defaults",
			env: map[string]string{
				"LILT_ADDR": ":9000", "LILT_SECURE_COOKIES": "true", "LILT_LOG_LEVEL": "debug",
				"LILT_COOKIE_KEY": testKey, "LILT_BASE_URL": "https://lilt.test", "LILT_CLIENT_IP_HEADER": "Fly-Client-IP",
				"LILT_SMTP_HOST": "mail.test", "LILT_SMTP_FROM": "Lilt <lilt@lilt.test>", "LILT_SMTP_PORT": "2525",
				"LILT_SIGNUPS_OPEN": "true",
			},
			want: defaults(func(c *Config) {
				c.Addr, c.SecureCookies, c.LogLevel = ":9000", true, "debug"
				c.CookieKey, c.BaseURL, c.ClientIPHeader = testKey, "https://lilt.test", "Fly-Client-IP"
				c.SMTPHost, c.SMTPFrom, c.SMTPPort = "mail.test", "Lilt <lilt@lilt.test>", 2525
				c.SignupsOpen = true
			}),
		},
		{
			name: "yaml file overrides defaults",
			yaml: "db_path: /tmp/x.db\nlog_level: warn\n",
			want: defaults(func(c *Config) { c.LogLevel, c.DBPath = "warn", "/tmp/x.db" }),
		},
		{
			name: "environment beats yaml",
			env:  map[string]string{"LILT_LOG_LEVEL": "error"},
			yaml: "log_level: warn\n",
			want: defaults(func(c *Config) { c.LogLevel = "error" }),
		},
		{
			name:    "bad log level",
			env:     map[string]string{"LILT_LOG_LEVEL": "loud"},
			wantErr: `log_level "loud"`,
		},
		{
			name:    "empty db path",
			yaml:    "db_path: \"\"\n",
			wantErr: "db_path is required",
		},
		{
			name:    "base url with a path",
			env:     map[string]string{"LILT_BASE_URL": "https://lilt.test/"},
			wantErr: "base_url",
		},
		{
			name: "provider without a cookie key",
			env: map[string]string{
				"LILT_SECURE_COOKIES": "true", "LILT_GITHUB_CLIENT_ID": "id", "LILT_GITHUB_CLIENT_SECRET": "secret",
			},
			wantErr: "cookie_key is required",
		},
		{
			name: "secure cookies without providers need no key",
			env:  map[string]string{"LILT_SECURE_COOKIES": "true"},
			want: defaults(func(c *Config) { c.SecureCookies = true }),
		},
		{
			name:    "short cookie key",
			env:     map[string]string{"LILT_COOKIE_KEY": "c2hvcnQ="},
			wantErr: "cookie_key is 5 bytes",
		},
		{
			name:    "client id without its secret",
			env:     map[string]string{"LILT_GOOGLE_CLIENT_ID": "id"},
			wantErr: "google_client_secret",
		},
		{
			name:    "mail without a sender",
			env:     map[string]string{"LILT_SMTP_HOST": "mail.test"},
			wantErr: "smtp_from is required",
		},
		{
			name:    "mail from something else",
			env:     map[string]string{"LILT_SMTP_HOST": "mail.test", "LILT_SMTP_FROM": "lilt"},
			wantErr: `smtp_from "lilt"`,
		},
		{
			name: "admin",
			env:  map[string]string{"LILT_ADMIN_EMAIL": "ann@lilt.test"},
			want: defaults(func(c *Config) { c.AdminEmail = "ann@lilt.test" }),
		},
		{
			name:    "admin without an address",
			env:     map[string]string{"LILT_ADMIN_EMAIL": "Ann <ann@lilt.test>"},
			wantErr: "admin_email: want",
		},
		{
			name:    "malformed yaml",
			yaml:    "log_level: [\n",
			wantErr: "read config",
		},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			for k, v := range tt.env {
				t.Setenv(k, v)
			}
			fsys := afero.NewMemMapFs()
			if tt.yaml != "" {
				path, err := filepath.Abs("lilt.yaml")
				if err != nil {
					t.Fatal(err)
				}
				if err := afero.WriteFile(fsys, path, []byte(tt.yaml), 0o600); err != nil {
					t.Fatal(err)
				}
			}

			got, err := Load(fsys, "")

			if tt.wantErr != "" {
				if err == nil || !strings.Contains(err.Error(), tt.wantErr) {
					t.Fatalf("Load error = %v, want it to contain %q", err, tt.wantErr)
				}
				return
			}
			if err != nil {
				t.Fatalf("Load: %v", err)
			}
			if got != tt.want {
				t.Fatalf("Load = %+v, want %+v", got, tt.want)
			}
		})
	}
}

func TestLoadExplicitFileMustExist(t *testing.T) {
	if _, err := Load(afero.NewMemMapFs(), "/etc/lilt/missing.yaml"); err == nil {
		t.Fatal("Load of a missing --config file succeeded, want an error")
	}
}

func TestLoadExplicitFile(t *testing.T) {
	fsys := afero.NewMemMapFs()
	path := "/etc/lilt/custom.yml"
	if err := afero.WriteFile(fsys, path, []byte("addr: :7000\n"), 0o600); err != nil {
		t.Fatal(err)
	}

	cfg, err := Load(fsys, path)
	if err != nil {
		t.Fatalf("Load: %v", err)
	}
	if cfg.Addr != ":7000" {
		t.Fatalf("Addr = %q, want :7000", cfg.Addr)
	}
}
