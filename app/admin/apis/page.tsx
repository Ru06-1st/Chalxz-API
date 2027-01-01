
import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth/current-user";

async function toggleApi(formData: FormData) {
  "use server";

  const session = await getCurrentUser();

  if (!session) redirect("/login");

  const { data: profile } = await session.supabase
    .from("profiles")
    .select("role")
    .eq("id", session.user.id)
    .maybeSingle();

  if (profile?.role !== "admin") redirect("/dashboard");

  const id = String(formData.get("id") || "");
  const enabled = String(formData.get("enabled")) === "true";

  if (!id) {
    throw new Error("API ID tidak ditemukan.");
  }

  const { error } = await session.supabase
    .from("api_endpoints")
    .update({ is_enabled: !enabled })
    .eq("id", id);

  if (error) {
    throw new Error(error.message);
  }

  revalidatePath("/admin/apis");
}

export default async function AdminApisPage() {
  const session = await getCurrentUser();

  if (!session) redirect("/login");

  const { data: profile } = await session.supabase
    .from("profiles")
    .select("role")
    .eq("id", session.user.id)
    .maybeSingle();

  if (profile?.role !== "admin") redirect("/dashboard");

  const { data: apis, error } = await session.supabase
    .from("api_endpoints")
    .select(
      "id,name,slug,description,github_path,required_tier,is_enabled,daily_limit,cooldown_seconds"
    )
    .order("name", { ascending: true });

  if (error) {
    return (
      <main className="shell" style={{ padding: "35px 0" }}>
        <Link href="/admin">← Admin Dashboard</Link>

        <h1>Manajemen API</h1>

        <div className="panel" style={{ padding: 20 }}>
          <p>Gagal mengambil data API.</p>
          <p className="muted">{error.message}</p>
        </div>
      </main>
    );
  }

  return (
    <main className="shell" style={{ padding: "32px 0" }}>
      {/* NAVIGATION */}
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

        <Link className="button secondary" href="/admin">
          ← Admin Dashboard
        </Link>
      </nav>

      {/* PAGE HEADER */}
      <span className="tag">ADMIN MANAGEMENT</span>

      <h1 style={{ fontSize: 36, marginTop: 12 }}>
        Manajemen API
      </h1>

      <p className="muted">
        Kelola endpoint API dan pengaturan akses platform.
      </p>

      {/* API LIST */}
      <div
        className="panel"
        style={{ padding: 20, marginTop: 24 }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <div>
            <h2>Daftar API</h2>

            <p className="muted">
              Total {apis?.length || 0} endpoint terdaftar.
            </p>
          </div>

          {/* ADD API BUTTON */}
          <Link
            className="button"
            href="/admin/apis/new"
          >
            + Tambah API
          </Link>
        </div>

        {!apis || apis.length === 0 ? (
          <div
            style={{
              textAlign: "center",
              padding: "45px 15px",
              marginTop: 15,
            }}
          >
            <div style={{ fontSize: 38, marginBottom: 12 }}>
              ✦
            </div>

            <h3>Belum Ada API</h3>

            <p className="muted" style={{ marginTop: 8 }}>
              Mulai tambahkan endpoint API pertamamu.
            </p>

            <Link
              className="button"
              href="/admin/apis/new"
              style={{ marginTop: 18 }}
            >
              + Buat API Pertama
            </Link>
          </div>
        ) : (
          <div
            style={{
              display: "grid",
              gap: 14,
              marginTop: 20,
            }}
          >
            {apis.map((api) => (
              <div
                className="card"
                key={api.id}
                style={{ padding: 18 }}
              >
                {/* API NAME & STATUS */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    gap: 12,
                    flexWrap: "wrap",
                  }}
                >
                  <div>
                    <h2>{api.name}</h2>

                    <p className="muted">
                      /{api.slug}
                    </p>
                  </div>

                  <span className="tag">
                    {api.is_enabled ? "Aktif" : "Nonaktif"}
                  </span>
                </div>

                {/* DESCRIPTION */}
                <p
                  className="muted"
                  style={{ marginTop: 12 }}
                >
                  {api.description || "Tidak ada deskripsi."}
                </p>

                {/* API INFORMATION */}
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns:
                      "repeat(auto-fit,minmax(130px,1fr))",
                    gap: 10,
                    marginTop: 16,
                  }}
                >
                  <div>
                    <p className="muted">Tier</p>
                    <strong>{api.required_tier}</strong>
                  </div>

                  <div>
                    <p className="muted">Daily limit</p>
                    <strong>
                      {api.daily_limit ?? "Tidak dibatasi"}
                    </strong>
                  </div>

                  <div>
                    <p className="muted">Cooldown</p>
                    <strong>
                      {api.cooldown_seconds ?? 0} detik
                    </strong>
                  </div>
                </div>

                {/* GITHUB PATH */}
                <p
                  className="muted"
                  style={{
                    fontSize: 12,
                    marginTop: 14,
                    overflowWrap: "anywhere",
                  }}
                >
                  GitHub: {api.github_path || "Belum diatur"}
                </p>

                {/* ACTIONS */}
                <form
                  action={toggleApi}
                  style={{ marginTop: 16 }}
                >
                  <input
                    type="hidden"
                    name="id"
                    value={String(api.id)}
                  />

                  <input
                    type="hidden"
                    name="enabled"
                    value={String(api.is_enabled)}
                  />

                  <button
                    className={
                      api.is_enabled
                        ? "button secondary"
                        : "button"
                    }
                    type="submit"
                  >
                    {api.is_enabled
                      ? "Nonaktifkan API"
                      : "Aktifkan API"}
                  </button>
                </form>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}
