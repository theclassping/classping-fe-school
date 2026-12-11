// How a school user reaches the ClassPing team. WhatsApp is the main channel:
// it works on any phone without a configured mail app. Every link carries a
// pre-filled message saying who is asking, from which page and about what, so
// the team does not have to ask for it first.

/** ClassPing support line (the number published on theclassping.com), in wa.me form. */
export const SUPPORT_WHATSAPP = "6281284335232";
export const SUPPORT_EMAIL = "the.class.ping@gmail.com";
export const USER_GUIDE_HREF = "/panduan/panduan-portal-sekolah.pdf";

/** Fired on `window` to open the top-bar help menu from elsewhere on the page. */
export const OPEN_HELP_EVENT = "classping:open-help";

export type SupportContext = {
  /** Path of the page the user is on. */
  page?: string;
  /** What the user was trying to do, e.g. "Menambah siswa". */
  topic?: string;
  /** Error text the portal showed. */
  error?: string;
  school?: string;
  /** Name and role of the signed-in user. */
  account?: string;
  /** Email or phone the user signs in with. */
  contact?: string;
};

/** Who is signed in, kept by the dashboard header so help links anywhere on the page can name them. */
let identity: Pick<SupportContext, "school" | "account" | "contact"> = {};

export function setSupportIdentity(next: Pick<SupportContext, "school" | "account" | "contact">) {
  identity = next;
}

/** The context for a help link clicked now: the signed-in user plus whatever the caller knows. */
export function currentSupportContext(extra: SupportContext = {}): SupportContext {
  return { ...identity, ...extra };
}

const clean = (value?: string | null) => (value || "").replace(/\s+/g, " ").trim();

/** Long error text is cut so the message stays readable and the link stays short. */
function shortened(value: string, max = 280) {
  return value.length > max ? `${value.slice(0, max - 1).trimEnd()}…` : value;
}

/** The message that opens in WhatsApp or the mail app; lines without a value are left out. */
export function supportMessage(context: SupportContext = {}) {
  const lines = ["Halo tim ClassPing, saya butuh bantuan di Portal Sekolah."];
  const details: [string, string][] = [
    ["Sekolah", clean(context.school)],
    ["Akun", [clean(context.account), clean(context.contact)].filter(Boolean).join(" · ")],
    ["Halaman", clean(context.page)],
    ["Sedang", clean(context.topic)],
    ["Pesan galat", shortened(clean(context.error))],
  ];
  const filled = details.filter(([, value]) => value);
  if (filled.length) lines.push("", ...filled.map(([label, value]) => `${label}: ${value}`));
  lines.push("", "Kendala saya: ");
  return lines.join("\n");
}

export function supportWhatsAppHref(context: SupportContext = {}) {
  return `https://wa.me/${SUPPORT_WHATSAPP}?text=${encodeURIComponent(supportMessage(context))}`;
}

export function supportEmailHref(context: SupportContext = {}) {
  const subject = clean(context.topic) ? `Bantuan ClassPing: ${clean(context.topic)}` : "Permintaan bantuan ClassPing";
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(supportMessage(context))}`;
}

/**
 * Error messages currently on screen, read from the page's `role="alert"`
 * elements. Notices that are not failures opt out with `data-help="off"`.
 */
export function visibleErrorText(root: ParentNode) {
  const texts: string[] = [];
  root.querySelectorAll<HTMLElement>('[role="alert"]:not([data-help="off"])').forEach((element) => {
    if (element.closest('[data-help="off"]')) return;
    const text = clean(element.innerText ?? element.textContent);
    if (text && !texts.includes(text)) texts.push(text);
  });
  return texts.join(" | ");
}
