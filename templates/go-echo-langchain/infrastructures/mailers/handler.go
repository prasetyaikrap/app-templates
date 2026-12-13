package mailers

import (
	"bytes"
	"context"
	"fmt"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/infrastructures/configurations"
	logmailer "go-serviceboilerplate/infrastructures/mailers/log"
	smtpmailer "go-serviceboilerplate/infrastructures/mailers/smtp"
)

type Mailer interface {
	Send(ctx context.Context, msg models.EmailMessage) error
	Enabled() bool
}

type noneMailer struct{}

// Send always fails: the none mailer means email is turned off.
func (noneMailer) Send(context.Context, models.EmailMessage) error {
	return models.ErrMailerDisabled
}

// Enabled is always false for the none mailer.
func (noneMailer) Enabled() bool {
	return false
}

// NewMailer returns the mailer chosen by MAILER: none, log or smtp. The choice is read once at startup.
func NewMailer(configs *configurations.Configs) Mailer {
	config := configs.Envs.Mailer

	switch config.Driver {
	case models.MailerDriverLog:
		return logmailer.NewLogMailer(configs)
	case models.MailerDriverSMTP:
		return smtpmailer.NewSMTPMailer(configs)
	default:
		return noneMailer{}
	}
}

// Render builds the email for a template name (models.EmailTemplateVerifyEmail or models.EmailTemplateResetPassword) from the HTML and text
// templates. User data is escaped in the HTML version.
func Render(template, to string, data models.EmailTemplateData) (models.EmailMessage, error) {
	subject, ok := subjects[template]
	if !ok {
		return models.EmailMessage{}, fmt.Errorf("mailers render: unknown template %q", template)
	}

	var htmlBody, textBody bytes.Buffer
	if err := htmlTemplates.ExecuteTemplate(&htmlBody, template+".html.tmpl", data); err != nil {
		return models.EmailMessage{}, fmt.Errorf("mailers render %q html: %w", template, err)
	}
	if err := textTemplates.ExecuteTemplate(&textBody, template+".txt.tmpl", data); err != nil {
		return models.EmailMessage{}, fmt.Errorf("mailers render %q text: %w", template, err)
	}

	return models.EmailMessage{To: to, Subject: fmt.Sprintf(subject, data.AppName), HTML: htmlBody.String(), Text: textBody.String()}, nil
}

// SendAsync sends the email in the background, so the HTTP request never waits on the mail server. It keeps the
// request's values (request ID) but not its cancellation, and failures are logged, not returned.
func SendAsync(ctx context.Context, configs *configurations.Configs, mailer Mailer, msg models.EmailMessage) {
	detached := context.WithoutCancel(ctx)

	go func() {
		sendCtx, cancel := context.WithTimeout(detached, sendTimeout)
		defer cancel()

		if err := mailer.Send(sendCtx, msg); err != nil {
			configs.Logger.ErrorContext(sendCtx, "Sending email failed", "subject", msg.Subject, "error", err)
		}
	}()
}
