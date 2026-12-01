export const FORK_URL = "https://github.com/Jmpyy/bloom";
const LATEST_URL = "https://api.github.com/repos/Jmpyy/bloom/releases/latest";

/** The version in a release tag such as "jmpyy-3.10.3", or null. */
export function tagVersion(tag: unknown): string | null {
	return typeof tag === "string" ? (tag.match(/(\d+\.\d+\.\d+)$/)?.[1] ?? null) : null;
}

export function isNewer(candidate: string, current: string): boolean {
	const a = candidate.split(".").map(Number);
	const b = current.split(".").map(Number);
	for (let i = 0; i < 3; i++) {
		if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
	}
	return false;
}

/** The latest published version. Nothing is sent but the request itself. */
export async function latestVersion(): Promise<string> {
	const response = await fetch(LATEST_URL, {
		cache: "no-store",
		signal: AbortSignal.timeout(15_000)
	});
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	const version = tagVersion((await response.json()).tag_name);
	if (!version) throw new Error("Unexpected release tag");
	return version;
}
