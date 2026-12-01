import { useEffect, useReducer, useRef, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import {
	agentAlertReducer,
	alertHoldMs,
	EMPTY_ALERTS,
	nextSession,
	type AgentAlert,
	type AgentSession
} from "../agentAlerts";
import { useSettingsSync } from "./useSettingsSync";

export function useAgentAlerts(mainWindow: boolean, blocked: boolean) {
	const [enabled, setEnabled] = useState(
		() => localStorage.getItem("bloom-agent-alerts-enabled") !== "false"
	);
	const [state, dispatch] = useReducer(agentAlertReducer, EMPTY_ALERTS);
	const enabledRef = useRef(enabled);
	enabledRef.current = enabled;
	useSettingsSync({ "bloom-agent-alerts-enabled": setEnabled });
	useEffect(() => {
		if (!enabled) dispatch({ type: "clear" });
	}, [enabled]);
	useEffect(() => {
		if (!mainWindow) return;
		let disposed = false;
		const unlisten = listen<AgentAlert>("agent-alert", ({ payload }) => {
			if (!disposed && enabledRef.current)
				dispatch({ type: "receive", alert: payload, now: Date.now() });
		});
		return () => {
			disposed = true;
			void unlisten.then((fn) => fn());
		};
	}, [mainWindow]);
	const hasEntries = state.entries.length > 0;
	useEffect(() => {
		if (!hasEntries) return;
		const timer = setInterval(() => dispatch({ type: "prune", now: Date.now() }), 30_000);
		return () => clearInterval(timer);
	}, [hasEntries]);
	useEffect(() => {
		if (!mainWindow || !enabled || blocked || !hasEntries || state.active) return;
		let disposed = false;
		let checking = false;
		const present = async () => {
			if (checking) return;
			checking = true;
			try {
				const quiet = await invoke<boolean>("agent_alerts_quiet");
				if (!disposed && !quiet) dispatch({ type: "present", now: Date.now() });
			} catch {
				/* Retry while the app starts up. */
			} finally {
				checking = false;
			}
		};
		void present();
		const timer = setInterval(() => void present(), 2000);
		return () => {
			disposed = true;
			clearInterval(timer);
		};
	}, [mainWindow, enabled, blocked, hasEntries, state.active]);
	useEffect(() => {
		if (!state.active || blocked) return;
		if (state.active.kind === "working" && state.active.session !== "bloom-preview") return;
		const timer = setTimeout(
			() => dispatch({ type: "finish" }),
			alertHoldMs(state.active)
		);
		return () => clearTimeout(timer);
	}, [state.active, blocked]);
	// Sessions whose agent is open, busy or not. The backend forgets one when its
	// agent exits, which need not change the entries, hence the timer.
	const [open, setOpen] = useState<AgentSession[]>([]);
	useEffect(() => {
		if (!mainWindow || !enabled) {
			setOpen([]);
			return;
		}
		let disposed = false;
		const refresh = () =>
			invoke<AgentSession[]>("agent_sessions")
				.then((next) => {
					if (disposed) return;
					setOpen((previous) =>
						JSON.stringify(previous) === JSON.stringify(next) ? previous : next
					);
				})
				.catch(() => {});
		void refresh();
		const timer = setInterval(() => void refresh(), 5000);
		return () => {
			disposed = true;
			clearInterval(timer);
		};
	}, [mainWindow, enabled, state.entries]);
	const sessions: AgentSession[] = [
		...state.entries,
		...open.filter(
			(s) => !state.entries.some((e) => e.agent === s.agent && e.session === s.session)
		)
	];
	// Goes to the session's terminal or editor. An alert that was waiting on the
	// user is then done; work in progress keeps showing.
	const focus = async (entry: AgentSession) => {
		const focused = await invoke<boolean>("focus_agent_window", {
			agent: entry.agent,
			session: entry.session
		}).catch(() => false);
		const shown = state.entries.find((e) => e === entry);
		if (focused && shown && shown.kind !== "working") dispatch({ type: "dismiss", entry: shown });
		return focused;
	};
	const lastJump = useRef<string | null>(null);
	const jump = useRef(() => {});
	jump.current = () => {
		const next = nextSession(sessions, lastJump.current);
		if (!next) return;
		lastJump.current = `${next.agent}:${next.session}`;
		void focus(next);
	};
	useEffect(() => {
		if (!mainWindow) return;
		const unlisten = listen("agent-hotkey", () => jump.current());
		return () => {
			void unlisten.then((fn) => fn());
		};
	}, [mainWindow]);
	return {
		sessions,
		focus,
		active: blocked ? null : state.active,
		attention: state.entries.filter((entry) => entry.kind === "attention"),
		dismiss: () => {
			if (state.active) dispatch({ type: "dismiss", entry: state.active });
		},
		replay: () => {
			const entry = state.entries.find((e) => e.kind === "attention");
			if (entry) dispatch({ type: "replay", entry });
		}
	};
}
