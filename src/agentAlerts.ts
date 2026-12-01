export type Agent = "claude" | "antigravity" | "codex" | "opencode";
export type AgentAlertKind = "working" | "ready" | "attention" | "error" | "resolved" | "stopped";
export type AgentActivity = "thinking" | "reading" | "editing" | "running" | "working" | "checking";
export interface AgentAlert {
	agent: Agent;
	session: string;
	project: string;
	kind: AgentAlertKind;
	activity?: AgentActivity;
}
export const AGENT_NAMES: Record<Agent, string> = {
	claude: "Claude Code",
	antigravity: "Antigravity",
	codex: "Codex",
	opencode: "OpenCode"
};
export const AGENT_MESSAGES: Record<AgentAlertKind, string> = {
	working: "Thinking",
	ready: "Response ready",
	attention: "Needs attention",
	error: "Session error",
	resolved: "Resumed",
	stopped: "Stopped"
};
export const AGENT_ACTIVITIES: Record<AgentActivity, string> = {
	thinking: "Thinking",
	reading: "Reading",
	editing: "Editing",
	running: "Running",
	working: "Working",
	// Keep older installed hooks compatible.
	checking: "Working"
};
export function formatAgentElapsed(started: number, now: number): string {
	const seconds = Math.max(0, Math.floor((now - started) / 1000));
	return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
export type FinishWeight = "brief" | "normal" | "long";
// How much notice a finished turn deserves. Without a known start (no working
// event came first) the duration is unknown, so it gets the normal treatment.
export function finishWeight(started?: number, received?: number): FinishWeight {
	if (started === undefined || received === undefined || received <= started) return "normal";
	const elapsed = received - started;
	return elapsed < 15_000 ? "brief" : elapsed >= 60_000 ? "long" : "normal";
}
export function alertHoldMs(alert: {
	kind: AgentAlertKind;
	started?: number;
	received?: number;
}): number {
	if (alert.kind === "attention") return 8000;
	if (alert.kind !== "ready") return 4000;
	return { brief: 2000, normal: 4000, long: 8000 }[finishWeight(alert.started, alert.received)];
}
// Logo + status form one group; reserve a 24px gap before the elapsed time.
export function agentActivityWidth(statusWidth: number, elapsedWidth: number): number {
	return Math.max(224, Math.ceil(32 + 20 + 8 + statusWidth + 24 + elapsedWidth));
}
/** A session in the list. Without a kind its agent is open but idle. */
export type AgentSession = Pick<AgentAlert, "agent" | "session" | "project"> &
	Partial<Pick<QueuedAlert, "kind" | "activity" | "started" | "received">>;
/** How long a session may go without an event before it looks stuck; a command
    may legitimately run much longer than a model thinks. */
export function stalledAfterMs(session: { kind?: string; activity?: string }): number | null {
	if (session.kind !== "working") return null;
	return session.activity === "running" ? 15 * 60_000 : 5 * 60_000;
}
/** Where the hotkey goes: whoever needs the user, else the session after the last. */
export function nextSession<T extends AgentSession>(sessions: T[], last: string | null): T | null {
	const key = (s: T) => `${s.agent}:${s.session}`;
	const real = sessions.filter((s) => s.session !== "bloom-preview");
	const waiting =
		real.find((s) => s.kind === "attention") ??
		real.find((s) => s.kind === "error") ??
		real.find((s) => s.kind === "ready");
	if (waiting) return waiting;
	// By key, as the list's own order changes with every event.
	const ordered = [...real].sort((a, b) => (key(a) < key(b) ? -1 : 1));
	if (ordered.length === 0) return null;
	return ordered[(ordered.findIndex((s) => key(s) === last) + 1) % ordered.length];
}
export interface QueuedAlert extends AgentAlert {
	received: number;
	started: number;
	shown: boolean;
}
export interface AlertState {
	entries: QueuedAlert[];
	active: QueuedAlert | null;
}
export type AlertAction =
	| { type: "receive"; alert: AgentAlert; now: number }
	| { type: "present"; now: number }
	| { type: "finish" }
	| { type: "prune"; now: number }
	| { type: "replay"; entry: QueuedAlert }
	| { type: "dismiss"; entry: QueuedAlert }
	| { type: "clear" };
const sameSession = (a: AgentAlert, b: AgentAlert) =>
	a.agent === b.agent && a.session === b.session;
export const EMPTY_ALERTS: AlertState = { entries: [], active: null };
const fresh = (entry: QueuedAlert, now: number) =>
	now - entry.received < (entry.kind === "working" ? 86_400_000 : 600_000);

export function agentAlertReducer(state: AlertState, action: AlertAction): AlertState {
	switch (action.type) {
		case "clear":
			return EMPTY_ALERTS;
		case "prune": {
			const entries = state.entries.filter((entry) => fresh(entry, action.now));
			return {
				entries,
				active: state.active && entries.includes(state.active) ? state.active : null
			};
		}
		case "receive": {
			const { alert, now } = action;
			const previous = state.entries.find((entry) => sameSession(entry, alert));
			if (
				previous?.kind === alert.kind &&
				previous.activity === alert.activity &&
				now - previous.received < 2000
			)
				return state;
			const entries = state.entries.filter(
				(entry) => !sameSession(entry, alert) && fresh(entry, now)
			);
			const continuing = previous && (previous.kind === "working" || previous.kind === "attention");
			const next = {
				...alert,
				received: now,
				started: continuing ? previous.started : now,
				shown: false
			};
			const removed = alert.kind === "resolved" || alert.kind === "stopped";
			if (!removed) entries.push(next);
			let active = state.active;
			if (active && sameSession(active, alert)) active = removed ? null : next;
			else if (active?.kind === "working" && !removed && alert.kind !== "working") active = next;
			const bounded = entries.slice(-12);
			return {
				entries: bounded,
				active: active && bounded.includes(active) ? active : null
			};
		}
		case "present": {
			if (state.active) return state;
			const entries = state.entries.filter((entry) => fresh(entry, action.now));
			const next =
				entries.find((entry) => !entry.shown && entry.kind === "attention") ??
				entries.find((entry) => !entry.shown && entry.kind !== "working") ??
				entries.find((entry) => entry.kind === "working");
			return { entries, active: next ?? null };
		}
		case "finish": {
			if (!state.active || (state.active.kind === "working" && state.active.session !== "bloom-preview")) return state;
			return {
				active: null,
				entries: state.entries.flatMap((entry) => {
					if (entry !== state.active) return [entry];
					return entry.kind === "attention" ? [{ ...entry, shown: true }] : [];
				})
			};
		}
		case "replay":
			return { ...state, active: action.entry };
		case "dismiss":
			// The session has moved on since this entry was shown.
			if (!state.entries.includes(action.entry)) return state;
			return {
				entries: state.entries.filter((entry) => !sameSession(entry, action.entry)),
				active: state.active && sameSession(state.active, action.entry) ? null : state.active
			};
	}
}
