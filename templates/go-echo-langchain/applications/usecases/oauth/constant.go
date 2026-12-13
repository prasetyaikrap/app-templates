package oauth

import (
	"regexp"
	"time"
)

const (
	authorizationCodeTTLSeconds = 60
	authorizationCodeTTL        = authorizationCodeTTLSeconds * time.Second
	refreshGraceWindow          = 30 * time.Second
	randomTokenBytes            = 32
	codeChallengeMethodS256     = "S256"
	tokenTypeBearer             = "Bearer"
)

var codeChallengePattern = regexp.MustCompile(`^[A-Za-z0-9_-]{43}$`)
