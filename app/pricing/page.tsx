import Link from "next/link";
export default function Pricing(){return <main className="shell" style={{padding:"45px 0"}}>
  <Link href="/dashboard" className="muted">← Dashboard</Link><h1>Paket & limit</h1>
  <p className="muted">Harga dan benefit final dikontrol admin. Checkout QRIS memerlukan akun login.</p>
  <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(220px,1fr))",gap:16,marginTop:25}}>
    {[["Free","100"],["Premium","1.000"],["Pro","3.000"]].map(([tier,limit])=><div className="card" key={tier}><span className="tag">{tier}</span><h2>{limit} request/hari</h2><p className="muted">Limit dasar tier {tier}.</p><Link href="/dashboard" className="button secondary">Lanjutkan</Link></div>)}
  </div>
</main>}
