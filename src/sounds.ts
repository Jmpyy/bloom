import { invoke } from "@tauri-apps/api/core";

// Bloom's sounds, synthesized with the Web Audio API like the timer's chime, so
// no audio assets are needed. Settings are read when a sound plays: every window
// shares localStorage, which the settings sync keeps current.

export type SoundCategory = "agents" | "devices" | "system" | "interface";
export type SoundName =
	| "agentReady"
	| "agentAttention"
	| "agentError"
	| "connect"
	| "disconnect"
	| "charge"
	| "unplug"
	| "lowBattery"
	| "update"
	| "greeting"
	| "open"
	| "close"
	| "drop"
	| "tap";

interface Note {
	freq: number;
	/** Seconds after the sound starts. */
	at: number;
	length: number;
	gain: number;
	/** Pitch to glide to. */
	to?: number;
}
const note = (freq: number, at: number, length: number, gain = 0.3, to?: number): Note => ({
	freq,
	at,
	length,
	gain,
	to
});

// One family: soft sines in A major. Rising means arriving or done, falling
// means leaving, and a repeated note asks for attention.
const SOUNDS: Record<SoundName, { category: SoundCategory; notes: Note[] }> = {
	agentReady: { category: "agents", notes: [note(659.25, 0, 0.5), note(987.77, 0.1, 0.8)] },
	agentAttention: {
		category: "agents",
		notes: [note(880, 0, 0.3), note(880, 0.16, 0.3), note(1108.73, 0.32, 0.7)]
	},
	agentError: { category: "agents", notes: [note(440, 0, 0.4), note(349.23, 0.14, 0.7)] },
	connect: { category: "devices", notes: [note(554.37, 0, 0.3), note(880, 0.09, 0.6)] },
	disconnect: { category: "devices", notes: [note(880, 0, 0.3), note(554.37, 0.09, 0.6)] },
	charge: { category: "system", notes: [note(440, 0, 0.3), note(659.25, 0.08, 0.7)] },
	unplug: { category: "system", notes: [note(659.25, 0, 0.3), note(440, 0.08, 0.6)] },
	lowBattery: { category: "system", notes: [note(493.88, 0, 0.4), note(493.88, 0.22, 0.7)] },
	update: { category: "system", notes: [note(739.99, 0, 0.4), note(1108.73, 0.1, 0.8, 0.2)] },
	greeting: {
		category: "system",
		notes: [note(440, 0, 0.7, 0.2), note(554.37, 0.14, 0.8, 0.2), note(659.25, 0.28, 1.2, 0.2)]
	},
	open: { category: "interface", notes: [note(330, 0, 0.16, 0.1, 495)] },
	close: { category: "interface", notes: [note(495, 0, 0.14, 0.08, 330)] },
	drop: { category: "interface", notes: [note(740, 0, 0.18, 0.14, 370)] },
	tap: { category: "interface", notes: [note(1200, 0, 0.04, 0.05, 900)] }
};

export const SOUND_DEFAULT_VOLUME = 50;

export const soundSettingOn = (key: string) => localStorage.getItem(key) !== "false";

export function soundVolume(): number {
	const raw = localStorage.getItem("bloom-sounds-volume");
	const value = raw === null || raw.trim() === "" ? NaN : Number(raw);
	return Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : SOUND_DEFAULT_VOLUME;
}

let context: AudioContext | null = null;
let idleTimer: ReturnType<typeof setTimeout> | undefined;
let lastInterface = 0;

async function synthesize(notes: Note[], volume: number) {
	context ??= new AudioContext();
	const ctx = context;
	clearTimeout(idleTimer);
	if (ctx.state !== "running") await ctx.resume();
	const start = ctx.currentTime + 0.01;
	const master = ctx.createGain();
	// Squared, so the slider's steps sound even.
	master.gain.value = (volume / 100) ** 2;
	master.connect(ctx.destination);
	for (const { freq, at, length, gain, to } of notes) {
		const osc = ctx.createOscillator();
		const envelope = ctx.createGain();
		const begin = start + at;
		osc.type = "sine";
		osc.frequency.setValueAtTime(freq, begin);
		if (to) osc.frequency.exponentialRampToValueAtTime(to, begin + length);
		envelope.gain.setValueAtTime(0.0001, begin);
		envelope.gain.exponentialRampToValueAtTime(gain, begin + 0.012);
		envelope.gain.exponentialRampToValueAtTime(0.0001, begin + length);
		osc.connect(envelope);
		envelope.connect(master);
		osc.start(begin);
		osc.stop(begin + length + 0.02);
	}
	// Let go of the audio device between sounds.
	idleTimer = setTimeout(() => {
		master.disconnect();
		void ctx.suspend().catch(() => {});
	}, 3000);
}

/** Plays a sound if its settings allow. Alerts stay silent whenever Windows is
    busy, presenting or in a fullscreen app, as Bloom's agent alerts do. */
export async function playSound(name: SoundName): Promise<void> {
	const { category, notes } = SOUNDS[name];
	const volume = soundVolume();
	if (
		volume === 0 ||
		!soundSettingOn("bloom-sounds-enabled") ||
		!soundSettingOn(`bloom-sounds-${category}`)
	)
		return;
	try {
		if (category === "interface") {
			// A click that also opens a panel makes one sound.
			const now = performance.now();
			if (now - lastInterface < 90) return;
			lastInterface = now;
		} else if (await invoke<boolean>("agent_alerts_quiet")) return;
		await synthesize(notes, volume);
	} catch {
		// No audio device, or the webview refused: stay silent.
	}
}

/** Plays a sound whatever the category switches say, for the settings preview. */
export function previewSound(name: SoundName) {
	const volume = soundVolume();
	if (volume > 0) void synthesize(SOUNDS[name].notes, volume).catch(() => {});
}

/** Taps for every button, switch and menu item in this window. */
export function installTapSounds() {
	document.addEventListener(
		"click",
		(event) => {
			const target = event.target instanceof Element ? event.target : null;
			const control = target?.closest(
				"button, select, input[type=checkbox], [role=button], .menu-item, .dock-icon, .preview-item, .setting-item.action"
			);
			if (control && !control.matches(":disabled")) void playSound("tap");
		},
		true
	);
}
