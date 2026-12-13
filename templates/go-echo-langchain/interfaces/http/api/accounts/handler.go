package accounts

import (
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/commons/utils"
	"net/http"

	"github.com/labstack/echo/v4"

	usecaseAccounts "go-serviceboilerplate/applications/usecases/accounts"
)

type AccountsHandler struct {
	accountsUsecase *usecaseAccounts.AccountsUsecase
}

func NewAccountsHandler(accountsUsecase *usecaseAccounts.AccountsUsecase) *AccountsHandler {
	return &AccountsHandler{accountsUsecase}
}

// Register godoc
// @Summary Create an account
// @Description Creates an account with the member role and, when email is configured, sends a verification email. The app then runs the normal login flow.
// @Tags Accounts
// @Accept json
// @Produce json
// @Param request body models.RegisterRequest true "Account details"
// @Success 201 {object} utils.SuccessResponseConfig{data=models.RegisterResponse}
// @Failure 400 {object} utils.ErrorResponseConfig
// @Failure 409 {object} utils.ErrorResponseConfig
// @Failure 429 {object} utils.ErrorResponseConfig
// @Router /auth/register [post]
func (h *AccountsHandler) Register(c echo.Context) error {
	var req models.RegisterRequest
	if err := bindAndValidate(c, &req); err != nil {
		return utils.ErrorResponse(c, err)
	}

	response, err := h.accountsUsecase.Register(c.Request().Context(), req)
	if err != nil {
		return utils.ErrorResponse(c, err)
	}

	return utils.SuccessResponse(c, utils.SuccessResponseConfig{Code: http.StatusCreated, Message: "Account created successfully", Data: response})
}

// VerifyEmail godoc
// @Summary Verify an email address
// @Tags Accounts
// @Accept json
// @Produce json
// @Param request body models.VerifyEmailRequest true "Token from the verification email"
// @Success 200 {object} utils.SuccessResponseConfig
// @Failure 400 {object} utils.ErrorResponseConfig
// @Router /auth/verify-email [post]
func (h *AccountsHandler) VerifyEmail(c echo.Context) error {
	var req models.VerifyEmailRequest
	if err := bindAndValidate(c, &req); err != nil {
		return utils.ErrorResponse(c, err)
	}
	if err := h.accountsUsecase.VerifyEmail(c.Request().Context(), req.Token); err != nil {
		return utils.ErrorResponse(c, err)
	}

	return utils.SuccessResponse(c, utils.SuccessResponseConfig{Code: http.StatusOK, Message: "Email verified successfully"})
}

// ResendVerification godoc
// @Summary Resend the verification email
// @Tags Accounts
// @Produce json
// @Security BearerAuth
// @Success 200 {object} utils.SuccessResponseConfig
// @Failure 400 {object} utils.ErrorResponseConfig
// @Failure 503 {object} utils.ErrorResponseConfig
// @Router /auth/verify-email/resend [post]
func (h *AccountsHandler) ResendVerification(c echo.Context) error {
	if err := h.accountsUsecase.ResendVerification(c.Request().Context()); err != nil {
		return utils.ErrorResponse(c, err)
	}

	return utils.SuccessResponse(c, utils.SuccessResponseConfig{Code: http.StatusOK, Message: "Verification email sent"})
}

// ForgotPassword godoc
// @Summary Ask for a password reset email
// @Description Always answers 202 for a valid request, whether or not the email has an account.
// @Tags Accounts
// @Accept json
// @Produce json
// @Param request body models.ForgotPasswordRequest true "Email and client"
// @Success 202 {object} utils.SuccessResponseConfig
// @Failure 400 {object} utils.ErrorResponseConfig
// @Failure 503 {object} utils.ErrorResponseConfig
// @Router /auth/password/forgot [post]
func (h *AccountsHandler) ForgotPassword(c echo.Context) error {
	var req models.ForgotPasswordRequest
	if err := bindAndValidate(c, &req); err != nil {
		return utils.ErrorResponse(c, err)
	}
	if err := h.accountsUsecase.ForgotPassword(c.Request().Context(), req); err != nil {
		return utils.ErrorResponse(c, err)
	}

	return utils.SuccessResponse(c, utils.SuccessResponseConfig{Code: http.StatusAccepted, Message: "If the email has an account, a reset link was sent"})
}

