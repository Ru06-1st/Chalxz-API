
"use client";

import Link from "next/link";
import { useState } from "react";

type Tier = "premium" | "pro";

type Invoice = {
  reference_id: string;
  transaction_id: string;
  amount: number;
  total: number;
  platform: string;
  qr_string: string;
  qr_image: string;
  qr_url: string;
  expired_at: string;
};

const PLANS = [
  {
    tier: "premium" as Tier,
    name: "Premium",
    limit: 1000,
    price: 15000, // Ganti dengan harga Premium sebenarnya
    description: "Akses API Premium dan custom API key.",
  },
  {
    tier: "pro" as Tier,
    name: "Pro",
    limit: 3000,
    price: 30000, // Ganti dengan harga Pro sebenarnya
    description: "Akses seluruh API dan semua fitur Pro.",
  },
];

const formatRupiah = (value: number) =>
  new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(value);

export default function Pricing() {
  const [loadingTier, setLoadingTier] = useState<Tier | null>(null);
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [error, setError] = useState("");

  async function checkout(tier: Tier, amount: number) {
    if (loadingTier) return;

    setLoadingTier(tier);
    setError("");
    setInvoice(null);

    try {
      const response = await fetch("/api/payment/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          type: "upgrade",
          tier,
          amount,
          platform: "gopay",
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Gagal membuat pembayaran QRIS."
        );
      }

      if (!result.invoice) {
        throw new Error("Respons invoice tidak ditemukan.");
      }

      setInvoice(result.invoice);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat membuat pembayaran."
      );
    } finally {
      setLoadingTier(null);
    }
  }

  return (
    <main className="shell" style={{ padding: "45px 0" }}>
      <Link href="/dashboard" className="muted">
        ← Dashboard
      </Link>

      <h1>Paket & Limit</h1>

      <p className="muted">
        Upgrade tier untuk mendapatkan akses API lebih banyak.
        Pembayaran menggunakan QRIS ChalxzPay.
      </p>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))",
          gap: 16,
          marginTop: 25,
        }}
      >
        {PLANS.map((plan) => (
          <div className="card" key={plan.tier}>
            <span className="tag">{plan.name}</span>

            <h2>
              {plan.limit.toLocaleString("id-ID")} request/hari
            </h2>

            <p className="muted">{plan.description}</p>

            <h2>{formatRupiah(plan.price)}</h2>

            <button
              className="button secondary"
              style={{ width: "100%" }}
              disabled={loadingTier !== null}
              onClick={() => checkout(plan.tier, plan.price)}
            >
              {loadingTier === plan.tier
                ? "Membuat QRIS..."
                : loadingTier
                  ? "Tunggu..."
                  : `Upgrade ${plan.name}`}
            </button>
          </div>
        ))}
      </div>

      {error && (
        <div
          className="card"
          style={{
            marginTop: 20,
            border: "1px solid #ef4444",
            color: "#ef4444",
          }}
        >
          <strong>Pembayaran gagal</strong>
          <p>{error}</p>
        </div>
      )}

      {invoice && (
        <div
          className="card"
          style={{
            marginTop: 25,
            textAlign: "center",
          }}
        >
          <span className="tag">MENUNGGU PEMBAYARAN</span>

          <h2>Scan QRIS</h2>

          <p className="muted">
            Referensi: {invoice.reference_id}
          </p>

          <h2>{formatRupiah(Number(invoice.total))}</h2>

          {invoice.qr_image ? (
            <img
              src={invoice.qr_image}
              alt="QRIS ChalxzPay"
              style={{
                display: "block",
                width: "100%",
                maxWidth: 280,
                margin: "20px auto",
                padding: 10,
                background: "#fff",
                borderRadius: 12,
              }}
            />
          ) : (
            <p className="muted">
              Gambar QRIS tidak tersedia.
            </p>
          )}

          {invoice.qr_url && (
            <p>
              <a
                href={invoice.qr_url}
                target="_blank"
                rel="noopener noreferrer"
              >
                Buka QRIS
              </a>
            </p>
          )}

          <p className="muted">
            Platform: {invoice.platform}
          </p>

          <p className="muted">
            ID transaksi: {invoice.transaction_id}
          </p>

          <button
            className="button secondary"
            onClick={() => setInvoice(null)}
          >
            Tutup QRIS
          </button>
        </div>
      )}
    </main>
  );
}
