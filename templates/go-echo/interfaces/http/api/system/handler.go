package system

import (
	"net/http"

	"github.com/labstack/echo/v4"

	usecaseSystem "go-serviceboilerplate/applications/usecases/system"
	"go-serviceboilerplate/commons/utils"
)

type SystemHandler struct {
	systemUsecase *usecaseSystem.SystemUsecase
}

func NewSystemHandler(systemUsecase *usecaseSystem.SystemUsecase ) *SystemHandler {
	return &SystemHandler{systemUsecase}
}

func (h *SystemHandler) GetSystemInfo(c echo.Context) error {
	ctx := c.Request().Context()
	systemInfo := h.systemUsecase.GetSystemInfo(ctx)

	return utils.SuccessResponse(c, utils.SuccessResponseConfig{
		Code:    http.StatusOK,
		Message: "System information retrieved successfully",
		Data:    systemInfo,
	})
}