package oauth_clients

import (
	"bytes"
	"encoding/json"
	"fmt"
	"go-serviceboilerplate/commons/constants"
	"go-serviceboilerplate/commons/models"
	"go-serviceboilerplate/infrastructures/configurations"
	"slices"
)

type Registry struct {
	clients map[string]*models.OAuthClient
	origins []string
}

// LoadRegistry loads the OAuth clients file named by OAUTH_CLIENTS_FILE and returns the in-memory registry. It stops
// the service with a message that names the client and the field, never a secret value, when the file is missing or
// invalid. Every required_permission must belong to constants.PERMISSION_CATALOG.
func LoadRegistry(configs *configurations.Configs) *Registry {
	registry, err := loadRegistryFile(configs.Envs.Auth.ClientsFile, constants.PERMISSION_CATALOG)
	if err != nil {
		configs.Logger.Fatal("Loading OAuth clients failed", "error", err)
	}

	return registry
}

// Get returns the client with that client_id.
func (r *Registry) Get(clientID string) (*models.OAuthClient, bool) {
	client, ok := r.clients[clientID]
	return client, ok
}

// AllowedOrigins returns the union of every client's allowed_origins, without duplicates. It is empty when no client
// is used from a browser.
func (r *Registry) AllowedOrigins() []string {
	return slices.Clone(r.origins)
}

// ParseRegistry validates the JSON content of an OAuth clients file. See loadRegistryFile.
func ParseRegistry(data []byte, catalog []models.PermissionDefinition) (*Registry, error) {
	var clients []models.OAuthClient
	decoder := json.NewDecoder(bytes.NewReader(data))
	decoder.DisallowUnknownFields()
	if err := decoder.Decode(&clients); err != nil {
		return nil, fmt.Errorf("OAuth clients file is not valid: %w", err)
	}

	permissions := make(map[string]struct{}, len(catalog))
	for _, permission := range catalog {
		permissions[permission.Key] = struct{}{}
	}

	registry := &Registry{clients: make(map[string]*models.OAuthClient, len(clients))}
	for i := range clients {
		client := &clients[i]
		if err := normalizeAndValidate(client, permissions); err != nil {
			return nil, err
		}
		if _, exists := registry.clients[client.ClientID]; exists {
			return nil, fmt.Errorf("client_id %q is defined twice", client.ClientID)
		}

		registry.clients[client.ClientID] = client
		for _, origin := range client.AllowedOrigins {
			if !slices.Contains(registry.origins, origin) {
				registry.origins = append(registry.origins, origin)
			}
		}
	}

	return registry, nil
}
