import { requiredEnv } from "@/lib/http";

const base = () => requiredEnv("CHALXZPAY_API_URL").replace(/\/$/, "");
const headers = () => ({
  "Content-Type": "application/json",
  "Authorization": `Bearer ${requiredEnv("CHALXZPAY_API_KEY")}`
});

export type CreateQrisResult = {
  success: boolean;
  data?: {
    transaction_id: string;
    platform: string;
    amount: number;
    total: number;
    qr_string: string;
    qr_image: string;
    qr_url: string;
    expired_at: string;
  };
  message?: string;
};

export async function createQris(amount: number, platform: string) {
  const response = await fetch(`${base()}/api/create-qris`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ amount, platform }),
    cache: "no-store"
  });
  const result = await response.json();
  if (!response.ok || result?.success !== true) {
    throw new Error(result?.message || "ChalxzPay gagal membuat QRIS.");
  }
  return result as CreateQrisResult;
}

export async function getPaymentStatus(transaction_id: string) {
  const response = await fetch(`${base()}/api/status`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ transaction_id }),
    cache: "no-store"
  });
  const result = await response.json();
  if (!response.ok || result?.success !== true) {
    throw new Error(result?.message || "Gagal memeriksa status pembayaran.");
  }
  return result;
}

export async function cancelQris(transaction_id: string) {
  const response = await fetch(`${base()}/api/cancel-qris`, {
    method: "POST",
    headers: headers(),
    body: JSON.stringify({ transaction_id }),
    cache: "no-store"
  });
  const result = await response.json();
  if (!response.ok || result?.success !== true) {
    throw new Error(result?.message || "Gagal membatalkan pembayaran.");
  }
  return result;
}
