import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "framer-motion";
import {
	agentActivityWidth,
	AGENT_NAMES,
	formatAgentElapsed,
	type Agent,
	type AgentAlert as Alert
} from "../agentAlerts";
import { useSettingsSync } from "../hooks/useSettingsSync";
import { t, useTranslation } from "../i18n";
import { AgentMascot, moodForAlert } from "./AgentMascot";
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

function Elapsed({ started, ended }: { started: number; ended?: number }) {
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

export function AgentAlert({
	alert,
	onWidthChange,
	mascotEnabled: mascotProp
}: {
	alert: Alert & { started?: number; received?: number };
	onWidthChange?: (width: number) => void;
	mascotEnabled?: boolean;
}) {
	useTranslation();
	const isPresent = useIsPresent();
	const containerRef = useRef<HTMLDivElement>(null);
	const [mascotSetting, setMascotSetting] = useState(
		() => localStorage.getItem("bloom-agent-mascot-enabled") !== "false"
	);
	useSettingsSync({
		"bloom-agent-mascot-enabled": { set: setMascotSetting, defaultValue: true }
	});
	const useMascot = mascotProp ?? mascotSetting;
	useLayoutEffect(() => {
		const container = containerRef.current;
		if (!container || !onWidthChange) return;
		const status = container.querySelector<HTMLElement>(".agent-activity-status");
		const elapsed = container.querySelector<HTMLElement>(".agent-elapsed");
		if (!status || !elapsed) return;
		const measure = () =>
			onWidthChange(
				agentActivityWidth(status.scrollWidth + (useMascot ? 6 : 0), elapsed.offsetWidth)
			);
		const observer = new ResizeObserver(measure);
		observer.observe(status);
		observer.observe(elapsed);
		measure();
		return () => observer.disconnect();
	}, [onWidthChange, alert.kind, alert.activity, useMascot]);
	const reducedMotion = useReducedMotion();
	const [fallbackStart] = useState(Date.now);
	const working = alert.kind === "working";
	const mood = moodForAlert(alert.kind, alert.activity);
	const label = working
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
			className={`agent-alert agent-tone-${alert.agent} kind-${alert.kind}${useMascot ? " has-mascot" : ""}`}
			data-activity={working ? (alert.activity ?? "thinking") : undefined}
			style={{ pointerEvents: isPresent ? "auto" : "none" }}
			role="status"
			aria-live="polite"
			aria-label={description}
			initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -5, scale: 0.94 }}
			animate={{ opacity: 1, y: 0, scale: 1 }}
			exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.96 }}
			transition={
				reducedMotion
					? { duration: 0 }
					: { type: "spring", stiffness: 460, damping: 28, mass: 0.7 }
			}
		>
			<div className="agent-activity-label">
				{useMascot ? (
					<div className="agent-mascot-wrap">
						<AgentMascot agent={alert.agent} mood={mood} />
					</div>
				) : (
					<div className={`agent-logo-wrap${working ? " is-working" : ""}`}>
						<AgentLogo agent={alert.agent} />
					</div>
				)}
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
			<Elapsed
				started={alert.started ?? fallbackStart}
				ended={working ? undefined : (alert.received ?? fallbackStart)}
			/>
		</motion.div>
	);
}
