package accounts

import "time"

const (
	verifyEmailTokenTTL   = 24 * time.Hour
	resetPasswordTokenTTL = time.Hour
	userTokenBytes        = 32
)
