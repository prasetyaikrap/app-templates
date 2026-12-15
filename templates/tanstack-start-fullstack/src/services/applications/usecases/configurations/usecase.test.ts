import { describe, expect, it, vi } from "vitest";
import type { ConfigurationsRepository } from "@/services/infrastructures/repositories/configurations/repository";
import { newConfigurationsUsecase } from "./usecase";

const row = {
	id: "1",
	key: "theme",
	app_group: "web",
	data: {},
	is_private: true,
	created_at: new Date(),
	updated_at: new Date(),
};

const metadata = {
	total_count: 0,
	total_page: 1,
	current_page: 1,
	per_page: 0,
};

function setup() {
	const repository = {
		list: vi.fn(async () => ({ rows: [row], metadata })),
		findByKey: vi.fn(async () => undefined as typeof row | undefined),
		create: vi.fn(),
		updateByKey: vi.fn(),
	};
	const usecase = newConfigurationsUsecase({
		configurationsRepository: repository as unknown as ConfigurationsRepository,
	});
	return { repository, usecase };
}

describe("configurations visibility", () => {
	it("admin list does not narrow by is_private", async () => {
		const { repository, usecase } = setup();
		await usecase.list(undefined);
		expect(repository.list).toHaveBeenCalledWith(expect.anything(), undefined);
	});

	it("public list always narrows to is_private = false", async () => {
		const { repository, usecase } = setup();
		await usecase.listPublic(undefined);
		expect(repository.list).toHaveBeenCalledWith(expect.anything(), false);
	});

	it("a client can't widen the public list through the queries filter", async () => {
		const { repository, usecase } = setup();
		await usecase.listPublic({ queries: JSON.stringify({ is_private: true }) });
		const [queries, isPrivate] = repository.list.mock.calls[0] as unknown as [
			{ filters: { column: string }[] },
			boolean,
		];
		expect(isPrivate).toBe(false);
		expect(queries.filters.map((f) => f.column)).not.toContain("is_private");
	});

	it("public get by key asks the repository for public rows only, and a miss is a 404", async () => {
		const { repository, usecase } = setup();
		await expect(
			usecase.getPublicByKey({ key: "theme" }),
		).rejects.toMatchObject({
			statusCode: 404,
		});
		expect(repository.findByKey).toHaveBeenCalledWith("theme", false);
	});

	it("admin get by key reads both, and returns the row", async () => {
		const { repository, usecase } = setup();
		repository.findByKey.mockResolvedValueOnce(row);
		await expect(usecase.getByKey({ key: "theme" })).resolves.toBe(row);
		expect(repository.findByKey).toHaveBeenCalledWith("theme", undefined);
	});

	it("create checks key uniqueness across private and public", async () => {
		const { repository, usecase } = setup();
		repository.findByKey.mockResolvedValueOnce(row);
		await expect(
			usecase.create({ key: "theme", app_group: "web" }),
		).rejects.toMatchObject({ statusCode: 400 });
		expect(repository.findByKey).toHaveBeenCalledWith("theme");
	});
});
