package admin

import (
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/commons/utils"
	"net/http"

	"github.com/labstack/echo/v4"

	usecaseAdmin "go-serviceboilerplate/applications/usecases/admin"
)

type AdminHandler struct {
	adminUsecase *usecaseAdmin.AdminUsecase
}

func NewAdminHandler(adminUsecase *usecaseAdmin.AdminUsecase) *AdminHandler {
	return &AdminHandler{adminUsecase}
}

// ListUsers godoc
// @Summary List users
// @Description Needs user_management_access. Filters: queries={"email":"...","full_name":"..."} (contains, case-insensitive). Sort: _sort=email,-created_at.
// @Tags Admin
// @Produce json
// @Security BearerAuth
// @Param queries query string false "JSON filters"
// @Param _sort query string false "Comma separated sort fields, - for descending"
// @Param _limit query int false "Page size (default 20)"
// @Param _page query int false "Page number"
// @Success 200 {object} utils.SuccessResponseWithMetadataConfig{data=[]models.AdminUserResponse}
// @Router /admin/users [get]
func (h *AdminHandler) ListUsers(c echo.Context) error {
	var req models.AdminUserListRequest
	if err := bindAndValidate(c, &req); err != nil {
		return utils.ErrorResponse(c, err)
	}

	filters, sorters, err := utils.GenerateFilterQueries(req.Queries, req.SortBy, userListOptions)
	if err != nil {
		return utils.ErrorResponse(c, utils.NewClientError(models.ErrQueriesNotJSONObject))
	}

	users, metadata, err := h.adminUsecase.ListUsers(c.Request().Context(), &models.Queries{Limit: req.Limit, Page: req.Page, Filters: filters, Sorters: sorters})
	if err != nil {
		return utils.ErrorResponse(c, err)
	}

	return utils.SuccessResponseWithMetadata(c, utils.SuccessResponseWithMetadataConfig{
		Code:    http.StatusOK,
		Message: "Users retrieved successfully",
		Data:    users,
		Metadata: utils.Metadata{
			TotalCount:  metadata.TotalCount,
			TotalPage:   metadata.TotalPage,
			CurrentPage: metadata.CurrentPage,
			PerPage:     metadata.PerPage,
		},
	})
}

// GetUser godoc
// @Summary Get a user
// @Description Needs user_management_access.
// @Tags Admin
// @Produce json
// @Security BearerAuth
// @Param id path string true "User ID"
// @Success 200 {object} utils.SuccessResponseConfig{data=models.AdminUserResponse}
// @Failure 404 {object} utils.ErrorResponseConfig
// @Router /admin/users/{id} [get]
func (h *AdminHandler) GetUser(c echo.Context) error {
	var req models.AdminUserParam
	if err := bindAndValidate(c, &req); err != nil {
		return utils.ErrorResponse(c, err)
	}

	user, err := h.adminUsecase.GetUser(c.Request().Context(), req.ID)
	if err != nil {
		return utils.ErrorResponse(c, err)
	}

	return utils.SuccessResponse(c, utils.SuccessResponseConfig{Code: http.StatusOK, Message: "User retrieved successfully", Data: user})
}

// UpdateUser godoc
// @Summary Suspend, unsuspend or mark a user's email verified
// @Description Needs user_management_modify. Suspending revokes the user's sessions. Refuses the env-managed account.
// @Tags Admin
// @Accept json
// @Produce json
// @Security BearerAuth
// @Param id path string true "User ID"
// @Param request body models.AdminUpdateUserRequest true "Fields to change"
// @Success 200 {object} utils.SuccessResponseConfig{data=models.AdminUserResponse}
// @Failure 403 {object} utils.ErrorResponseConfig
// @Failure 409 {object} utils.ErrorResponseConfig
// @Router /admin/users/{id} [patch]
func (h *AdminHandler) UpdateUser(c echo.Context) error {
	var req models.AdminUpdateUserRequest
	if err := bindAndValidate(c, &req); err != nil {
		return utils.ErrorResponse(c, err)
	}

	user, err := h.adminUsecase.UpdateUser(c.Request().Context(), req)
	if err != nil {
		return utils.ErrorResponse(c, err)
	}

	return utils.SuccessResponse(c, utils.SuccessResponseConfig{Code: http.StatusOK, Message: "User updated successfully", Data: user})
}

