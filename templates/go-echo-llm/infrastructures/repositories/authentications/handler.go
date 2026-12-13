package authentications

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"errors"
	"go-serviceboilerplate/commons/utils"
	"go-serviceboilerplate/infrastructures/configurations"
	"go-serviceboilerplate/infrastructures/databases"
	"slices"
	"strings"
)

type AuthenticationsRepositories struct {
	dbInstances *databases.DatabaseInstance
	Configs *configurations.Configs
}

func NewAuthenticationsRepositories(dbInstances *databases.DatabaseInstance, configs *configurations.Configs) *AuthenticationsRepositories {
	return &AuthenticationsRepositories{dbInstances, configs}
}

func (s AuthenticationsRepositories) VerifyClientID(ctx context.Context, clientID string) error {
	envConfigs := s.Configs.Envs
	isAllClientIDsAllowed := slices.Contains(envConfigs.Application.AllowedCleintIDs, "*")
	isClientIDAllowed := slices.Contains(envConfigs.Application.AllowedCleintIDs, clientID)
	
	if clientID == "" ||  (!isAllClientIDsAllowed && !isClientIDAllowed) {
		return utils.NewAuthenticationError(errors.New("Client not allowed"))
	}

	return nil
}

func (s AuthenticationsRepositories) VerifySecretToken(ctx context.Context, token string) error {
	envConfigs := s.Configs.Envs
	if token == "" || envConfigs.Application.SecretToken == "" || !secretsEqual(token, envConfigs.Application.SecretToken) {
		return utils.NewAuthenticationError(errors.New("Service not allowed"))
	}

	return nil
}

func (s AuthenticationsRepositories) VerifyAuthToken(ctx context.Context, bearerToken string) (string, error) {
	if !strings.HasPrefix(bearerToken, "Bearer ") {
		return "", utils.NewAuthenticationError(errors.New("invalid Authorization format"))
	}

	token := strings.TrimPrefix(bearerToken, "Bearer ")
	if token == "" {
		return "", utils.NewAuthenticationError(errors.New("invalid Authorization"))
	}
	
	return token, nil
}

// secretsEqual compares secrets in constant time. Hashing first makes both inputs the same length,
// so the comparison time reveals neither the content nor the length of the secret
func secretsEqual(a, b string) bool {
	hashA := sha256.Sum256([]byte(a))
	hashB := sha256.Sum256([]byte(b))

	return subtle.ConstantTimeCompare(hashA[:], hashB[:]) == 1
}
