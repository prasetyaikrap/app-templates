package models

import "time"

type User struct {
	ID              string     `json:"id" gorm:"type:uuid;default:uuidv7();primaryKey;not null;unique"`
	Email           string     `json:"email" gorm:"type:varchar(255);not null;uniqueIndex"`
	PasswordHash    string     `json:"-" gorm:"type:text;not null"`
	FullName        string     `json:"full_name" gorm:"type:varchar(150);not null"`
	IsSystem        bool       `json:"is_system" gorm:"type:bool;not null;default:false;uniqueIndex:idx_users_is_system,where:is_system = true"`
	EmailVerifiedAt *time.Time `json:"email_verified_at" gorm:"type:timestamptz"`
	SuspendedAt     *time.Time `json:"suspended_at" gorm:"type:timestamptz"`
	CreatedAt       time.Time  `json:"created_at" gorm:"autoCreateTime;type:timestamptz;not null"`
	UpdatedAt       time.Time  `json:"updated_at" gorm:"autoUpdateTime;type:timestamptz;not null"`
}

func (User) TableName() string {
	return "users"
}

type Permission struct {
	Key         string    `json:"key" gorm:"type:varchar(100);primaryKey;not null"`
	Resource    string    `json:"resource" gorm:"type:varchar(50);not null"`
	Category    string    `json:"category" gorm:"type:varchar(50);not null"`
	ScopeType   string    `json:"scope_type" gorm:"type:varchar(50);not null;default:'global'"`
	Name        string    `json:"name" gorm:"type:varchar(100);not null"`
	Description string    `json:"description" gorm:"type:text"`
	SortOrder   int       `json:"sort_order" gorm:"type:integer;not null;default:0"`
	CreatedAt   time.Time `json:"created_at" gorm:"autoCreateTime;type:timestamptz;not null"`
	UpdatedAt   time.Time `json:"updated_at" gorm:"autoUpdateTime;type:timestamptz;not null"`
}

func (Permission) TableName() string {
	return "permissions"
}

type Role struct {
	ID          string    `json:"id" gorm:"type:uuid;default:uuidv7();primaryKey;not null;unique"`
	ScopeType   string    `json:"scope_type" gorm:"type:varchar(50);not null;default:'global';uniqueIndex:idx_roles_scope_key,priority:1;uniqueIndex:idx_roles_scope_name,priority:1"`
	Key         *string   `json:"key" gorm:"type:varchar(100);uniqueIndex:idx_roles_scope_key,priority:2"`
	Name        string    `json:"name" gorm:"type:varchar(100);not null;uniqueIndex:idx_roles_scope_name,priority:2"`
	Description string    `json:"description" gorm:"type:text"`
	IsSystem    bool      `json:"is_system" gorm:"type:bool;not null;default:false"`
	CreatedBy   *string   `json:"created_by" gorm:"type:uuid"`
	CreatedAt   time.Time `json:"created_at" gorm:"autoCreateTime;type:timestamptz;not null"`
	UpdatedBy   *string   `json:"updated_by" gorm:"type:uuid"`
	UpdatedAt   time.Time `json:"updated_at" gorm:"autoUpdateTime;type:timestamptz;not null"`

	Permissions []RolePermission `json:"permissions" gorm:"foreignKey:RoleID;references:ID;constraint:OnDelete:CASCADE;"`
}

func (Role) TableName() string {
	return "roles"
}

type RolePermission struct {
	RoleID        string    `json:"role_id" gorm:"type:uuid;primaryKey;not null"`
	PermissionKey string    `json:"permission_key" gorm:"type:varchar(100);primaryKey;not null;index"`
	CreatedAt     time.Time `json:"created_at" gorm:"autoCreateTime;type:timestamptz;not null"`

	Permission Permission `json:"-" gorm:"foreignKey:PermissionKey;references:Key;constraint:OnDelete:CASCADE,OnUpdate:CASCADE;"`
}

