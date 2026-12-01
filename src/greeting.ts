import { invoke } from "@tauri-apps/api/core";

export type Greeting = "morning" | "afternoon" | "night";

export function greetingFor(hour: number): Greeting {
	if (hour >= 5 && hour < 12) return "morning";
	return hour >= 12 && hour < 20 ? "afternoon" : "night";
}

const GREETED_KEY = "bloom-greeted-sign-in";
const RECENT_MS = 5 * 60_000;

/** The greeting to show, once per sign-in and only soon after it, so restarting
    Bloom later in the day does not greet again. */
export async function takeGreeting(): Promise<Greeting | null> {
	if (localStorage.getItem("bloom-greeting-enabled") === "false") return null;
	const signedIn = await invoke<number | null>("sign_in_time").catch(() => null);
	if (signedIn === null || Date.now() - signedIn > RECENT_MS) return null;
	if (localStorage.getItem(GREETED_KEY) === String(signedIn)) return null;
	localStorage.setItem(GREETED_KEY, String(signedIn));
	return greetingFor(new Date().getHours());
}
