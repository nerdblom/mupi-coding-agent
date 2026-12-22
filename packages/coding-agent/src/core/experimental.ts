export function areExperimentalFeaturesEnabled(): boolean {
	return process.env.MUPI_EXPERIMENTAL === "1";
}
