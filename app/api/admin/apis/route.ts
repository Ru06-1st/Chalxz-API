
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";

export const runtime = "nodejs";

function getGitHubConfig() {
  const token = process.env.GITHUB_TOKEN;
  const owner = process.env.GITHUB_OWNER;
  const repo = process.env.GITHUB_REPO;
  const branch = process.env.GITHUB_BRANCH || "main";
  const apiPath = process.env.GITHUB_API_PATH || "apis";

  if (!token || !owner || !repo) {
    throw new Error("Konfigurasi GitHub belum lengkap.");
  }

  return { token, owner, repo, branch, apiPath };
}

function githubHeaders(token: string) {
  return {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "Content-Type": "application/json",
  };
}

function encodeGitHubPath(path: string) {
  return path.split("/").map(encodeURIComponent).join("/");
}

export async function POST(request: Request) {
  try {
    const session = await getCurrentUser();

    if (!session) {
      return NextResponse.json(
        { error: "Silakan login terlebih dahulu." },
        { status: 401 }
      );
    }

    const { data: profile } = await session.supabase
      .from("profiles")
      .select("role")
      .eq("id", session.user.id)
      .maybeSingle();

    if (profile?.role !== "admin") {
      return NextResponse.json(
        { error: "Akses ditolak. Khusus administrator." },
        { status: 403 }
      );
    }

    const body = await request.json();

    const name = String(body.name || "").trim();
    const slug = String(body.slug || "").trim().toLowerCase();
    const description = String(body.description || "").trim();
    const code = String(body.code || "");
    const requiredTier = String(body.required_tier || "free");
    const dailyLimit =
      body.daily_limit === "" || body.daily_limit == null
        ? null
        : Number(body.daily_limit);
    const cooldownSeconds = Number(body.cooldown_seconds || 0);

    if (!name || !slug || !code.trim()) {
      return NextResponse.json(
        { error: "Nama, slug, dan kode JavaScript wajib diisi." },
        { status: 400 }
      );
    }

    if (!/^[a-z0-9-]+$/.test(slug)) {
      return NextResponse.json(
        { error: "Slug hanya boleh berisi huruf kecil, angka, dan tanda hubung." },
        { status: 400 }
      );
    }

    if (!["free", "premium", "pro"].includes(requiredTier)) {
      return NextResponse.json(
        { error: "Tier API tidak valid." },
        { status: 400 }
      );
    }

    if (
      dailyLimit !== null &&
      (!Number.isInteger(dailyLimit) || dailyLimit < 0)
    ) {
      return NextResponse.json(
        { error: "Daily limit harus berupa angka bulat minimal 0." },
        { status: 400 }
      );
    }

    if (!Number.isInteger(cooldownSeconds) || cooldownSeconds < 0) {
      return NextResponse.json(
        { error: "Cooldown tidak valid." },
        { status: 400 }
      );
    }

    if (code.length > 500_000) {
      return NextResponse.json(
        { error: "Ukuran kode maksimal 500 KB." },
        { status: 400 }
      );
    }

    const config = getGitHubConfig();
    const githubPath = `${config.apiPath}/${slug}.js`;
    const encodedPath = encodeGitHubPath(githubPath);

    const githubUrl =
      `https://api.github.com/repos/${encodeURIComponent(config.owner)}` +
      `/${encodeURIComponent(config.repo)}/contents/${encodedPath}`;

    // Cek apakah file sudah ada agar bisa diperbarui.
    const existingResponse = await fetch(
      `${githubUrl}?ref=${encodeURIComponent(config.branch)}`,
      {
        headers: githubHeaders(config.token),
        cache: "no-store",
      }
    );

    let sha: string | undefined;

    if (existingResponse.ok) {
      const existingFile = await existingResponse.json();
      sha = existingFile.sha;
    } else if (existingResponse.status !== 404) {
      const detail = await existingResponse.text();
      console.error("GitHub read error:", detail);

      return NextResponse.json(
        { error: "Gagal membaca file dari GitHub." },
        { status: 502 }
      );
    }

    const githubPayload: {
      message: string;
      content: string;
      branch: string;
      sha?: string;
    } = {
      message: `${sha ? "Update" : "Create"} API ${slug}`,
      content: Buffer.from(code, "utf8").toString("base64"),
      branch: config.branch,
    };

    if (sha) githubPayload.sha = sha;

    const saveResponse = await fetch(githubUrl, {
      method: "PUT",
      headers: githubHeaders(config.token),
      body: JSON.stringify(githubPayload),
      cache: "no-store",
    });

    if (!saveResponse.ok) {
      const detail = await saveResponse.text();
      console.error("GitHub save error:", detail);

      return NextResponse.json(
        { error: "Gagal menyimpan kode ke GitHub." },
        { status: 502 }
      );
    }

    const githubResult = await saveResponse.json();

    const metadata = {
      name,
      slug,
      description: description || null,
      github_path: githubPath,
      required_tier: requiredTier,
      daily_limit: dailyLimit,
      cooldown_seconds: cooldownSeconds,
    };

    // Cari berdasarkan slug agar tidak membutuhkan asumsi primary key.
    const { data: existingApi, error: lookupError } =
      await session.supabase
        .from("api_endpoints")
        .select("id")
        .eq("slug", slug)
        .maybeSingle();

    if (lookupError) {
      console.error("Supabase lookup error:", lookupError.message);

      return NextResponse.json(
        {
          error:
            "Kode berhasil disimpan ke GitHub, tetapi metadata gagal diperiksa di Supabase.",
          github_saved: true,
        },
        { status: 500 }
      );
    }

    let databaseResult;

    if (existingApi) {
      databaseResult = await session.supabase
        .from("api_endpoints")
        .update(metadata)
        .eq("id", existingApi.id);
    } else {
      databaseResult = await session.supabase
        .from("api_endpoints")
        .insert({
          ...metadata,
          is_enabled: false,
        });
    }

    if (databaseResult.error) {
      console.error("Supabase save error:", databaseResult.error.message);

      return NextResponse.json(
        {
          error:
            "Kode berhasil disimpan ke GitHub, tetapi metadata gagal disimpan ke Supabase.",
          github_saved: true,
        },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: sha
        ? "API berhasil diperbarui."
        : "API berhasil dibuat.",
      github_path: githubPath,
      github_url: githubResult.content?.html_url || null,
      commit: githubResult.commit?.sha || null,
    });
  } catch (error) {
    console.error("Admin API save error:", error);

    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Terjadi kesalahan pada server.",
      },
      { status: 500 }
    );
  }
}
