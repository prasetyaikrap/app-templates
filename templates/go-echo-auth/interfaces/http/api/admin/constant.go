package admin

import "go-serviceboilerplate/commons/models"

var userListOptions = models.QueriesOptions{
	Queries: map[string]models.QueriesItem{
		"email":     {Column: "email", Operators: models.OpIlike},
		"full_name": {Column: "full_name", Operators: models.OpIlike},
	},
	Sort: map[string]models.SortItem{
		"email":      {Column: "email"},
		"full_name":  {Column: "full_name"},
		"created_at": {Column: "created_at", Default: true, IsDescending: true},
	},
}