func (RolePermission) TableName() string {
	return "role_permissions"
}

type UserRole struct {
	UserID    string    `json:"user_id" gorm:"type:uuid;primaryKey;not null"`
	RoleID    string    `json:"role_id" gorm:"type:uuid;primaryKey;not null;index"`
	ScopeID   string    `json:"scope_id" gorm:"type:varchar(100);primaryKey;not null;default:''"`
	CreatedBy *string   `json:"created_by" gorm:"type:uuid"`
	CreatedAt time.Time `json:"created_at" gorm:"autoCreateTime;type:timestamptz;not null"`

	User User `json:"-" gorm:"foreignKey:UserID;references:ID;constraint:OnDelete:CASCADE;"`
	Role Role `json:"-" gorm:"foreignKey:RoleID;references:ID;constraint:OnDelete:RESTRICT;"`
}

func (UserRole) TableName() string {
	return "user_roles"
}

type OAuthSession struct {
	ID                       string     `json:"id" gorm:"type:uuid;default:uuidv7();primaryKey;not null;unique"`
	UserID                   string     `json:"user_id" gorm:"type:uuid;not null;index"`
	ClientID                 string     `json:"client_id" gorm:"type:text;not null;index"`
	RefreshTokenHash         string     `json:"-" gorm:"type:varchar(64);not null;uniqueIndex"`
	PreviousRefreshTokenHash *string    `json:"-" gorm:"type:varchar(64);index"`
	RotatedAt                *time.Time `json:"rotated_at" gorm:"type:timestamptz"`
	ExpiresAt                time.Time  `json:"expires_at" gorm:"type:timestamptz;not null;index"`
	RevokedAt                *time.Time `json:"revoked_at" gorm:"type:timestamptz"`
	UserAgent                string     `json:"user_agent" gorm:"type:text"`
	IP                       string     `json:"ip" gorm:"type:varchar(64)"`
	CreatedAt                time.Time  `json:"created_at" gorm:"autoCreateTime;type:timestamptz;not null"`
	LastUsedAt               time.Time  `json:"last_used_at" gorm:"type:timestamptz;not null"`

	User User `json:"-" gorm:"foreignKey:UserID;references:ID;constraint:OnDelete:CASCADE;"`
}

func (OAuthSession) TableName() string {
	return "oauth_sessions"
}

type OAuthAuthorizationCode struct {
	CodeHash      string     `json:"-" gorm:"type:varchar(64);primaryKey;not null"`
	ClientID      string     `json:"client_id" gorm:"type:text;not null"`
	UserID        string     `json:"user_id" gorm:"type:uuid;not null;index"`
	CodeChallenge string     `json:"-" gorm:"type:varchar(128);not null"`
	Scope         string     `json:"scope" gorm:"type:text;not null;default:''"`
	ExpiresAt     time.Time  `json:"expires_at" gorm:"type:timestamptz;not null;index"`
	UsedAt        *time.Time `json:"used_at" gorm:"type:timestamptz"`

	User User `json:"-" gorm:"foreignKey:UserID;references:ID;constraint:OnDelete:CASCADE;"`
}

func (OAuthAuthorizationCode) TableName() string {
	return "oauth_authorization_codes"
}

type UserToken struct {
	TokenHash string     `json:"-" gorm:"type:varchar(64);primaryKey;not null"`
	UserID    string     `json:"user_id" gorm:"type:uuid;not null;index"`
	Purpose   string     `json:"purpose" gorm:"type:varchar(30);not null"`
	ExpiresAt time.Time  `json:"expires_at" gorm:"type:timestamptz;not null;index"`
	UsedAt    *time.Time `json:"used_at" gorm:"type:timestamptz"`

	User User `json:"-" gorm:"foreignKey:UserID;references:ID;constraint:OnDelete:CASCADE;"`
}

func (UserToken) TableName() string {
	return "user_tokens"
}
