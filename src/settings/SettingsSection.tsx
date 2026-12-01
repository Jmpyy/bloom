import { useState, type ReactNode } from "react";

/** A titled group of settings that folds away. */
export function SettingsSection({
	title,
	defaultOpen = false,
	children
}: {
	title: string;
	defaultOpen?: boolean;
	children: ReactNode;
}) {
	const [open, setOpen] = useState(defaultOpen);
	return (
		<details
			className="settings-section"
			open={open}
			onToggle={(e) => {
				// Nested disclosures' toggles are not this section's.
				if (e.target === e.currentTarget) setOpen(e.currentTarget.open);
			}}
		>
			<summary>{title}</summary>
			{open && children}
		</details>
	);
}
