import { useEffect, useState } from "react";
import { AGENT_NAMES, type AgentSession } from "../agentAlerts";
import { t, useTranslation } from "../i18n";
import { AgentLogo, Elapsed, useStalled } from "./AgentAlert";
import "./QuickPanel.css";

const ROW_HEIGHT = 40;
const MAX_ROWS = 5;

/** Notch height for a number of sessions; longer lists scroll. */
export function agentSessionsHeight(count: number): number {
	// The 36px strip, the panel's padding and header, and the rows.
	return 36 + 12 + 24 + 6 + Math.min(MAX_ROWS, Math.max(1, count)) * ROW_HEIGHT;
}

function statusLabel({ kind, activity }: AgentSession): string {
	if (!kind) return t("agentActivity.idle");
	if (kind !== "working") return t(`agentActivity.${kind}`);
	return t(`agentActivity.${activity === "checking" ? "working" : (activity ?? "thinking")}`);
}

function SessionRow({ entry, onClick }: { entry: AgentSession; onClick: () => void }) {
	const stalled = useStalled(entry);
	return (
		<button
			type="button"
			className={`agent-session kind-${entry.kind ?? "idle"}`}
			onClick={onClick}
		>
			<AgentLogo agent={entry.agent} />
			<span className="agent-session-text">
				<strong>{AGENT_NAMES[entry.agent]}</strong>
				<span>
					{stalled ? t("agentActivity.stalled") : statusLabel(entry)} · {entry.project}
				</span>
			</span>
			{entry.started !== undefined && (
				<Elapsed
					started={entry.started}
					ended={entry.kind === "working" ? undefined : entry.received}
				/>
			)}
		</button>
	);
}

/** Every agent session Bloom knows of; a row goes to that session's window. */
export function AgentSessionsPanel({
	sessions,
	onFocus
}: {
	sessions: AgentSession[];
	onFocus: (entry: AgentSession) => Promise<boolean>;
}) {
	useTranslation();
	const [missing, setMissing] = useState(false);
	useEffect(() => {
		if (!missing) return;
		const timer = setTimeout(() => setMissing(false), 3000);
		return () => clearTimeout(timer);
	}, [missing]);
	return (
		<div className="qp" onClick={(e) => e.stopPropagation()}>
			<div className="qp-header" style={{ height: 24 }}>
				<span className="qp-title" role="status">
					{missing ? t("agentActivity.windowNotFound") : t("agentActivity.sessions")}
				</span>
			</div>
			<div className="qp-body agent-sessions-list">
				{sessions.length === 0 && (
					<div className="qp-empty">
						<span>{t("agentActivity.noSessions")}</span>
					</div>
				)}
				{sessions.map((entry) => (
					<SessionRow
						key={`${entry.agent}:${entry.session}`}
						entry={entry}
						onClick={() => void onFocus(entry).then((focused) => setMissing(!focused))}
					/>
				))}
			</div>
		</div>
	);
}
