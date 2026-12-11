"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { resizeImageForUpload } from "@/lib/imageResize";
import { notifySaved } from "@/lib/notifications";
import { useImageRefresh } from "@/lib/useImageRefresh";
import { reportStorageBlock, StorageBlockedError, throwUploadError } from "@/lib/storageLimit";
import PaymentProofLightbox from "../PaymentProofLightbox";
import { FlowHelp } from "@/app/components/SupportLink";

// The three outcomes staff can give a payment, in the order they are usually reached.
const STATUS_CHOICES = [
  { value: "submitted", label: "Menunggu verifikasi", hint: "Bukti belum diperiksa" },
  { value: "completed", label: "Diterima", hint: "Bukti sesuai" },
  { value: "rejected", label: "Ditolak", hint: "Bukti tidak sesuai" },
] as const;

type Proof = { id: number; image_data: unknown; image_url?: string };

function proofImageData(proof: Proof): string {
  if (typeof proof.image_url === "string") return proof.image_url;
  const value = proof.image_data;
  if (typeof value === "string") return value;
  if (value && typeof value === "object") {
    const data = value as {
      image_data?: unknown;
      image_url?: unknown;
      url?: unknown;
      file_key?: unknown;
      object_key?: unknown;
    };
    if (typeof data.image_data === "string") return data.image_data;
    if (typeof data.image_url === "string") return data.image_url;
    if (typeof data.url === "string") return data.url;
    if (typeof data.file_key === "string") return data.file_key;
    if (typeof data.object_key === "string") return data.object_key;
    return JSON.stringify(value);
  }
  return value == null ? "-" : String(value);
}
type PaymentDetail = {
  id: number;
  student_invoice_id: number;
  invoice_no: string;
  student_name: string;
  amount: string;
  payment_method: string;
  status: string;
  rejection_reason?: string | null;
  proofs?: Proof[];
};
type InvoiceDetail = {
  id: number;
  class_id?: number;
  invoice_no: string;
  student_name: string;
  class_name: string;
  total_amount: string;
  fee_type?: { name?: string };
};
type EditRecord = {
  paymentId: number | null;
  invoiceId: number;
  classId?: number;
  invoiceNo: string;
  studentName: string;
  className: string;
  feeTypeName: string;
  amount: string;
  paymentMethod: string;
  status: string;
  rejectionReason: string;
  proofs: Proof[];
};

function unwrap<T>(value: T | { data: T }): T {
  return value && typeof value === "object" && "data" in value
    ? value.data
    : (value as T);
}

async function responseError(response: Response, fallback: string) {
  const data = await response.json().catch(() => null);
  return typeof data?.detail === "string" ? data.detail : fallback;
}

