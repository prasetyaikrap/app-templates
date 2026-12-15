import { useEffect, useState } from "react";

// A local object URL for a blob, e.g. an image fetched with auth headers through the data provider (useOne) that can't
// be used as an <img src> directly. Revoked when the blob changes or on unmount; null without a blob
export function useBlobUrl(blob: Blob | null | undefined): string | null {
	const [url, setUrl] = useState<string | null>(null);

	useEffect(() => {
		if (!blob) {
			setUrl(null);
			return;
		}
		const objectUrl = URL.createObjectURL(blob);
		setUrl(objectUrl);
		return () => {
			URL.revokeObjectURL(objectUrl);
		};
	}, [blob]);

	return url;
}
