import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createAdminClient } from "@/lib/supabase/admin";
import { createQris } from "@/lib/payment/chalxzpay";

const schema = z.object({
  type: z.enum(["upgrade", "limit"]),
  tier: z.enum(["premium", "pro"]).optional(),
  limit_units: z.number().int().positive().optional(),
  amount: z.number().int().positive().max(100000000),
  platform: z.string().min(2).max(30)
});

export async function POST(request: Request) {
  try {
    const session = await getCurrentUser();
    if (!session) return NextResponse.json({success:false,error:"Unauthorized"},{status:401});
    const parsed = schema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({success:false,error:"Invalid payment input."},{status:400});
    const input = parsed.data;
    if (input.type === "upgrade" && !input.tier) {
      return NextResponse.json({success:false,error:"Tier is required."},{status:400});
    }

    const admin = createAdminClient();
    if (input.type === "limit" && !input.limit_units) {
      return NextResponse.json({success:false,error:"limit_units is required for limit purchases."},{status:400});
    }
    const reference = `CZ-${randomUUID()}`;
    const {data:settings}=await admin.from("settings").select("value").eq("key","payment_mode").maybeSingle();
    const mode = (settings?.value as {mode?:string}|null)?.mode || "auto";
    if (mode !== "auto") return NextResponse.json({success:false,error:"Pembayaran otomatis sedang dinonaktifkan."},{status:409});

    const {data:invoice,error:insertError}=await admin.from("transactions").insert({
      user_id:session.user.id, reference_id:reference, type:input.type,
      amount:input.amount, tier:input.tier ?? null, limit_units:input.limit_units ?? null,
      status:"pending", payment_mode:"auto"
    }).select().single();
    if(insertError) throw insertError;

    try {
      const gateway=await createQris(input.amount,input.platform);
      if(!gateway.data) throw new Error("Invalid gateway response.");
      const {error:updateError}=await admin.from("transactions").update({
        gateway_transaction_id:gateway.data.transaction_id,
        payment_platform:gateway.data.platform,
        qr_string:gateway.data.qr_string,
        qr_image:gateway.data.qr_image,
        qr_url:gateway.data.qr_url,
        gateway_response:gateway,
        // Gateway date example is DD/MM/YYYY HH:mm:ss WIB; preserve raw response.
        gateway_expired_at: null
      }).eq("id",invoice.id);
      if(updateError) throw updateError;
      return NextResponse.json({success:true,invoice:{
        reference_id:reference, transaction_id:gateway.data.transaction_id,
        amount:gateway.data.amount,total:gateway.data.total,platform:gateway.data.platform,
        qr_string:gateway.data.qr_string,qr_image:gateway.data.qr_image,qr_url:gateway.data.qr_url,
        expired_at:gateway.data.expired_at
      }});
    } catch(error) {
      await admin.from("transactions").update({status:"failed"}).eq("id",invoice.id);
      throw error;
    }
  } catch(error) {
    return NextResponse.json({success:false,error:error instanceof Error?error.message:"Payment error."},{status:500});
  }
}
