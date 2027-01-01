
import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/current-user";
import { createAdminClient } from "@/lib/supabase/admin";
import { createQris } from "@/lib/payment/chalxzpay";

export const dynamic = "force-dynamic";

const schema = z.object({
  type: z.enum(["upgrade", "limit"]),
  tier: z.enum(["premium", "pro"]).optional(),
  limit_units: z.number().int().positive().optional(),
  amount: z.number().int().positive().max(100000000),
  platform: z.string().min(2).max(30),
});

export async function POST(request: Request) {
  try {
    // 1. Authentication
    const session = await getCurrentUser();

    if (!session) {
      return NextResponse.json(
        {
          success: false,
          error: "Silakan login terlebih dahulu.",
        },
        { status: 401 }
      );
    }

    // 2. Validate input
    const body = await request.json();
    const parsed = schema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: "Data pembayaran tidak valid.",
          details: parsed.error.flatten(),
        },
        { status: 400 }
      );
    }

    const input = parsed.data;

    if (input.type === "upgrade" && !input.tier) {
      return NextResponse.json(
        {
          success: false,
          error: "Tier Premium atau Pro harus dipilih.",
        },
        { status: 400 }
      );
    }

    if (input.type === "limit" && !input.limit_units) {
      return NextResponse.json(
        {
          success: false,
          error: "Jumlah limit harus ditentukan.",
        },
        { status: 400 }
      );
    }

    // 3. Supabase admin client
    const admin = createAdminClient();

    // 4. Check payment mode
    const { data: settings, error: settingsError } = await admin
      .from("settings")
      .select("value")
      .eq("key", "payment_mode")
      .maybeSingle();

    if (settingsError) {
      throw new Error(
        `Gagal membaca pengaturan pembayaran: ${settingsError.message}`
      );
    }

    const mode =
      (settings?.value as { mode?: string } | null)?.mode || "auto";

    if (mode !== "auto") {
      return NextResponse.json(
        {
          success: false,
          error: "Pembayaran otomatis sedang dinonaktifkan.",
        },
        { status: 409 }
      );
    }

    // 5. Create local invoice
    const reference = `CZ-${randomUUID()}`;

    const { data: invoice, error: insertError } = await admin
      .from("transactions")
      .insert({
        user_id: session.user.id,
        reference_id: reference,
        type: input.type,
        amount: input.amount,
        tier: input.tier ?? null,
        limit_units: input.limit_units ?? null,
        status: "pending",
        payment_mode: "auto",
        payment_platform: input.platform,
      })
      .select()
      .single();

    if (insertError) {
      throw new Error(
        `Gagal menyimpan transaksi: ${insertError.message}`
      );
    }

    // 6. Request QRIS from ChalxzPay
    try {
      const gateway = await createQris(
        input.amount,
        input.platform
      );

      if (!gateway?.success || !gateway.data?.transaction_id) {
        throw new Error("Gateway tidak memberikan transaksi QRIS yang valid.");
      }

      const qr = gateway.data;

      // 7. Save QRIS response
      const { error: updateError } = await admin
        .from("transactions")
        .update({
          gateway_transaction_id: qr.transaction_id,
          payment_platform: qr.platform,
          qr_string: qr.qr_string,
          qr_image: qr.qr_image,
          qr_url: qr.qr_url,
          gateway_response: gateway,
          gateway_expired_at: null,
        })
        .eq("id", invoice.id);

      if (updateError) {
        throw new Error(
          `Gagal menyimpan QRIS: ${updateError.message}`
        );
      }

      // 8. Return invoice to frontend
      return NextResponse.json({
        success: true,
        message: "QRIS berhasil dibuat.",
        invoice: {
          reference_id: reference,
          transaction_id: qr.transaction_id,
          amount: qr.amount,
          total: qr.total,
          platform: qr.platform,
          qr_string: qr.qr_string,
          qr_image: qr.qr_image,
          qr_url: qr.qr_url,
          expired_at: qr.expired_at,
        },
      });
    } catch (gatewayError) {
      await admin
        .from("transactions")
        .update({
          status: "failed",
        })
        .eq("id", invoice.id);

      throw gatewayError;
    }
  } catch (error) {
    console.error("[PAYMENT CREATE ERROR]", error);

    return NextResponse.json(
      {
        success: false,
        error:
          error instanceof Error
            ? error.message
            : "Terjadi kesalahan pada pembayaran.",
      },
      { status: 500 }
    );
  }
}
