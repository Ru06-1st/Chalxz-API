
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Plan = {
  id: string;
  name: string;
  tier: "premium" | "pro";
  duration_days: number;
  price: number;
  daily_limit: number;
};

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

export default function Pricing() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState("");
  const [invoice, setInvoice] = useState<Invoice | null>(null);

  useEffect(() => {
    async function loadPlans() {
      const supabase = createClient();

      const { data, error } = await supabase
        .from("pricing_plans")
        .select("id,name,tier,duration_days,price,daily_limit")
        .eq("is_active", true)
        .order("sort_order");

      if (error) {
        setError("Gagal mengambil daftar paket.");
      } else {
        setPlans((data || []) as Plan[]);
      }

      setLoading(false);
    }

    loadPlans();
  }, []);

  async function checkout(plan: Plan) {
    setCreating(true);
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
          tier: plan.tier,
          amount: plan.price,
          platform: "gopay",
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Gagal membuat pembayaran."
        );
      }

      setInvoice(result.invoice);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat membuat pembayaran."
      );
    } finally {
      setCreating(false);
    }
  }

  return (
    <main className="shell" style={{ padding: "45px 0" }}>
      <Link href="/dashboard" className="muted">
        ← Dashboard
      </Link>

      <h1>Paket & Limit</h1>
      <p className="muted">
        Pilih paket untuk meningkatkan akses API kamu.
      </p>

      {loading && <p>Memuat paket...</p>}

      {error && (
        <p style={{ color: "#ef4444", marginTop: 16 }}>
          {error}
        </p>
      )}

      {!loading && plans.length === 0 && (
        <p className="muted">
          Belum ada paket aktif. Silakan hubungi admin.
        </p>
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns:
            "repeat(auto-fit,minmax(220px,1fr))",
          gap: 16,
          marginTop: 25,
        }}
      >
        {plans.map((plan) => (
          <div className="card" key={plan.id}>
            <span className="tag">{plan.tier.toUpperCase()}</span>

            <h2>{plan.name}</h2>

            <h2>
              {plan.daily_limit.toLocaleString("id-ID")} request/hari
            </h2>

            <p className="muted">
              Durasi: {plan.duration_days} hari
            </p>

            <h2>
              Rp{plan.price.toLocaleString("id-ID")}
            </h2>

            <button
              className="button"
              disabled={creating}
              onClick={() => checkout(plan)}
              style={{ width: "100%" }}
            >
              {creating ? "Memproses..." : "Upgrade Sekarang"}
            </button>
          </div>
        ))}
      </div>

      {invoice && (
        <div
          className="card"
          style={{ marginTop: 25, textAlign: "center" }}
        >
          <span className="tag">MENUNGGU PEMBAYARAN</span>

          <h2>Scan QRIS</h2>

          <p className="muted">
            Referensi: {invoice.reference_id}
          </p>

          <h2>
            Rp{Number(invoice.total).toLocaleString("id-ID")}
          </h2>

          {invoice.qr_image && (
            <img
              src={invoice.qr_image}
              alt="QRIS ChalxzPay"
              style={{
                width: "100%",
                maxWidth: 280,
                margin: "20px auto",
                display: "block",
                borderRadius: 12,
                background: "white",
                padding: 10,
              }}
            />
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
            Selesaikan pembayaran sebelum QRIS kedaluwarsa.
          </p>

          <button
            className="button secondary"
            onClick={() => setInvoice(null)}
          >
            Tutup
          </button>
        </div>
      )}
    </main>
  );
}
