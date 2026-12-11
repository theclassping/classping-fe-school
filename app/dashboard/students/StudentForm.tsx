"use client";

import { FormEvent, useEffect, useState } from "react";
import { loadClassOptions } from "@/lib/classOptions";
import { randomId } from "@/lib/uuid";
import { FlowHelp } from "@/app/components/SupportLink";

type Location = {
    id: number;
    name: string;
    type: string;
    parent_id?: number | null;
    level?: number;
};

type StudentLocation = {
    id: number;
    name: string;
    code: string;
    type: string;
    parent_id: number | null;
    level: number;
    path: Location[];
};

type Student = {
    id: number;
    first_name?: string;
    middle_name?: string;
    last_name?: string;
    nickname?: string;
    student_number?: string;
    class_name?: string;
    class_students?: Array<{
        id: number;
        class_id?: number;
        class_name?: string;
        is_current?: boolean;
    }>;
    date_of_birth?: string;
    gender?: string;
    address?: string;
    location_id?: number;
    location?: StudentLocation;
    status?: string;
    enroll_date?: string;
    student_guardians?: Array<{
        id?: number;
        guardian_id?: number;
        guardian_name?: string;
        guardian_phone_number?: string;
        guardian_email?: string;
        relationship?: string;
        is_primary?: boolean;
    }>;
    guardian_name?: string;
    guardian_relation?: string;
    guardian_phone?: string;
    guardian_email?: string;
};

type AdditionalGuardian = {
    key: string;
    id?: number;
    guardian_id?: number;
    name: string;
    relationship: string;
    phone: string;
    email: string;
};

type Guardian = {
    id: number;
    name: string;
    email?: string;
    phone_number?: string;
};

type SchoolClass = {
    id: number;
    name: string;
};

type StudentFormProps = {
    student?: Student;
    onSuccess: () => void;
    onCancel: () => void;
};

