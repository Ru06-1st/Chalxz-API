
"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";

type Props = {
  initialCode?: string;
};

function detectJson(code: string) {
  const patterns = [
    /\.json\s*\(/g,
    /JSON\.stringify\s*\(/g,
  ];

  for (const pattern of patterns) {
    const match = pattern.exec(code);
    if (!match) continue;

    const open = code.indexOf("(", match.index);
    const start = code.indexOf("{", open + 1);

    if (start === -1) continue;

    let depth = 0;
    let quote = "";
    let escaped = false;

    for (let i = start; i < code.length; i++) {
      const char = code[i];

      if (quote) {
        if (escaped) {
          escaped = false;
          continue;
        }

        if (char === "\\") {
          escaped = true;
          continue;
        }

        if (char === quote) quote = "";
        continue;
      }

      if (char === '"' || char === "'" || char === "`") {
        quote = char;
        continue;
      }

      if (char === "{") depth++;

      if (char === "}") {
        depth--;

        if (depth === 0) {
          const candidate = code.slice(start, i + 1);

          try {
            return {
              detected: true,
              valid: true,
              data: JSON.parse(candidate),
            };
          } catch {
            return {
              detected: true,
              valid: false,
              data: null,
            };
          }
        }
      }
    }
  }

  return {
    detected: false,
    valid: false,
    data: null,
  };
}

export default function ApiEditor({ initialCode = "" }: Props) {
  const router = useRouter();

  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [tier, setTier] = useState("free");
  const [dailyLimit, setDailyLimit] = useState("100");
  const [cooldown, setCooldown] = useState("0");
  const [code, setCode] = useState(initialCode);

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const detection = useMemo(() => detectJson(code), [code]);

  function updateName(value: string) {
    setName(value);

    setSlug(
      value
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")
    );
  }

  async function saveApi() {
    setMessage("");

    if (!name.trim() || !slug.trim() || !code.trim()) {
      setMessage("Nama, slug, dan kode JavaScript wajib diisi.");
      return;
    }

    if (!/^[a-z0-9-]+$/.test(slug)) {
      setMessage("Slug hanya boleh menggunakan huruf kecil, angka, dan tanda minus.");
      return;
    }

    setLoading(true);

    try {
      const response = await fetch("/api/admin/apis", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name,
          slug,
          description,
          required_tier: tier,
          daily_limit: dailyLimit === "" ? null : Number(dailyLimit),
          cooldown_seconds: Number(cooldown || 0),
          code,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Gagal menyimpan API.");
      }

      setMessage("API berhasil disimpan ke GitHub dan Supabase.");
      router.push("/admin/apis");
      router.refresh();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div style={{ display: "grid", gap: 20 }}>
      <div className="panel" style={{ padding: 22 }}>
        <h2>Informasi API</h2>

        <div style={{ display: "grid", gap: 14, marginTop: 18 }}>
          <label>
            <span className="muted">Nama API</span>
            <input
              className="input"
              value={name}
              onChange={(e) => updateName(e.target.value)}
              placeholder="Contoh: TikTok Downloader"
              style={{ width: "100%", marginTop: 7 }}
            />
          </label>

          <label>
            <span className="muted">Slug / Endpoint</span>
            <input
              className="input"
              value={slug}
              onChange={(e) => setSlug(e.target.value)}
              placeholder="tiktok-downloader"
              style={{ width: "100%", marginTop: 7 }}
            />
            <p className="muted" style={{ fontSize: 12 }}>
              Endpoint: /api/{slug || "nama-api"}
            </p>
          </label>

          <label>
            <span className="muted">Deskripsi</span>
            <textarea
              className="input"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Deskripsi API..."
              rows={3}
              style={{ width: "100%", marginTop: 7 }}
            />
          </label>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))",
              gap: 12,
            }}
          >
            <label>
              <span className="muted">Required tier</span>
              <select
                className="input"
                value={tier}
                onChange={(e) => setTier(e.target.value)}
                style={{ width: "100%", marginTop: 7 }}
              >
                <option value="free">Free</option>
                <option value="premium">Premium</option>
                <option value="pro">Pro</option>
              </select>
            </label>

            <label>
              <span className="muted">Daily limit</span>
              <input
                className="input"
                type="number"
                min="0"
                value={dailyLimit}
                onChange={(e) => setDailyLimit(e.target.value)}
                style={{ width: "100%", marginTop: 7 }}
              />
              <p className="muted" style={{ fontSize: 11 }}>
                Kosongkan jika tidak dibatasi.
              </p>
            </label>

            <label>
              <span className="muted">Cooldown (detik)</span>
              <input
                className="input"
                type="number"
                min="0"
                value={cooldown}
                onChange={(e) => setCooldown(e.target.value)}
                style={{ width: "100%", marginTop: 7 }}
              />
            </label>
          </div>
        </div>
      </div>

      <div className="panel" style={{ padding: 22 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 12,
            flexWrap: "wrap",
          }}
        >
          <div>
            <h2>JavaScript Code Editor</h2>
            <p className="muted">
              Tulis kode endpoint API kamu di bawah.
            </p>
          </div>

          <span className="tag">JAVASCRIPT</span>
        </div>

        <textarea
          value={code}
          onChange={(e) => setCode(e.target.value)}
          spellCheck={false}
          placeholder={`export async function GET(request) {
  return Response.json({
    status: true,
    message: "Chalxz API"
  });
}`}
          style={{
            width: "100%",
            minHeight: 380,
            marginTop: 18,
            padding: 18,
            resize: "vertical",
            borderRadius: 12,
            border: "1px solid rgba(167,139,250,.3)",
            background: "#100d1b",
            color: "#d8ccff",
            fontFamily: "monospace",
            fontSize: 13,
            lineHeight: 1.7,
            outline: "none",
            tabSize: 2,
          }}
        />
      </div>

      <div className="panel" style={{ padding: 22 }}>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <div>
            <h2>JSON Response Preview</h2>
            <p className="muted">
              Deteksi otomatis berdasarkan pola kode statis.
            </p>
          </div>

          <span className="tag">
            {detection.detected
              ? detection.valid
                ? "JSON TERDETEKSI"
                : "POLA TERDETEKSI"
              : "BELUM TERDETEKSI"}
          </span>
        </div>

        {detection.valid ? (
          <pre
            style={{
              background: "#100d1b",
              padding: 18,
              borderRadius: 12,
              overflowX: "auto",
              color: "#a7f3d0",
              fontSize: 13,
              marginTop: 16,
            }}
          >
            {JSON.stringify(detection.data, null, 2)}
          </pre>
        ) : (
          <div
            style={{
              padding: 18,
              borderRadius: 12,
              background: "#100d1b",
              marginTop: 16,
            }}
          >
            <p className="muted">
              {detection.detected
                ? "Pola response ditemukan, tetapi objeknya bukan JSON literal valid. Gunakan format JSON dengan tanda kutip ganda untuk preview."
                : "Belum menemukan pola response JSON yang dapat dideteksi."}
            </p>
          </div>
        )}
      </div>

      {message && (
        <div className="panel" style={{ padding: 16 }}>
          <p>{message}</p>
        </div>
      )}

      <button
        className="button"
        type="button"
        disabled={loading}
        onClick={saveApi}
      >
        {loading ? "Menyimpan API..." : "Simpan API ke GitHub"}
      </button>
    </div>
  );
}
