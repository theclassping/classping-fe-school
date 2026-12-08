"use client";

import type { SyntheticEvent } from "react";
import { Play } from "lucide-react";

export type MediaErrorHandler = (event: SyntheticEvent<HTMLImageElement | HTMLVideoElement>) => void;

/**
 * Renders an activity photo or video. `thumbnail` shows a muted first frame with a
 * play badge (for grids and filmstrips); otherwise a playable video with controls.
 */
export default function ActivityMedia({ src, video, alt, thumbnail = false, className, loading, onError }: {
  src?: string; video: boolean; alt: string; thumbnail?: boolean; className?: string;
  loading?: "lazy" | "eager"; onError?: MediaErrorHandler;
}) {
  if (!video) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img className={className} src={src} alt={alt} loading={loading} onError={onError} />;
  }
  if (!thumbnail) {
    return <video className={className} src={src} aria-label={alt} controls playsInline preload="metadata" onError={onError} />;
  }
  return <>
    {/* #t=0.1 nudges Safari into painting the first frame. */}
    <video className={className} src={src ? `${src}${src.includes("#") ? "" : "#t=0.1"}` : undefined} aria-label={alt}
      muted playsInline preload="metadata" tabIndex={-1} onError={onError} />
    <span className="activity-media-play" aria-hidden="true"><Play size={14} fill="currentColor" /></span>
  </>;
}
