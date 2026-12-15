import { useEffect, useState } from "react";

const loaded = new Map<string, HTMLImageElement>();
const loading = new Map<string, Promise<HTMLImageElement>>();

function loadElement(url: string): Promise<HTMLImageElement> {
	return new Promise((resolve, reject) => {
		const image = new window.Image();
		image.crossOrigin = "anonymous";
		image.onload = () => resolve(image);
		image.onerror = () =>
			reject(new Error(`Couldn't load image ${url.slice(0, 60)}`));
		image.src = url;
	});
}

function isLoadableSrc(src: string): boolean {
	return /^(https?:|data:|blob:|\/)/.test(src);
}

// Loads an image once per `src`, shared by everything that asks (an image used twice loads once). A `src` that is
// not a URL (e.g. an asset reference) is turned into one by `resolve` first. Browser only
export function loadImage(
	src: string,
	resolve?: (src: string) => Promise<string>,
): Promise<HTMLImageElement> {
	const ready = loaded.get(src);
	if (ready) return Promise.resolve(ready);
	let pending = loading.get(src);
	if (!pending) {
		const url = isLoadableSrc(src)
			? Promise.resolve(src)
			: resolve
				? resolve(src)
				: Promise.reject(new Error(`No way to load image ${src}`));
		pending = url.then(loadElement).then(
			(image) => {
				loaded.set(src, image);
				loading.delete(src);
				return image;
			},
			(error) => {
				loading.delete(src);
				throw error;
			},
		);
		loading.set(src, pending);
	}
	return pending;
}

// The image element once loaded; null meanwhile, when it fails, on the server, or for no src ("")
export function useImage(
	src: string,
	resolve?: (src: string) => Promise<string>,
): HTMLImageElement | null {
	const [image, setImage] = useState(() => loaded.get(src) ?? null);

	useEffect(() => {
		let cancelled = false;
		setImage(loaded.get(src) ?? null);
		if (!src || typeof window === "undefined") return;
		loadImage(src, resolve)
			.then((img) => !cancelled && setImage(img))
			.catch(() => !cancelled && setImage(null));
		return () => {
			cancelled = true;
		};
	}, [src, resolve]);

	return image;
}