export default function StudentForm({
    student,
    onSuccess,
    onCancel,
}: StudentFormProps) {
    const isEdit = !!student;
    const currentClass = student?.class_students?.find((assignment) => assignment.is_current)
        ?? student?.class_students?.[0];

    const currentGuardian = student?.student_guardians?.find((guardian) => guardian.is_primary)
        ?? student?.student_guardians?.[0];

    const [form, setForm] = useState({
        first_name: student?.first_name ?? "",
        middle_name: student?.middle_name ?? "",
        last_name: student?.last_name ?? "",
        nickname: student?.nickname ?? "",
        student_number: student?.student_number ?? "",
        class_name: currentClass?.class_id != null ? String(currentClass.class_id) : "",
        location_id: "",
        date_of_birth: student?.date_of_birth ?? "",
        gender: student?.gender ?? "",
        address: student?.address ?? "",
        status: student?.status?.toLowerCase() ?? "active",
        enroll_date: new Date().toISOString().slice(0, 10),
        guardian_name: student?.guardian_name ?? "",
        guardian_relation: student?.guardian_relation ?? "",
        guardian_phone: student?.guardian_phone ?? "",
        guardian_email: student?.guardian_email ?? "",
        guardian_password: "",
    });

    const [additionalGuardians, setAdditionalGuardians] = useState<AdditionalGuardian[]>(() =>
        (student?.student_guardians ?? []).filter((guardian) => guardian !== currentGuardian).map((guardian, index) => ({
            key: `saved-${guardian.id ?? index}`,
            id: guardian.id,
            guardian_id: guardian.guardian_id,
            name: guardian.guardian_name ?? "",
            relationship: guardian.relationship ?? "",
            phone: guardian.guardian_phone_number ?? "",
            email: guardian.guardian_email ?? "",
        }))
    );
    function updateAdditionalGuardian(key: string, values: Partial<AdditionalGuardian>) {
        setAdditionalGuardians((current) => current.map((guardian) => guardian.key === key ? { ...guardian, ...values } : guardian));
    }

    const [guardianMode, setGuardianMode] = useState("new");
    const [guardianSearch, setGuardianSearch] = useState("");
    const [guardianId, setGuardianId] = useState("");
    const [guardians, setGuardians] = useState<Guardian[]>([]);
    const [guardiansLoading, setGuardiansLoading] = useState(false);
    const [guardiansError, setGuardiansError] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState("");
    const [locations, setLocations] = useState<Record<string, Location[]>>({});
    const [locationIds, setLocationIds] = useState<Record<string, string>>({});
    const [locationsLoading, setLocationsLoading] = useState(false);
    const [classes, setClasses] = useState<SchoolClass[]>([]);
    const [classesLoading, setClassesLoading] = useState(false);

    useEffect(() => {
        if (isEdit || guardianMode !== "existing") return;

        const controller = new AbortController();
        const timer = setTimeout(async () => {
            setGuardiansLoading(true);
            setGuardiansError("");
            try {
                const params = new URLSearchParams({ search: guardianSearch.trim() });
                const response = await fetch(`/api/proxy/guardians/?${params}`, {
                    credentials: "include",
                    cache: "no-store",
                    signal: controller.signal,
                });
                if (response.status === 401) {
                    window.location.href = "/login";
                    return;
                }
                if (!response.ok) throw new Error("Gagal memuat data wali. Coba cari kembali.");
                const data = await response.json();
                if (controller.signal.aborted) return;
                setGuardians(Array.isArray(data) ? data : data.results ?? data.data ?? []);
            } catch (err) {
                if (!controller.signal.aborted) {
                    setGuardians([]);
                    setGuardiansError(err instanceof Error ? err.message : "Gagal memuat data wali.");
                }
            } finally {
                if (!controller.signal.aborted) setGuardiansLoading(false);
            }
        }, 300);

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [guardianMode, guardianSearch, isEdit]);

    async function loadClasses() {
        setClasses(await loadClassOptions());
    }

    // Some student list responses include the class name without class_id.
    // Resolve that name against the options while keeping explicit user changes.
    const savedClassName = currentClass?.class_name ?? student?.class_name;
    const selectedClassId = form.class_name || String(
        classes.find((schoolClass) => schoolClass.name === savedClassName)?.id ?? ""
    );

    async function loadLocations(type: string, parentId?: string) {
        const params = new URLSearchParams({ type });
        if (parentId) params.set("parent_id", parentId);

        const response = await fetch(`/api/proxy/locations/?${params.toString()}`, {
            credentials: "include",
            cache: "no-store",
        });

        if (response.status === 401) {
            window.location.href = "/login";
            return;
        }

        if (!response.ok) throw new Error(`Gagal memuat data ${type.toLowerCase()}`);

        const data = await response.json();
        const records = Array.isArray(data)
            ? data
            : Array.isArray(data.results)
                ? data.results
                : Array.isArray(data.data)
                    ? data.data
                    : [];

        setLocations((current) => ({ ...current, [type]: records }));
    }

    useEffect(() => {
        async function initializeLocations() {
            setLocationsLoading(true);

            try {
                // Always load countries first
                await loadLocations("COUNTRY");

                // Nothing else to initialize when adding a student
                if (!student?.location?.path) {
                    return;
                }

                const path = student.location.path;

                const country = path.find(
                    (location) => location.type === "COUNTRY"
                );

                const province = path.find(
                    (location) => location.type === "PROVINCE"
                );

                const city = path.find(
                    (location) => location.type === "CITY"
                );

                const district = path.find(
                    (location) => location.type === "DISTRICT"
                );

                const village = path.find(
                    (location) => location.type === "VILLAGE"
                );

                // Set selected values
                setLocationIds({
                    COUNTRY: country ? String(country.id) : "",
                    PROVINCE: province ? String(province.id) : "",
                    CITY: city ? String(city.id) : "",
                    DISTRICT: district ? String(district.id) : "",
                    VILLAGE: village ? String(village.id) : "",
                });

                setForm((current) => ({
                    ...current,
                    location_id: String(student.location_id ?? ""),
                }));

                // Load options for each level
                if (country && province) {
                    await loadLocations(
                        "PROVINCE",
                        String(country.id)
                    );
                }

                if (province && city) {
                    await loadLocations(
                        "CITY",
                        String(province.id)
                    );
                }

                if (city && district) {
                    await loadLocations(
                        "DISTRICT",
                        String(city.id)
                    );
                }

                if (district && village) {
                    await loadLocations(
                        "VILLAGE",
                        String(district.id)
                    );
                }
            } catch (loadError) {
                console.error(loadError);
                setError("Gagal memuat data lokasi.");
            } finally {
                setLocationsLoading(false);
            }
        }

        void initializeLocations();
    }, [student]);

    useEffect(() => {
        setClassesLoading(true);

        void loadClasses()
            .catch((loadError) => {
                console.error(loadError);
                setError("Gagal memuat kelas.");
            })
            .finally(() => setClassesLoading(false));
    }, []);



    function handleLocationChange(type: string, value: string, childType?: string) {
        setLocationIds((current) => ({ ...current, [type]: value }));
        setForm((current) => ({ ...current, location_id: value }));

        if (childType) {
            setLocationIds((current) => {
                const next = { ...current };
                const types = ["PROVINCE", "CITY", "DISTRICT", "VILLAGE"];
                const childIndex = types.indexOf(childType);
                types.slice(childIndex).forEach((locationType) => delete next[locationType]);
                return next;
            });
            void loadLocations(childType, value).catch((loadError) => {
                console.error(loadError);
                setError(`Gagal memuat data ${childType.toLowerCase()}.`);
            });
        }
    }

    function handleChange(
        event: React.ChangeEvent<
            HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement
        >
    ) {
        const { name, value } = event.target;

        setForm((previous) => ({
            ...previous,
            [name]: value,
        }));
    }

    async function handleSubmit(event: FormEvent) {
        event.preventDefault();

        if (!isEdit && guardianMode === "existing" && !guardianId) {
            setError("Pilih wali yang sudah ada terlebih dahulu.");
            return;
        }

        setLoading(true);
        setError("");

        try {
            const url = student
                ? `/api/proxy/students/${student.id}/`
                : "/api/proxy/students/";

            const method = student ? "PATCH" : "POST";

            const [guardianFirstName, ...guardianLastNameParts] = form.guardian_name.trim().split(/\s+/);
            const guardianLastName = guardianLastNameParts.join(" ") || guardianFirstName;
            const body = student
                ? {
                    first_name: form.first_name,
                    middle_name: form.middle_name,
                    last_name: form.last_name,
                    nickname: form.nickname,
                    date_of_birth: form.date_of_birth,
                    gender: form.gender.toLowerCase(),
                    address: form.address,
                    location_id: Number(form.location_id),
                    status: form.status.toLowerCase(),
                    enroll_date: form.enroll_date,

                    student_guardians: [
                        {
                            ...(currentGuardian?.id != null ? { id: currentGuardian.id } : {}),
                            ...(currentGuardian?.guardian_id != null ? { guardian_id: currentGuardian.guardian_id } : {}),
                            relationship: form.guardian_relation.toLowerCase(),
                            is_primary: true,
                            user: {
                                first_name: guardianFirstName,
                                last_name: guardianLastName,
                                email: form.guardian_email,
                                phone_number: form.guardian_phone,
                            },
                        },
                    ],

                    // Update the existing assignment rather than creating a duplicate.
                    class_students: [
                        {
                            ...(currentClass ? { id: currentClass.id } : {}),
                            class_id: Number(selectedClassId),
                            is_current: true,
                        },
                    ],
                }
                : {
                    first_name: form.first_name,
                    middle_name: form.middle_name,
                    last_name: form.last_name,
                    nickname: form.nickname,
                    date_of_birth: form.date_of_birth,
                    image_data: null,
                    gender: form.gender.toLowerCase(),
                    address: form.address,
                    location_id: Number(form.location_id),
                    status: form.status.toLowerCase(),
                    enroll_date: form.enroll_date,

                    student_guardians: [
                        {
                            relationship: form.guardian_relation.toLowerCase(),
                            is_primary: true,
                            ...(guardianMode === "existing" ? {
                                guardian_id: Number(guardianId),
                            } : {
                                user: {
                                    email: form.guardian_email,
                                    password: form.guardian_password,
                                    first_name: guardianFirstName,
                                    last_name: guardianLastName,
                                    phone_number: form.guardian_phone,
                                    image_data: null,
                                }
                            }),
                        },
                    ],

                    class_students: [
                        {
                            class_id: Number(selectedClassId),
                            is_current: true,
                        },
                    ],
                };

            const additionalGuardianPayload = additionalGuardians.map((guardian) => {
                const [firstName, ...lastName] = guardian.name.trim().split(/\s+/);
                return {
                    ...(guardian.id != null ? { id: guardian.id } : {}),
                    ...(guardian.guardian_id != null ? { guardian_id: guardian.guardian_id } : {}),
                    relationship: guardian.relationship,
                    is_primary: false,
                    user: {
                        first_name: firstName,
                        last_name: lastName.join(" ") || firstName,
                        email: guardian.email,
                        phone_number: guardian.phone,
                        ...(guardian.id == null && guardian.guardian_id == null ? { password: "", image_data: null } : {}),
                    },
                };
            });

            const response = await fetch(url, {
                method,
                credentials: "include",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ ...body, student_guardians: [...body.student_guardians, ...additionalGuardianPayload] }),
            });

            const data = await response.json();

            console.log(
                isEdit
                    ? "UPDATE STUDENT RESPONSE:"
                    : "CREATE STUDENT RESPONSE:",
                {
                    status: response.status,
                    data,
                }
            );

            if (response.status === 401) {
                window.location.href = "/login";
                return;
            }

            if (!response.ok) {
                if (typeof data === "object") {
                    const messages = Object.entries(data)
                        .map(([field, value]) => {
                            const message = Array.isArray(value)
                                ? value.join(", ")
                                : String(value);

                            return `${field}: ${message}`;
                        })
                        .join("\n");

                    throw new Error(messages);
                }

                throw new Error(
                    isEdit
                        ? "Gagal memperbarui data siswa"
                        : "Gagal membuat data siswa"
                );
            }

            onSuccess();
        } catch (err) {
            console.error(err);

            setError(
                err instanceof Error
                    ? err.message
                    : isEdit
                        ? "Gagal memperbarui data siswa"
                        : "Gagal membuat data siswa"
            );
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="modal-overlay">
            <div className="modal app-form-modal">
                <div className="modal-header">
                    <div>
                        <h2>
                            {isEdit ? "Edit Siswa" : "Tambah Siswa"}
                        </h2>

                        <p>
                            {isEdit
                                ? "Perbarui informasi siswa dan wali."
                                : "Lengkapi data siswa dan wali untuk pendaftaran baru."}
                        </p>
                    </div>

                    <button
                        type="button"
                        className="modal-close"
                        aria-label="Tutup formulir"
                        onClick={onCancel}
                    >
                        ×
                    </button>
                </div>

                {error && (
                    <div className="form-error">
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit}>
                    <h3>Detail Siswa</h3>

                    <div className="form-grid">
                        <div className="form-field">
                            <label htmlFor="first_name">Nama depan</label>
                            <input id="first_name" name="first_name" value={form.first_name} onChange={handleChange} required />
                        </div>

                        <div className="form-field">
                            <label htmlFor="middle_name">Nama tengah</label>
                            <input id="middle_name" name="middle_name" value={form.middle_name} onChange={handleChange} />
                        </div>

                        <div className="form-field">
                            <label htmlFor="last_name">Nama belakang</label>
                            <input id="last_name" name="last_name" value={form.last_name} onChange={handleChange} required />
                        </div>

                        <div className="form-field">
                            <label htmlFor="nickname">Nama panggilan</label>
                            <input id="nickname" name="nickname" value={form.nickname} onChange={handleChange} />
                        </div>

                        <div className="form-field">
                            <label htmlFor="student_number">Nomor Induk Siswa (NIS)</label>
                            <input id="student_number" name="student_number" value={form.student_number} onChange={handleChange} placeholder="26009"/>
                        </div>

                        <div className="form-field">
                            <label htmlFor="class_name">Kelas</label>
                            <select
                                id="class_name"
                                name="class_name"
                                value={selectedClassId}
                                onChange={handleChange}
                                disabled={classesLoading}
                                required
                            >
                                <option value="">
                                    {classesLoading ? "Memuat kelas..." : "Pilih kelas"}
                                </option>

                                {selectedClassId && !classes.some((schoolClass) => String(schoolClass.id) === selectedClassId) && (
                                    <option value={selectedClassId}>{savedClassName || `Kelas ${selectedClassId}`}</option>
                                )}

                                {classes.map((schoolClass) => (
                                    <option
                                        key={schoolClass.id}
                                        value={schoolClass.id}
                                    >
                                        {schoolClass.name.replace(/^class\b/i, "Kelas")}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="form-field">
                            <label htmlFor="gender">Jenis kelamin</label>
                            <select id="gender" name="gender" value={form.gender} onChange={handleChange} required>
                                <option value="">Pilih jenis kelamin</option>
                                <option value="female">Perempuan</option>
                                <option value="male">Laki-laki</option>
                            </select>
                        </div>

                        <div className="form-field">
                            <label htmlFor="date_of_birth">Tanggal lahir</label>
                            <input id="date_of_birth" name="date_of_birth" type="date" value={form.date_of_birth} onChange={handleChange} required />
                        </div>

                        <div className="form-field">
                            <label htmlFor="status">Status</label>
                            <select id="status" name="status" value={form.status} onChange={handleChange}>
                                <option value="active">Aktif</option>
                                <option value="new">Baru</option>
                                <option value="leave">Cuti</option>
                            </select>
                        </div>

                        <div className="form-field">
                            <label htmlFor="enroll_date">Tanggal pendaftaran</label>
                            <input id="enroll_date" name="enroll_date" type="date" value={form.enroll_date} onChange={handleChange} required />
                        </div>

                        {[
                            { type: "COUNTRY", label: "Negara", child: "PROVINCE" },
                            { type: "PROVINCE", label: "Provinsi", child: "CITY" },
                            { type: "CITY", label: "Kota", child: "DISTRICT" },
                            { type: "DISTRICT", label: "Kecamatan", child: "VILLAGE" },
                            { type: "VILLAGE", label: "Kelurahan" },
                        ].map((location) => {
                            const parentType = {
                                PROVINCE: "COUNTRY",
                                CITY: "PROVINCE",
                                DISTRICT: "CITY",
                                VILLAGE: "DISTRICT",
                            }[location.type];
                            const parentId = parentType ? locationIds[parentType] : undefined;
                            const isEnabled = !parentType || Boolean(parentId);
                            const options = locations[location.type] ?? [];

                            return (
                                <div className="form-field" key={location.type}>
                                    <label htmlFor={`location-${location.type}`}>{location.label}</label>
                                    <select
                                        id={`location-${location.type}`}
                                        value={locationIds[location.type] ?? ""}
                                        disabled={!isEnabled || locationsLoading}
                                        required={location.type === "VILLAGE"}
                                        onChange={(event) => handleLocationChange(location.type, event.target.value, location.child)}
                                    >
                                        <option value="">Pilih {location.label.toLowerCase()}</option>
                                        {options.map((option) => (
                                            <option key={option.id} value={option.id}>{option.name}</option>
                                        ))}
                                    </select>
                                </div>
                            );
                        })}

                        <div className="form-field full">
                            <label htmlFor="address">Alamat rumah</label>
                            <textarea id="address" name="address" value={form.address} onChange={handleChange} placeholder="Jl. Melati No. 12, Bandung" />
                        </div>
                    </div>

                    <h3>Detail Wali</h3>

                    <div className="form-grid">
                        {!isEdit && (
                            <div className="form-field full">
                                <label htmlFor="guardian_mode">Data wali</label>
                                <select id="guardian_mode" value={guardianMode} onChange={(event) => {
                                    setGuardianMode(event.target.value);
                                    setGuardianId("");
                                    setGuardianSearch("");
                                    setGuardians([]);
                                    setGuardiansError("");
                                    setGuardiansLoading(event.target.value === "existing");
                                }}>
                                    <option value="new">Buat data wali baru</option>
                                    <option value="existing">Ada data wali yang sudah ada</option>
                                </select>
                            </div>
                        )}

                        {!isEdit && guardianMode === "existing" && (
                            <div className="form-field full">
                                <label htmlFor="guardian_search">Cari wali</label>
                                <input id="guardian_search" type="search" value={guardianSearch} placeholder="Cari nama, email, atau nomor telepon" onChange={(event) => {
                                    setGuardianSearch(event.target.value);
                                    setGuardianId("");
                                    setGuardians([]);
                                    setGuardiansLoading(true);
                                }} />
                                <label htmlFor="guardian_id">Pilih wali</label>
                                <select id="guardian_id" value={guardianId} onChange={(event) => setGuardianId(event.target.value)} disabled={guardiansLoading || Boolean(guardiansError)} required>
                                    <option value="">{guardiansLoading ? "Mencari wali..." : "Pilih wali"}</option>
                                    {guardians.map((guardian) => (
                                        <option key={guardian.id} value={guardian.id}>
                                            {[guardian.name, guardian.email, guardian.phone_number].filter(Boolean).join(" — ")}
                                        </option>
                                    ))}
                                </select>
                                <p role="status">
                                    {guardiansError || (!guardiansLoading && guardians.length === 0 ? "Tidak ada wali ditemukan. Coba kata pencarian lain atau buat data wali baru." : "")}
                                </p>
                            </div>
                        )}

                        {(isEdit || guardianMode === "new") && <div className="form-field">
                            <label htmlFor="guardian_name">Nama wali</label>
                            <input id="guardian_name" name="guardian_name" value={form.guardian_name} onChange={handleChange} required />
                        </div>}

                        <div className="form-field">
                            <label htmlFor="guardian_relation">Hubungan</label>
                            <select id="guardian_relation" name="guardian_relation" value={form.guardian_relation} onChange={handleChange} required>
                                <option value="">Pilih hubungan</option>
                                <option value="mother">Ibu</option>
                                <option value="father">Ayah</option>
                                <option value="guardian">Wali</option>
                            </select>
                        </div>

                        {(isEdit || guardianMode === "new") && <>
                            <div className="form-field">
                                <label htmlFor="guardian_phone">Nomor WhatsApp</label>
                                <input id="guardian_phone" name="guardian_phone" type="tel" value={form.guardian_phone} onChange={handleChange} placeholder="0812-3456-7890" required />
                            </div>

                            <div className="form-field">
                                <label htmlFor="guardian_email">Email</label>
                                <input id="guardian_email" name="guardian_email" type="email" value={form.guardian_email} onChange={handleChange} placeholder="guardian@email.com" required={!isEdit} />
                            </div>
                        </>}
                    </div>

                    {additionalGuardians.map((guardian, index) => (
                        <fieldset key={guardian.key} className="guardian-form-section">
                            <legend>Wali {index + 2}</legend>
                            <div className="form-grid">
                                <div className="form-field">
                                    <label htmlFor={`${guardian.key}-name`}>Nama wali</label>
                                    <input id={`${guardian.key}-name`} value={guardian.name} onChange={(event) => updateAdditionalGuardian(guardian.key, { name: event.target.value })} required />
                                </div>
                                <div className="form-field">
                                    <label htmlFor={`${guardian.key}-relationship`}>Hubungan</label>
                                    <select id={`${guardian.key}-relationship`} value={guardian.relationship} onChange={(event) => updateAdditionalGuardian(guardian.key, { relationship: event.target.value })} required>
                                        <option value="">Pilih hubungan</option>
                                        <option value="mother">Ibu</option><option value="father">Ayah</option><option value="guardian">Wali</option>
                                    </select>
                                </div>
                                <div className="form-field">
                                    <label htmlFor={`${guardian.key}-phone`}>Nomor WhatsApp</label>
                                    <input id={`${guardian.key}-phone`} type="tel" value={guardian.phone} onChange={(event) => updateAdditionalGuardian(guardian.key, { phone: event.target.value })} required />
                                </div>
                                <div className="form-field">
                                    <label htmlFor={`${guardian.key}-email`}>Email</label>
                                    <input id={`${guardian.key}-email`} type="email" value={guardian.email} onChange={(event) => updateAdditionalGuardian(guardian.key, { email: event.target.value })} required />
                                </div>
                            </div>
                            {guardian.id == null && guardian.guardian_id == null && <button type="button" className="button-secondary" disabled={loading} onClick={() => {
                                setAdditionalGuardians((current) => current.filter((item) => item.key !== guardian.key));
                            }}>Hapus wali tambahan</button>}
                        </fieldset>
                    ))}
                    <button type="button" className="button-secondary" disabled={loading} onClick={() => setAdditionalGuardians((current) => [...current, {
                        key: randomId(), name: "", relationship: "", phone: "", email: "",
                    }])}>+ Tambah Wali</button>

                    <FlowHelp topic="Menambah atau mengubah data siswa" />

                    <div className="modal-actions">
                        <button
                            type="button"
                            className="button-secondary"
                            onClick={onCancel}
                            disabled={loading}
                        >
                            Batal
                        </button>

                        <button
                            type="submit"
                            className="button-primary"
                            disabled={loading || (!isEdit && guardianMode === "existing" && (guardiansLoading || !guardianId))}
                        >
                            {loading
                                ? isEdit
                                    ? "Menyimpan..."
                                    : "Menambahkan..."
                                : isEdit
                                    ? "Simpan Perubahan"
                                    : "Simpan Siswa"}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
