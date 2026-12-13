package files

import "embed"

//go:embed emails/*.tmpl
var Emails embed.FS
