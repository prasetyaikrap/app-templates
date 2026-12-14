package models

import (
	"errors"
	"time"
)

var (
	ErrPermissionsNotLoaded     = errors.New("permissions were not loaded for this request")
	ErrLastAdmin                = errors.New("this is the last active admin and the superadmin is not active: appoint another admin first, or enable the superadmin through SUPERADMIN_EMAIL")
	ErrSuperadminNotAssignable  = errors.New("the superadmin role cannot be assigned")
	ErrQueriesNotJSONObject     = errors.New("queries must be a JSON object")
	ErrRoleNameRequired         = errors.New("name is required")
	ErrRoleNameEmpty            = errors.New("name must not be empty")
	ErrGrantOnlyHeldPermissions = errors.New("you can only grant permissions you hold yourself")
	ErrRoleChangeNotPermitted   = errors.New("you cannot assign or remove a role unless you hold all of its permissions")
	ErrScopeIDRequired          = errors.New("scope_id is required for a scoped role")
	ErrScopeIDNotAllowed        = errors.New("scope_id must be empty for global roles")
	ErrRolesRequired            = errors.New("role_ids must hold at least one role for the global scope")
	ErrRoleScopeTypeMismatch    = errors.New("every role must belong to the scope_type of the request")
)

type AdminUserResponse struct {
	ID            string        `json:"id"`
	Email         string        `json:"email"`
	FullName      string        `json:"full_name"`
	IsSystem      bool          `json:"is_system"`
	EmailVerified bool          `json:"email_verified"`
	Suspended     bool          `json:"suspended"`
	Roles         []RoleSummary `json:"roles"`
	CreatedAt     time.Time     `json:"created_at"`
	UpdatedAt     time.Time     `json:"updated_at"`
}

type AdminUserListRequest struct {
	BaseQueriesRequest
}

type AdminUserParam struct {
	ID string `param:"id" validate:"required"`
}

type AdminUpdateUserRequest struct {
	AdminUserParam
	Suspended     *bool `json:"suspended"`
	EmailVerified *bool `json:"email_verified"`
}

type AdminReplaceRolesRequest struct {
	AdminUserParam
	ScopeType string   `json:"scope_type" validate:"max=50"`
	ScopeID   string   `json:"scope_id" validate:"max=100"`
	RoleIDs   []string `json:"role_ids" validate:"dive,required"`
}

type AdminPasswordResetRequest struct {
	AdminUserParam
	ClientID string `json:"client_id"`
}

type AdminPasswordResetResponse struct {
	Sent      bool   `json:"sent"`
	ResetLink string `json:"reset_link,omitempty"`
}

type PermissionGroup struct {
	Category    string       `json:"category"`
	Permissions []Permission `json:"permissions"`
}

type RoleResponse struct {
	ID          string    `json:"id"`
	Key         *string   `json:"key"`
	ScopeType   string    `json:"scope_type"`
	Name        string    `json:"name"`
	Description string    `json:"description"`
	IsSystem    bool      `json:"is_system"`
	Permissions []string  `json:"permissions"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

type RoleParam struct {
	ID string `param:"id" validate:"required"`
}

type ListRolesRequest struct {
	ScopeType string `query:"scope_type" validate:"max=50"`
}

type CreateRoleRequest struct {
	ScopeType   string   `json:"scope_type" validate:"max=50"`
	Name        string   `json:"name" validate:"required,min=1,max=100"`
	Description string   `json:"description" validate:"max=1000"`
	Permissions []string `json:"permissions"`
}

type UpdateRoleRequest struct {
	RoleParam
	Name        *string   `json:"name" validate:"omitempty,min=1,max=100"`
	Description *string   `json:"description" validate:"omitempty,max=1000"`
	Permissions *[]string `json:"permissions"`
}
