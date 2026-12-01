import { expect, test } from "bun:test";
import { accentFromPixels } from "../src/albumAccent";
import { isNewer, tagVersion } from "../src/forkUpdates";
import { greetingFor } from "../src/greeting";
import {
	agentAlertReducer as reduce,
	EMPTY_ALERTS,
	AGENT_ACTIVITIES,
	agentActivityWidth,
	alertHoldMs,
	nextSession,
	stalledAfterMs,
	formatAgentElapsed,
	type AgentAlert,
	type AlertState
} from "../src/agentAlerts";

const alert = (session: string, kind: AgentAlert["kind"] = "ready"): AgentAlert => ({
	agent: "claude",
	project: "bloom",
	session,
	kind
});
const receive = (
	state: AlertState,
	session: string,
	kind: AgentAlert["kind"] = "ready",
	now = 1000
) => reduce(state, { type: "receive", alert: alert(session, kind), now });

test("attention takes priority while all other sessions remain queued", () => {
	let state = receive(EMPTY_ALERTS, "ready");
	state = receive(state, "approval", "attention");
	state = reduce(state, { type: "present", now: 1001 });
	expect(state.active?.session).toBe("approval");
	state = reduce(state, { type: "finish" });
	expect(state.entries.find((e) => e.session === "approval")?.shown).toBe(true);
	state = reduce(state, { type: "present", now: 1002 });
	expect(state.active?.session).toBe("ready");
	state = reduce(state, { type: "finish" });
	expect(state.entries.map((e) => e.session)).toEqual(["approval"]);
});

test("a resumed session removes its active alert and attention badge", () => {
	let state = receive(EMPTY_ALERTS, "s1", "attention");
	state = reduce(state, { type: "present", now: 1001 });
	state = receive(state, "s1", "resolved", 2000);
	expect(state).toEqual(EMPTY_ALERTS);
});

test("a completion replaces approval without losing other agents", () => {
	let state = receive(EMPTY_ALERTS, "s1", "attention");
	state = reduce(state, {
		type: "receive",
		alert: { ...alert("s1", "attention"), agent: "codex" },
		now: 1000
	});
	state = receive(state, "s1", "ready", 2000);
	expect(state.entries).toHaveLength(2);
	expect(state.entries.filter((e) => e.kind === "attention")[0].agent).toBe("codex");
});

test("duplicate hooks do not requeue alerts and queues stay bounded", () => {
	let state = receive(EMPTY_ALERTS, "s1");
	expect(receive(state, "s1")).toBe(state);
	for (let i = 0; i < 20; i++) state = receive(state, `s${i}`);
	expect(state.entries).toHaveLength(12);
});

test("stale badges expire and replayed badges can be dismissed", () => {
	let state = receive(EMPTY_ALERTS, "s1", "attention");
	state = reduce(state, { type: "present", now: 1001 });
	state = reduce(state, { type: "finish" });
	state = reduce(state, { type: "replay", entry: state.entries[0] });
	expect(reduce(state, { type: "dismiss", entry: state.entries[0] })).toEqual(EMPTY_ALERTS);
	expect(reduce(state, { type: "prune", now: 601_000 })).toEqual(EMPTY_ALERTS);
});

test("working stays visible beyond ten minutes and tool updates preserve the timer", () => {
	let state = receive(EMPTY_ALERTS, "s1", "working", 1000);
	state = reduce(state, { type: "present", now: 1001 });
	expect(reduce(state, { type: "finish" })).toBe(state);
	state = reduce(state, { type: "prune", now: 901_000 });
	expect(state.active?.kind).toBe("working");
	state = reduce(state, {
		type: "receive",
		alert: { ...alert("s1", "working"), activity: "editing" },
		now: 902_000
	});
	expect(state.active?.started).toBe(1000);
	expect(state.active?.activity).toBe("editing");
	state = receive(state, "s1", "ready", 903_000);
	expect(state.active?.kind).toBe("ready");
	expect(state.active?.started).toBe(1000);
	state = reduce(state, { type: "finish" });
	expect(state).toEqual(EMPTY_ALERTS);
});

