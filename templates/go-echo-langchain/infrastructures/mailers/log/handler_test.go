package log_test

import (
	"context"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/infrastructures/configurations"
	logmailer "go-serviceboilerplate/infrastructures/mailers/log"
	"io"
	"os"
	"strings"
	"testing"
)

func TestSendWritesTheEmailToTheLogAndNeverFails(t *testing.T) {
	reader, writer, err := os.Pipe()
	if err != nil {
		t.Fatal(err)
	}
	original := os.Stdout
	os.Stdout = writer
	t.Cleanup(func() { os.Stdout = original })

	mailer := logmailer.NewLogMailer(&configurations.Configs{Logger: configurations.NewSlogLogger()})
	if !mailer.Enabled() {
		t.Error("the log mailer is enabled")
	}
	err = mailer.Send(context.Background(), models.EmailMessage{To: "jane@example.com", Subject: "Verify", Text: "https://app.example.com/verify-email?token=abc"})

	writer.Close()
	os.Stdout = original
	output, _ := io.ReadAll(reader)

	if err != nil {
		t.Fatalf("Send must never fail: %v", err)
	}
	for _, want := range []string{"jane@example.com", "Verify", "token=abc"} {
		if !strings.Contains(string(output), want) {
			t.Errorf("log %q does not contain %q", output, want)
		}
	}
}