// ReplaceUserRoles godoc
// @Summary Replace a user's roles
// @Description Replaces the roles of the user inside one scope. scope_type defaults to global (empty scope_id, at least one role); a scoped call needs scope_id, every role must have that scope_type, and an empty role_ids removes the user from the scope. Needs user_management_assign_role, and the caller must hold every permission of each role added or removed in the global permissions plus that scope. The superadmin role is never assignable.
// @Tags Admin
// @Accept json
// @Produce json
// @Security BearerAuth
// @Param id path string true "User ID"
// @Param request body models.AdminReplaceRolesRequest true "The scope and the user's new role IDs in it"
// @Success 200 {object} utils.SuccessResponseConfig{data=models.AdminUserResponse}
// @Failure 403 {object} utils.ErrorResponseConfig
// @Failure 409 {object} utils.ErrorResponseConfig
// @Router /admin/users/{id}/roles [put]
func (h *AdminHandler) ReplaceUserRoles(c echo.Context) error {
	var req models.AdminReplaceRolesRequest
	if err := bindAndValidate(c, &req); err != nil {
		return utils.ErrorResponse(c, err)
	}

	user, err := h.adminUsecase.ReplaceUserRoles(c.Request().Context(), req)
	if err != nil {
		return utils.ErrorResponse(c, err)
	}

	return utils.SuccessResponse(c, utils.SuccessResponseConfig{Code: http.StatusOK, Message: "User roles updated successfully", Data: user})
}

// SendPasswordReset godoc
// @Summary Create a password reset link for a user
// @Description Needs user_management_modify. Emails the link when email is configured, otherwise returns it in the response. Optional body {"client_id": "..."} picks the app whose reset page the link opens (default: the admin's own client).
// @Tags Admin
// @Accept json
// @Produce json
// @Security BearerAuth
// @Param id path string true "User ID"
// @Param request body models.AdminPasswordResetRequest false "Optional client"
// @Success 200 {object} utils.SuccessResponseConfig{data=models.AdminPasswordResetResponse}
// @Failure 403 {object} utils.ErrorResponseConfig
// @Router /admin/users/{id}/password-reset [post]
func (h *AdminHandler) SendPasswordReset(c echo.Context) error {
	var req models.AdminPasswordResetRequest
	if err := bindAndValidate(c, &req); err != nil {
		return utils.ErrorResponse(c, err)
	}

	response, err := h.adminUsecase.SendPasswordReset(c.Request().Context(), req)
	if err != nil {
		return utils.ErrorResponse(c, err)
	}

	return utils.SuccessResponse(c, utils.SuccessResponseConfig{Code: http.StatusOK, Message: "Password reset prepared successfully", Data: response})
}

// RevokeUserSessions godoc
// @Summary Log a user out everywhere
// @Description Needs user_management_revoke_sessions. Refuses the env-managed account.
// @Tags Admin
// @Produce json
// @Security BearerAuth
// @Param id path string true "User ID"
// @Success 200 {object} utils.SuccessResponseConfig
// @Failure 403 {object} utils.ErrorResponseConfig
// @Router /admin/users/{id}/sessions [delete]
func (h *AdminHandler) RevokeUserSessions(c echo.Context) error {
	var req models.AdminUserParam
	if err := bindAndValidate(c, &req); err != nil {
		return utils.ErrorResponse(c, err)
	}

	revoked, err := h.adminUsecase.RevokeUserSessions(c.Request().Context(), req.ID)
	if err != nil {
		return utils.ErrorResponse(c, err)
	}

	return utils.SuccessResponse(c, utils.SuccessResponseConfig{Code: http.StatusOK, Message: "User sessions revoked", Data: map[string]int64{"revoked": revoked}})
}

// ListPermissions godoc
// @Summary The permission catalog, grouped by category
// @Description Needs rbac_access.
// @Tags Admin
// @Produce json
// @Security BearerAuth
// @Success 200 {object} utils.SuccessResponseConfig{data=[]models.PermissionGroup}
// @Router /admin/permissions [get]
func (h *AdminHandler) ListPermissions(c echo.Context) error {
	groups, err := h.adminUsecase.ListPermissions(c.Request().Context())
	if err != nil {
		return utils.ErrorResponse(c, err)
	}

	return utils.SuccessResponse(c, utils.SuccessResponseConfig{Code: http.StatusOK, Message: "Permissions retrieved successfully", Data: groups})
}

