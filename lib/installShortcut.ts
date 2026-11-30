// Decides whether to invite a visitor to put the portal on their home screen,
// and which way of doing it their phone supports.

export type InstallEnv = {
  userAgent: string;
  /** navigator.maxTouchPoints: tells an iPad apart from a Mac, which share a user agent. */
  maxTouchPoints: number;
  /** True when the portal is already running from a home-screen shortcut. */
  standalone: boolean;
};

/**
 * - "android": Chrome-family browsers; one tap when the browser offers its own
 *   install dialog, otherwise the browser menu.
 * - "ios": no install dialog exists, the visitor uses the Share menu.
 * - "in-app": browsers inside Instagram, Facebook and similar apps cannot add
 *   shortcuts, so the visitor has to open the portal in their real browser.
 */
export type InstallGuide = "android" | "ios" | "in-app";

const IN_APP_BROWSER = /FBAN|FBAV|FB_IAB|Instagram|Line\/|MicroMessenger|TikTok|musical_ly|Snapchat|Twitter|; wv\)/i;

export function installGuide({ userAgent, maxTouchPoints, standalone }: InstallEnv): InstallGuide | null {
  if (standalone) return null;
  const ios = /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  const android = /Android/.test(userAgent);
  if (!ios && !android) return null;
  if (IN_APP_BROWSER.test(userAgent)) return "in-app";
  return ios ? "ios" : "android";
}

export const INSTALL_DISMISSED_KEY = "classping:install-shortcut-dismissed-at";

/** A dismissed invitation stays away for two weeks, then is offered once more. */
export const INSTALL_SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;

export function isInstallSnoozed(dismissedAt: string | null, now: number): boolean {
  const at = Number(dismissedAt);
  if (!dismissedAt || !Number.isFinite(at)) return false;
  return now - at < INSTALL_SNOOZE_MS;
}
