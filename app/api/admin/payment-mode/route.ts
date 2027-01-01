import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/current-user";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  const session=await getCurrentUser();
  if(!session) return NextResponse.json({success:false,error:"Unauthorized"},{status:401});
  const admin=createAdminClient();
  const {data:profile}=await admin.from("profiles").select("role").eq("id",session.user.id).single();
  if(profile?.role!=="admin") return NextResponse.json({success:false,error:"Forbidden"},{status:403});
  const parsed=z.object({mode:z.enum(["auto","manual"])}).safeParse(await request.json());
  if(!parsed.success) return NextResponse.json({success:false,error:"Invalid mode."},{status:400});
  const {error}=await admin.from("settings").upsert({key:"payment_mode",value:{mode:parsed.data.mode},updated_at:new Date().toISOString()});
  if(error) return NextResponse.json({success:false,error:error.message},{status:500});
  return NextResponse.json({success:true,mode:parsed.data.mode});
}
