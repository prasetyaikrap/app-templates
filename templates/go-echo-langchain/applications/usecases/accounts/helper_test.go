package accounts

import (
	"go-serviceboilerplate/commons/models"
	"slices"
	"testing"
)

func TestBuildActionLink(t *testing.T) {
	tests := []struct{ base, want string }{
		{"https://app.example.com/verify-email", "https://app.example.com/verify-email?token=abc"},
		{"https://app.example.com/reset?lang=id", "https://app.example.com/reset?lang=id&token=abc"},
		{"myapp://verify-email", "myapp://verify-email?token=abc"},
	}
	for _, tt := range tests {
		got, err := buildActionLink(tt.base, "abc")
		if err != nil || got != tt.want {
			t.Errorf("buildActionLink(%q) = %q, %v, want %q", tt.base, got, err, tt.want)
		}
	}
}

func TestSummarizeRolesSplitsGlobalAndScopedAccess(t *testing.T) {
	role := func(name, scopeType, scopeID string, keys ...string) models.UserRoleAssignment {
		assignment := models.UserRoleAssignment{Role: models.Role{ID: name, Name: name, ScopeType: scopeType}, ScopeID: scopeID}
		for _, key := range keys {
			assignment.Permissions = append(assignment.Permissions, models.RolePermission{PermissionKey: key})
		}

		return assignment
	}

	summaries, access := summarizeRoles([]models.UserRoleAssignment{
		role("editor", "global", "", "g1"),
		role("viewer", "workspace", "w1", "b", "a"),
		role("owner", "workspace", "w2", "c"),
		role("viewer", "workspace", "w2", "a"),
	})

	if len(summaries) != 4 || summaries[1].ScopeType != "workspace" || summaries[1].ScopeID != "w1" {
		t.Errorf("summaries = %+v", summaries)
	}
	if !slices.Equal(access.Global, []string{"g1"}) {
		t.Errorf("global = %v", access.Global)
	}
	if got := access.Scopes["workspace"]["w1"]; !slices.Equal(got, []string{"a", "b"}) {
		t.Errorf("w1 = %v", got)
	}
	if got := access.Scopes["workspace"]["w2"]; !slices.Equal(got, []string{"a", "c"}) {
		t.Errorf("w2 = %v", got)
	}
}

func TestSummarizeRolesWithoutRolesNeverReturnsNil(t *testing.T) {
	summaries, access := summarizeRoles(nil)

	if summaries == nil || access.Global == nil || access.Scopes == nil {
		t.Errorf("want empty values, got %+v %+v", summaries, access)
	}
}
