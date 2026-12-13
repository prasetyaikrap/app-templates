package accounts

import "testing"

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