export default function PaymentEditPage() {
  const router = useRouter();
  const [record, setRecord] = useState<EditRecord | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [openProofId, setOpenProofId] = useState<number | null>(null);
  const closeProof = useCallback(() => setOpenProofId(null), []);
  const paymentId = record?.paymentId;
  const onImageError = useImageRefresh(useCallback(async () => {
    if (!paymentId) return;
    const response = await fetch(`/api/proxy/payments/${paymentId}/`, { credentials: "include", cache: "no-store" });
    if (!response.ok) return;
    const payment = unwrap<PaymentDetail>(await response.json());
    setRecord((current) => current && { ...current, proofs: payment.proofs ?? [] });
  }, [paymentId]));

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paymentId = params.get("payment");
    const invoiceId = params.get("invoice");
    const controller = new AbortController();

    async function load() {
      try {
        if (paymentId && /^\d+$/.test(paymentId)) {
          const response = await fetch(`/api/proxy/payments/${paymentId}/`, {
            credentials: "include",
            cache: "no-store",
            signal: controller.signal,
          });
          if (response.status === 401) return router.push("/login");
          if (!response.ok) {
            throw new Error(await responseError(response, "Gagal memuat pembayaran."));
          }
          const payment = unwrap<PaymentDetail>(await response.json());
          const invoiceResponse = await fetch(`/api/proxy/student-invoices/${payment.student_invoice_id}/`, {
            credentials: "include",
            cache: "no-store",
            signal: controller.signal,
          });
          if (!invoiceResponse.ok) throw new Error(await responseError(invoiceResponse, "Gagal memuat kelas invoice."));
          const invoice = unwrap<InvoiceDetail>(await invoiceResponse.json());
          setRecord({
            paymentId: payment.id,
            invoiceId: payment.student_invoice_id,
            classId: invoice.class_id,
            invoiceNo: payment.invoice_no,
            studentName: payment.student_name,
            className: "-",
            feeTypeName: "-",
            amount: payment.amount,
            paymentMethod: payment.payment_method,
            status: payment.status,
            rejectionReason: payment.rejection_reason ?? "",
            proofs: payment.proofs ?? [],
          });
          return;
        }

        if (invoiceId && /^\d+$/.test(invoiceId)) {
          const response = await fetch(`/api/proxy/student-invoices/${invoiceId}/`, {
            credentials: "include",
            cache: "no-store",
            signal: controller.signal,
          });
          if (response.status === 401) return router.push("/login");
          if (!response.ok) {
            throw new Error(await responseError(response, "Gagal memuat invoice."));
          }
          const invoice = unwrap<InvoiceDetail>(await response.json());
          setRecord({
            paymentId: null,
            invoiceId: invoice.id,
            classId: invoice.class_id,
            invoiceNo: invoice.invoice_no,
            studentName: invoice.student_name,
            className: invoice.class_name,
            feeTypeName: invoice.fee_type?.name ?? "-",
            amount: invoice.total_amount,
            paymentMethod: "",
            status: "submitted",
            rejectionReason: "",
            proofs: [],
          });
          return;
        }
        throw new Error("Payment ID atau invoice ID tidak valid.");
      } catch (loadError) {
        if (loadError instanceof DOMException && loadError.name === "AbortError") return;
        console.error(loadError);
        setError(loadError instanceof Error ? loadError.message : "Gagal memuat data.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void load();
    return () => controller.abort();
  }, [router]);

  async function uploadProof(original: File) {
    if (!record?.classId) throw new Error("Kelas invoice tidak tersedia.");
    const sessionResponse = await fetch("/api/auth/session", { credentials: "include", cache: "no-store" });
    if (!sessionResponse.ok) throw new Error("Sesi tidak tersedia. Silakan masuk kembali.");
    const session = await sessionResponse.json();
    const branchId = session.user?.branch_id;
    if (!Number.isInteger(branchId) || branchId <= 0) throw new Error("Cabang sekolah tidak tersedia.");
    const file = await resizeImageForUpload(original);
    // Keep this flow aligned with activity image uploads: request a presigned
    // URL, upload the file directly, then send the returned file key in the
    // payment payload.
    const response = await fetch("/api/proxy/media/presign", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        filename: file.name,
        content_type: file.type,
        size: file.size,
        class_id: record.classId,
        branch_id: branchId,
        expires_in: 3600,
        purpose: "payment",
      }),
    });
    if (!response.ok) {
      throwUploadError(response.status, await response.json().catch(() => null), "Gagal menyiapkan unggahan bukti pembayaran.");
    }
    const upload = (await response.json()) as {
      file_key?: string;
      presigned_url?: string;
    };
    if (!upload.file_key || !upload.presigned_url) {
      throw new Error("URL unggahan bukti pembayaran tidak tersedia.");
    }
    const uploaded = await fetch(upload.presigned_url, {
      method: "PUT",
      headers: { "Content-Type": file.type || "application/octet-stream" },
      body: file,
    });
    if (!uploaded.ok) {
      throwUploadError(uploaded.status, await uploaded.json().catch(() => null), "Gagal mengunggah bukti pembayaran.");
    }
    return upload.file_key;
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!record) return;
    if (record.status === "rejected" && !record.rejectionReason.trim()) {
      setError("Alasan penolakan wajib diisi.");
      return;
    }
    setSubmitting(true);
    setError("");
    try {
      const form = new FormData(event.currentTarget);
      const file = form.get("proof");
      const proofKey =
        !record.paymentId && file instanceof File && file.size
          ? await uploadProof(file)
          : null;
      const response = await fetch(
        record.paymentId
          ? `/api/proxy/payments/${record.paymentId}/`
          : "/api/proxy/payments/",
        {
          method: record.paymentId ? "PATCH" : "POST",
          credentials: "include",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            student_invoice_id: record.invoiceId,
            amount: record.amount,
            payment_method: record.paymentMethod,
            status: record.status,
            ...(record.status === "rejected"
              ? { rejection_reason: record.rejectionReason.trim() }
              : {}),
            ...(proofKey ? { proofs: [{ image_data: proofKey }] } : {}),
          }),
        },
      );
      if (response.status === 401) return router.push("/login");
      if (!response.ok) {
        throw new Error(await responseError(response, "Gagal menyimpan pembayaran."));
      }
      notifySaved({
        title: record.status === "completed" ? "Pembayaran diverifikasi" : record.status === "rejected" ? "Pembayaran ditolak" : "Pembayaran diperbarui",
        copy: `${record.studentName || "Siswa"}${record.invoiceNo ? ` · ${record.invoiceNo}` : ""} berhasil disimpan.`,
        href: "/dashboard/payments",
      });
      router.push("/dashboard/payments");
      router.refresh();
    } catch (submitError) {
      console.error(submitError);
      if (submitError instanceof StorageBlockedError) reportStorageBlock(submitError.block);
      setError(
        submitError instanceof Error ? submitError.message : "Gagal menyimpan pembayaran.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  const openProof = record?.proofs.find((proof) => proof.id === openProofId);
  const update = (values: Partial<EditRecord>) =>
    setRecord((current) => (current ? { ...current, ...values } : current));

  return (
    <main>
      <section className="panel student-manage">
        <div className="panel-heading">
          <div>
            <h2>{record?.paymentId ? "Update Pembayaran" : "Catat Pembayaran"}</h2>
            <p>
              {record?.paymentId
                ? "Perbarui rincian dan bukti pembayaran."
                : "Tambahkan pembayaran dan unggah bukti untuk invoice ini."}
            </p>
          </div>
          <Link className="secondary-button" href="/dashboard/payments">Kembali</Link>
        </div>

        {loading ? (
          <p className="empty-state">Memuat data pembayaran...</p>
        ) : !record ? (
          <div className="empty-state"><p>{error || "Data tidak ditemukan."}</p></div>
        ) : (
          <form className="student-form" onSubmit={submit}>
            <h3>Informasi Pembayaran</h3>
            <div className="form-grid">
              <div className="field-group">
                <label htmlFor="paymentInvoice">Nomor invoice</label>
                <input id="paymentInvoice" value={record.invoiceNo} readOnly />
              </div>
              <div className="field-group">
                <label htmlFor="paymentStudent">Nama siswa</label>
                <input id="paymentStudent" value={record.studentName} readOnly />
              </div>
              {!record.paymentId && (
                <>
                  <div className="field-group">
                    <label htmlFor="paymentClass">Kelas</label>
                    <input id="paymentClass" value={record.className} readOnly />
                  </div>
                  <div className="field-group">
                    <label htmlFor="paymentFeeType">Jenis biaya</label>
                    <input id="paymentFeeType" value={record.feeTypeName} readOnly />
                  </div>
                </>
              )}
              <div className="field-group">
                <label htmlFor="paymentAmount">Jumlah</label>
                <input id="paymentAmount" type="number" min="1" step="0.01"
                  value={record.amount} onChange={(event) => update({ amount: event.target.value })} required />
              </div>
              <div className="field-group">
                <label htmlFor="paymentMethod">Metode pembayaran</label>
                <select id="paymentMethod" value={record.paymentMethod}
                  onChange={(event) => update({ paymentMethod: event.target.value })} required>
                  <option value="">Pilih metode pembayaran</option>
                  <option value="cash">Tunai</option>
                  <option value="bank_transfer">Transfer Bank</option>
                  <option value="qris">QRIS</option>
                </select>
              </div>
              <fieldset className="field-group full payment-status">
                <legend>Status pembayaran</legend>
                <div className="payment-status-choices">
                  {STATUS_CHOICES.map((choice) => (
                    <label className={`payment-status-choice ${choice.value}`} key={choice.value}>
                      <input type="radio" name="paymentStatus" value={choice.value} required
                        checked={record.status === choice.value}
                        onChange={() => update({ status: choice.value })} />
                      <span><strong>{choice.label}</strong><small>{choice.hint}</small></span>
                    </label>
                  ))}
                </div>
              </fieldset>
              {record.status === "rejected" && (
                <div className="field-group full">
                  <label htmlFor="paymentRejectionReason">Alasan penolakan</label>
                  <textarea
                    id="paymentRejectionReason"
                    name="rejection_reason"
                    rows={3}
                    value={record.rejectionReason}
                    onChange={(event) => update({ rejectionReason: event.target.value })}
                    placeholder="Jelaskan alasan pembayaran ditolak..."
                    required
                  />
                </div>
              )}
              {!record.paymentId && (
                <div className="field-group full">
                  <label htmlFor="paymentProof">Bukti pembayaran</label>
                  <input id="paymentProof" name="proof" type="file"
                    accept="image/jpeg,image/png,image/webp" />
                  <small>Format JPG, PNG, atau WebP.</small>
                </div>
              )}
            </div>

            {record.proofs.length > 0 && (
              <div className="payment-proofs">
                <h3>Bukti saat ini</h3>
                <div className="payment-proof-list">
                  {record.proofs.map((proof) => (
                    <div className="payment-proof" key={proof.id}>
                      {proofImageData(proof).startsWith("http") ? (
                        <button className="payment-proof-preview" type="button"
                          aria-label={`Perbesar bukti pembayaran ${proof.id}`} onClick={() => setOpenProofId(proof.id)}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={proofImageData(proof)} alt={`Bukti pembayaran ${proof.id}`} onError={onImageError} />
                          <span>Klik untuk memperbesar</span>
                        </button>
                      ) : <span>{proofImageData(proof)}</span>}
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="student-form-actions">
              <Link className="secondary-button" href="/dashboard/payments">Batal</Link>
              <button className="primary-button" type="submit" disabled={submitting}>
                {submitting ? "Menyimpan..." : "Simpan Pembayaran"}
              </button>
            </div>
            {error && <p className="settings-save-message form-error" role="alert">{error}</p>}
            <FlowHelp topic="Memverifikasi atau mengubah pembayaran" />
          </form>
        )}
      </section>
      {openProof && (
        <PaymentProofLightbox key={openProof.id} src={proofImageData(openProof)} alt={`Bukti pembayaran ${openProof.id}`}
          onClose={closeProof} onImageError={onImageError} />
      )}
    </main>
  );
}
