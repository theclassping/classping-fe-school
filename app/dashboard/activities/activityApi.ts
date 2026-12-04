import { loadList } from "@/lib/loadList";
import type { Activity } from "./activityData";
import { isVideoMedia } from "./mediaType";

type ActivityStudentRecord = {
    first_name?: string;
    middle_name?: string;
    last_name?: string;
    nickname?: string;
};

type ActivityRecord = {
  id?: number | string;
  class_id?: number | string;
  class_name?: string;
  name?: string;
  description?: string;
  activity_date?: string;
  activity_images?: ActivityImageRecord[];
  images?: ActivityImageRecord[];
  activity_students?: ActivityStudentRecord[];
  students?: ActivityStudentRecord[];
  created_at?: string;
  status?: string;
  is_publish?: boolean;
};

type ActivityImageRecord = {
    image_url?: string;
    student_id?: number | null;
    student_ids?: number[];
    image_data?: string | { id?: string; object_key?: string };
};

type ActivityStudentDetail = {
    id: number;
    first_name?: string;
    middle_name?: string;
    last_name?: string;
    nickname?: string;
    status?: string;
    date_of_birth?: string;
    gender?: string;
    location_id?: number | null;
    enroll_date?: string;
};

type ActivityImageDetail = {
    id: number;
    student_id: number | null;
    image_data?: {
        id?: string;
        size?: number;
        width?: number;
        height?: number;
        storage?: string;
        filename?: string;
        object_key?: string;
        content_type?: string;
    };
    image_url?: string;
    caption?: string;
    position?: number;
};

export type ActivityDetailRecord = {
    id: number;
    revision: number;
    workflow_version: number;
    client_id?: string;
    class_teacher_id: number;
    class_id: number;
    class_name: string;
    name: string;
    description: string;
    activity_date: string;
    is_publish: boolean;
    activity_images: ActivityImageDetail[];
    activity_students: ActivityStudentDetail[];
    created_at: string;
    updated_at: string;
};

function getRecords(data: unknown): ActivityRecord[] {
    if (Array.isArray(data)) return data as ActivityRecord[];
    if (!data || typeof data !== "object") return [];

    const response = data as { results?: unknown; data?: unknown };
    if (Array.isArray(response.results))
        return response.results as ActivityRecord[];
    if (Array.isArray(response.data)) return response.data as ActivityRecord[];

    return [];
}

function studentName(student: ActivityStudentRecord) {
    return (
        student.nickname ||
        [student.first_name, student.middle_name, student.last_name]
            .filter(Boolean)
            .join(" ")
    );
}

function activityStatus(
    status?: string,
    isPublish?: boolean,
): Activity["status"] {
    return status?.toLowerCase() === "draft" || isPublish === false
        ? "Draf"
        : "Dipublikasi";
}

function activityTime(createdAt?: string) {
    if (!createdAt) return "-";

    const date = new Date(createdAt);
    if (Number.isNaN(date.getTime())) return "-";

    return new Intl.DateTimeFormat("id-ID", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
    })
        .format(date)
        .replace(":", ".");
}

export function normalizeActivities(data: unknown): Activity[] {
  return getRecords(data)
    .filter((record) => record.id !== undefined)
    .map((record) => {
      const className = record.class_name ?? "-";
      const participants = (record.activity_students ?? record.students ?? [])
        .map(studentName)
        .filter(Boolean);
      const firstImage = record.activity_images?.[0];
      const imageRecords = record.activity_images ?? record.images ?? [];
      const imageUrls = imageRecords.map((image) => image.image_url).filter((url): url is string => Boolean(url));
      const videoUrls = imageRecords.filter((image) => image.image_url && isVideoMedia({ imageData: image.image_data, url: image.image_url })).map((image) => image.image_url as string);
      const taggedStudentIds = new Set(
        imageRecords.flatMap((image) => image.student_ids ?? (image.student_id == null ? [] : [image.student_id])),
      );

      return {
        slug: String(record.id),
        title: record.name ?? "Untitled activity",
        avatar: "📷",
        imageUrl: firstImage?.image_url,
        imageUrls,
        videoUrls,
        className,
        classLabel: className,
        classId: Number.isInteger(Number(record.class_id)) && Number(record.class_id) > 0 ? Number(record.class_id) : undefined,
        time: activityTime(record.created_at),
        date: record.activity_date ?? "",
      status: activityStatus(record.status, record.is_publish),
      caption: record.description ?? "",
      photos: record.activity_images?.length ?? record.images?.length ?? 0,
        participants,
        taggedStudentCount: taggedStudentIds.size,
        note: "",
      } satisfies Activity;
    });
}

export async function loadActivities() {
    const response = await fetch("/api/auth/session", {
        credentials: "include",
        cache: "no-store",
    });
    if (response.status === 401) {
        window.location.href = "/login";
        return [];
    }
    if (!response.ok) throw new Error("Gagal memuat sesi pengguna.");
    const session = await response.json();
    const branchId = session.user?.branch_id;
    if (!Number.isInteger(branchId) || branchId <= 0) {
        throw new Error("Tidak ada cabang sekolah yang terhubung dengan akun Anda.");
    }
    return normalizeActivities(await loadList(`/api/proxy/activities/?branch_id=${branchId}`));
}

export async function loadActivity(
    id: string | number,
): Promise<ActivityDetailRecord | null> {
    const response = await fetch(
        `/api/proxy/activities/${id}/`,
        {
            credentials: "include",
            cache: "no-store",
        },
    );

    if (response.status === 401) {
        window.location.href = "/login";
        return null;
    }

    if (response.status === 404) {
        return null;
    }

    if (!response.ok) {
        throw new Error("Failed to load activity");
    }

    return (await response.json()) as ActivityDetailRecord;
}
