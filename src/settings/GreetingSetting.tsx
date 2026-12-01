import { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { Sun } from "lucide-react";
import { SettingRow } from "./SettingRow";
import { useSettingsSync } from "../hooks/useSettingsSync";
import { t, useTranslation } from "../i18n";

const KEY = "bloom-greeting-enabled";

export function GreetingSetting() {
	useTranslation();
	const [enabled, setEnabled] = useState(() => localStorage.getItem(KEY) !== "false");
	useSettingsSync({ [KEY]: { set: setEnabled, defaultValue: true } });
	const toggle = () => {
		const value = String(!enabled);
		setEnabled(!enabled);
		localStorage.setItem(KEY, value);
		invoke("save_setting", { key: KEY, value }).catch(() => {
			setEnabled(enabled);
			localStorage.setItem(KEY, String(enabled));
		});
	};
	return (
		<SettingRow icon={Sun} label={t("greeting.setting")} desc={t("greeting.settingDesc")}>
			<label className="toggle-switch">
				<input
					type="checkbox"
					aria-label={t("greeting.setting")}
					checked={enabled}
					onChange={toggle}
				/>
				<span className="slider" />
			</label>
		</SettingRow>
	);
}
