// Package config loads the app configuration once, from LILT_*
// environment variables and an optional yaml file, into a validated Config.
// It is the only package that reads viper or the environment.
package config

import (
	"encoding/base64"
	"errors"
	"fmt"
	"log/slog"
	"net/mail"
	"net/url"
	"strings"

	"github.com/spf13/afero"
	"github.com/spf13/viper"
)

// EnvPrefix is the prefix of every environment variable the app reads.
const EnvPrefix = "LILT"

const minCookieKeyBytes = 32

// Config is the whole app configuration. A sign-in provider or mail is off
// while its settings are empty.
type Config struct {
	Addr          string `mapstructure:"addr"`
	LogLevel      string `mapstructure:"log_level"`
	DBPath        string `mapstructure:"db_path"`
	SecureCookies bool   `mapstructure:"secure_cookies"`
	// SignupsOpen allows new accounts, by email or through a provider.
	SignupsOpen bool `mapstructure:"signups_open"`
	// AdminEmail may open /admin, once confirmed. Empty means nobody.
	AdminEmail string `mapstructure:"admin_email"`
	// BaseURL is the address people open, without a trailing slash.
	BaseURL string `mapstructure:"base_url"`
	// CookieKey is base64; use CookieKeyBytes.
	CookieKey string `mapstructure:"cookie_key"`
	// ClientIPHeader names a header the hosting proxy always sets to the
	// visitor's address, such as Fly-Client-IP. Empty uses the connection's.
	ClientIPHeader     string `mapstructure:"client_ip_header"`
	GoogleClientID     string `mapstructure:"google_client_id"`
	GoogleClientSecret string `mapstructure:"google_client_secret"`
	GitHubClientID     string `mapstructure:"github_client_id"`
	GitHubClientSecret string `mapstructure:"github_client_secret"`
	SMTPHost           string `mapstructure:"smtp_host"`
	SMTPPort           int    `mapstructure:"smtp_port"`
	SMTPUser           string `mapstructure:"smtp_user"`
	SMTPPass           string `mapstructure:"smtp_pass"`
	// SMTPFrom may have a display name: Lilt <lilt@example.com>.
	SMTPFrom string `mapstructure:"smtp_from"`
}

// Load reads the defaults, then lilt.yaml in the working directory or
// the file given, both from fsys, then the environment. A missing default
// file is fine; a missing file that was asked for is an error.
func Load(fsys afero.Fs, file string) (Config, error) {
	v := viper.New()
	v.SetFs(fsys)
	v.SetDefault("addr", ":8080")
	v.SetDefault("log_level", "info")
	v.SetDefault("db_path", "/data/lilt.db")
	v.SetDefault("secure_cookies", false)
	v.SetDefault("signups_open", false)
	v.SetDefault("base_url", "http://localhost:8080")
	v.SetDefault("smtp_port", 587)
	// Unmarshal sees an environment variable only if its key has a default.
	for _, key := range []string{
		"admin_email", "cookie_key", "client_ip_header",
		"google_client_id", "google_client_secret", "github_client_id", "github_client_secret",
		"smtp_host", "smtp_user", "smtp_pass", "smtp_from",
	} {
		v.SetDefault(key, "")
	}
	v.SetEnvPrefix(EnvPrefix)
	v.SetEnvKeyReplacer(strings.NewReplacer(".", "_"))
	v.AutomaticEnv()

	if file != "" {
		v.SetConfigFile(file)
	} else {
		v.SetConfigName("lilt")
		v.SetConfigType("yaml")
		v.AddConfigPath(".")
	}
	if err := v.ReadInConfig(); err != nil {
		var notFound viper.ConfigFileNotFoundError
		if file != "" || !errors.As(err, &notFound) {
			return Config{}, fmt.Errorf("read config: %w", err)
		}
	}

	var cfg Config
	if err := v.Unmarshal(&cfg); err != nil {
		return Config{}, fmt.Errorf("decode config: %w", err)
	}
	if err := cfg.Validate(); err != nil {
		return Config{}, err
	}
	return cfg, nil
}

// Validate reports the first invalid setting.
func (c Config) Validate() error {
	if c.Addr == "" {
		return errors.New("addr is required")
	}
	if c.DBPath == "" {
		return errors.New("db_path is required")
	}
	var level slog.Level
	if err := level.UnmarshalText([]byte(c.LogLevel)); err != nil {
		return fmt.Errorf("log_level %q: want debug, info, warn or error", c.LogLevel)
	}
	base, err := url.Parse(c.BaseURL)
	if err != nil || base.Host == "" || (base.Scheme != "http" && base.Scheme != "https") || base.Path != "" {
		return fmt.Errorf("base_url %q: want an address like https://lilt.example.com", c.BaseURL)
	}
	if c.AdminEmail != "" {
		// The error must not repeat the address: it ends up in logs.
		if address, err := mail.ParseAddress(c.AdminEmail); err != nil || address.Address != c.AdminEmail {
			return errors.New("admin_email: want an address like ann@example.com")
		}
	}
	if err := c.validateCookieKey(); err != nil {
		return err
	}
	if (c.GoogleClientID == "") != (c.GoogleClientSecret == "") {
		return errors.New("google_client_id and google_client_secret go together")
	}
	if (c.GitHubClientID == "") != (c.GitHubClientSecret == "") {
		return errors.New("github_client_id and github_client_secret go together")
	}
	if c.SMTPHost != "" && c.SMTPFrom == "" {
		return errors.New("smtp_from is required with smtp_host")
	}
	if c.SMTPFrom != "" {
		if _, err := mail.ParseAddress(c.SMTPFrom); err != nil {
			return fmt.Errorf("smtp_from %q: want an address like lilt@example.com", c.SMTPFrom)
		}
	}
	return nil
}

func (c Config) validateCookieKey() error {
	if c.CookieKey == "" {
		if c.SecureCookies && (c.GoogleClientID != "" || c.GitHubClientID != "") {
			return errors.New("cookie_key is required for google and github sign-in")
		}
		return nil
	}
	// The errors must not repeat the key.
	key, err := base64.StdEncoding.DecodeString(c.CookieKey)
	if err != nil {
		return errors.New("cookie_key is not base64")
	}
	if len(key) < minCookieKeyBytes {
		return fmt.Errorf("cookie_key is %d bytes, want at least %d", len(key), minCookieKeyBytes)
	}
	return nil
}

// CookieKeyBytes is CookieKey decoded, or nil when unset; call Validate first.
func (c Config) CookieKeyBytes() []byte {
	key, err := base64.StdEncoding.DecodeString(c.CookieKey)
	if err != nil || len(key) == 0 {
		return nil
	}
	return key
}

// Level is LogLevel parsed; call Validate first.
func (c Config) Level() slog.Level {
	var level slog.Level
	_ = level.UnmarshalText([]byte(c.LogLevel))
	return level
}
