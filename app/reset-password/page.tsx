"use client";

import { FormEvent, Suspense, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, LockKeyhole } from "lucide-react";
import { useSearchParams } from "next/navigation";
import BrandLogo from "../components/BrandLogo";
import SupportLink from "../components/SupportLink";

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const uid = searchParams.get("uid") || "";
  const token = searchParams.get("token") || "";
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [error, setError] = useState(
    !uid || !token ? "Tautan ini tidak lengkap. Minta tautan pemulihan baru." : "",
  );
  const [complete, setComplete] = useState(false);
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!uid || !token) {
      setError("Tautan ini tidak lengkap. Minta tautan pemulihan baru.");
      return;
    }
    if (password !== confirmation) {
      setError("Konfirmasi kata sandi belum sama.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ uid, token, new_password: password }),
      });
      const data = (await response.json()) as { detail?: string; new_password?: string[] };
      if (!response.ok) {
        setError(data.new_password?.[0] || data.detail || "Tautan reset tidak valid atau sudah kedaluwarsa. Minta tautan pemulihan baru.");
      } else {
        setComplete(true);
      }
    } catch {
      setError("Tidak dapat terhubung ke server. Silakan coba kembali.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="reset-page">
      <section className="reset-card">
        <Link className="reset-brand" href="/login" aria-label="ClassPing, kembali ke masuk">
          <BrandLogo />
        </Link>
        {complete ? (
          <>
            <p className="reset-eyebrow">KATA SANDI DIPERBARUI</p>
            <h1>Kata sandi berhasil diubah</h1>
            <p className="reset-copy">Silakan masuk kembali menggunakan kata sandi baru Anda.</p>
            <Link className="reset-submit" href="/login">Masuk ke ClassPing</Link>
          </>
        ) : (
          <>
            <p className="reset-eyebrow">KEAMANAN AKUN</p>
            <h1>Buat kata sandi baru</h1>
            <p className="reset-copy">Gunakan kata sandi baru untuk melindungi akun ClassPing Anda.</p>
            <form onSubmit={submit} aria-busy={loading}>
              <label htmlFor="newPassword">Kata sandi baru</label>
              <div className="reset-input">
                <LockKeyhole aria-hidden="true" />
                <input id="newPassword" type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" minLength={8} required />
                <button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}>{showPassword ? <EyeOff /> : <Eye />}</button>
              </div>
              <label htmlFor="confirmPassword">Konfirmasi kata sandi</label>
              <div className="reset-input">
                <LockKeyhole aria-hidden="true" />
                <input id="confirmPassword" type={showConfirmation ? "text" : "password"} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} autoComplete="new-password" minLength={8} required />
                <button type="button" onClick={() => setShowConfirmation((value) => !value)} aria-label={showConfirmation ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}>{showConfirmation ? <EyeOff /> : <Eye />}</button>
              </div>
              {error && <p className="reset-error" role="alert">{error}</p>}
              <button className="reset-submit" type="submit" disabled={loading || !uid || !token}>{loading ? "Menyimpan…" : "Simpan kata sandi baru"}</button>
            </form>
            <p className="reset-help"><Link href="/forgot-password">Minta tautan pemulihan baru</Link></p>
            <p className="reset-help">Masih terkendala? <SupportLink topic="Membuat kata sandi baru" error={error}>Hubungi tim ClassPing</SupportLink></p>
          </>
        )}
      </section>
    </main>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<main className="reset-page"><section className="reset-card" aria-busy="true"><p role="status">Memuat formulir…</p></section></main>}>
      <ResetPasswordForm />
    </Suspense>
  );
}
