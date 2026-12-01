import { Code, Download, FileDown, RefreshCw, Upload } from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { GithubIcon } from "../icons";
import { SettingRow } from "./SettingRow";
import { t, useTranslation } from "../i18n";
import { FORK_URL, isNewer, latestVersion } from "../forkUpdates";
import { useCallback, useEffect, useState } from "react";

interface AboutTabProps {
	appVersion: string;
	autoUpdate: boolean;
	toggleAutoUpdate: () => void;
	updateStatus: string;
	updateVersion: string;
	checkForUpdates: () => void;
	installUpdate: () => void;
	exportStatus: string;
	importStatus: string;
	handleExportSettings: () => void;
	handleImportSettings: () => void;
}

export function AboutTab({
	appVersion,
	exportStatus,
	importStatus,
	handleExportSettings,
	handleImportSettings
}: AboutTabProps) {
	useTranslation();
	// null while checking, "" if the check failed.
	const [latest, setLatest] = useState<string | null>(null);
	const check = useCallback(() => {
		setLatest(null);
		latestVersion().then(setLatest, () => setLatest(""));
	}, []);
	useEffect(check, [check]);
	const update = latest && appVersion && isNewer(latest, appVersion) ? latest : null;

	const getExportLabel = () => {
		if (exportStatus === "exporting") return t("settings.about.exporting");
		if (exportStatus === "success") return t("settings.about.exported");
		if (exportStatus === "error") return t("ui.aboutTab.exportFailedTryAgain");
		return t("settings.about.export");
	};

	const getImportLabel = () => {
		if (importStatus === "importing") return t("settings.about.importing");
		if (importStatus === "success") return t("settings.about.imported");
		if (importStatus === "error") return t("ui.aboutTab.importFailedCheckTheFileAndTryAgain");
		return t("settings.about.import");
	};

	return (
		<div className="about-tab-container">
			<div className="about-header">
				<img
					src="/bloom.png"
					className="about-logo"
					alt={t("ui.aboutTab.bloomLogo")}
					draggable={false}
				/>
				<h1 className="about-title">Bloom</h1>
				<p className="about-version">{t("fork.name")}</p>
				<p className="about-version">{t("settings.about.version", { version: appVersion })}</p>
				<p className="about-credit">
					{t("settings.about.madeWith")} <span className="about-heart">❤️</span>{" "}
					{t("settings.about.by")}{" "}
					<button
						className="about-author"
						onClick={() => openUrl("https://github.com/SehajveerSingh2005")}
						title={t("settings.about.authorTitle")}
					>
						<GithubIcon size={12} />
						<span>{t("ui.aboutTab.sehaz")}</span>
					</button>
				</p>
			</div>

			<div className="setting-group-label">{t("settings.groups.updates")}</div>
			<div className="setting-group">
				{update ? (
					<SettingRow
						icon={Download}
						label={t("fork.updateTo", { version: update })}
						desc={t("fork.updateToDesc")}
						action
						onClick={() => openUrl(`${FORK_URL}/releases/latest`)}
					/>
				) : (
					<SettingRow
						icon={RefreshCw}
						label={t("fork.check")}
						desc={
							latest === null
								? t("settings.about.checking")
								: latest === ""
									? t("fork.checkFailed")
									: t("settings.about.upToDate")
						}
						action
						onClick={check}
					/>
				)}
				<SettingRow
					icon={Code}
					label={t("fork.source")}
					desc={t("fork.sourceDesc")}
					action
					divider={false}
					onClick={() => openUrl(FORK_URL)}
				/>
			</div>

			<div className="setting-group-label setting-group-label--spaced">
				{t("settings.groups.data")}
			</div>
			<div className="setting-group">
				<SettingRow
					icon={FileDown}
					label={getExportLabel()}
					desc={t("settings.about.exportDesc")}
					action
					onClick={handleExportSettings}
				/>
				<SettingRow
					icon={Upload}
					label={getImportLabel()}
					desc={t("settings.about.importDesc")}
					action
					divider={false}
					onClick={handleImportSettings}
				/>
			</div>
		</div>
	);
}
