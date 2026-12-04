// Shared helpers for telling activity photos and videos apart.

// Videos are uploaded as-is (no compression), so keep them bounded.
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024;
export const MEDIA_ACCEPT = "image/*,video/*";

const VIDEO_EXTENSION = /\.(mp4|m4v|mov|webm|ogv|3gp|mkv)$/i;

export function isVideoUrl(url?: string) {
  if (!url) return false;
  try { return VIDEO_EXTENSION.test(new URL(url, "http://local").pathname); } catch { return false; }
}

export function isVideoMedia(media: { file?: File; imageData?: unknown; url?: string }) {
  if (media.file) return media.file.type.startsWith("video/");
  const data = media.imageData && typeof media.imageData === "object"
    ? media.imageData as { media_type?: string; content_type?: string; mime_type?: string; filename?: string; object_key?: string }
    : undefined;
  if (data?.media_type) return data.media_type === "video";
  const type = data?.content_type || data?.mime_type;
  if (type) return type.startsWith("video/");
  if (VIDEO_EXTENSION.test(data?.filename || "") || VIDEO_EXTENSION.test(data?.object_key || "")) return true;
  return isVideoUrl(media.url);
}
