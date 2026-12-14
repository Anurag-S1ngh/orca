import type { SessionUser } from "@orca/api/context";
import type { User } from "@workos-inc/node";
import { WorkOS } from "@workos-inc/node";
import type { Context, Hono } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { ENV } from "./env.server";

/*
 * Optional sign-in with WorkOS AuthKit (hosted login and sign-up pages).
 * The session lives in a sealed (encrypted) httpOnly cookie on this origin, so
 * the browser never sees tokens. Without the three WORKOS_* settings, sign-in
 * is switched off and Orca keeps working without accounts.
 */

const SESSION_COOKIE = "orca-session";
const STATE_COOKIE = "orca-auth-state";
const MIN_COOKIE_PASSWORD_LENGTH = 32;
const SESSION_MAX_AGE_SECONDS = 60 * 60 * 24 * 30;
const STATE_MAX_AGE_SECONDS = 60 * 10;
const STATE_SEPARATOR = ".";

interface AuthConfig {
	apiKey: string;
	clientId: string;
	cookiePassword: string;
}

const authConfig = (): AuthConfig | null => {
	const env = ENV as unknown as Record<string, string | undefined>;
	const apiKey = env.WORKOS_API_KEY?.trim();
	const clientId = env.WORKOS_CLIENT_ID?.trim();
	const cookiePassword = env.WORKOS_COOKIE_PASSWORD?.trim();
	if (
		!(apiKey && clientId && cookiePassword) ||
		cookiePassword.length < MIN_COOKIE_PASSWORD_LENGTH
	) {
		return null;
	}
	return { apiKey, clientId, cookiePassword };
};

export const authEnabled = (): boolean => authConfig() !== null;

let cachedClient: { key: string; workos: WorkOS } | undefined;

const workosFor = (config: AuthConfig): WorkOS => {
	if (cachedClient?.key !== config.apiKey) {
		cachedClient = {
			key: config.apiKey,
			workos: new WorkOS(config.apiKey, { clientId: config.clientId }),
		};
	}
	return cachedClient.workos;
};

const isHttps = (c: Context): boolean =>
	new URL(c.req.url).protocol === "https:";

const writeSessionCookie = (c: Context, sealedSession: string) =>
	setCookie(c, SESSION_COOKIE, sealedSession, {
		path: "/",
		httpOnly: true,
		secure: isHttps(c),
		sameSite: "Lax",
		maxAge: SESSION_MAX_AGE_SECONDS,
	});

const clearSessionCookie = (c: Context) =>
	deleteCookie(c, SESSION_COOKIE, { path: "/", secure: isHttps(c) });

const toSessionUser = (user: User): SessionUser => ({
	id: user.id,
	email: user.email,
	firstName: user.firstName ?? null,
	lastName: user.lastName ?? null,
	profilePictureUrl: user.profilePictureUrl ?? null,
});

/**
 * The signed-in user, or null. Refreshes an expired access token and rewrites
 * the cookie on the same response; clears a cookie that can't be used.
 */
export const readSessionUser = async (
	c: Context
): Promise<SessionUser | null> => {
	const config = authConfig();
	const sessionData = getCookie(c, SESSION_COOKIE);
	if (!(config && sessionData)) {
		return null;
	}
	const session = workosFor(config).userManagement.loadSealedSession({
		sessionData,
		cookiePassword: config.cookiePassword,
	});
	try {
		const result = await session.authenticate();
		if (result.authenticated) {
			return toSessionUser(result.user);
		}
		const refreshed = await session.refresh();
		if (refreshed.authenticated && refreshed.sealedSession) {
			writeSessionCookie(c, refreshed.sealedSession);
			return toSessionUser(refreshed.user);
		}
	} catch (error) {
		console.error("Session check failed", error);
	}
	clearSessionCookie(c);
	return null;
};

const requestOrigin = (c: Context): string => new URL(c.req.url).origin;

/**
 * Origins the web app may live on: this Worker (production serves the app
 * itself) and CORS_ORIGIN (the Next dev server in local development).
 */
const appOrigins = (c: Context): string[] => {
	const origins = [requestOrigin(c)];
	const cors = ENV.CORS_ORIGIN?.trim();
	if (cors) {
		try {
			origins.push(new URL(cors).origin);
		} catch {
			// Not a URL: ignore it.
		}
	}
	return origins;
};

/** A return URL on one of our own origins; anything else falls back to this origin's home. */
const safeReturnUrl = (c: Context, value: string | undefined): URL => {
	try {
		const url = new URL(value ?? "", requestOrigin(c));
		if (appOrigins(c).includes(url.origin)) {
			return url;
		}
	} catch {
		// Malformed: fall through.
	}
	return new URL("/", requestOrigin(c));
};

const failedSignInUrl = (returnUrl: URL): string =>
	new URL("/?signin=failed", returnUrl.origin).href;

const randomNonce = (): string => {
	const bytes = crypto.getRandomValues(new Uint8Array(16));
	return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
};

