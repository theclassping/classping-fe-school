import { randomId } from "@/lib/uuid";
import { canSync, confirmPhotoRemoval, reportIssues, reportPayload, type ReportDraft, type ReportRecord } from "./activityEditorState";
import { writeDraft, removeDraft, type PendingSave } from "./activityDraftStore";
import { resizeImageForUpload } from "@/lib/imageResize";
import { reportStorageBlock, storageBlockFrom, StorageBlockedError } from "@/lib/storageLimit";
/** Photo errors caused by the branch storage; cleared and retried once space is bought or freed. */
export const STORAGE_UPLOAD_ERRORS = { storage_full: "Penyimpanan sekolah penuh.", subscription_locked: "Langganan sekolah sudah berakhir." } as const;
const STORAGE_ERROR_TEXT: readonly string[] = Object.values(STORAGE_UPLOAD_ERRORS);
export class ReportError extends Error { constructor(message: string, public status = 0) { super(message); } }
export async function reportRequest<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { credentials: "include", cache: "no-store", ...init });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    const block = storageBlockFrom(response.status, body);
    if (block) throw new StorageBlockedError(block);
    const message = typeof body?.detail === "string" ? body.detail : body ? Object.values(body).flat().join(" ") : "Penyimpanan belum berhasil. Silakan coba lagi.";
    throw new ReportError(response.status === 401 ? "Sesi berakhir. Masuk kembali untuk menyinkronkan draft; perubahan di perangkat tetap tersimpan." : message, response.status);
  }
  return body as T;
}
type SavedImage = ReportRecord["activity_images"][number];
function imageFileKey(data: unknown) {
  if (typeof data === "string") return data;
  const value = data as { object_key?: unknown; id?: unknown } | null;
  return typeof value?.object_key === "string" ? value.object_key : typeof value?.id === "string" ? value.id : undefined;
}
// APIs that do not echo client_id still return the stored file key, which identifies the new image.
// Without a match the photo never learns its id and every later save would create it again.
function isNewImage(clientId: string | undefined, fileKey: unknown, image: SavedImage) {
  if (image.client_id) return !!clientId && image.client_id === clientId;
  const key = imageFileKey(fileKey);
  return !!key && key === imageFileKey(image.image_data);
}
export class ActivityDraftController {
  draft: ReportDraft;
  pending?: PendingSave;
  localPending = 0;
  localFailed = false;
  error = "";
  conflict = false;
  saving = false;
  private disposed = false;
  private localQueue: Promise<unknown> = Promise.resolve();
  private active?: Promise<void>;
  private idle?: ReturnType<typeof setTimeout>;
  private deadline?: ReturnType<typeof setTimeout>;
  private uploading = new Set<string>();
  private uploadAbort = new AbortController();
  /** Set when the storage refused a photo: no new uploads start until retryBlockedUploads(). */
  private storageBlocked = false;
  constructor(public key: string, draft: ReportDraft, private changed: () => void, pending?: PendingSave, private branchId?: number) { this.draft = draft; this.pending = pending; }
  private emit() { if (!this.disposed) this.changed(); }
  change(update: (draft: ReportDraft) => ReportDraft, urgent = false, content = true) {
    if (this.disposed) return;
    this.draft = { ...update(this.draft), version: this.draft.version + (content ? 1 : 0), updatedAt: Date.now() };
    this.persist(); this.emit();
    if (content) this.schedule(urgent);
    this.uploadPhotos();
  }
  persist() {
    const entry = structuredClone({ key: this.key, draft: this.draft, pending: this.pending });
    this.localPending++;
    this.localQueue = this.localQueue.catch(() => {}).then(() => writeDraft(entry)).then(() => { this.localFailed = false; }).catch(() => {
      this.localFailed = true;
    }).finally(() => { this.localPending--; this.emit(); });
    return this.localQueue;
  }
  async flushLocal() { await this.persist(); if (this.localFailed) throw new Error("Draft belum tersimpan di perangkat. Jangan tutup halaman ini."); }
  private clearTimers() { clearTimeout(this.idle); clearTimeout(this.deadline); this.idle = this.deadline = undefined; }
  schedule(immediate = false) {
    if (this.disposed || this.conflict || this.draft.published) return;
    clearTimeout(this.idle);
    if (immediate) { this.clearTimers(); void this.sync().catch(() => {}); return; }
    this.idle = setTimeout(() => { this.clearTimers(); void this.sync().catch(() => {}); }, 1000);
    if (!this.deadline) this.deadline = setTimeout(() => { this.clearTimers(); void this.sync().catch(() => {}); }, 5000);
  }
  start() {
    // The page closed during an undo window: that delete is final now.
    if (this.draft.undoPhoto) this.change(confirmPhotoRemoval, true);
    this.uploadPhotos(); if (this.pending || this.draft.version !== this.draft.syncedVersion) this.schedule(true);
  }
  private async sendPending() {
    const pending = this.pending!;
    const result = await reportRequest<ReportRecord>(pending.url, { method: pending.method, headers: { "Content-Type": "application/json" }, body: pending.body });
    // Leave the persisted request replayable if this view closed during the write.
    if (this.disposed) return;
    const sent = JSON.parse(pending.body).activity_images as { id?: number; client_id?: string; image_data?: unknown; _destroy?: boolean }[];
    const removed = this.draft.removedPhotoIds.filter(id => !sent.some(photo => photo.id === id && photo._destroy));
    // A new photo may have been removed locally while its initial save was in flight.
    for (const photo of result.activity_images) {
      const included = sent.some(item => !item._destroy && (item.id === photo.id || (!!item.client_id && isNewImage(item.client_id, item.image_data, photo))));
      // A photo set aside for undo is still the teacher's until the undo window closes.
      const kept = this.draft.undoPhoto ? [...this.draft.photos, this.draft.undoPhoto.photo] : this.draft.photos;
      const retained = kept.some(item => item.id === photo.id || (!item.id && isNewImage(item.key, item.uploadKey || item.imageData, photo)));
      if (included && !retained) removed.push(photo.id);
    }
    const withSaved = (p: ReportDraft["photos"][number]) => {
      const saved = result.activity_images.find(item => p.id ? p.id === item.id : p.upload === "complete" && isNewImage(p.key, p.uploadKey || p.imageData, item));
      if (!saved) return p;
      // Presigned URLs are reused server-side and may arrive with only ~10 minutes left, so only keep a recent one.
      const keepPreview = !!p.url && (!!p.file || Date.now() - (p.urlRefreshedAt || 0) < 300000);
      return { ...p, id: saved.id, imageData: saved.image_data, url: keepPreview ? p.url : saved.image_url || p.url,
        urlRefreshedAt: keepPreview ? p.urlRefreshedAt : Date.now() };
    };
    this.draft = { ...this.draft, activityId: result.id, revision: result.revision, workflowVersion: result.workflow_version,
      syncedVersion: pending.version, published: result.is_publish,
      photos: this.draft.photos.map(withSaved),
      // The set-aside photo learns its id too, so a confirmed delete can name it.
      undoPhoto: this.draft.undoPhoto && { ...this.draft.undoPhoto, photo: withSaved(this.draft.undoPhoto.photo) },
      // Only acknowledge removals actually included in this write.
      removedPhotoIds: [...new Set(removed)],
    };
    this.pending = undefined;
    this.error = "";
    await this.persist(); this.emit();
  }
  async sync(publish = false): Promise<void> {
    this.clearTimers();
    if (this.active) { await this.active; return this.sync(publish); }
    if (this.draft.published && !publish) { await this.flushLocal(); return; }
    if (this.conflict) throw new ReportError("Muat ulang versi server sebelum menyimpan.", 409);
    if (!navigator.onLine) { await this.flushLocal(); if (publish) throw new ReportError("Hubungkan internet sebelum mempublikasikan."); return; }
    if (!canSync(this.draft) && !this.pending) { await this.flushLocal(); if (publish) throw new ReportError(reportIssues(this.draft).join(" ")); return; }
    this.saving = true; this.emit();
    const run = async () => {
      if (this.pending) await this.sendPending();
      if (this.disposed) return;
      if (!canSync(this.draft)) return;
      const issues = publish ? reportIssues(this.draft) : [];
      if (issues.length) throw new ReportError(issues.join(" "));
      if (this.draft.version === this.draft.syncedVersion && !publish) return;
      const snapshot = this.draft;
      this.pending = { url: snapshot.activityId ? `/api/proxy/activities/${snapshot.activityId}/` : "/api/proxy/activities/", method: snapshot.activityId ? "PATCH" : "POST",
        body: JSON.stringify(reportPayload(snapshot, publish, randomId())), version: snapshot.version };
      // Persist the exact request before sending, so an ambiguous success can be replayed safely.
      await this.flushLocal();
      if (this.disposed) return;
      await this.sendPending();
    };
    const task = run().catch(error => {
      if (this.disposed) throw error;
      this.error = error instanceof Error ? error.message : "Draft belum tersinkronisasi.";
      if (error instanceof ReportError && error.status === 409) this.conflict = true;
      // Validation failures did not commit. Network errors retain the exact request for replay.
      if (error instanceof ReportError && error.status >= 400 && error.status < 500 && error.status !== 409) this.pending = undefined;
      void this.persist();
      throw error;
    }).finally(() => {
      this.saving = false; this.active = undefined; this.emit();
      if (!this.error && !this.disposed && this.draft.version !== this.draft.syncedVersion && !this.draft.published) this.schedule();
    });
    this.active = task;
    return task;
  }
  uploadPhotos() {
    if (this.disposed || !navigator.onLine || this.storageBlocked) return;
    for (const photo of this.draft.photos) {
      if (this.uploading.size >= 2) break;
      if (!photo.file || photo.upload !== "pending" || this.uploading.has(photo.key) || !this.draft.classId || !Number.isInteger(Number(this.draft.classId)) || !Number.isInteger(this.branchId)) continue;
      this.uploading.add(photo.key);
      const key = photo.key;
      const patch = (values: Partial<typeof photo>, content = false) => this.change(d => ({ ...d, photos: d.photos.map(p => p.key === key ? { ...p, ...values } : p) }), content, content);
      patch({ upload: "uploading", error: undefined });
      void (async () => {
        const file = await resizeImageForUpload(photo.file!);
        let fileKey = photo.uploadKey, uploadUrl = photo.uploadUrl;
        if (!fileKey || !uploadUrl || !photo.uploadExpires || photo.uploadExpires < Date.now()) {
          const result = await reportRequest<{ file_key: string; presigned_url: string }>("/api/proxy/media/presign/", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ filename: file.name, content_type: file.type, size: file.size, class_id: Number(this.draft.classId), branch_id: this.branchId, expires_in: 3600, purpose: "activity" }), signal: this.uploadAbort.signal });
          fileKey = result.file_key; uploadUrl = result.presigned_url;
          patch({ uploadKey: fileKey, uploadUrl, uploadExpires: Date.now() + 3500000 });
          await this.flushLocal();
        }
        const response = await fetch(uploadUrl!, { method: "PUT", headers: { "Content-Type": file.type || "application/octet-stream" }, body: file, signal: this.uploadAbort.signal });
        if (!response.ok) throw new Error(response.status === 507 ? "Server penyimpanan sedang penuh. Coba lagi nanti." : "Unggahan gagal. Ketuk Coba lagi.");
        patch({ upload: "complete", uploadKey: fileKey, uploadUrl: undefined, error: undefined }, true);
      })().catch(error => {
        if (error instanceof StorageBlockedError) {
          // Other photos wait (still "pending") instead of each being refused in turn.
          this.storageBlocked = true;
          patch({ upload: "error", error: STORAGE_UPLOAD_ERRORS[error.block.kind] });
          reportStorageBlock(error.block, photo.file?.name);
          return;
        }
        patch({ upload: "error", error: error instanceof Error ? error.message : "Unggahan belum berhasil." });
      }).finally(() => { this.uploading.delete(key); this.uploadPhotos(); });
    }
  }
  /** Space was bought or freed: retry the photos the storage refused, then the waiting ones. */
  retryBlockedUploads() {
    this.storageBlocked = false;
    if (this.draft.photos.some(photo => photo.upload === "error" && photo.error && STORAGE_ERROR_TEXT.includes(photo.error))) {
      this.change(d => ({ ...d, photos: d.photos.map(photo => photo.upload === "error" && photo.error && STORAGE_ERROR_TEXT.includes(photo.error) ? { ...photo, upload: "pending", error: undefined } : photo) }), true, false);
    } else {
      this.uploadPhotos();
    }
  }
  /** "Coba lagi" on one photo also lifts the storage pause. */
  resumeUploads() { this.storageBlocked = false; }
  async finish() { await this.localQueue; await removeDraft(this.key); }
  dispose() { this.disposed = true; this.clearTimers(); this.uploadAbort.abort(); }
}
