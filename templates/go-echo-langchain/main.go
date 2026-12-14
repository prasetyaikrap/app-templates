package main

import (
	"context"
	"errors"
	"fmt"
	usecaseAccounts "go-serviceboilerplate/applications/usecases/accounts"
	usecaseAdmin "go-serviceboilerplate/applications/usecases/admin"
	usecaseAuthentications "go-serviceboilerplate/applications/usecases/authentications"
	usecaseOAuth "go-serviceboilerplate/applications/usecases/oauth"
	usecaseSystem "go-serviceboilerplate/applications/usecases/system"
	"go-serviceboilerplate/commons/utils"
	_ "go-serviceboilerplate/docs"
	"go-serviceboilerplate/infrastructures/configurations"
	"go-serviceboilerplate/infrastructures/databases"
	"go-serviceboilerplate/infrastructures/mailers"
	"go-serviceboilerplate/infrastructures/oauth_clients"
	repositoryOAuth "go-serviceboilerplate/infrastructures/repositories/oauth"
	repositoryRolePermissions "go-serviceboilerplate/infrastructures/repositories/role_permissions"
	repositorySystem "go-serviceboilerplate/infrastructures/repositories/system"
	repositoryUserTokens "go-serviceboilerplate/infrastructures/repositories/user_tokens"
	repositoryUsers "go-serviceboilerplate/infrastructures/repositories/users"
	"go-serviceboilerplate/infrastructures/security"
	accountsAPI "go-serviceboilerplate/interfaces/http/api/accounts"
	adminAPI "go-serviceboilerplate/interfaces/http/api/admin"
	healthAPI "go-serviceboilerplate/interfaces/http/api/health"
	oauthAPI "go-serviceboilerplate/interfaces/http/api/oauth"
	systemAPI "go-serviceboilerplate/interfaces/http/api/system"
	ipExtractorInterface "go-serviceboilerplate/interfaces/http/ip_extractor"
	authenticationsMiddleware "go-serviceboilerplate/interfaces/http/middlewares/authentications"
	loggerMiddleware "go-serviceboilerplate/interfaces/http/middlewares/logger"
	noStoreMiddleware "go-serviceboilerplate/interfaces/http/middlewares/no_store"
	panicRecoveryMiddleware "go-serviceboilerplate/interfaces/http/middlewares/panic_recovery"
	rateLimitMiddleware "go-serviceboilerplate/interfaces/http/middlewares/rate_limit"
	requestContextMiddleware "go-serviceboilerplate/interfaces/http/middlewares/request_context"
	requestLimitMiddleware "go-serviceboilerplate/interfaces/http/middlewares/request_limit"
	"go-serviceboilerplate/interfaces/http/validator"
	startupInterface "go-serviceboilerplate/interfaces/startup"
	"net/http"
	"os"
	"os/signal"
	"slices"
	"syscall"

	"github.com/labstack/echo/v4"
	echoMiddleware "github.com/labstack/echo/v4/middleware"
	echoSwagger "github.com/swaggo/echo-swagger"
)

// @title Boilerplate Go Echo API Service
// @version 1.0
// @description Boilerplate Go Echo API Service
// @securityDefinitions.apikey BearerAuth
// @in header
// @name Authorization
// @description Type "Bearer" followed by a space and the access token
func main() {
	// os.Exit skips deferred calls, so the app runs in run() and only the exit code is handled here.
	// A non-zero code tells the container runtime (Kubernetes, Docker) that the app failed
	os.Exit(run())
}

