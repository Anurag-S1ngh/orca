const TRACKING_PARAMS =
	/^(?:utm_|fbclid$|gclid$|msclkid$|mc_cid$|mc_eid$|ref$|ref_src$|_hs)/iu;
const WWW_PREFIX = /^www\./u;
const TRAILING_SLASHES = /\/+$/u;

/** "https://example.com/" -> "https://example.com" */
export function stripTrailingSlash(value: string): string {
	return value.replace(TRAILING_SLASHES, "");
}

/**
 * Sites whose pages are login-walled, video/image only, or pure spam. They
 * cost budget and rarely contain a quotable sentence.
 */
const BLOCKED_DOMAINS = [
	"pinterest.com",
	"pinterest.fr",
	"facebook.com",
	"instagram.com",
	"tiktok.com",
	"youtube.com",
	"youtu.be",
	"linkedin.com",
	"x.com",
	"twitter.com",
	"scribd.com",
	"slideshare.net",
];

/** Canonical form used for de-duplication and cache keys. Returns undefined for non-http URLs. */
export function normalizeUrl(raw: string): string | undefined {
	let url: URL;
	try {
		url = new URL(raw);
	} catch {
		return;
	}
	if (url.protocol !== "http:" && url.protocol !== "https:") {
		return;
	}
	url.hash = "";
	url.hostname = url.hostname.toLowerCase().replace(WWW_PREFIX, "");
	for (const key of [...url.searchParams.keys()]) {
		if (TRACKING_PARAMS.test(key)) {
			url.searchParams.delete(key);
		}
	}
	url.searchParams.sort();
	if (url.pathname.length > 1 && url.pathname.endsWith("/")) {
		url.pathname = stripTrailingSlash(url.pathname);
	}
	return url.toString();
}

export function domainOf(url: string): string {
	try {
		return new URL(url).hostname.toLowerCase().replace(WWW_PREFIX, "");
	} catch {
		return "";
	}
}

export function isBlockedDomain(url: string): boolean {
	const host = domainOf(url);
	return BLOCKED_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`));
}
