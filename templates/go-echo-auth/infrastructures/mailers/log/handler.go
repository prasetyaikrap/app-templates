package log

import (
	"context"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/infrastructures/configurations"
)

type LogMailer struct {
	configs *configurations.Configs
}

func NewLogMailer(configs *configurations.Configs) *LogMailer {
	return &LogMailer{configs}
}

// Enabled is true: the email flows work, the emails are written to the server log instead of being delivered.
func (m *LogMailer) Enabled() bool {
	return true
}

// Send writes the email (recipient, subject and text body, which holds the link) to the server log at INFO and never
// fails. Nothing is delivered: it is for local development, without an SMTP server.
func (m *LogMailer) Send(ctx context.Context, msg models.EmailMessage) error {
	m.configs.Logger.InfoContext(ctx, "Email not sent (MAILER=log)", "to", msg.To, "subject", msg.Subject, "body", msg.Text)

	return nil
}
