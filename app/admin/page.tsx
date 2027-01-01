
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";

export default async function AdminDashboard() {
  const session = await getCurrentUser();

  if (!session) redirect("/login");

  const { data: profile } = await session.supabase
    .from("profiles")
    .select("username, role")
    .eq("id", session.user.id)
    .maybeSingle();

  if (profile?.role !== "admin") {
    redirect("/dashboard");
  }

  const menus = [
    {
      title: "Manajemen API",
      description: "Upload, edit, dan atur API.",
      icon: "⌘",
      href: "/admin/apis",
      active: true,
    },
    {
      title: "Manajemen Pengguna",
      description: "Kelola akun dan hak akses pengguna.",
      icon: "♙",
      active: false,
    },
    {
      title: "Paket & Limit",
      description: "Atur harga, tier, dan batas request.",
      icon: "◈",
      active: false,
    },
    {
      title: "Pembayaran",
      description: "Kelola pembayaran dan ChalxzPay.",
      icon: "＄",
      active: false,
    },
    {
      title: "Kode Redeem",
      description: "Buat dan kelola kode redeem.",
      icon: "⌁",
      active: false,
    },
    {
      title: "Pengaturan",
      description: "Konfigurasi platform REST API.",
      icon: "⚙",
      active: false,
    },
  ];

  return (
    <main className="shell" style={{ padding: "32px 0" }}>
      <nav
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          marginBottom: 36,
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <Link className="brand" href="/">
          ✦ Chalxz<span style={{ color: "#a78bfa" }}>API</span>
        </Link>

        <Link className="button secondary" href="/dashboard">
          ← Dashboard
        </Link>
      </nav>

      <span className="tag">ADMINISTRATOR</span>

      <h1 style={{ fontSize: 38, marginTop: 12 }}>
        Admin Dashboard
      </h1>

      <p className="muted">
        Selamat datang, {profile?.username || session.user.email}.
        Kelola seluruh platform Chalxz REST API dari sini.
      </p>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))",
          gap: 16,
          marginTop: 30,
        }}
      >
        {menus.map((menu) => (
          <div className="card" key={menu.title}>
            <div style={{ fontSize: 30, color: "#a78bfa" }}>
              {menu.icon}
            </div>

            <h2 style={{ marginTop: 12 }}>
              {menu.title}
            </h2>

            <p className="muted">
              {menu.description}
            </p>

            {menu.active && menu.href ? (
              <Link
                className="button"
                href={menu.href}
                style={{ marginTop: 12 }}
              >
                Kelola sekarang →
              </Link>
            ) : (
              <span className="tag">
                Segera dikembangkan
              </span>
            )}
          </div>
        ))}
      </div>
    </main>
  );
}
