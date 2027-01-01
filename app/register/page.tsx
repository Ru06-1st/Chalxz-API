"use client";
import Link from "next/link";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export default function Register() {
  const [username,setUsername]=useState(""); const [email,setEmail]=useState(""); const [password,setPassword]=useState("");
  const [error,setError]=useState(""); const [message,setMessage]=useState(""); const [busy,setBusy]=useState(false);
  async function submit(e:React.FormEvent){e.preventDefault();setBusy(true);setError("");setMessage("");
    const {data,error}=await createClient().auth.signUp({email,password,options:{data:{username}}});
    setBusy(false); if(error){setError(error.message);return;}
    if(data.user) setMessage("Pendaftaran berhasil. Periksa email untuk konfirmasi jika diaktifkan.");
  }
  return <main className="shell" style={{maxWidth:460,paddingTop:70}}>
    <Link href="/" className="muted">← Beranda</Link>
    <div className="panel" style={{padding:28,marginTop:22}}>
      <span className="tag">Create account</span><h1>Buat akun</h1><p className="muted">Mulai dengan paket Free.</p>
      <form onSubmit={submit} style={{display:"grid",gap:14}}>
        <label>Username<input className="field" required minLength={3} value={username} onChange={e=>setUsername(e.target.value)} /></label>
        <label>Email<input className="field" type="email" required value={email} onChange={e=>setEmail(e.target.value)} /></label>
        <label>Password<input className="field" type="password" required minLength={8} value={password} onChange={e=>setPassword(e.target.value)} /></label>
        {error&&<p style={{color:"#fca5a5"}}>{error}</p>}{message&&<p style={{color:"#86efac"}}>{message}</p>}
        <button className="button" disabled={busy}>{busy?"Membuat akun...":"Daftar gratis"}</button>
      </form>
      <p className="muted">Sudah punya akun? <Link href="/login" style={{color:"#c4b5fd"}}>Masuk</Link></p>
    </div>
  </main>;
}
