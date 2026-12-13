package models

import (
	"errors"
)

const (
	EmailTemplateVerifyEmail   = "verify_email"
	EmailTemplateResetPassword = "reset_password"
)

const (
	MailerDriverNone = "none"
	MailerDriverLog  = "log"
	MailerDriverSMTP = "smtp"
)

var (
	ErrMailerDisabled          = errors.New("email is not configured")
	ErrSMTPStartTLSUnsupported = errors.New("smtp server does not support STARTTLS: set SMTP_TLS=false only for a local dev server")
	ErrEmailHeaderLineBreak    = errors.New("email header contains a line break")
)

type EmailMessage struct {
	To      string
	Subject string
	HTML    string
	Text    string
}

type EmailTemplateData struct {
	AppName   string
	Name      string
	Link      string
	ExpiresIn string
}
