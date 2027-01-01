
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/current-user";
import ApiEditor from "@/components/admin/api-editor";

export default async function NewApiPage() {
  const session = await getCurrentUser();

  if (!session) redirect("/login");

  const { data: profile } = await session.supabase
    .from("profiles")
    .select("role")
    .eq("id", session.user.id)
    .maybeSingle();

  if (profile?.role !== "admin") redirect("/dashboard");

  return (
    <main className="shell" style={{ padding: "32px 0" }}>
      <nav
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 12,
          flexWrap: "wrap",
          marginBottom: 30,
        }}
      >
        <Link className="brand" href="/">
          ✦ Chalxz<span style={{ color: "#a78bfa" }}>API</span>
        </Link>

        <Link className="button secondary" href="/admin/apis">
          ← Manajemen API
        </Link>
      </nav>

      <span className="tag">API DEVELOPER</span>

      <h1 style={{ fontSize: 36, marginTop: 12 }}>
        Tambah API
      </h1>

      <p className="muted">
        Buat endpoint baru dengan JavaScript dan JSON response.
      </p>

      <div
        className="panel"
        style={{ padding: 22, marginTop: 24 }}
      >
        <ApiEditor />
      </div>
    </main>
  );
}
