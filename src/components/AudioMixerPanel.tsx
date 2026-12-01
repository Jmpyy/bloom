import { useCallback, useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { ChevronLeft, ExternalLink, RefreshCw, Volume1, Volume2, VolumeX } from "lucide-react";
import { t, useTranslation } from "../i18n";
import "./QuickPanel.css";

interface AudioSession {
	pid: number;
	name: string;
	process_path: string | null;
	volume: number;
	is_muted: boolean;
}

interface AudioMixerPanelProps {
	onBack: () => void;
}

export function AudioMixerPanel({ onBack }: AudioMixerPanelProps) {
	useTranslation();
	const [sessions, setSessions] = useState<AudioSession[] | null>(null);
	const [loading, setLoading] = useState(false);

	const refresh = useCallback(async () => {
		setLoading(true);
		try {
			const list = await invoke<AudioSession[]>("get_audio_sessions");
			setSessions(list);
		} catch (e) {
			console.error("[mixer] get_audio_sessions failed:", e);
			setSessions([]);
		} finally {
			setLoading(false);
		}
	}, []);

	useEffect(() => {
		void refresh();
		const timer = window.setInterval(() => void refresh(), 3000);
		return () => window.clearInterval(timer);
	}, [refresh]);

	const handleVolumeChange = (pid: number, nextVolume: number) => {
		setSessions((prev) =>
			prev
				? prev.map((s) =>
						s.pid === pid ? { ...s, volume: nextVolume, is_muted: nextVolume === 0 } : s
					)
				: prev
		);
		void invoke("set_app_volume", { pid, volume: nextVolume }).catch(() => {});
		if (nextVolume > 0) {
			void invoke("set_app_mute", { pid, muted: false }).catch(() => {});
		}
	};

	const handleToggleMute = (session: AudioSession) => {
		const nextMuted = !session.is_muted;
		setSessions((prev) =>
			prev ? prev.map((s) => (s.pid === session.pid ? { ...s, is_muted: nextMuted } : s)) : prev
		);
		void invoke("set_app_mute", { pid: session.pid, muted: nextMuted }).catch(() => {});
	};

	return (
		<div className="qp" onClick={(e) => e.stopPropagation()}>
			<div className="qp-header">
				<button
					type="button"
					className="qp-icon-btn"
					onClick={onBack}
					aria-label={t("ui.bluetoothPanel.backToControls")}
					title={t("ui.bluetoothPanel.backToControls")}
				>
					<ChevronLeft />
				</button>
				<span className="qp-title">{t("notch.commandCenter.appMixer")}</span>
				<button
					type="button"
					className="qp-icon-btn"
					disabled={loading}
					onClick={() => void refresh()}
					aria-label={t("notch.commandCenter.refreshMixer")}
					title={t("notch.commandCenter.refreshMixer")}
				>
					<RefreshCw className={loading ? "qp-spin" : ""} />
				</button>
				<button
					type="button"
					className="qp-icon-btn"
					onClick={() => void invoke("open_sound_settings").catch(() => {})}
					aria-label={t("notch.commandCenter.openSoundSettings")}
					title={t("notch.commandCenter.openSoundSettings")}
				>
					<ExternalLink />
				</button>
			</div>

			<div className="qp-body">
				{sessions === null ? (
					<div className="qp-empty">
						<span>{t("overlay.volume.loading")}</span>
					</div>
				) : sessions.length === 0 ? (
					<div className="qp-empty">
						<span>{t("overlay.volume.noApps")}</span>
					</div>
				) : (
					<ul className="qp-list mixer-list">
						{sessions.map((session) => {
							const level = session.is_muted ? 0 : session.volume;
							const Icon = level === 0 ? VolumeX : level < 0.5 ? Volume1 : Volume2;
							return (
								<li key={session.pid} className="mixer-row">
									<button
										type="button"
										className={`mixer-mute-btn ${session.is_muted ? "muted" : ""}`}
										onClick={() => handleToggleMute(session)}
										title={
											session.is_muted ? t("overlay.volume.unmute") : t("overlay.volume.mute")
										}
										aria-label={
											session.is_muted ? t("overlay.volume.unmute") : t("overlay.volume.mute")
										}
									>
										<Icon size={13} />
									</button>
									<div className="mixer-info">
										<div className="mixer-top">
											<span className="mixer-name" title={session.name}>
												{session.name}
											</span>
											<span className="mixer-pct">{Math.round(level * 100)}%</span>
										</div>
										<div className="cc-classic-slider-track mixer-track">
											<input
												type="range"
												min="0"
												max="1"
												step="0.02"
												aria-label={session.name}
												value={level}
												onChange={(e) => handleVolumeChange(session.pid, parseFloat(e.target.value))}
												onPointerDown={(e) => e.stopPropagation()}
												onClick={(e) => e.stopPropagation()}
												className="cc-classic-input"
											/>
											<div className="cc-classic-fill" style={{ width: `${level * 100}%` }} />
										</div>
									</div>
								</li>
							);
						})}
					</ul>
				)}
			</div>
		</div>
	);
}