// ResetPassword godoc
// @Summary Set a new password with a reset token
// @Description Revokes every session of the account.
// @Tags Accounts
// @Accept json
// @Produce json
// @Param request body models.ResetPasswordRequest true "Token and new password"
// @Success 200 {object} utils.SuccessResponseConfig
// @Failure 400 {object} utils.ErrorResponseConfig
// @Router /auth/password/reset [post]
func (h *AccountsHandler) ResetPassword(c echo.Context) error {
	var req models.ResetPasswordRequest
	if err := bindAndValidate(c, &req); err != nil {
		return utils.ErrorResponse(c, err)
	}
	if err := h.accountsUsecase.ResetPassword(c.Request().Context(), req); err != nil {
		return utils.ErrorResponse(c, err)
	}

	return utils.SuccessResponse(c, utils.SuccessResponseConfig{Code: http.StatusOK, Message: "Password reset successfully"})
}

// Features godoc
// @Summary Which account flows are available
// @Tags Accounts
// @Produce json
// @Success 200 {object} utils.SuccessResponseConfig{data=models.FeaturesResponse}
// @Router /auth/features [get]
func (h *AccountsHandler) Features(c echo.Context) error {
	return utils.SuccessResponse(c, utils.SuccessResponseConfig{
		Code:    http.StatusOK,
		Message: "Features retrieved successfully",
		Data:    h.accountsUsecase.Features(c.Request().Context()),
	})
}

// GetMe godoc
// @Summary The logged-in user's profile, roles and permissions
// @Tags Accounts
// @Produce json
// @Security BearerAuth
// @Success 200 {object} utils.SuccessResponseConfig{data=models.MeResponse}
// @Failure 401 {object} utils.ErrorResponseConfig
// @Router /auth/me [get]
func (h *AccountsHandler) GetMe(c echo.Context) error {
	me, err := h.accountsUsecase.GetMe(c.Request().Context())
	if err != nil {
		return utils.ErrorResponse(c, err)
	}

	return utils.SuccessResponse(c, utils.SuccessResponseConfig{Code: http.StatusOK, Message: "Profile retrieved successfully", Data: me})
}

// ChangePassword godoc
// @Summary Change the password
// @Description Revokes the user's other sessions. The current session stays logged in.
// @Tags Accounts
// @Accept json
// @Produce json
// @Security BearerAuth
// @Param request body models.ChangePasswordRequest true "Current and new password"
// @Success 200 {object} utils.SuccessResponseConfig
// @Failure 400 {object} utils.ErrorResponseConfig
// @Failure 403 {object} utils.ErrorResponseConfig
// @Router /auth/me/password [put]
func (h *AccountsHandler) ChangePassword(c echo.Context) error {
	var req models.ChangePasswordRequest
	if err := bindAndValidate(c, &req); err != nil {
		return utils.ErrorResponse(c, err)
	}
	if err := h.accountsUsecase.ChangePassword(c.Request().Context(), req); err != nil {
		return utils.ErrorResponse(c, err)
	}

	return utils.SuccessResponse(c, utils.SuccessResponseConfig{Code: http.StatusOK, Message: "Password changed successfully"})
}

// RevokeAllSessions godoc
// @Summary Log out everywhere
// @Tags Accounts
// @Produce json
// @Security BearerAuth
// @Success 200 {object} utils.SuccessResponseConfig
// @Router /auth/me/sessions [delete]
func (h *AccountsHandler) RevokeAllSessions(c echo.Context) error {
	if err := h.accountsUsecase.RevokeAllSessions(c.Request().Context()); err != nil {
		return utils.ErrorResponse(c, err)
	}

	return utils.SuccessResponse(c, utils.SuccessResponseConfig{Code: http.StatusOK, Message: "All sessions revoked"})
}
