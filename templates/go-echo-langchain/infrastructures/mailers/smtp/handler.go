package smtp

import (
	"context"
	"crypto/tls"
	"fmt"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/infrastructures/configurations"
	netsmtp "net/smtp"
)

type SMTPMailer struct {
	config models.MailerConfig
}

func NewSMTPMailer(configs *configurations.Configs) *SMTPMailer {
	return &SMTPMailer{config: configs.Envs.Mailer}
}

// Enabled is true: this mailer delivers through the SMTP server.
func (m *SMTPMailer) Enabled() bool {
	return true
}

// Send delivers the email through the SMTP server. With SMTP_TLS on, port 465 uses implicit TLS and any other port
// requires STARTTLS. It returns an error when the server is unreachable or refuses the message, or when an address
// contains line breaks.
func (m *SMTPMailer) Send(ctx context.Context, msg models.EmailMessage) error {
	body, err := buildMessage(m.config.From, msg)
	if err != nil {
		return err
	}

	conn, err := m.connect(ctx)
	if err != nil {
		return err
	}
	defer conn.Close()

	client, err := netsmtp.NewClient(conn, m.config.SMTPHost)
	if err != nil {
		return fmt.Errorf("smtp handshake: %w", err)
	}
	defer client.Close()

	if m.config.SMTPTLS && m.config.SMTPPort != implicitTLSPort {
		if ok, _ := client.Extension("STARTTLS"); !ok {
			return models.ErrSMTPStartTLSUnsupported
		}
		if err := client.StartTLS(&tls.Config{ServerName: m.config.SMTPHost, MinVersion: tls.VersionTLS12}); err != nil {
			return fmt.Errorf("smtp starttls: %w", err)
		}
	}

	if m.config.SMTPUsername != "" {
		auth := netsmtp.PlainAuth("", m.config.SMTPUsername, m.config.SMTPPassword, m.config.SMTPHost)
		if err := client.Auth(auth); err != nil {
			return fmt.Errorf("smtp auth: %w", err)
		}
	}

	if err := client.Mail(m.config.From); err != nil {
		return fmt.Errorf("smtp sender: %w", err)
	}
	if err := client.Rcpt(msg.To); err != nil {
		return fmt.Errorf("smtp recipient: %w", err)
	}

	writer, err := client.Data()
	if err != nil {
		return fmt.Errorf("smtp data: %w", err)
	}
	if _, err := writer.Write(body); err != nil {
		return fmt.Errorf("smtp write: %w", err)
	}
	if err := writer.Close(); err != nil {
		return fmt.Errorf("smtp send: %w", err)
	}

	return client.Quit()
}
