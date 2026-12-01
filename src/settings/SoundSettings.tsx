import { useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { BatteryCharging, Bluetooth, MousePointerClick, Sparkles, Volume2 } from "lucide-react";
import { SettingRow } from "./SettingRow";
import { useSettingsSync } from "../hooks/useSettingsSync";
import { t, useTranslation } from "../i18n";
import {
	previewSound,
	SOUND_DEFAULT_VOLUME,
	soundSettingOn,
	soundVolume,
	type SoundName
} from "../sounds";

const CATEGORIES = [
	{ id: "agents", icon: Sparkles, sample: "agentReady" },
	{ id: "devices", icon: Bluetooth, sample: "connect" },
	{ id: "system", icon: BatteryCharging, sample: "charge" },
	{ id: "interface", icon: MousePointerClick, sample: "open" }
] as const satisfies readonly { id: string; icon: unknown; sample: SoundName }[];

const KEYS = ["bloom-sounds-enabled", ...CATEGORIES.map(({ id }) => `bloom-sounds-${id}`)];

export function SoundSettings() {
	useTranslation();
	const [on, setOn] = useState<Record<string, boolean>>(() =>
		Object.fromEntries(KEYS.map((key) => [key, soundSettingOn(key)]))
	);
	const [volume, setVolume] = useState(soundVolume);
	const [failed, setFailed] = useState(false);
	const volumeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	useSettingsSync({
		...Object.fromEntries(
			KEYS.map((key) => [
				key,
				{
					set: (value: boolean) => setOn((previous) => ({ ...previous, [key]: value })),
					defaultValue: true
				}
			])
		),
		"bloom-sounds-volume": { set: setVolume, defaultValue: SOUND_DEFAULT_VOLUME }
	});
	const save = (key: string, value: string) => {
		localStorage.setItem(key, value);
		invoke("save_setting", { key, value }).then(
			() => setFailed(false),
			() => setFailed(true)
		);
	};
	const toggle = (key: string, sample: SoundName) => {
		const next = !on[key];
		setOn((previous) => ({ ...previous, [key]: next }));
		save(key, String(next));
		if (next) previewSound(sample);
	};
	const changeVolume = (value: number) => {
		setVolume(value);
		localStorage.setItem("bloom-sounds-volume", String(value));
		clearTimeout(volumeTimer.current);
		volumeTimer.current = setTimeout(() => {
			save("bloom-sounds-volume", String(value));
			previewSound("agentReady");
		}, 200);
	};
	const enabled = on["bloom-sounds-enabled"];
	const labels: Record<(typeof CATEGORIES)[number]["id"], [string, string]> = {
		agents: [t("sounds.agents"), t("sounds.agentsDesc")],
		devices: [t("sounds.devices"), t("sounds.devicesDesc")],
		system: [t("sounds.system"), t("sounds.systemDesc")],
		interface: [t("sounds.interface"), t("sounds.interfaceDesc")]
	};
	const toggleSwitch = (key: string, label: string, sample: SoundName) => (
		<label className="toggle-switch">
			<input
				type="checkbox"
				aria-label={label}
				checked={on[key]}
				onChange={() => toggle(key, sample)}
			/>
			<span className="slider" />
		</label>
	);
	return (
		<>
			<div className="setting-group">
				<SettingRow
					icon={Volume2}
					label={t("sounds.enabled")}
					desc={failed ? t("sounds.saveFailed") : t("sounds.enabledDesc")}
					divider={enabled}
				>
					{toggleSwitch("bloom-sounds-enabled", t("sounds.enabled"), "agentReady")}
				</SettingRow>
				{enabled && (
					<>
						<SettingRow
							icon={Volume2}
							label={t("sounds.volume")}
							desc={t("sounds.volumeDesc", { percent: volume })}
						>
							<input
								type="range"
								min="0"
								max="100"
								step="5"
								aria-label={t("sounds.volume")}
								value={volume}
								onChange={(e) => changeVolume(Number(e.target.value))}
								className="settings-slider"
							/>
						</SettingRow>
						{CATEGORIES.map(({ id, icon, sample }, index) => (
							<SettingRow
								key={id}
								icon={icon}
								label={labels[id][0]}
								desc={labels[id][1]}
								divider={index < CATEGORIES.length - 1}
							>
								{toggleSwitch(`bloom-sounds-${id}`, labels[id][0], sample)}
							</SettingRow>
						))}
					</>
				)}
			</div>
		</>
	);
}