func run() int {
	// App context — cancelled on SIGINT/SIGTERM. Pass it to background jobs so they stop on shutdown.
	// HTTP requests do not derive from it: on shutdown in-flight requests are allowed to finish (SHUTDOWN_TIMEOUT)
	appCtx, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()

	// Configuration
	configs := configurations.NewConfigurations()

	// Initialize database instances
	dbInstances := databases.NewDatabaseInstance(configs)

	// OAuth clients (web, ios, admin, services...). Startup fails when the file is missing or invalid
	clientsRegistry := oauth_clients.LoadRegistry(configs)

	// Security
	passwordHashSecurity := security.NewPasswordHashSecurity(configs)
	tokenManagerSecurity := security.NewTokenManagerSecurity(configs)

	// Mailer
	mailer := mailers.NewMailer(configs)

	// Repositories
	systemRepositories := repositorySystem.NewSystemRepositories(dbInstances)
	usersRepositories := repositoryUsers.NewUsersRepositories(dbInstances)
	oauthRepositories := repositoryOAuth.NewOAuthRepositories(dbInstances)
	userTokensRepositories := repositoryUserTokens.NewUserTokensRepositories(dbInstances)
	rolePermissionsRepositories := repositoryRolePermissions.NewRolePermissionsRepositories(dbInstances)

	// Usecases
	systemUsecase := usecaseSystem.NewSystemUsecase(systemRepositories)
	oauthUsecase := usecaseOAuth.NewOAuthUsecase(configs, clientsRegistry, usersRepositories, rolePermissionsRepositories, oauthRepositories, tokenManagerSecurity, passwordHashSecurity)
	accountsUsecase := usecaseAccounts.NewAccountsUsecase(configs, clientsRegistry, mailer, usersRepositories, oauthRepositories, userTokensRepositories, rolePermissionsRepositories, passwordHashSecurity)
	adminUsecase := usecaseAdmin.NewAdminUsecase(configs, accountsUsecase, usersRepositories, rolePermissionsRepositories, oauthRepositories)
	authenticationsUsecase := usecaseAuthentications.NewAuthenticationsUsecase(tokenManagerSecurity, rolePermissionsRepositories)

	// Handlers
	systemHandler := systemAPI.NewSystemHandler(systemUsecase)
	oauthHandler := oauthAPI.NewOAuthHandler(configs, oauthUsecase)
	accountsHandler := accountsAPI.NewAccountsHandler(accountsUsecase)
	adminHandler := adminAPI.NewAdminHandler(adminUsecase)

	// Readiness checks: add every dependency the service needs to serve traffic (e.g. "redis": mainRedis.Ping)
	startupHandler := startupInterface.NewStartupHandler(configs, accountsUsecase)
	healthHandler := healthAPI.NewHealthHandler(configs, map[string]healthAPI.ReadinessCheck{
		"database": dbInstances.Ping,
	})

	// Startup tasks run before any route is served
	startupHandler.Run(appCtx)

	// Middlewares & Misc
	slogLoggerMiddleware := loggerMiddleware.NewSlogLoggerMiddleware(configs)
	authMw := authenticationsMiddleware.NewAuthenticationsMiddleware(authenticationsUsecase, authenticationsUsecase)
	rateLimit := rateLimitMiddleware.NewRateLimitMiddleware(configs)

	// CORS allows exactly the origins of the OAuth clients. No client origin means no browser origin is allowed
	corsConfig := configs.Envs.Application.CORSConfig
	allowedOrigins := clientsRegistry.AllowedOrigins()
	corsConfig.AllowOriginFunc = func(origin string) (bool, error) {
		return slices.Contains(allowedOrigins, origin), nil
	}

	// Routes
	e := echo.New()
	e.HideBanner = true
	e.HidePort = true // startup is logged through slog
	e.IPExtractor = ipExtractorInterface.NewIPExtractor(configs)
	// Order matters: the request ID must exist before logging, CORS must run before anything that can reject a request
	// (so browsers can read the error), and the timeout must wrap everything that does work
	e.Use(requestContextMiddleware.NewRequestIDMiddleware())
	e.Use(slogLoggerMiddleware)
	e.Use(panicRecoveryMiddleware.NewPanicRecoveryMiddleware())
	e.Use(echoMiddleware.CORSWithConfig(corsConfig))
	e.Use(requestLimitMiddleware.NewBodyLimitMiddleware(configs))
	e.Use(requestContextMiddleware.NewRequestTimeoutMiddleware(configs))

	e.Validator = validator.NewCustomValidator()
	e.HTTPErrorHandler = utils.HttpErrorHandler

	// Health probes (/healthz, /readyz)
	healthHandler.RegisterRoutes(e)

	// System Routes
	systemRoutes := e.Group("/system")
	systemHandler.RegisterRoutes(systemRoutes)

	// OAuth (/oauth/*), accounts (/auth/*) and admin (/admin/*)
	oauthHandler.RegisterRoutes(e.Group("/oauth", noStoreMiddleware.NewNoStoreMiddleware()), rateLimit)
	accountsHandler.RegisterRoutes(e.Group("/auth"), rateLimit, authMw.Authenticate, authMw.RequireUser)
	adminHandler.RegisterRoutes(e.Group("/admin", authMw.Authenticate), authMw.RequirePermission)

	// Swagger
	e.GET("/swagger/*", echoSwagger.WrapHandler)

	// Connection-level timeouts. ReadHeaderTimeout is on by default; the others are opt-in via env (see .env_example)
	e.Server.ReadHeaderTimeout = configs.Envs.Application.ServerReadHeaderTimeout
	e.Server.ReadTimeout = configs.Envs.Application.ServerReadTimeout
	e.Server.WriteTimeout = configs.Envs.Application.ServerWriteTimeout
	e.Server.IdleTimeout = configs.Envs.Application.ServerIdleTimeout

	// e.Start blocks until the server stops, so it runs in a goroutine while run() waits for a shutdown signal.
	// A startup or runtime failure is sent back here so it goes through the same cleanup as a normal shutdown
	serverErr := make(chan error, 1)
	go func() {
		configs.Logger.Info("HTTP server starting", "port", configs.Envs.Application.Port)

		if err := e.Start(fmt.Sprintf(":%s", configs.Envs.Application.Port)); err != nil && !errors.Is(err, http.ErrServerClosed) {
			serverErr <- err
		}
	}()

	exitCode := 0

	select {
	case <-appCtx.Done():
		configs.Logger.Info("Shutdown signal received, stopping gracefully")
	case err := <-serverErr:
		configs.Logger.Error("HTTP server failed, shutting down", "error", err)
		exitCode = 1
	}

	stop() // a second Ctrl+C now terminates immediately

	// Not derived from appCtx (already cancelled): gives in-flight requests up to SHUTDOWN_TIMEOUT to finish
	shutdownCtx := context.Background()
	if timeout := configs.Envs.Application.ShutdownTimeout; timeout > 0 {
		var cancel context.CancelFunc
		shutdownCtx, cancel = context.WithTimeout(shutdownCtx, timeout)
		defer cancel()
	}

	// Stop accepting requests and wait for in-flight ones, then close the resources they use
	if err := e.Shutdown(shutdownCtx); err != nil {
		configs.Logger.Error("HTTP server shutdown failed", "error", err)
		exitCode = 1
	}

	if err := dbInstances.Close(); err != nil {
		configs.Logger.Error("Database close failed", "error", err)
		exitCode = 1
	}

	configs.Logger.Info("Shutdown complete", "exit_code", exitCode)

	return exitCode
}
