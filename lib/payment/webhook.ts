import crypto from "node:crypto";

/**
 * ChalxzPay documentation signs JSON.stringify(req.body.data) using HMAC-SHA256.
 * The webhook secret/key supplied by the provider must match this configuration.
 */
export function verifyChalxzPaySignature(data: unknown, received: string | null) {
  const secret = process.env.CHALXZPAY_WEBHOOK_SECRET;
  if (!secret || !received) return false;

  const expected = crypto
    .createHmac("sha256", secret)
    .update(JSON.stringify(data))
    .digest("hex");

  const a = Buffer.from(expected, "hex");
  const b = Buffer.from(received, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