/** Social sign-in buttons on Orca's /login page go straight to the provider. */
const SOCIAL_PROVIDERS = {
	google: "GoogleOAuth",
	github: "GitHubOAuth",
	apple: "AppleOAuth",
	microsoft: "MicrosoftOAuth",
} as const;
const MAX_EMAIL_LENGTH = 254;
const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/u;

const providerFor = (value: string | undefined): string =>
	SOCIAL_PROVIDERS[value as keyof typeof SOCIAL_PROVIDERS] ?? "authkit";

/** Pre-fills AuthKit's email step; anything that doesn't look like an email is dropped. */
const loginHintFor = (value: string | undefined): string | undefined => {
	const email = value?.trim();
	return email && email.length <= MAX_EMAIL_LENGTH && EMAIL_SHAPE.test(email)
		? email
		: undefined;
};

const notConfigured = (c: Context) =>
	c.text(
		"Sign-in is not set up on this server (WORKOS_API_KEY, WORKOS_CLIENT_ID and WORKOS_COOKIE_PASSWORD).",
		503
	);

export const registerAuthRoutes = (app: Hono) => {
	/** Initiate login URI: sends the browser to AuthKit's hosted sign-in page (new users can create an account there). */
	app.get("/auth/login", (c) => {
		const config = authConfig();
		if (!config) {
			return notConfigured(c);
		}
		// The nonce in a short-lived cookie stops login CSRF: the callback only
		// accepts a state that this browser started.
		const nonce = randomNonce();
		setCookie(c, STATE_COOKIE, nonce, {
			path: "/auth",
			httpOnly: true,
			secure: isHttps(c),
			sameSite: "Lax",
			maxAge: STATE_MAX_AGE_SECONDS,
		});
		const returnTo = safeReturnUrl(c, c.req.query("returnTo")).href;
		// "authkit" = WorkOS's hosted email step; a social provider skips it.
		const provider = providerFor(c.req.query("provider"));
		const url = workosFor(config).userManagement.getAuthorizationUrl({
			provider,
			loginHint: loginHintFor(c.req.query("email")),
			clientId: config.clientId,
			redirectUri: `${new URL(c.req.url).origin}/auth/callback`,
			state: `${nonce}${STATE_SEPARATOR}${encodeURIComponent(returnTo)}`,
		});
		return c.redirect(url);
	});

	/** Redirect URI: exchanges the one-time code for a sealed session cookie. */
	app.get("/auth/callback", async (c) => {
		const config = authConfig();
		if (!config) {
			return notConfigured(c);
		}
		const code = c.req.query("code");
		const [nonce, encodedReturnTo] = (c.req.query("state") ?? "").split(
			STATE_SEPARATOR
		);
		const expectedNonce = getCookie(c, STATE_COOKIE);
		deleteCookie(c, STATE_COOKIE, { path: "/auth", secure: isHttps(c) });
		const returnUrl = safeReturnUrl(
			c,
			encodedReturnTo ? decodeURIComponent(encodedReturnTo) : undefined
		);

		if (!(code && nonce && expectedNonce === nonce)) {
			return c.redirect(failedSignInUrl(returnUrl));
		}
		try {
			const { sealedSession } = await workosFor(
				config
			).userManagement.authenticateWithCode({
				clientId: config.clientId,
				code,
				session: { sealSession: true, cookiePassword: config.cookiePassword },
			});
			if (!sealedSession) {
				throw new Error("WorkOS returned no sealed session");
			}
			writeSessionCookie(c, sealedSession);
			return c.redirect(returnUrl.href);
		} catch (error) {
			console.error("Sign-in callback failed", error);
			return c.redirect(failedSignInUrl(returnUrl));
		}
	});

	/** Ends the WorkOS session too, then WorkOS sends the browser to the sign-out URI. */
	app.post("/auth/logout", async (c) => {
		// POST from our own pages only; SameSite=Lax already keeps the cookie off
		// cross-site POSTs, this also rejects them outright.
		const origin = c.req.header("Origin");
		if (origin && !appOrigins(c).includes(origin)) {
			return c.text("Forbidden", 403);
		}
		const form = await c.req.parseBody();
		const home = new URL(
			"/",
			safeReturnUrl(
				c,
				typeof form.returnTo === "string" ? form.returnTo : undefined
			)
		).href;
		const config = authConfig();
		const sessionData = getCookie(c, SESSION_COOKIE);
		clearSessionCookie(c);
		if (!(config && sessionData)) {
			return c.redirect(home, 303);
		}
		try {
			const url = await workosFor(config)
				.userManagement.loadSealedSession({
					sessionData,
					cookiePassword: config.cookiePassword,
				})
				.getLogoutUrl({ returnTo: home });
			return c.redirect(url, 303);
		} catch (error) {
			console.error("Sign-out failed", error);
			return c.redirect(home, 303);
		}
	});
};
