import type { ConfigurationKeyParams } from "@/services/commons/models/configurations";
import { errConfigurationNotFound } from "@/services/commons/models/errors";
import { NotFoundError } from "@/services/commons/utils/exceptions";
import type { ConfigurationsRepository } from "@/services/infrastructures/repositories/configurations/repository";

export async function findConfiguration(
	configurationsRepository: ConfigurationsRepository,
	{ key }: ConfigurationKeyParams,
	is_private?: boolean,
) {
	const row = await configurationsRepository.findByKey(key, is_private);
	// 404 for private keys, so their existence isn't revealed
	if (!row) throw new NotFoundError(errConfigurationNotFound(key));
	return row;
}
