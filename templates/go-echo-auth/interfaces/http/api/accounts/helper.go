package accounts

import (
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/commons/utils"

	"github.com/labstack/echo/v4"
)

func bindAndValidate(c echo.Context, req any) error {
	if err := c.Bind(req); err != nil {
		return utils.NewClientError(models.ErrRequestUnreadable)
	}
	if err := c.Validate(req); err != nil {
		return utils.NewClientError(err)
	}

	return nil
}
