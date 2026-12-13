package mailers_test

import (
	"context"
	"errors"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/infrastructures/configurations"
	"go-serviceboilerplate/infrastructures/mailers"
	"strings"
	"testing"
)

func configsFor(driver string) *configurations.Configs {
	return &configurations.Configs{
		Envs:   &models.ENVConfig{Mailer: models.MailerConfig{Driver: driver, SMTPHost: "smtp.example.com", SMTPPort: 587, From: "no-reply@example.com"}},
		Logger: configurations.NewSlogLogger(),
	}
}

func TestNewMailerPicksTheDriver(t *testing.T) {
	tests := []struct {
		driver      string
		wantEnabled bool
	}{
		{"none", false},
		{"", false},
		{"log", true},
		{"smtp", true},
	}
	for _, tt := range tests {
		t.Run(tt.driver, func(t *testing.T) {
			if got := mailers.NewMailer(configsFor(tt.driver)).Enabled(); got != tt.wantEnabled {
				t.Errorf("Enabled() = %v, want %v", got, tt.wantEnabled)
			}
		})
	}
}

func TestNoneMailerRefusesToSend(t *testing.T) {
	err := mailers.NewMailer(configsFor("none")).Send(context.Background(), models.EmailMessage{To: "a@example.com"})

	if !errors.Is(err, models.ErrMailerDisabled) {
		t.Errorf("got %v, want ErrMailerDisabled", err)
	}
}

func TestLogMailerSucceeds(t *testing.T) {
	if err := mailers.NewMailer(configsFor("log")).Send(context.Background(), models.EmailMessage{To: "a@example.com", Subject: "Hi", Text: "https://x.example/verify?token=abc"}); err != nil {
		t.Errorf("the log mailer never fails: %v", err)
	}
}

func TestRenderBothEmailsWithALink(t *testing.T) {
	data := models.EmailTemplateData{AppName: "Web app", Name: "Jane", Link: "https://app.example.com/verify-email?token=abc", ExpiresIn: "24h0m0s"}

	for _, template := range []string{models.EmailTemplateVerifyEmail, models.EmailTemplateResetPassword} {
		t.Run(template, func(t *testing.T) {
			msg, err := mailers.Render(template, "jane@example.com", data)
			if err != nil {
				t.Fatal(err)
			}

			if msg.To != "jane@example.com" || !strings.Contains(msg.Subject, "Web app") {
				t.Errorf("unexpected envelope: %+v", msg)
			}
			if !strings.Contains(msg.Text, data.Link) {
				t.Errorf("the text version must contain the link: %q", msg.Text)
			}
			if !strings.Contains(msg.HTML, `href="https://app.example.com/verify-email?token=abc"`) {
				t.Errorf("the HTML version must link to it: %q", msg.HTML)
			}
			if !strings.Contains(msg.Text, "Jane") || !strings.Contains(msg.HTML, "Jane") {
				t.Error("both versions greet the user")
			}
		})
	}
}

func TestRenderEscapesUserDataInHTML(t *testing.T) {
	msg, err := mailers.Render(models.EmailTemplateVerifyEmail, "a@example.com", models.EmailTemplateData{
		AppName: "App", Name: `<script>alert(1)</script>`, Link: "https://x.example/v?token=a", ExpiresIn: "1h",
	})
	if err != nil {
		t.Fatal(err)
	}

	if strings.Contains(msg.HTML, "<script>") || !strings.Contains(msg.HTML, "&lt;script&gt;") {
		t.Errorf("user data must be escaped in HTML: %q", msg.HTML)
	}
}

func TestRenderUnknownTemplate(t *testing.T) {
	if _, err := mailers.Render("nope", "a@example.com", models.EmailTemplateData{}); err == nil {
		t.Error("an unknown template must fail")
	}
}
