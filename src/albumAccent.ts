import { useEffect } from "react";

/** The colour that best stands for an image: its vivid pixels outweigh grey ones.
    Lightened enough to read on the dark island; null for a nearly grey image. */
export function accentFromPixels(data: ArrayLike<number>): string | null {
	let r = 0;
	let g = 0;
	let b = 0;
	let total = 0;
	for (let i = 0; i + 3 < data.length; i += 4) {
		const max = Math.max(data[i], data[i + 1], data[i + 2]);
		const min = Math.min(data[i], data[i + 1], data[i + 2]);
		const weight = max === 0 ? 0 : ((max - min) / max) ** 2 * (max / 255);
		r += data[i] * weight;
		g += data[i + 1] * weight;
		b += data[i + 2] * weight;
		total += weight;
	}
	const pixels = data.length / 4;
	if (pixels === 0 || total / pixels < 0.02) return null;
	r /= total;
	g /= total;
	b /= total;
	// Mix with white until it is bright enough.
	const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
	const mix = luma < 150 ? (150 - luma) / (255 - luma) : 0;
	const lift = (v: number) => Math.round(v + (255 - v) * mix);
	return `rgb(${lift(r)}, ${lift(g)}, ${lift(b)})`;
}

/** Publishes the album art's colour as --music-accent for the window's styles. */
export function useAlbumAccent(url: string | null) {
	useEffect(() => {
		const root = document.documentElement.style;
		if (!url) {
			root.removeProperty("--music-accent");
			return;
		}
		let disposed = false;
		const image = new Image();
		image.onload = () => {
			if (disposed) return;
			let accent: string | null = null;
			try {
				const canvas = document.createElement("canvas");
				canvas.width = canvas.height = 24;
				const context = canvas.getContext("2d", { willReadFrequently: true });
				context?.drawImage(image, 0, 0, 24, 24);
				const pixels = context?.getImageData(0, 0, 24, 24).data;
				accent = pixels ? accentFromPixels(pixels) : null;
			} catch {
				/* Keep the theme's own colour. */
			}
			if (accent) root.setProperty("--music-accent", accent);
			else root.removeProperty("--music-accent");
		};
		image.src = url;
		return () => {
			disposed = true;
			image.onload = null;
		};
	}, [url]);
}
