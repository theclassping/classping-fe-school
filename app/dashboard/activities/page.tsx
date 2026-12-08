"use client";

import Link from "next/link";
import { Eye, Pencil, Trash2, UsersRound } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useImageRefresh } from "@/lib/useImageRefresh";
import styles from "../components/TableActions.module.css";
import ListPagination, { useListPagination } from "../components/ListPagination";
import { loadActivities } from "./activityApi";
import type { Activity } from "./activityData";
import DeleteActivityDialog from "./DeleteActivityDialog";
import ActivityMedia, { type MediaErrorHandler } from "./ActivityMedia";
import ActivityDateFilter from "@/features/activities/components/ActivityDateFilter";
import AlbumButton from "@/features/album/components/AlbumButton";
import { formatSelection, matchesDateFilter, todayKey, type ActivityDateFilter as DateFilter } from "@/features/activities/dateFilter";

function ActivityCover({ activity, onImageError }: { activity: Activity; onImageError: MediaErrorHandler }) {
  const [index, setIndex] = useState(0);
  const images = activity.imageUrls?.length ? activity.imageUrls : activity.imageUrl ? [activity.imageUrl] : [];
  const image = images[index] ?? images[0];
  return (
    <div className={`activity-cover art-${activity.slug === "melukis-dengan-jari" ? "paint" : activity.slug === "menanam-kacang-hijau" ? "garden" : "music"}`}>
      {image ? <ActivityMedia key={image} className="activity-cover-image" src={image} video={!!activity.videoUrls?.includes(image)} alt={activity.title} onError={onImageError} /> : <span>{activity.avatar}</span>}
      {images.length > 1 && (
        <>
          <button type="button" className="activity-cover-arrow previous" aria-label="Foto sebelumnya" onClick={() => setIndex((index - 1 + images.length) % images.length)}>‹</button>
          <button type="button" className="activity-cover-arrow next" aria-label="Foto berikutnya" onClick={() => setIndex((index + 1) % images.length)}>›</button>
          <span className="activity-cover-position">{index + 1}/{images.length}</span>
        </>
      )}
      <b>{activity.photos} foto</b>
    </div>
  );
}

