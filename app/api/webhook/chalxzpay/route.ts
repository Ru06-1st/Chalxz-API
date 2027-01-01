import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyChalxzPaySignature } from "@/lib/payment/webhook";

type EventData = {
  transaction_id?: string;
  amount?: number;
  total?: number;
  status?: string;
  time?: string;
};

export async function POST(request: Request) {
  try {
    const payload=await request.json();
    const data=payload?.data as EventData|undefined;
    const signature=request.headers.get("x-signature");
    if(!data || !verifyChalxzPaySignature(data,signature)) {
      return NextResponse.json({success:false,error:"Invalid signature."},{status:401});
    }
    if(payload.event!=="transaction.update" || !data.transaction_id) {
      return NextResponse.json({success:true,ignored:true});
    }

    const admin=createAdminClient();
    const {data:tx,error}=await admin.from("transactions")
      .select("id,user_id,type,amount,status")
      .eq("gateway_transaction_id",data.transaction_id).maybeSingle();
    if(error) throw error;
    if(!tx) return NextResponse.json({success:false,error:"Unknown transaction."},{status:404});
    if(tx.status==="paid") return NextResponse.json({success:true,duplicate:true});

    // Never grant benefits for a mismatched amount.
    if(Number(data.amount)!==Number(tx.amount)) {
      return NextResponse.json({success:false,error:"Amount mismatch."},{status:409});
    }

    const gatewayStatus=(data.status||"").toLowerCase();
    if(gatewayStatus==="sukses" || gatewayStatus==="success") {
      // Conditional update prevents two concurrent webhooks from processing twice.
      const {data:claimed,error:claimError}=await admin.from("transactions")
        .update({status:"paid",paid_at:new Date().toISOString(),verified_at:new Date().toISOString()})
        .eq("id",tx.id).eq("status","pending").select("id").maybeSingle();
      if(claimError) throw claimError;
      if(!claimed) return NextResponse.json({success:true,duplicate:true});

      // Benefit application must be transactional in production. The included SQL
      // function below is the atomic fulfillment entry point.
      const {error:fulfillError}=await admin.rpc("fulfill_chalxz_transaction",{p_transaction_id:tx.id});
      if(fulfillError) {
        // Keep paid state for audit; admin can retry fulfillment safely.
        return NextResponse.json({success:false,error:"Payment recorded; fulfillment needs retry."},{status:500});
      }
    } else if(["failed","cancelled","expired"].includes(gatewayStatus)) {
      await admin.from("transactions").update({status:gatewayStatus==="expired"?"expired":"failed"}).eq("id",tx.id).eq("status","pending");
    }
    return NextResponse.json({success:true});
  } catch(error) {
    return NextResponse.json({success:false,error:error instanceof Error?error.message:"Webhook error."},{status:500});
  }
}
