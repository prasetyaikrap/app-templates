package mailers

import (
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/files"
	htmltemplate "html/template"
	texttemplate "text/template"
	"time"
)

const sendTimeout = 30 * time.Second

var (
	htmlTemplates = htmltemplate.Must(htmltemplate.ParseFS(files.Emails, "emails/*.html.tmpl"))
	textTemplates = texttemplate.Must(texttemplate.ParseFS(files.Emails, "emails/*.txt.tmpl"))

	subjects = map[string]string{
		models.EmailTemplateVerifyEmail:   "Verify your email for %s",
		models.EmailTemplateResetPassword: "Reset your %s password",
	}
)
