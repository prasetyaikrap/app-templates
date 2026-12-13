package databases

import (
	"context"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/infrastructures/configurations"
	"go-serviceboilerplate/infrastructures/databases/postgres"

	"gorm.io/gorm"
)

// DatabaseInstance holds every database the service connects to. Add a field per extra database
type DatabaseInstance struct {
	MainDB *gorm.DB
}

func NewDatabaseInstance(configs *configurations.Configs) *DatabaseInstance {
	// Register the models to auto-migrate for each database here
	mainDB := postgres.NewPostgresInstance(configs, configs.Envs.MainDB, MainDBModels(), postgres.SeedRolePermissions)

	return &DatabaseInstance{MainDB: mainDB}
}

// MainDBModels lists the models auto-migrated into the main database. Add a project's own models here
func MainDBModels() []any {
	return []any{
		&models.User{},
		&models.Permission{},
		&models.Role{},
		&models.RolePermission{},
		&models.UserRole{},
		&models.OAuthSession{},
		&models.OAuthAuthorizationCode{},
		&models.UserToken{},
	}
}

// Ping checks every database connection. Used by the readiness probe
func (d *DatabaseInstance) Ping(ctx context.Context) error {
	sqlDB, err := d.MainDB.DB()
	if err != nil {
		return err
	}

	return sqlDB.PingContext(ctx)
}

// Close closes every database connection pool. Call it on shutdown after the HTTP server has stopped
func (d *DatabaseInstance) Close() error {
	sqlDB, err := d.MainDB.DB()
	if err != nil {
		return err
	}

	return sqlDB.Close()
}
