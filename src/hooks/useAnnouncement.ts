export interface Announcement {
	id: string;
	severity: "info" | "warning";
	title: string;
	body: string;
	url?: string;
}

const NONE: { announcement: Announcement | null; dismissed: boolean; dismiss: () => void } = {
	announcement: null,
	dismissed: true,
	dismiss: () => {}
};

/**
 * This fork publishes no announcements, and does not contact the original
 * project's server for its own. Kept so the notch and Settings stay close to
 * upstream.
 */
export function useAnnouncement() {
	return NONE;
}
