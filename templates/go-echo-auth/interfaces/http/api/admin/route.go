package admin

import (
	"go-serviceboilerplate/commons/constants"

	"github.com/labstack/echo/v4"
)

// RegisterRoutes registers /admin/* on the group. The group must already authenticate the request, and each route
// requires its own permission (RequirePermission loads the permissions from the database and rejects suspended users).
func (h *AdminHandler) RegisterRoutes(g *echo.Group, requirePermission func(...string) echo.MiddlewareFunc) {
	g.GET("/users", h.ListUsers, requirePermission(constants.PERMISSION_USER_MANAGEMENT_ACCESS))
	g.GET("/users/:id", h.GetUser, requirePermission(constants.PERMISSION_USER_MANAGEMENT_ACCESS))
	g.PATCH("/users/:id", h.UpdateUser, requirePermission(constants.PERMISSION_USER_MANAGEMENT_MODIFY))
	g.PUT("/users/:id/roles", h.ReplaceUserRoles, requirePermission(constants.PERMISSION_USER_MANAGEMENT_ASSIGN_ROLE))
	g.POST("/users/:id/password-reset", h.SendPasswordReset, requirePermission(constants.PERMISSION_USER_MANAGEMENT_MODIFY))
	g.DELETE("/users/:id/sessions", h.RevokeUserSessions, requirePermission(constants.PERMISSION_USER_MANAGEMENT_REVOKE_SESSIONS))

	g.GET("/permissions", h.ListPermissions, requirePermission(constants.PERMISSION_RBAC_ACCESS))
	g.GET("/roles", h.ListRoles, requirePermission(constants.PERMISSION_RBAC_ACCESS))
	g.GET("/roles/:id", h.GetRole, requirePermission(constants.PERMISSION_RBAC_ACCESS))
	g.POST("/roles", h.CreateRole, requirePermission(constants.PERMISSION_RBAC_CREATE))
	g.PATCH("/roles/:id", h.UpdateRole, requirePermission(constants.PERMISSION_RBAC_MODIFY))
	g.DELETE("/roles/:id", h.DeleteRole, requirePermission(constants.PERMISSION_RBAC_DELETE))
}
