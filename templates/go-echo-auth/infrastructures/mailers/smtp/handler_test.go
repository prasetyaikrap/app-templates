package smtp

import (
	"go-serviceboilerplate/commons/models"
	"strings"
	"testing"
)

func TestBuildMessageIsMultipartWithBothParts(t *testing.T) {
	body, err := buildMessage("no-reply@example.com", models.EmailMessage{To: "jane@example.com", Subject: "Verify your email für App", Text: "plain https://x/y?token=a", HTML: "<p>html</p>"})
	if err != nil {
		t.Fatal(err)
	}

	text := string(body)
	for _, want := range []string{
		"From: no-reply@example.com\r\n", "To: jane@example.com\r\n", "MIME-Version: 1.0\r\n",
		"Content-Type: multipart/alternative; boundary=", "Content-Type: text/plain; charset=utf-8", "Content-Type: text/html; charset=utf-8",
		"plain https://x/y?token=3Da", "<p>html</p>",
	} {
		if !strings.Contains(text, want) {
			t.Errorf("message does not contain %q:\n%s", want, text)
		}
	}
	if !strings.Contains(text, "Subject: =?utf-8?q?") {
		t.Errorf("a non-ASCII subject must be encoded: %s", text)
	}
}

func TestBuildMessageRejectsHeaderInjection(t *testing.T) {
	for _, msg := range []models.EmailMessage{
		{To: "a@example.com\r\nBcc: evil@example.com", Subject: "x"},
		{To: "a@example.com", Subject: "x\nBcc: evil@example.com"},
	} {
		if _, err := buildMessage("from@example.com", msg); err == nil {
			t.Errorf("%+v must be rejected", msg)
		}
	}
	if _, err := buildMessage("from@example.com\r\nBcc: evil@example.com", models.EmailMessage{To: "a@example.com"}); err == nil {
		t.Error("a From with a line break must be rejected")
	}
}
