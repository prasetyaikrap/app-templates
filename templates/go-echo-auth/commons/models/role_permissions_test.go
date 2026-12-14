package models_test

import (
	"go-serviceboilerplate/commons/models"
	"slices"
	"testing"
)

func TestPermissionSetHas(t *testing.T) {
	set := models.NewPermissionSet("a", "b", "a")

	if len(set) != 2 {
		t.Errorf("duplicates should collapse, got %d entries", len(set))
	}
	if !set.Has("a") || set.Has("c") {
		t.Error("Has returned the wrong answer")
	}
}

func TestPermissionSetHasAny(t *testing.T) {
	set := models.NewPermissionSet("a", "b")

	tests := []struct {
		name  string
		input []string
		want  bool
	}{
		{"one held", []string{"x", "a"}, true},
		{"none held", []string{"x", "y"}, false},
		{"empty requirement", nil, false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := set.HasAny(tt.input...); got != tt.want {
				t.Errorf("got %v, want %v", got, tt.want)
			}
		})
	}
}

func TestPermissionSetHasAll(t *testing.T) {
	set := models.NewPermissionSet("a", "b")

	tests := []struct {
		name  string
		input []string
		want  bool
	}{
		{"all held", []string{"a", "b"}, true},
		{"one missing", []string{"a", "x"}, false},
		{"empty requirement never grants", nil, false},
	}
	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			if got := set.HasAll(tt.input...); got != tt.want {
				t.Errorf("got %v, want %v", got, tt.want)
			}
		})
	}

	if models.PermissionSet(nil).Has("a") || models.PermissionSet(nil).HasAll("a") {
		t.Error("a nil set holds nothing")
	}
}

func TestPermissionSetKeysAreSorted(t *testing.T) {
	got := models.NewPermissionSet("c", "a", "b").Keys()

	if !slices.Equal(got, []string{"a", "b", "c"}) {
		t.Errorf("got %v", got)
	}
	if keys := (models.PermissionSet{}).Keys(); keys == nil || len(keys) != 0 {
		t.Errorf("an empty set should give an empty non-nil slice, got %v", keys)
	}
}

func TestNormalizeEmail(t *testing.T) {
	if got := models.NormalizeEmail("  Jane.Doe@Example.COM "); got != "jane.doe@example.com" {
		t.Errorf("got %q", got)
	}
}

func TestUserAccessInMergesGlobalAndScope(t *testing.T) {
	access := &models.UserAccess{
		Global: models.NewPermissionSet("g"),
		Scopes: map[string]map[string]models.PermissionSet{"workspace": {"w1": models.NewPermissionSet("a"), "w2": models.NewPermissionSet("b")}},
	}

	if got := access.In("workspace", "w1").Keys(); !slices.Equal(got, []string{"a", "g"}) {
		t.Errorf("w1 = %v", got)
	}
	if got := access.In("workspace", "unknown").Keys(); !slices.Equal(got, []string{"g"}) {
		t.Errorf("unknown id = %v", got)
	}
	if got := access.In("other", "w1").Keys(); !slices.Equal(got, []string{"g"}) {
		t.Errorf("unknown type = %v", got)
	}

	access.In("workspace", "w1")["x"] = struct{}{}
	if access.Global.Has("x") {
		t.Error("In must return a copy")
	}
}
