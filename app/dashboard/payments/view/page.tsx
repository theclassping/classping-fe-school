"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useImageRefresh } from "@/lib/useImageRefresh";
import { paymentMethodLabel, paymentStatusLabel } from "../paymentLabels";
import PaymentProofLightbox from "../PaymentProofLightbox";

type PaymentProof = {
  id: number;
  payment_id: number;
  image_data: unknown;
  image_url?: string;
  uploaded_at: string;
};

function proofImageData(proof: PaymentProof): string {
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

function isProofImage(value: string) {
  return value.startsWith("http") || value.startsWith("data:image/") || value.startsWith("blob:");
}

type PaymentDetail = {
  id: number;
  student_invoice_id: number;
  invoice_no: string;
  student_name: string;
  amount: string;
  payment_method: string;
  status: string;
  submitted_at: string | null;
  paid_at: string | null;
  verified_at: string | null;
  verified_by_id: number | null;
  verified_by: {
    id: number;
    first_name: string;
    last_name: string;
    email: string;
  } | string | null;
  rejection_reason: string | null;
  proofs: PaymentProof[];
  created_at: string;
  updated_at: string;
};

function formatDate(value: string | null) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function formatAmount(value: string) {
  const amount = Number(value);
  return Number.isNaN(amount) ? value : `Rp ${amount.toLocaleString("id-ID")}`;
}

function verifierName(verifier: PaymentDetail["verified_by"]): string {
  if (typeof verifier === "string") return verifier.trim() || "-";
  if (!verifier) return "-";
  return [verifier.first_name, verifier.last_name].filter(Boolean).join(" ").trim()
    || verifier.email
    || "-";
}

export default function PaymentViewPage() {
  const [payment, setPayment] = useState<PaymentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedProof, setSelectedProof] = useState<{ id: number; alt: string } | null>(null);
  const closeProof = useCallback(() => setSelectedProof(null), []);
  const [notFound, setNotFound] = useState(false);
  const paymentId = payment?.id;
  const onImageError = useImageRefresh(useCallback(async () => {
    if (!paymentId) return;
    const response = await fetch(`/api/proxy/payments/${paymentId}/`, { credentials: "include", cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    setPayment(data.data ?? data);
  }, [paymentId]));
  const selectedProofRecord = selectedProof && payment?.proofs.find((proof) => proof.id === selectedProof.id);
  const selectedProofSrc = selectedProofRecord ? proofImageData(selectedProofRecord) : "";

  useEffect(() => {
    const paymentId = new URLSearchParams(window.location.search).get(
      "payment",
    );
    const controller = new AbortController();

    async function loadPayment() {
      if (!paymentId || !/^\d+$/.test(paymentId)) {
        setError("ID pembayaran tidak ada atau tidak valid.");
        setLoading(false);
        return;
      }

      try {
        const response = await fetch(`/api/proxy/payments/${paymentId}/`, {
          credentials: "include",
          cache: "no-store",
          signal: controller.signal,
        });

        if (response.status === 401) {
          window.location.href = "/login";
          return;
        }
        if (response.status === 404) {
          setNotFound(true);
          return;
        }
        if (!response.ok) throw new Error("Gagal memuat detail pembayaran.");

        const data = await response.json();
        setPayment(data.data ?? data);
      } catch (loadError) {
        if (
          loadError instanceof DOMException &&
          loadError.name === "AbortError"
        ) {
          return;
        }
        console.error(loadError);
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Gagal memuat detail pembayaran.",
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void loadPayment();
    return () => controller.abort();
  }, []);

  return (
    <>
    <main>
      <section className="panel student-manage">
        <div className="panel-heading">
          <div>
            <h2>Detail Pembayaran</h2>
            <p>Riwayat dan status pelunasan SPP siswa</p>
          </div>
          <Link className="secondary-button" href="/dashboard/payments">
            Kembali
          </Link>
        </div>

        {loading ? (
          <p className="empty-state">Memuat detail pembayaran…</p>
        ) : notFound ? (
          <p className="empty-state">Belum ada pembayaran yang dilakukan</p>
        ) : error ? (
          <div className="empty-state">
            <p>{error}</p>
          </div>
        ) : payment ? (
          <div className="student-detail-layout payment-detail-layout">
            <div className="panel detail-panel payment-detail-panel">
              <div className="detail-header">
                <span className="detail-avatar">
                  {payment.student_name
                    .split(" ")
                    .map((name) => name[0])
                    .join("")
                    .slice(0, 2)}
                </span>
                <div className="detail-meta">
                  <h2>{payment.student_name}</h2>
                  <p>{payment.invoice_no}</p>
                </div>
              </div>

              <div className="detail-grid">
                <div className="detail-item">
                  <span>No. Invoice</span>
                  <strong>{payment.invoice_no}</strong>
                </div>
                <div className="detail-item">
                  <span>Jumlah</span>
                  <strong>{formatAmount(payment.amount)}</strong>
                </div>
                <div className="detail-item">
                  <span>Metode Pembayaran</span>
                  <strong>{paymentMethodLabel(payment.payment_method)}</strong>
                </div>
                <div className="detail-item">
                  <span>Status</span>
                  <strong>
                    <span className="status-badge">{paymentStatusLabel(payment.status)}</span>
                  </strong>
                </div>
                <div className="detail-item">
                  <span>Dikirim</span>
                  <strong>{formatDate(payment.submitted_at)}</strong>
                </div>
                <div className="detail-item">
                  <span>Dibayar</span>
                  <strong>{formatDate(payment.paid_at)}</strong>
                </div>
                <div className="detail-item">
                  <span>Diverifikasi</span>
                  <strong>{formatDate(payment.verified_at)}</strong>
                </div>
                <div className="detail-item">
                  <span>Diverifikasi oleh</span>
                  <strong>{verifierName(payment.verified_by)}</strong>
                </div>
                <div className="detail-item">
                  <span>Alasan penolakan</span>
                  <strong>{payment.rejection_reason ?? "-"}</strong>
                </div>
              </div>

              <div className="payment-proofs">
                <h3>Bukti pembayaran</h3>
                {payment.proofs.length === 0 ? (
                  <p>Belum ada bukti pembayaran yang diunggah.</p>
                ) : (
                  payment.proofs.map((proof) => {
                    const image = proofImageData(proof);
                    const hasImage = isProofImage(image);
                    return (
                      <div className="payment-proof" key={proof.id}>
                        {hasImage && (
                        <button
                          className="payment-proof-preview"
                          type="button"
                          aria-label={`Perbesar bukti pembayaran ${proof.id}`}
                          onClick={() => {
                            setSelectedProof({ id: proof.id, alt: `Bukti pembayaran ${proof.id}` });
                          }}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={image} alt={`Bukti pembayaran ${proof.id}`} onError={onImageError} />
                          <span>Klik untuk memperbesar</span>
                        </button>
                        )}
                        <div className="payment-proof-meta">
                          <strong>Bukti #{proof.id}</strong>
                          <p>Diunggah {formatDate(proof.uploaded_at)}</p>
                          {!hasImage && <p>{image}</p>}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        ) : null}
      </section>
    </main>
    {selectedProof && selectedProofSrc && (
      <PaymentProofLightbox key={selectedProof.id} src={selectedProofSrc} alt={selectedProof.alt} onClose={closeProof} onImageError={onImageError} />
    )}
    </>
  );
}
