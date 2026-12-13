package models

import (
	"errors"
	"slices"
)

var (
	ErrRoleNotFound       = errors.New("role not found")
	ErrRoleNameTaken      = errors.New("a role with this name already exists")
	ErrRoleInUse          = errors.New("the role is held by users: remove it from them first")
	ErrSystemRoleReadOnly = errors.New("system roles cannot be edited or deleted")
	ErrUnknownPermission  = errors.New("unknown permission")
)

type PermissionDefinition struct {
	Key         string
	Resource    string
	Category    string
	Name        string
	Description string
}

type SystemRoleDefinition struct {
	Key         string
	Name        string
	Description string
	Permissions []string
}

type PermissionSet map[string]struct{}

type UserAccess struct {
	Permissions PermissionSet
	Suspended   bool
}

// NewPermissionSet builds a PermissionSet from permission keys. Duplicates collapse into one entry.
func NewPermissionSet(permissions ...string) PermissionSet {
	set := make(PermissionSet, len(permissions))
	for _, permission := range permissions {
		set[permission] = struct{}{}
	}

	return set
}

// Has reports whether the permission is held.
func (p PermissionSet) Has(permission string) bool {
	_, ok := p[permission]
	return ok
}

// HasAny reports whether at least one of the permissions is held. It is false when no permission is given.
func (p PermissionSet) HasAny(permissions ...string) bool {
	for _, permission := range permissions {
		if p.Has(permission) {
			return true
		}
	}

	return false
}

// HasAll reports whether every one of the permissions is held. It is false when no permission is given, so an empty
// requirement never grants access by accident.
func (p PermissionSet) HasAll(permissions ...string) bool {
	if len(permissions) == 0 {
		return false
	}

	for _, permission := range permissions {
		if !p.Has(permission) {
			return false
		}
	}

	return true
}

// Keys returns the held permission keys sorted alphabetically, so responses stay stable between requests.
func (p PermissionSet) Keys() []string {
	keys := make([]string, 0, len(p))
	for key := range p {
		keys = append(keys, key)
	}
	slices.Sort(keys)

	return keys
}