// ListRoles godoc
// @Summary List roles
// @Description Needs rbac_access. The optional scope_type query filters by scope type (global or a registered one).
// @Tags Admin
// @Produce json
// @Security BearerAuth
// @Param scope_type query string false "Only roles of this scope type"
// @Success 200 {object} utils.SuccessResponseConfig{data=[]models.RoleResponse}
// @Failure 400 {object} utils.ErrorResponseConfig
// @Router /admin/roles [get]
func (h *AdminHandler) ListRoles(c echo.Context) error {
	var req models.ListRolesRequest
	if err := bindAndValidate(c, &req); err != nil {
		return utils.ErrorResponse(c, err)
	}

	roles, err := h.adminUsecase.ListRoles(c.Request().Context(), req.ScopeType)
	if err != nil {
		return utils.ErrorResponse(c, err)
	}

	return utils.SuccessResponse(c, utils.SuccessResponseConfig{Code: http.StatusOK, Message: "Roles retrieved successfully", Data: roles})
}

// GetRole godoc
// @Summary Get a role
// @Description Needs rbac_access.
// @Tags Admin
// @Produce json
// @Security BearerAuth
// @Param id path string true "Role ID"
// @Success 200 {object} utils.SuccessResponseConfig{data=models.RoleResponse}
// @Failure 404 {object} utils.ErrorResponseConfig
// @Router /admin/roles/{id} [get]
func (h *AdminHandler) GetRole(c echo.Context) error {
	var req models.RoleParam
	if err := bindAndValidate(c, &req); err != nil {
		return utils.ErrorResponse(c, err)
	}

	role, err := h.adminUsecase.GetRole(c.Request().Context(), req.ID)
	if err != nil {
		return utils.ErrorResponse(c, err)
	}

	return utils.SuccessResponse(c, utils.SuccessResponseConfig{Code: http.StatusOK, Message: "Role retrieved successfully", Data: role})
}

// CreateRole godoc
// @Summary Create a custom role
// @Description Needs rbac_create. scope_type defaults to global and must be registered. The caller can only grant permissions they hold, and they must fit the scope type.
// @Tags Admin
// @Accept json
// @Produce json
// @Security BearerAuth
// @Param request body models.CreateRoleRequest true "Role"
// @Success 201 {object} utils.SuccessResponseConfig{data=models.RoleResponse}
// @Failure 400 {object} utils.ErrorResponseConfig
// @Failure 409 {object} utils.ErrorResponseConfig
// @Router /admin/roles [post]
func (h *AdminHandler) CreateRole(c echo.Context) error {
	var req models.CreateRoleRequest
	if err := bindAndValidate(c, &req); err != nil {
		return utils.ErrorResponse(c, err)
	}

	role, err := h.adminUsecase.CreateRole(c.Request().Context(), req)
	if err != nil {
		return utils.ErrorResponse(c, err)
	}

	return utils.SuccessResponse(c, utils.SuccessResponseConfig{Code: http.StatusCreated, Message: "Role created successfully", Data: role})
}

// UpdateRole godoc
// @Summary Update a custom role
// @Description Needs rbac_modify. System roles are read-only.
// @Tags Admin
// @Accept json
// @Produce json
// @Security BearerAuth
// @Param id path string true "Role ID"
// @Param request body models.UpdateRoleRequest true "Fields to change"
// @Success 200 {object} utils.SuccessResponseConfig{data=models.RoleResponse}
// @Failure 403 {object} utils.ErrorResponseConfig
// @Router /admin/roles/{id} [patch]
func (h *AdminHandler) UpdateRole(c echo.Context) error {
	var req models.UpdateRoleRequest
	if err := bindAndValidate(c, &req); err != nil {
		return utils.ErrorResponse(c, err)
	}

	role, err := h.adminUsecase.UpdateRole(c.Request().Context(), req)
	if err != nil {
		return utils.ErrorResponse(c, err)
	}

	return utils.SuccessResponse(c, utils.SuccessResponseConfig{Code: http.StatusOK, Message: "Role updated successfully", Data: role})
}

// DeleteRole godoc
// @Summary Delete a custom role
// @Description Needs rbac_delete. System roles and roles that a user holds cannot be deleted.
// @Tags Admin
// @Produce json
// @Security BearerAuth
// @Param id path string true "Role ID"
// @Success 200 {object} utils.SuccessResponseConfig
// @Failure 403 {object} utils.ErrorResponseConfig
// @Failure 409 {object} utils.ErrorResponseConfig
// @Router /admin/roles/{id} [delete]
func (h *AdminHandler) DeleteRole(c echo.Context) error {
	var req models.RoleParam
	if err := bindAndValidate(c, &req); err != nil {
		return utils.ErrorResponse(c, err)
	}
	if err := h.adminUsecase.DeleteRole(c.Request().Context(), req.ID); err != nil {
		return utils.ErrorResponse(c, err)
	}

	return utils.SuccessResponse(c, utils.SuccessResponseConfig{Code: http.StatusOK, Message: "Role deleted successfully"})
}
