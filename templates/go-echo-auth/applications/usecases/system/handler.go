package system

import (
	"context"
	repositorySystem "go-serviceboilerplate/infrastructures/repositories/system"
)

type SystemUsecase struct {
	systemRepository *repositorySystem.SystemRepositories
}

func NewSystemUsecase(systemRepository *repositorySystem.SystemRepositories) *SystemUsecase {
	return &SystemUsecase{systemRepository}
}

func (r *SystemUsecase) GetSystemInfo(ctx context.Context) map[string]string {
	data := r.systemRepository.GetSystemInfo(ctx)

	return data
}