
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/current-user";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_CODE_SIZE = 500 * 1024;
const VALID_TIERS = ["free", "premium", "pro"] as const;

type Tier = (typeof VALID_TIERS)[number];

type GitHubConfig = {
  token: string;
  owner: string;
  repo: string;
  branch: string;
  apiPath: string;
};

type GitHubError = {
  message?: string;
  documentation_url?: string;
};

function jsonError(
  error: string,
  status: number,
  extra: Record<string, unknown> = {}
) {
  return NextResponse.json(
    { success: false, error, ...extra },
    { status }
  );
}

function getGitHubConfig(): GitHubConfig {
  const token = process.env.GITHUB_TOKEN;
  const owner = process.env.GITHUB_OWNER;
  const repo = process.env.GITHUB_REPO;
  const branch = process.env.GITHUB_BRANCH || "main";
  const apiPath = process.env.GITHUB_API_PATH || "apis";

  if (!token || !owner || !repo) {
    throw new Error(
      "Konfigurasi GitHub belum lengkap. Periksa GITHUB_TOKEN, GITHUB_OWNER, dan GITHUB_REPO."
    );
  }

  const normalizedPath = apiPath
    .split("/")
    .filter(Boolean);

  if (
    normalizedPath.length === 0 ||
    normalizedPath.some(
      (part) => part === "." || part === ".."
    )
  ) {
    throw new Error(
      "Konfigurasi GITHUB_API_PATH tidak valid."
    );
  }

  return {
    token,
    owner,
    repo,
    branch,
    apiPath: normalizedPath.join("/"),
  };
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
  return path
    .split("/")
    .map(encodeURIComponent)
    .join("/");
}

function isValidInteger(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 0
  );
}

async function readGitHubError(response: Response) {
  const text = await response.text();

  try {
    const parsed = JSON.parse(text) as GitHubError;

    return {
      message: parsed.message || text || "Unknown GitHub error",
      documentation_url: parsed.documentation_url || null,
    };
  } catch {
    return {
      message: text || "Unknown GitHub error",
      documentation_url: null,
    };
  }
}

function getGitHubErrorMessage(status: number) {
  switch (status) {
    case 401:
      return "GitHub Token tidak valid atau sudah kedaluwarsa.";

    case 403:
      return "GitHub menolak akses. Periksa permission token, akses repository, atau rate limit.";

    case 404:
      return "Repository, branch, atau file tidak ditemukan. Periksa konfigurasi GitHub.";

    case 409:
      return "Terjadi konflik pada repository GitHub. Coba ulangi.";

    case 422:
      return "GitHub menolak perubahan. Periksa nama file, branch, atau SHA.";

    case 429:
      return "GitHub API rate limit tercapai. Coba lagi nanti.";

    default:
      return "Terjadi kesalahan saat mengakses GitHub.";
  }
}

