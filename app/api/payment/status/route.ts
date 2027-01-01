import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createAdminClient } from "@/lib/supabase/admin";
import { getPaymentStatus } from "@/lib/payment/chalxzpay";

export async function POST(request: Request) {
  try {
    const session=await getCurrentUser();
    if(!session) return NextResponse.json({success:false,error:"Unauthorized"},{status:401});
    const body=z.object({reference_id:z.string().min(8)}).safeParse(await request.json());
    if(!body.success) return NextResponse.json({success:false,error:"Invalid reference."},{status:400});
    const admin=createAdminClient();
    const {data:tx,error}=await admin.from("transactions").select("id,gateway_transaction_id,status").eq("reference_id",body.data.reference_id).eq("user_id",session.user.id).single();
    if(error||!tx) return NextResponse.json({success:false,error:"Invoice not found."},{status:404});
    if(tx.status!=="pending") return NextResponse.json({success:true,status:tx.status});
    if(!tx.gateway_transaction_id) return NextResponse.json({success:false,error:"Gateway transaction is not ready."},{status:409});
    const status=await getPaymentStatus(tx.gateway_transaction_id);
    return NextResponse.json({success:true,status:status.status||status.data?.status||"pending"});
  } catch(error) {
    return NextResponse.json({success:false,error:error instanceof Error?error.message:"Status check failed."},{status:500});
  }
}
