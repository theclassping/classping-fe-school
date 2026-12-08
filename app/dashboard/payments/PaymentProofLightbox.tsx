"use client";

import { useEffect, useState, type SyntheticEvent } from "react";
import { RotateCcw, X, ZoomIn, ZoomOut } from "lucide-react";

/** Full-screen viewer for one payment proof, with zoom. Closes on Escape or a click outside the image. */
export default function PaymentProofLightbox({ src, alt, onClose, onImageError }: {
  src: string;
  alt: string;
  onClose: () => void;
  onImageError?: (event: SyntheticEvent<HTMLImageElement>) => void;
}) {
  const [zoom, setZoom] = useState(1);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [onClose]);

  return (
    <div
      className="payment-proof-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label="Payment proof image viewer"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="payment-proof-lightbox__toolbar">
        <strong>{alt}</strong>
        <div className="payment-proof-lightbox__controls">
          <button type="button" aria-label="Zoom out" onClick={() => setZoom((value) => Math.max(0.5, value - 0.25))} disabled={zoom <= 0.5}>
            <ZoomOut aria-hidden="true" />
          </button>
          <span aria-live="polite">{Math.round(zoom * 100)}%</span>
          <button type="button" aria-label="Zoom in" onClick={() => setZoom((value) => Math.min(3, value + 0.25))} disabled={zoom >= 3}>
            <ZoomIn aria-hidden="true" />
          </button>
          <button type="button" aria-label="Reset zoom" onClick={() => setZoom(1)} disabled={zoom === 1}>
            <RotateCcw aria-hidden="true" />
          </button>
          <button type="button" aria-label="Close image viewer" onClick={onClose}>
            <X aria-hidden="true" />
          </button>
        </div>
      </div>
      <div className="payment-proof-lightbox__viewport">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={src} alt={alt} onError={onImageError} style={{ transform: `scale(${zoom})` }} />
      </div>
    </div>
  );
}