test("attention preempts a working session and other work returns after dismissal", () => {
	let state = receive(EMPTY_ALERTS, "background", "working");
	state = reduce(state, { type: "present", now: 1001 });
	state = receive(state, "approval", "attention", 2000);
	expect(state.active?.session).toBe("approval");
	state = reduce(state, { type: "finish" });
	state = reduce(state, { type: "present", now: 3000 });
	expect(state.active?.session).toBe("background");
	state = receive(state, "background", "stopped", 4000);
	expect(state.active).toBeNull();
	expect(state.entries.map((e) => e.session)).toEqual(["approval"]);
});

test("approval resume continues the same elapsed time and the next turn resets it", () => {
	let state = receive(EMPTY_ALERTS, "s1", "working", 1000);
	state = receive(state, "s1", "attention", 5000);
	state = receive(state, "s1", "working", 10_000);
	expect(state.entries[0].started).toBe(1000);
	state = receive(state, "s1", "ready", 20_000);
	state = receive(state, "s1", "working", 30_000);
	expect(state.entries[0].started).toBe(30_000);
});

test("elapsed time uses total minutes and never goes negative", () => {
	expect(formatAgentElapsed(1000, 0)).toBe("0:00");
	expect(formatAgentElapsed(1000, 66_000)).toBe("1:05");
	expect(formatAgentElapsed(1000, 3_662_000)).toBe("61:01");
});


test("automatic approval checks stay working and keep the turn duration", () => {
	let state = receive(EMPTY_ALERTS, "s1", "working", 1000);
	state = reduce(state, { type: "present", now: 1001 });
	state = reduce(state, {
		type: "receive",
		alert: { ...alert("s1", "working"), activity: "working" },
		now: 5000
	});
	expect(state.active?.kind).toBe("working");
	expect(state.active?.activity).toBe("working");
	expect(state.active?.started).toBe(1000);
	expect(state.entries.some(entry => entry.kind === "attention")).toBe(false);
	state = receive(state, "s1", "working", 20_000);
	expect(state.active?.started).toBe(1000);
});


test("activity width groups logo and status with a gap before duration", () => {
	expect(agentActivityWidth(50, 34)).toBe(224);
	expect(agentActivityWidth(90, 34)).toBe(224);
	for (const [status, duration] of [[50, 34], [120, 34], [120, 48]]) {
		const gap = agentActivityWidth(status, duration) - 32 - 20 - 8 - status - duration;
		expect(gap).toBeGreaterThanOrEqual(24);
	}
	expect(agentActivityWidth(120, 48)).toBe(agentActivityWidth(120, 34) + 14);
});


test("approval labels stay neutral for current and older installed Codex hooks", () => {
	expect(AGENT_ACTIVITIES.working).toBe("Working");
	expect(AGENT_ACTIVITIES.checking).toBe("Working");
});

test("a manual approval pause stays neutral without inventing an attention event", () => {
	let state = receive(EMPTY_ALERTS, "s1", "working", 1000);
	state = reduce(state, { type: "present", now: 1001 });
	state = reduce(state, { type: "receive", alert: { ...alert("s1", "working"), activity: "working" }, now: 5000 });
	state = reduce(state, { type: "prune", now: 65_000 });
	expect(state.active?.activity).toBe("working");
	expect(state.active?.started).toBe(1000);
	expect(state.entries.some(entry => entry.kind === "attention")).toBe(false);
	// The hooks cannot observe the accept decision or execution start. The next
	// event is tool completion, which returns the status to Thinking.
	state = reduce(state, { type: "receive", alert: { ...alert("s1", "working"), activity: "thinking" }, now: 70_000 });
	expect(state.active?.activity).toBe("thinking");
	expect(state.active?.started).toBe(1000);
	state = receive(state, "s1", "ready", 80_000);
	expect(state.active?.kind).toBe("ready");
});

