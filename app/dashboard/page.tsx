
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";

export default async function Dashboard() {
  const session = await getCurrentUser();

  if (!session) redirect("/login");

  const { data: profile } = await session.supabase
    .from("profiles")
    .select("username,tier,daily_limit,extra_limit,role")
    .eq("id", session.user.id)
    .maybeSingle();

  const { data: usage } = await session.supabase
    .from("api_usage")
    .select("request_count")
    .eq("user_id", session.user.id)
    .eq("request_date", new Date().toISOString().slice(0, 10));

  const used = (usage || []).reduce(
    (sum, row) => sum + (row.request_count || 0),
    0
  );

  const isAdmin = profile?.role === "admin";

  const currentTier = isAdmin
    ? "Admin"
    : profile?.tier || "Free";

  const dailyRequests = isAdmin
    ? "Unlimited"
    : `${used} / ${profile?.daily_limit ?? 100}`;

  const extraLimit = isAdmin
    ? "Unlimited"
    : String(profile?.extra_limit || 0);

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

        <div
          style={{
            display: "flex",
            gap: 10,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          {isAdmin && (
            <Link className="button" href="/admin">
              ✦ Admin Panel
            </Link>
          )}

          <form action="/auth/signout" method="post">
            <button className="button secondary">
              Keluar
            </button>
          </form>
        </div>
      </nav>

      <span className="tag">
        {isAdmin
          ? "Administrator dashboard"
          : "User dashboard"}
      </span>

      <h1 style={{ fontSize: 38 }}>
        Halo, {profile?.username || session.user.email}
      </h1>

      <p className="muted">
        Ringkasan penggunaan API kamu.
      </p>

      <div
        style={{
          display: "grid",
          gridTemplateColumns:
            "repeat(auto-fit,minmax(190px,1fr))",
          gap: 15,
          marginTop: 26,
        }}
      >
        {[
          ["Current tier", currentTier],
          ["Daily requests", dailyRequests],
          ["Extra limit", extraLimit],
        ].map(([label, value]) => (
          <div className="card" key={label}>
            <p className="muted">{label}</p>

            <h2
              style={{
                fontSize: 28,
                textTransform: "capitalize",
              }}
            >
              {value}
            </h2>
          </div>
        ))}
      </div>

      {isAdmin && (
        <div
          className="panel"
          style={{ padding: 22, marginTop: 20 }}
        >
          <span className="tag">ADMINISTRATOR</span>

          <h2>Admin Dashboard</h2>

          <p className="muted">
            Kelola pengguna, API, paket berlangganan,
            limit, pembayaran, dan pengaturan
            Chalxz REST API.
          </p>

          <Link className="button" href="/admin">
            Buka Admin Dashboard →
          </Link>
        </div>
      )}

      <div
        className="panel"
        style={{ padding: 22, marginTop: 20 }}
      >
        <h2>API Key</h2>

        <p className="muted">
          API Key ditampilkan setelah dibuat melalui
          endpoint aman. Jangan bagikan key kamu.
        </p>

        <p
          className="muted"
          style={{ fontSize: 13 }}
        >
          Pengelolaan key dan billing akan tersedia
          setelah konfigurasi database dan admin selesai.
        </p>

        <Link className="button" href="/pricing">
          Upgrade tier
        </Link>
      </div>
    </main>
  );
}
