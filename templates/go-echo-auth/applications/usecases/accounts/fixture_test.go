package accounts_test

import (
	"bytes"
	"context"
	"errors"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/commons/utils"
	"go-serviceboilerplate/infrastructures/configurations"
	"go-serviceboilerplate/infrastructures/databases"
	"go-serviceboilerplate/infrastructures/databases/postgres/testdb"
	"go-serviceboilerplate/infrastructures/mailers"
	"go-serviceboilerplate/infrastructures/oauth_clients"
	repositoryOAuth "go-serviceboilerplate/infrastructures/repositories/oauth"
	repositoryRolePermissions "go-serviceboilerplate/infrastructures/repositories/role_permissions"
	repositoryUserTokens "go-serviceboilerplate/infrastructures/repositories/user_tokens"
	repositoryUsers "go-serviceboilerplate/infrastructures/repositories/users"
	"go-serviceboilerplate/infrastructures/security"
	"io"
	"os"
	"sync"
	"testing"
	"time"

	usecaseAccounts "go-serviceboilerplate/applications/usecases/accounts"

	"gorm.io/gorm"
)

const clientsJSON = `[{"client_id": "web", "name": "Web app", "verify_email_url": "https://app.example.com/verify-email", "reset_password_url": "https://app.example.com/reset-password"}]`

type fakeMailer struct {
	enabled bool
	mu      sync.Mutex
	sent    chan models.EmailMessage
}

func newFakeMailer(enabled bool) *fakeMailer {
	return &fakeMailer{enabled: enabled, sent: make(chan models.EmailMessage, 20)}
}

func (m *fakeMailer) Send(_ context.Context, msg models.EmailMessage) error {
	m.sent <- msg
	return nil
}

func (m *fakeMailer) Enabled() bool { return m.enabled }

func (m *fakeMailer) waitForMail(t *testing.T) models.EmailMessage {
	t.Helper()

	select {
	case msg := <-m.sent:
		return msg
	case <-time.After(2 * time.Second):
		t.Fatal("expected an email but none was sent")
	}

	return models.EmailMessage{}
}

func (m *fakeMailer) assertNoMail(t *testing.T) {
	t.Helper()

	select {
	case msg := <-m.sent:
		t.Fatalf("no email was expected, got %q to %s", msg.Subject, msg.To)
	case <-time.After(300 * time.Millisecond):
	}
}

var _ mailers.Mailer = (*fakeMailer)(nil)

type fixture struct {
	uc           *usecaseAccounts.AccountsUsecase
	db           *gorm.DB
	configs      *configurations.Configs
	mailer       *fakeMailer
	users        *repositoryUsers.UsersRepositories
	oauth        *repositoryOAuth.OAuthRepositories
	userTokens   *repositoryUserTokens.UserTokensRepositories
	passwordHash *security.PasswordHashSecurity
	logs         func() string
}

func captureLogger() (*configurations.SlogLogger, func() string) {
	reader, writer, _ := os.Pipe()
	original := os.Stdout
	os.Stdout = writer
	logger := configurations.NewSlogLogger()
	os.Stdout = original

	var buffer bytes.Buffer
	done := make(chan struct{})
	go func() {
		io.Copy(&buffer, reader)
		close(done)
	}()

	return logger, func() string {
		writer.Close()
		<-done
		return buffer.String()
	}
}

func newConfigs(superadmin models.SuperadminConfig) (*configurations.Configs, func() string) {
	logger, logs := captureLogger()

	return &configurations.Configs{
		Envs: &models.ENVConfig{Auth: models.AuthConfig{
			JWTSecret: "0123456789abcdef0123456789abcdef", Issuer: "iss", Audience: "aud",
			AccessTokenTTL: 10 * time.Minute, BcryptCost: 10, Superadmin: superadmin,
		}},
		Logger: logger,
	}, logs
}

func newFixtureOnDB(t *testing.T, db *gorm.DB, superadmin models.SuperadminConfig, mailEnabled bool) *fixture {
	t.Helper()

	configs, logs := newConfigs(superadmin)
	dbInstances := &databases.DatabaseInstance{MainDB: db}
	registry, err := oauth_clients.ParseRegistry([]byte(clientsJSON), nil)
	if err != nil {
		t.Fatal(err)
	}

	f := &fixture{
		db:           db,
		configs:      configs,
		mailer:       newFakeMailer(mailEnabled),
		users:        repositoryUsers.NewUsersRepositories(dbInstances),
		oauth:        repositoryOAuth.NewOAuthRepositories(dbInstances),
		userTokens:   repositoryUserTokens.NewUserTokensRepositories(dbInstances),
		passwordHash: security.NewPasswordHashSecurity(configs),
		logs:         logs,
	}
	roles := repositoryRolePermissions.NewRolePermissionsRepositories(dbInstances)
	f.uc = usecaseAccounts.NewAccountsUsecase(configs, registry, f.mailer, f.users, f.oauth, f.userTokens, roles, f.passwordHash)

	return f
}

func newFixture(t *testing.T, mailEnabled bool) *fixture {
	t.Helper()

	db := testdb.Open(t)
	testdb.Seed(t, db)

	return newFixtureOnDB(t, db, models.SuperadminConfig{}, mailEnabled)
}

func (f *fixture) createUser(t *testing.T, email, password string) *models.User {
	t.Helper()

	hash, err := f.passwordHash.Hash(password)
	if err != nil {
		t.Fatal(err)
	}
	user := &models.User{Email: email, PasswordHash: hash, FullName: "Test User"}
	if err := f.users.Create(context.Background(), user); err != nil {
		t.Fatal(err)
	}

	return user
}

func (f *fixture) createSession(t *testing.T, userID string) *models.OAuthSession {
	t.Helper()

	session := &models.OAuthSession{UserID: userID, ClientID: "web", RefreshTokenHash: security.HashToken(userID + time.Now().String()), ExpiresAt: time.Now().Add(time.Hour)}
	if err := f.oauth.CreateSession(context.Background(), session); err != nil {
		t.Fatal(err)
	}

	return session
}

func (f *fixture) isRevoked(t *testing.T, sessionID string) bool {
	t.Helper()

	var session models.OAuthSession
	if err := f.db.First(&session, "id = ?", sessionID).Error; err != nil {
		t.Fatal(err)
	}

	return session.RevokedAt != nil
}

func userCtx(user *models.User, sessionID string) context.Context {
	claims := &models.AccessTokenClaims{ClientID: "web", SessionID: sessionID}
	claims.Subject = user.ID

	return utils.WithAccessTokenClaims(context.Background(), claims)
}

func statusOf(t *testing.T, err error) int {
	t.Helper()

	var exception *utils.Exceptions
	if !errors.As(err, &exception) {
		t.Fatalf("expected an *utils.Exceptions, got %v", err)
	}

	return exception.Code
}