export default function ActivitiesPage() {
  const [activities, setActivities] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [dateFilter, setDateFilter] = useState<DateFilter>(() => ({ mode: "all", date: todayKey() }));
  const [classFilter, setClassFilter] = useState("all");
  const [deletingActivity, setDeletingActivity] = useState<Activity | null>(null);
  useEffect(() => {
    async function fetchActivities() {
      try {
        setLoading(true);
        setError("");
        setActivities(await loadActivities());
      } catch (loadError) {
        console.error(loadError);
        setError("Failed to load activities.");
      } finally {
        setLoading(false);
      }
    }

    void fetchActivities();
  }, []);
  const onImageError = useImageRefresh(useCallback(async () => { setActivities(await loadActivities()); }, []));

  const classOptions = useMemo(
    () => Array.from(new Set(activities.map((activity) => activity.className))),
    [activities],
  );
  const filtered = useMemo(
    () =>
      activities.filter(
        (activity) =>
          (classFilter === "all" || activity.className === classFilter) &&
          matchesDateFilter(activity.date, dateFilter),
      ),
    [activities, classFilter, dateFilter],
  );

  const pagination = useListPagination(filtered);

  return (
    <main>
      <section className="activity-section">
        <div className="section-heading">
          <div>
            <p className="eyebrow">DOKUMENTASI HARIAN</p>
            <h2>Laporan Aktivitas</h2>
            <p>
              Kelola aktivitas dan foto yang hanya dapat dilihat orang tua siswa
              terkait.
            </p>
          </div>
          <div className="class-album-actions">
            <AlbumButton
              dateFilter={dateFilter}
              classId={classFilter === "all" ? undefined : activities.find((activity) => activity.className === classFilter)?.classId}
              className={classFilter}
              activities={classFilter === "all" ? [] : activities.filter((activity) => activity.className === classFilter)}
            />
            <Link className="primary-button" href="/dashboard/activities/add">
              + Tambah Aktivitas
            </Link>
          </div>
        </div>
        <div className="activity-toolbar panel">
          <ActivityDateFilter
            value={dateFilter}
            onChange={(next) => { setDateFilter(next); pagination.reset(); }}
          />
          <select
            aria-label="Filter kelas aktivitas"
            value={classFilter}
            onChange={(event) => { setClassFilter(event.target.value); pagination.reset(); }}
          >
            <option value="all">Semua Kelas</option>
            {classOptions.map((className) => (
              <option key={className} value={className}>
                {className}
              </option>
            ))}
          </select>
          <span className="activity-total" role="status">
            {dateFilter.mode !== "all" && <strong>{formatSelection(dateFilter.mode, dateFilter.date)} · </strong>}
            {filtered.length} aktivitas ·{" "}
            {filtered.reduce((total, activity) => total + activity.photos, 0)}{" "}
            foto
          </span>
        </div>
        <div className="activity-grid">
          {loading ? (
            <p className="empty-state">Loading activities...</p>
          ) : error ? (
            <div className="empty-state">
              <p>{error}</p>
              <button
                type="button"
                className="secondary-button"
                onClick={() => window.location.reload()}
              >
                Try again
              </button>
            </div>
          ) : filtered.length === 0 ? (
            <p className="empty-state">No activities found.</p>
          ) : (
            pagination.items.map((activity) => (
              <article className="activity-card panel" key={activity.slug}>
                <ActivityCover activity={activity} onImageError={onImageError} />
                <div className="activity-body">
                  <div className="activity-meta">
                    <span>{activity.time}</span>
                    <span>
                      {activity.className} · {activity.classLabel}
                    </span>
                    <span
                      className={
                        activity.status === "Dipublikasi" ? "published" : ""
                      }
                    >
                      ● {activity.status}
                    </span>
                  </div>
                  <h3>{activity.title}</h3>
                  <p>{activity.caption}</p>
                  <div className="tag-summary">
                    <span className="activity-tag-icon" aria-hidden="true"><UsersRound /></span>
                    <strong>
                      {activity.taggedStudentCount ?? activity.participants.length} siswa ditandai
                    </strong>
                  </div>
                  <div className="activity-card-actions">
                    <div className={styles.actions} role="group" aria-label={`Aksi untuk ${activity.title}`}>
                      <Link
                        className={styles.actionButton}
                        href={`/dashboard/activities/view?activity=${activity.slug}`}
                        aria-label={`Lihat ${activity.title}`}
                        title="Lihat aktivitas"
                      >
                        <Eye aria-hidden="true" />
                      </Link>
                      <Link
                        className={styles.actionButton}
                        href={`/dashboard/activities/update?activity=${activity.slug}`}
                        aria-label={`Edit ${activity.title}`}
                        title="Edit aktivitas"
                      >
                        <Pencil aria-hidden="true" />
                      </Link>
                      <button
                        className={`${styles.actionButton} ${styles.dangerButton}`}
                        type="button"
                        onClick={() => setDeletingActivity(activity)}
                        aria-label={`Hapus ${activity.title}`}
                        title="Hapus aktivitas"
                      >
                        <Trash2 aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))
          )}
        </div>
        {!loading && !error && <ListPagination {...pagination.controls} noun="aktivitas" />}
      </section>
      {deletingActivity && <DeleteActivityDialog
        activity={{ id: deletingActivity.slug, title: deletingActivity.title }}
        onCancel={() => setDeletingActivity(null)}
        onDeleted={() => {
          setActivities((current) => current.filter((activity) => activity.slug !== deletingActivity.slug));
          setDeletingActivity(null);
        }}
      />}
    </main>
  );
}
