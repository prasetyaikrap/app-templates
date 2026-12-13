package testdb

import (
	"context"
	"go-serviceboilerplate/commons/constants"
	"go-serviceboilerplate/infrastructures/databases"
	"go-serviceboilerplate/infrastructures/databases/postgres"
	"os"
	"testing"

	gormpostgres "gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"
)

// Open connects to the Postgres named by TEST_DATABASE_DSN, migrates the auth models and truncates every auth
// table. The test is skipped when the variable is unset, so the plain build check never needs a database.
// A Postgres advisory lock is held until the test ends, so tests of different packages never touch the tables
// at the same time.
func Open(t *testing.T) *gorm.DB {
	t.Helper()

	dsn := os.Getenv("TEST_DATABASE_DSN")
	if dsn == "" {
		t.Skip("TEST_DATABASE_DSN is not set, skipping database test")
	}

	db, err := gorm.Open(gormpostgres.Open(dsn), &gorm.Config{Logger: logger.Default.LogMode(logger.Silent), TranslateError: true})
	if err != nil {
		t.Fatalf("open test database: %v", err)
	}

	sqlDB, err := db.DB()
	if err != nil {
		t.Fatalf("get sql.DB: %v", err)
	}

	lockConn, err := sqlDB.Conn(context.Background())
	if err != nil {
		t.Fatalf("get lock connection: %v", err)
	}
	if _, err := lockConn.ExecContext(context.Background(), "SELECT pg_advisory_lock($1)", advisoryLockKey); err != nil {
		t.Fatalf("take test lock: %v", err)
	}
	t.Cleanup(func() {
		lockConn.ExecContext(context.Background(), "SELECT pg_advisory_unlock($1)", advisoryLockKey)
		lockConn.Close()
		sqlDB.Close()
	})

	if err := db.AutoMigrate(databases.MainDBModels()...); err != nil {
		t.Fatalf("migrate test database: %v", err)
	}

	err = db.Exec(`TRUNCATE users, user_roles, permissions, roles, role_permissions, oauth_sessions, oauth_authorization_codes, user_tokens RESTART IDENTITY CASCADE`).Error
	if err != nil {
		t.Fatalf("truncate test database: %v", err)
	}

	return db
}

// Seed syncs the permission catalog and system roles from constants into the test database, like a startup does
func Seed(t *testing.T, db *gorm.DB) {
	t.Helper()

	if err := postgres.SyncRolePermissions(context.Background(), db, constants.PERMISSION_CATALOG, constants.SYSTEM_ROLES); err != nil {
		t.Fatalf("seed roles and permissions: %v", err)
	}
}
