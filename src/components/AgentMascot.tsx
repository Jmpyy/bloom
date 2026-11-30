import type { Agent, AgentActivity, AgentAlertKind } from "../agentAlerts";

export type MascotMood =
	| "thinking"
	| "reading"
	| "editing"
	| "running"
	| "ready"
	| "attention"
	| "error";

export function moodForAlert(kind: AgentAlertKind, activity?: AgentActivity): MascotMood {
	if (kind === "ready") return "ready";
	if (kind === "attention") return "attention";
	if (kind === "error") return "error";
	if (activity === "reading") return "reading";
	if (activity === "editing") return "editing";
	if (activity === "running") return "running";
	return "thinking";
}

const AGENT_PALETTE: Record<Agent, { from: string; via: string; to: string; cheek: string }> = {
	antigravity: { from: "#5EA2FF", via: "#9B72CB", to: "#E06C9F", cheek: "#FFD1E6" },
	claude: { from: "#F09572", via: "#D97757", to: "#BC5B3C", cheek: "#FFE1CC" },
	codex: { from: "#4ADE80", via: "#10B981", to: "#059669", cheek: "#D1FAE5" },
	opencode: { from: "#7DD3FC", via: "#38BDF8", to: "#0284C7", cheek: "#E0F2FE" }
};

export function AgentMascot({
	agent,
	mood
}: {
	agent: Agent;
	mood: MascotMood;
}) {
	const palette = AGENT_PALETTE[agent] ?? AGENT_PALETTE.antigravity;
	const gradId = `mascot-grad-${agent}-${mood}`;

	return (
		<span
			className={`agent-mascot agent-mascot-${agent} mood-${mood}`}
			aria-hidden="true"
		>
			<svg viewBox="0 0 28 26" width="24" height="22" fill="none">
				<defs>
					<linearGradient id={gradId} x1="15%" y1="10%" x2="88%" y2="92%">
						<stop offset="0%" stopColor={palette.from} />
						<stop offset="52%" stopColor={palette.via} />
						<stop offset="100%" stopColor={palette.to} />
					</linearGradient>
				</defs>

				{/* Soft mochi body */}
				<g className="mascot-body">
					<path
						d="M5 13.5C5 7.7 8.4 4.5 14 4.5C19.6 4.5 23 7.7 23 13.5C23 18.8 20.1 21.5 14 21.5C7.9 21.5 5 18.8 5 13.5Z"
						fill={`url(#${gradId})`}
					/>
					{/* Glossy top highlight */}
					<ellipse
						cx="11.4"
						cy="8.2"
						rx="3.4"
						ry="1.4"
						fill="white"
						fillOpacity="0.28"
						transform="rotate(-14 11.4 8.2)"
					/>

					{/* Rosy cheeks */}
					<ellipse
						className="mascot-cheek"
						cx="8.6"
						cy="15.8"
						rx="1.6"
						ry="0.95"
						fill={palette.cheek}
						fillOpacity={mood === "ready" ? 0.72 : 0.38}
					/>
					<ellipse
						className="mascot-cheek"
						cx="19.4"
						cy="15.8"
						rx="1.6"
						ry="0.95"
						fill={palette.cheek}
						fillOpacity={mood === "ready" ? 0.72 : 0.38}
					/>

					{/* Expressive face by mood */}
					{mood === "ready" ? (
						<g className="mascot-eyes">
							<path
								d="M9.1 13.8C9.7 12.1 11.4 12.1 12 13.8"
								stroke="#141418"
								strokeWidth="1.75"
								strokeLinecap="round"
							/>
							<path
								d="M16 13.8C16.6 12.1 18.3 12.1 18.9 13.8"
								stroke="#141418"
								strokeWidth="1.75"
								strokeLinecap="round"
							/>
							<path
								d="M12.4 16.4C13.3 17.5 14.7 17.5 15.6 16.4"
								stroke="#141418"
								strokeWidth="1.4"
								strokeLinecap="round"
							/>
						</g>
					) : mood === "error" ? (
						<g className="mascot-eyes">
							<path
								d="M9.3 12L11.9 14.6M11.9 12L9.3 14.6"
								stroke="#141418"
								strokeWidth="1.6"
								strokeLinecap="round"
							/>
							<path
								d="M16.1 12L18.7 14.6M18.7 12L16.1 14.6"
								stroke="#141418"
								strokeWidth="1.6"
								strokeLinecap="round"
							/>
							<path
								d="M12.3 17.4C13.2 16.4 14.8 16.4 15.7 17.4"
								stroke="#141418"
								strokeWidth="1.35"
								strokeLinecap="round"
							/>
						</g>
					) : mood === "running" ? (
						<g className="mascot-eyes">
							<path
								d="M9.4 12L11.9 13.3L9.4 14.6"
								stroke="#141418"
								strokeWidth="1.65"
								strokeLinecap="round"
								strokeLinejoin="round"
							/>
							<path
								d="M18.6 12L16.1 13.3L18.6 14.6"
								stroke="#141418"
								strokeWidth="1.65"
								strokeLinecap="round"
								strokeLinejoin="round"
							/>
							<circle cx="14" cy="16.4" r="1.05" fill="#141418" />
						</g>
					) : (
						<g className="mascot-eyes">
							<g className="mascot-eye-pupils">
								<ellipse cx="10.7" cy="13.4" rx="1.45" ry="1.85" fill="#141418" />
								<ellipse cx="17.3" cy="13.4" rx="1.45" ry="1.85" fill="#141418" />
								<circle cx="11.2" cy="12.7" r="0.52" fill="white" />
								<circle cx="17.8" cy="12.7" r="0.52" fill="white" />
							</g>
							{mood === "attention" ? (
								<circle cx="14" cy="16.7" r="1.25" fill="#141418" />
							) : mood === "editing" ? (
								<path
									d="M12.6 16.3H15.4"
									stroke="#141418"
									strokeWidth="1.35"
									strokeLinecap="round"
								/>
							) : (
								<path
									d="M12.8 16.3C13.5 16.9 14.5 16.9 15.2 16.3"
									stroke="#141418"
									strokeWidth="1.3"
									strokeLinecap="round"
								/>
							)}
						</g>
					)}
				</g>

				{/* Floating mood accents (sparkles / ! / thinking dots) */}
				{mood === "ready" && (
					<g className="mascot-sparkle">
						<path
							d="M24.2 2.2L24.8 4.2L26.8 4.8L24.8 5.4L24.2 7.4L23.6 5.4L21.6 4.8L23.6 4.2Z"
							fill="#FDE047"
						/>
						<circle cx="3.2" cy="5.2" r="1.15" fill="#4ADE80" />
					</g>
				)}
				{mood === "attention" && (
					<g className="mascot-bang">
						<circle cx="24.3" cy="4.8" r="3.1" fill="#F59E0B" />
						<path
							d="M24.3 3.2V5.2M24.3 6.5V6.6"
							stroke="#141418"
							strokeWidth="1.3"
							strokeLinecap="round"
						/>
					</g>
				)}
				{(mood === "thinking" || mood === "editing") && (
					<g className="mascot-sparkle">
						<circle cx="24.2" cy="5.2" r="1.3" fill={palette.from} />
						<circle cx="26.1" cy="2.9" r="0.85" fill="white" fillOpacity="0.85" />
					</g>
				)}
			</svg>
		</span>
	);
}
