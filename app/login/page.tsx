"use client";
import Link from "next/link";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function Login() {
  const [email,setEmail]=useState(""); const [password,setPassword]=useState("");
  const [error,setError]=useState(""); const [busy,setBusy]=useState(false);
  async function submit(e:React.FormEvent){e.preventDefault();setBusy(true);setError("");
    const {error}=await createClient().auth.signInWithPassword({email,password});
    setBusy(false); if(error){setError(error.message);return;} window.location.href="/dashboard";
  }
  return <main className="shell" style={{maxWidth:460,paddingTop:70}}>
    <Link href="/" className="muted">← Beranda</Link>
    <div className="panel" style={{padding:28,marginTop:22}}>
      <span className="tag">Welcome back</span><h1>Masuk ke akun</h1><p className="muted">Akses dashboard Chalxz REST API.</p>
      <form onSubmit={submit} style={{display:"grid",gap:14}}>
        <label>Email<input className="field" type="email" required value={email} onChange={e=>setEmail(e.target.value)} /></label>
        <label>Password<input className="field" type="password" required value={password} onChange={e=>setPassword(e.target.value)} /></label>
        {error&&<p style={{color:"#fca5a5"}}>{error}</p>}
        <button className="button" disabled={busy}>{busy?"Memproses...":"Masuk"}</button>
      </form>
      <p className="muted">Belum punya akun? <Link href="/register" style={{color:"#c4b5fd"}}>Daftar</Link></p>
    </div>
  </main>;
}