export async function POST(request: Request) {
  try {
    // =====================================================
    // 1. AUTHENTICATION
    // =====================================================

    const session = await getCurrentUser();

    if (!session) {
      return jsonError(
        "Silakan login terlebih dahulu.",
        401
      );
    }

    // =====================================================
    // 2. ADMIN AUTHORIZATION
    // =====================================================

    const { data: profile, error: profileError } =
      await session.supabase
        .from("profiles")
        .select("role")
        .eq("id", session.user.id)
        .maybeSingle();

    if (profileError) {
      console.error(
        "Profile lookup error:",
        profileError.message
      );

      return jsonError(
        "Gagal memeriksa hak akses administrator.",
        500
      );
    }

    if (profile?.role !== "admin") {
      return jsonError(
        "Akses ditolak. Khusus administrator.",
        403
      );
    }

    // =====================================================
    // 3. PARSE REQUEST BODY
    // =====================================================

    let body: Record<string, unknown>;

    try {
      body = await request.json();
    } catch {
      return jsonError(
        "Request body bukan JSON yang valid.",
        400
      );
    }

    const name =
      typeof body.name === "string"
        ? body.name.trim()
        : "";

    const slug =
      typeof body.slug === "string"
        ? body.slug.trim().toLowerCase()
        : "";

    const description =
      typeof body.description === "string"
        ? body.description.trim()
        : "";

    const code =
      typeof body.code === "string"
        ? body.code
        : "";

    const requiredTier =
      typeof body.required_tier === "string"
        ? body.required_tier
        : "free";

    const dailyLimit =
      body.daily_limit === "" ||
      body.daily_limit == null
        ? null
        : Number(body.daily_limit);

    const cooldownSeconds =
      Number(body.cooldown_seconds ?? 0);

    // =====================================================
    // 4. VALIDATION
    // =====================================================

    if (!name || !slug || !code.trim()) {
      return jsonError(
        "Nama, slug, dan kode JavaScript wajib diisi.",
        400
      );
    }

    if (name.length > 120) {
      return jsonError(
        "Nama API maksimal 120 karakter.",
        400
      );
    }

    if (slug.length > 100) {
      return jsonError(
        "Slug API maksimal 100 karakter.",
        400
      );
    }

    if (!/^[a-z0-9-]+$/.test(slug)) {
      return jsonError(
        "Slug hanya boleh berisi huruf kecil, angka, dan tanda hubung.",
        400
      );
    }

    if (
      !VALID_TIERS.includes(requiredTier as Tier)
    ) {
      return jsonError(
        "Tier API tidak valid.",
        400
      );
    }

    if (
      dailyLimit !== null &&
      !isValidInteger(dailyLimit)
    ) {
      return jsonError(
        "Daily limit harus berupa angka bulat minimal 0.",
        400
      );
    }

    if (!isValidInteger(cooldownSeconds)) {
      return jsonError(
        "Cooldown harus berupa angka bulat minimal 0.",
        400
      );
    }

    if (Buffer.byteLength(code, "utf8") > MAX_CODE_SIZE) {
      return jsonError(
        "Ukuran kode maksimal 500 KB.",
        400
      );
    }

    // =====================================================
    // 5. GITHUB CONFIGURATION
    // =====================================================

    const config = getGitHubConfig();

    const githubPath =
      `${config.apiPath}/${slug}.js`;

    const encodedPath =
      encodeGitHubPath(githubPath);

    const repositoryUrl =
      `https://api.github.com/repos/` +
      `${encodeURIComponent(config.owner)}/` +
      `${encodeURIComponent(config.repo)}`;

    const githubUrl =
      `${repositoryUrl}/contents/${encodedPath}`;

    const headers = githubHeaders(config.token);

    // =====================================================
    // 6. CHECK SUPABASE METADATA
    // =====================================================

    const { data: existingApi, error: lookupError } =
      await session.supabase
        .from("api_endpoints")
        .select("id, github_path")
        .eq("slug", slug)
        .maybeSingle();

    if (lookupError) {
      console.error(
        "Supabase lookup error:",
        lookupError.message
      );

      return jsonError(
        "Gagal memeriksa metadata API di Supabase.",
        500
      );
    }

    // =====================================================
    // 7. CHECK GITHUB REPOSITORY
    // =====================================================

    const repositoryResponse = await fetch(
      repositoryUrl,
      {
        method: "GET",
        headers,
        cache: "no-store",
      }
    );

    if (!repositoryResponse.ok) {
      const githubError =
        await readGitHubError(repositoryResponse);

      console.error("GitHub repository check error:", {
        status: repositoryResponse.status,
        message: githubError.message,
        owner: config.owner,
        repo: config.repo,
      });

      return jsonError(
        getGitHubErrorMessage(repositoryResponse.status),
        502,
        {
          github_status: repositoryResponse.status,
          github_message: githubError.message,
          github_step: "repository_check",
        }
      );
    }

    // =====================================================
    // 8. CHECK GITHUB BRANCH
    // =====================================================

    const branchUrl =
      `${repositoryUrl}/branches/` +
      encodeURIComponent(config.branch);

    const branchResponse = await fetch(
      branchUrl,
      {
        method: "GET",
        headers,
        cache: "no-store",
      }
    );

    if (!branchResponse.ok) {
      const githubError =
        await readGitHubError(branchResponse);

      console.error("GitHub branch check error:", {
        status: branchResponse.status,
        message: githubError.message,
        branch: config.branch,
      });

      return jsonError(
        `Branch GitHub "${config.branch}" tidak ditemukan atau tidak dapat diakses.`,
        502,
        {
          github_status: branchResponse.status,
          github_message: githubError.message,
          github_step: "branch_check",
        }
      );
    }

    // =====================================================
    // 9. CHECK EXISTING FILE
    // =====================================================

    const existingResponse = await fetch(
      `${githubUrl}?ref=${encodeURIComponent(config.branch)}`,
      {
        method: "GET",
        headers,
        cache: "no-store",
      }
    );

    let sha: string | undefined;

    if (existingResponse.ok) {
      const existingFile = await existingResponse.json();

      if (
        existingFile.type !== "file" ||
        typeof existingFile.sha !== "string"
      ) {
        return jsonError(
          "Path GitHub ditemukan, tetapi bukan file yang valid.",
          502,
          {
            github_step: "file_check",
          }
        );
      }

      sha = existingFile.sha;
    } else {
      const githubError =
        await readGitHubError(existingResponse);

      if (existingResponse.status === 404) {
        // File belum ada: akan dibuat.
        // Repository dan branch sudah diverifikasi.
        sha = undefined;
      } else {
        console.error("GitHub file read error:", {
          status: existingResponse.status,
          message: githubError.message,
          path: githubPath,
          branch: config.branch,
        });

        return jsonError(
          getGitHubErrorMessage(existingResponse.status),
          502,
          {
            github_status: existingResponse.status,
            github_message: githubError.message,
            github_step: "file_read",
            github_path: githubPath,
          }
        );
      }
    }

    // =====================================================
    // 10. SAVE FILE TO GITHUB
    // =====================================================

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

    if (sha) {
      githubPayload.sha = sha;
    }

    const saveResponse = await fetch(
      githubUrl,
      {
        method: "PUT",
        headers,
        body: JSON.stringify(githubPayload),
        cache: "no-store",
      }
    );

    if (!saveResponse.ok) {
      const githubError =
        await readGitHubError(saveResponse);

      console.error("GitHub save error:", {
        status: saveResponse.status,
        message: githubError.message,
        path: githubPath,
        branch: config.branch,
      });

      return jsonError(
        getGitHubErrorMessage(saveResponse.status),
        502,
        {
          github_status: saveResponse.status,
          github_message: githubError.message,
          github_step: "file_save",
        }
      );
    }

    const githubResult = await saveResponse.json();

    // =====================================================
    // 11. SAVE METADATA TO SUPABASE
    // =====================================================

    const metadata = {
      name,
      slug,
      description: description || null,
      github_path: githubPath,
      required_tier: requiredTier,
      daily_limit: dailyLimit,
      cooldown_seconds: cooldownSeconds,
    };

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
      console.error(
        "Supabase save error:",
        databaseResult.error.message
      );

      return jsonError(
        "Kode berhasil disimpan ke GitHub, tetapi metadata gagal disimpan ke Supabase.",
        500,
        {
          github_saved: true,
          github_path: githubPath,
          database_error: databaseResult.error.message,
        }
      );
    }

    // =====================================================
    // 12. SUCCESS RESPONSE
    // =====================================================

    return NextResponse.json({
      success: true,
      message: sha
        ? "API berhasil diperbarui."
        : "API berhasil dibuat.",
      github_path: githubPath,
      github_url:
        githubResult.content?.html_url || null,
      commit:
        githubResult.commit?.sha || null,
      database_saved: true,
    });
  } catch (error) {
    console.error(
      "Admin API save error:",
      error
    );

    return jsonError(
      error instanceof Error
        ? error.message
        : "Terjadi kesalahan pada server.",
      500
    );
  }
}
