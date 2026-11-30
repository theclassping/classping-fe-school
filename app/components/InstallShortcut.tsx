"use client";

import { useEffect, useRef, useState } from "react";
import { INSTALL_DISMISSED_KEY, installGuide, isInstallSnoozed, type InstallGuide } from "@/lib/installShortcut";

// Chrome-family browsers hand the page their install dialog through this event.
type InstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const STEPS: Record<InstallGuide, string[]> = {
  android: [
    "Ketuk menu ⋮ di pojok kanan atas browser.",
    "Pilih “Tambahkan ke layar utama” atau “Instal aplikasi”.",
    "Ketuk “Tambahkan” untuk menyimpan.",
  ],
  ios: [
    // Newer Safari and Chrome on iPhone keep Share inside the menu; older Safari shows it directly.
    "Ketuk menu (⋯ atau ☰) di browser, lalu pilih “Bagikan”. Jika tombol Bagikan sudah terlihat, langsung ketuk.",
    "Gulir lalu pilih “Tambah ke Layar Utama”.",
    "Ketuk “Tambah” di pojok kanan atas.",
  ],
  "in-app": [
    "Ketuk menu ⋯ atau ⋮ di pojok layar.",
    "Pilih “Buka di browser”, “Buka di Chrome”, atau “Buka di Safari”.",
    "Setelah portal terbuka di browser, ketuk Pasang lagi.",
  ],
};

function readDismissed() {
  try {
    return window.localStorage.getItem(INSTALL_DISMISSED_KEY);
  } catch {
    return null;
  }
}

/** Invites phone and tablet visitors to add the portal to their home screen. */
export default function InstallShortcut() {
  const [guide, setGuide] = useState<InstallGuide | null>(null);
  const [showSteps, setShowSteps] = useState(false);
  const nativePrompt = useRef<InstallPromptEvent | null>(null);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const detected = installGuide({
      userAgent: navigator.userAgent,
      maxTouchPoints: navigator.maxTouchPoints,
      standalone,
    });
    if (!detected || isInstallSnoozed(readDismissed(), Date.now())) return;

    const reveal = window.setTimeout(() => setGuide(detected), 0);
    const keepPrompt = (event: Event) => {
      // Stops Chrome's own mini-bar so the banner is the single invitation.
      event.preventDefault();
      nativePrompt.current = event as InstallPromptEvent;
    };
    const installed = () => setGuide(null);
    window.addEventListener("beforeinstallprompt", keepPrompt);
    window.addEventListener("appinstalled", installed);
    return () => {
      window.clearTimeout(reveal);
      window.removeEventListener("beforeinstallprompt", keepPrompt);
      window.removeEventListener("appinstalled", installed);
    };
  }, []);

  if (!guide) return null;

  const dismiss = () => {
    try {
      window.localStorage.setItem(INSTALL_DISMISSED_KEY, String(Date.now()));
    } catch {
      // Private browsing: the banner simply returns on the next visit.
    }
    setGuide(null);
  };

  const install = async () => {
    const prompt = nativePrompt.current;
    if (!prompt) {
      setShowSteps(true);
      return;
    }
    nativePrompt.current = null;
    await prompt.prompt();
    const { outcome } = await prompt.userChoice;
    if (outcome === "accepted") setGuide(null);
    else dismiss();
  };

  return (
    <aside className="install-shortcut" aria-label="Pasang shortcut ClassPing">
      <div className="install-shortcut-row">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="install-shortcut-icon" src="/icons/icon-192.png" alt="" width={44} height={44} />
        <div className="install-shortcut-copy">
          <strong>Pasang shortcut</strong>
          <span>Buka ClassPing langsung dari layar utama HP.</span>
        </div>
        {!showSteps && (
          <button type="button" className="install-shortcut-action" onClick={install}>
            Pasang
          </button>
        )}
        <button type="button" className="install-shortcut-close" onClick={dismiss} aria-label="Tutup ajakan pasang shortcut">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>
      {showSteps && (
        <ol className="install-shortcut-steps">
          {STEPS[guide].map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      )}
    </aside>
  );
}