test("interrupting a pending approval clears the activity", () => {
	let state = receive(EMPTY_ALERTS, "s1", "working", 1000);
	state = reduce(state, { type: "present", now: 1001 });
	state = receive(state, "s1", "stopped", 5000);
	expect(state).toEqual(EMPTY_ALERTS);
});

test("a session whose agent exited stops holding the notch after another finishes", () => {
	// "old" lost its exit hook while working; "live" then completes a turn.
	let state = receive(EMPTY_ALERTS, "old", "working");
	state = receive(state, "live", "working");
	state = receive(state, "live", "ready", 2000);
	state = reduce(state, { type: "present", now: 2001 });
	expect(state.active?.session).toBe("live");
	state = reduce(state, { type: "finish" });
	state = reduce(state, { type: "present", now: 6001 });
	// Without the exit event the orphan comes back as "Thinking".
	expect(state.active?.session).toBe("old");
	// Bloom notices the agent process is gone and sends "stopped".
	state = receive(state, "old", "stopped", 7000);
	expect(state.active).toBeNull();
	state = reduce(state, { type: "present", now: 7001 });
	expect(state.active).toBeNull();
	expect(state.entries).toHaveLength(0);
});


test("completion holds longer for longer work, and normally when the start is unknown", () => {
	const hold = (ms: number) => alertHoldMs({ kind: "ready", started: 1000, received: 1000 + ms });
	expect(hold(0)).toBe(4000);
	expect(hold(5000)).toBe(2000);
	expect(hold(30_000)).toBe(4000);
	expect(hold(300_000)).toBe(8000);
});

test("dismissing an outdated entry leaves the session's newer state alone", () => {
	const ready = receive(EMPTY_ALERTS, "s1", "ready", 1000);
	const working = receive(ready, "s1", "working", 2000);
	expect(reduce(working, { type: "dismiss", entry: ready.entries[0] })).toBe(working);
});

test("the hotkey goes to whoever needs the user, then cycles through sessions", () => {
	const s = (session: string, kind?: AgentAlert["kind"]) => ({ ...alert(session), kind });
	expect(nextSession([s("a", "working"), s("b", "ready"), s("c", "attention")], null)?.session).toBe("c");
	const idle = [s("b"), s("a", "working")];
	expect(nextSession(idle, null)?.session).toBe("a");
	expect(nextSession(idle, "claude:a")?.session).toBe("b");
	expect(nextSession(idle, "claude:b")?.session).toBe("a");
	expect(nextSession([s("bloom-preview", "ready")], null)).toBeNull();
});

test("only working sessions can look stuck, and commands get longer", () => {
	expect(stalledAfterMs({ kind: "ready" })).toBeNull();
	expect(stalledAfterMs({ kind: "working", activity: "thinking" })).toBe(300_000);
	expect(stalledAfterMs({ kind: "working", activity: "running" })).toBe(900_000);
});

test("greetings follow the time of day", () => {
	expect([4, 5, 11, 12, 19, 20].map(greetingFor)).toEqual([
		"night", "morning", "morning", "afternoon", "afternoon", "night"
	]);
});

test("the album accent follows vivid pixels, stays readable and skips grey art", () => {
	const pixels = (...colors: number[][]) => colors.flatMap((c) => [...c, 255]);
	expect(accentFromPixels(pixels([80, 80, 80], [200, 200, 200]))).toBeNull();
	const [r, g, b] = accentFromPixels(pixels([120, 0, 0], [90, 90, 90]))!.match(/\d+/g)!.map(Number);
	expect(r).toBeGreaterThan(g);
	expect(0.2126 * r + 0.7152 * g + 0.0722 * b).toBeGreaterThan(145);
});

test("fork updates compare versions by number and read the release tag", () => {
	expect(tagVersion("jmpyy-3.10.3")).toBe("3.10.3");
	expect(tagVersion("nightly")).toBeNull();
	expect(isNewer("3.10.3", "3.10.2")).toBe(true);
	expect(isNewer("3.9.9", "3.10.0")).toBe(false);
	expect(isNewer("3.10.2", "3.10.2")).toBe(false);
});
