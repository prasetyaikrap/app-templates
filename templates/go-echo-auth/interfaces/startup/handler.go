package startup

import (
	"context"
	"go-serviceboilerplate/infrastructures/configurations"

	usecaseAccounts "go-serviceboilerplate/applications/usecases/accounts"
)

type StartupHandler struct {
	configs         *configurations.Configs
	accountsUsecase *usecaseAccounts.AccountsUsecase
}

func NewStartupHandler(configs *configurations.Configs, accountsUsecase *usecaseAccounts.AccountsUsecase) *StartupHandler {
	return &StartupHandler{configs, accountsUsecase}
}

// Run executes the tasks that must finish before the server accepts requests: syncing the env-managed superadmin.
// It stops the service when a task fails, so a broken setup never serves traffic.
func (h *StartupHandler) Run(ctx context.Context) {
	if err := h.accountsUsecase.SyncSuperadmin(ctx); err != nil {
		h.configs.Logger.Fatal("Superadmin sync failed", "error", err)
	}
}
