import Link from "next/link";

const tiers = [
  { name: "Free", limit: "100", price: "Gratis", features: ["API pilihan", "API Key otomatis", "Beli limit tambahan"] },
  { name: "Premium", limit: "1.000", price: "Paket berbayar", features: ["API Premium", "Custom API Key", "Beli limit tambahan"], featured: true },
  { name: "Pro", limit: "3.000", price: "Paket berbayar", features: ["Semua endpoint", "Custom API Key", "Prioritas akses", "Beli limit tambahan"] }
];

export default function Home() {
  return <main className="shell" style={{padding:"28px 0 70px"}}>
    <nav style={{display:"flex",justifyContent:"space-between",alignItems:"center",padding:"12px 0 48px"}}>
      <div className="brand" style={{fontSize:22,fontWeight:700}}>✦ Chalxz<span style={{color:"#a78bfa"}}>API</span></div>
      <div style={{display:"flex",gap:10}}>
        <Link className="button secondary" href="/login">Masuk</Link>
        <Link className="button" href="/register">Mulai Gratis</Link>
      </div>
    </nav>
    <section style={{textAlign:"center",padding:"50px 0 65px"}}>
      <span className="tag">✦ Developer platform · 2027</span>
      <h1 style={{fontSize:"clamp(42px,7vw,76px)",lineHeight:1.05,letterSpacing:-2,margin:"22px auto",maxWidth:850}}>Build faster with<br/><span style={{background:"linear-gradient(90deg,#c4b5fd,#8b5cf6)",WebkitBackgroundClip:"text",color:"transparent"}}>Chalxz REST API.</span></h1>
      <p className="muted" style={{fontSize:17,maxWidth:620,margin:"0 auto 28px",lineHeight:1.8}}>Satu API key untuk mengakses tools pilihan. Pantau request, kelola limit, dan tingkatkan akses melalui satu dashboard.</p>
      <div style={{display:"flex",justifyContent:"center",gap:12,flexWrap:"wrap"}}>
        <Link className="button" href="/register">Buat akun gratis ↗</Link>
        <a className="button secondary" href="#pricing">Lihat paket</a>
      </div>
    </section>
    <section className="panel" style={{padding:22,marginBottom:60}}>
      <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",marginBottom:18}}>
        <div><span className="tag">API preview</span><h2 style={{margin:"12px 0 0"}}>Simple. Secure. Scalable.</h2></div>
        <span className="muted" style={{fontSize:13}}>REST · JSON</span>
      </div>
      <pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere",background:"#0b0913",padding:18,borderRadius:14,color:"#c4b5fd",lineHeight:1.8,fontSize:13}}>GET https://api.chalxz.my.id/api/v1/tools/example{"\n"}Authorization: Bearer YOUR_API_KEY{"\n\n"}{"{"}{"\n"}  "success": true,{"\n"}  "creator": "Chalxz",{"\n"}  "result": {"{"} "message": "API ready" {"}"}{"\n"}{"}"}</pre>
    </section>
    <section id="pricing" style={{paddingBottom:45}}>
      <div style={{textAlign:"center",marginBottom:28}}><span className="tag">Membership</span><h2 style={{fontSize:34,margin:"12px 0"}}>Pilih aksesmu</h2><p className="muted">Limit dasar per hari. Harga paket diatur admin.</p></div>
      <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(230px,1fr))",gap:16}}>
        {tiers.map(t=><div className="card" key={t.name} style={{borderColor:t.featured?"#8b5cf6":undefined}}>
          {t.featured&&<span className="tag">Popular</span>}<h3 style={{fontSize:24}}>{t.name}</h3><div style={{fontSize:34,fontWeight:700}}>{t.limit}<span className="muted" style={{fontSize:13,fontWeight:400}}> req/day</span></div><p className="muted">{t.price}</p>
          <ul className="muted" style={{paddingLeft:18,lineHeight:2}}>{t.features.map(f=><li key={f}>{f}</li>)}</ul>
          <Link className="button secondary" style={{width:"100%"}} href="/register">Pilih {t.name}</Link>
        </div>)}
      </div>
    </section>
    <footer className="muted" style={{textAlign:"center",padding:25,borderTop:"1px solid #282238",fontSize:13}}>© 2027 Chalxz REST API. Built for developers.</footer>
  </main>;
}
