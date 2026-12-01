import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "framer-motion";
import {
	agentActivityWidth,
	AGENT_NAMES,
	finishWeight,
	stalledAfterMs,
	formatAgentElapsed,
	type Agent,
	type AgentAlert as Alert
} from "../agentAlerts";
import { useSettingsSync } from "../hooks/useSettingsSync";
import { t, tCount, useTranslation } from "../i18n";
import "./AgentAlert.css";

// Fixed asset paths: logo URLs are never built from an agent value, which can
// come from page input such as the Settings preview picker.
const AGENT_LOGOS: Record<Agent, { dark: string; light?: string }> = {
	claude: { dark: "/agents/claude.svg" },
	antigravity: { dark: "/agents/antigravity.svg" },
	codex: { dark: "/agents/codex.svg", light: "/agents/codex-light.svg" },
	opencode: { dark: "/agents/opencode.svg", light: "/agents/opencode-light.svg" }
};

export function AgentLogo({ agent }: { agent: Agent }) {
	const logo = Object.prototype.hasOwnProperty.call(AGENT_LOGOS, agent) ? AGENT_LOGOS[agent] : null;
	if (!logo) return null;
	return (
		<span className={`agent-logo agent-${agent}`} aria-hidden="true">
			<img className="agent-logo-dark" src={logo.dark} alt="" draggable={false} />
			{logo.light && (
				<img className="agent-logo-light" src={logo.light} alt="" draggable={false} />
			)}
		</span>
	);
}

export function Elapsed({ started, ended }: { started: number; ended?: number }) {
	const [now, setNow] = useState(Date.now);
	useEffect(() => {
		if (ended !== undefined) return;
		setNow(Date.now());
		const timer = setInterval(() => setNow(Date.now()), 1000);
		return () => clearInterval(timer);
	}, [started, ended]);
	return (
		<span className="agent-elapsed" aria-hidden="true">
			{formatAgentElapsed(started, ended ?? now)}
		</span>
	);
}

/** True once a working session has gone quiet for too long. */
export function useStalled(alert: { kind?: string; activity?: string; received?: number }) {
	const { kind, activity, received } = alert;
	const limit = stalledAfterMs({ kind, activity });
	const [stalled, setStalled] = useState(false);
	useEffect(() => {
		if (limit === null || received === undefined) {
			setStalled(false);
			return;
		}
		const remaining = received + limit - Date.now();
		setStalled(remaining <= 0);
		if (remaining <= 0) return;
		const timer = setTimeout(() => setStalled(true), remaining);
		return () => clearTimeout(timer);
	}, [limit, received]);
	return stalled;
}

export function AgentAlert({
	alert,
	onWidthChange,
	others = [],
	onShowAll
}: {
	alert: Alert & { started?: number; received?: number };
	onWidthChange?: (width: number) => void;
	/** Sessions besides this one, and how to list them all. */
	others?: Agent[];
	onShowAll?: () => void;
}) {
	useTranslation();
	const isPresent = useIsPresent();
	const containerRef = useRef<HTMLDivElement>(null);
	const stalled = useStalled(alert);
	const [alwaysAnimate, setAlwaysAnimate] = useState(
		() => localStorage.getItem("bloom-agent-always-animate") === "true"
	);
	useSettingsSync({
		"bloom-agent-always-animate": { set: setAlwaysAnimate, defaultValue: false }
	});
	useLayoutEffect(() => {
		const container = containerRef.current;
		if (!container || !onWidthChange) return;
		// While labels cross-fade the outgoing one comes first; fit the new one.
		const status = [...container.querySelectorAll<HTMLElement>(".agent-activity-status")].slice(-1)[0];
		const elapsed = container.querySelector<HTMLElement>(".agent-trailing");
		if (!status || !elapsed) return;
		const measure = () =>
			onWidthChange(
				agentActivityWidth(
					status.scrollWidth,
					elapsed.offsetWidth
				)
			);
		const observer = new ResizeObserver(measure);
		observer.observe(status);
		observer.observe(elapsed);
		measure();
		return () => observer.disconnect();
	}, [onWidthChange, alert.kind, alert.activity, stalled]);
	const systemReducedMotion = useReducedMotion();
	const reducedMotion = systemReducedMotion && !alwaysAnimate;
	const [fallbackStart] = useState(Date.now);
	const working = alert.kind === "working";
	const label = stalled
		? t("agentActivity.stalled")
		: working
		? t(`agentActivity.${alert.activity === "checking" ? "working" : (alert.activity ?? "thinking")}`)
		: t(`agentActivity.${alert.kind}`);
	const description = t("agentActivity.description", {
		agent: AGENT_NAMES[alert.agent],
		project: alert.project,
		status: label
	});
	return (
		<motion.div
			ref={containerRef}
			className={`agent-alert agent-tone-${alert.agent} kind-${alert.kind}${stalled ? " is-stalled" : ""}${reducedMotion ? " reduce-motion" : ""}`}
			data-finish={
				alert.kind === "ready" ? finishWeight(alert.started, alert.received) : undefined
			}
			data-activity={working ? (alert.activity ?? "thinking") : undefined}
			style={{ pointerEvents: isPresent ? "auto" : "none" }}
			role="status"
			aria-live="polite"
			aria-label={description}
			// Fade only, so the glow does not shrink away from its place.
			initial={{ opacity: 0 }}
			animate={{ opacity: 1 }}
			exit={{ opacity: 0 }}
			transition={{ duration: reducedMotion ? 0 : 0.2, ease: "easeOut" }}
		>
			<div className="agent-activity-label">
				<div className="agent-glow">
					<div className={`agent-logo-wrap${working && !stalled ? " is-working" : ""}`}>
						<AgentLogo agent={alert.agent} />
					</div>
				</div>
				<div className="agent-status-slot">
					<AnimatePresence mode="popLayout" initial={false}>
						<motion.span
							key={label}
							className="agent-activity-status"
							initial={reducedMotion ? false : { opacity: 0, y: 6, filter: "blur(2px)" }}
							animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
							exit={reducedMotion ? undefined : { opacity: 0, y: -6, filter: "blur(2px)" }}
							transition={
								reducedMotion
									? { duration: 0 }
									: { type: "spring", stiffness: 520, damping: 32 }
							}
						>
							{label}
						</motion.span>
					</AnimatePresence>
				</div>
			</div>
			<div className="agent-trailing">
				{others.length > 0 && onShowAll && (
					<button
						type="button"
						className="agent-more"
						aria-label={tCount("agentActivity.moreSessions", others.length)}
						onClick={(event) => {
							event.stopPropagation();
							onShowAll();
						}}
					>
						{[...new Set(others)].map((agent) => (
							<AgentLogo key={agent} agent={agent} />
						))}
						{others.length > 1 && <span>+{others.length}</span>}
					</button>
				)}
				<Elapsed
					started={alert.started ?? fallbackStart}
					ended={working ? undefined : (alert.received ?? fallbackStart)}
				/>
			</div>
		</motion.div>
	);
}
