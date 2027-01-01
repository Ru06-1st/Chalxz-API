
"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

type Tier = "free" | "premium" | "pro";

function detectJson(code: string) {
  const patterns = [
    /(?:NextResponse|Response)\.json\s*\(\s*(\{[\s\S]*?\})\s*\)/,
    /\b(?:res|response)\.json\s*\(\s*(\{[\s\S]*?\})\s*\)/,
    /\bJSON\.stringify\s*\(\s*(\{[\s\S]*?\})\s*\)/,
  ];

  for (const pattern of patterns) {
    const match = code.match(pattern);

    if (!match?.[1]) continue;

    const expression = match[1];

    try {
      return {
        detected: true,
        preview: JSON.stringify(JSON.parse(expression), null, 2),
        message: "JSON statis berhasil dideteksi.",
      };
    } catch {
      return {
        detected: true,
        preview: null,
        message:
          "Pola response JSON ditemukan, tetapi ekspresinya menggunakan sintaks JavaScript atau nilai dinamis sehingga belum bisa dipreview otomatis.",
      };
    }
  }

  return {
    detected: false,
    preview: null,
    message: "Belum ditemukan pola response JSON yang dikenali.",
  };
}

export default function ApiEditor() {
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [description, setDescription] = useState("");
  const [tier, setTier] = useState<Tier>("free");
  const [dailyLimit, setDailyLimit] = useState("100");
  const [cooldown, setCooldown] = useState("0");
  const [code, setCode] = useState(
    `export default async function handler(req, res) {
  return res.status(200).json({
    success: true,
    creator: "Chalxz",
    message: "API berhasil dijalankan"
  });
}`
  );
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  const detection = useMemo(() => detectJson(code), [code]);

  function updateName(value: string) {
    setName(value);

    if (!slug || slug === slugify(name)) {
      setSlug(slugify(value));
    }
  }

  async function saveApi(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setIsError(false);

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
          daily_limit: dailyLimit,
          cooldown_seconds: cooldown,
          code,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Gagal menyimpan API.");
      }

      setMessage(
        `${result.message} GitHub: ${result.github_path}`
      );
    } catch (error) {
      setIsError(true);
      setMessage(
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={saveApi}>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))",
          gap: 16,
          marginTop: 24,
        }}
      >
        <label>
          <span className="muted">Nama API</span>
          <input
            className="input"
            value={name}
            onChange={(event) => updateName(event.target.value)}
            placeholder="Contoh: TikTok Downloader"
            required
            style={{ width: "100%", marginTop: 7 }}
          />
        </label>

        <label>
          <span className="muted">Slug / Endpoint</span>
          <input
            className="input"
            value={slug}
            onChange={(event) =>
              setSlug(event.target.value.toLowerCase())
            }
            placeholder="tiktok-downloader"
            pattern="[a-z0-9-]+"
            required
            style={{ width: "100%", marginTop: 7 }}
          />
        </label>
      </div>

      <label style={{ display: "block", marginTop: 16 }}>
        <span className="muted">Deskripsi</span>
        <textarea
          className="input"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
          placeholder="Jelaskan fungsi API..."
          rows={3}
          style={{
            width: "100%",
            marginTop: 7,
            resize: "vertical",
          }}
        />
      </label>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))",
          gap: 16,
          marginTop: 16,
        }}
      >
        <label>
          <span className="muted">Required tier</span>
          <select
            className="input"
            value={tier}
            onChange={(event) => setTier(event.target.value as Tier)}
            style={{ width: "100%", marginTop: 7 }}
          >
            <option value="free">Free</option>
            <option value="premium">Premium</option>
            <option value="pro">Pro</option>
          </select>
        </label>

        <label>
          <span className="muted">Daily limit (0 = unlimited)</span>
          <input
            className="input"
            type="number"
            min="0"
            step="1"
            value={dailyLimit}
            onChange={(event) => setDailyLimit(event.target.value)}
            style={{ width: "100%", marginTop: 7 }}
          />
        </label>

        <label>
          <span className="muted">Cooldown (detik)</span>
          <input
            className="input"
            type="number"
            min="0"
            step="1"
            value={cooldown}
            onChange={(event) => setCooldown(event.target.value)}
            style={{ width: "100%", marginTop: 7 }}
          />
        </label>
      </div>

      <div style={{ marginTop: 28 }}>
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
            <h2>JavaScript Editor</h2>
            <p className="muted">
              Tulis kode endpoint API kamu di bawah ini.
            </p>
          </div>

          <span className="tag">JAVASCRIPT</span>
        </div>

        <textarea
          value={code}
          onChange={(event) => setCode(event.target.value)}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          aria-label="JavaScript API code editor"
          style={{
            width: "100%",
            minHeight: 420,
            marginTop: 14,
            padding: 18,
            resize: "vertical",
            border: "1px solid rgba(167,139,250,.25)",
            borderRadius: 14,
            background: "#100d1c",
            color: "#e9ddff",
            fontFamily: "monospace",
            fontSize: 13,
            lineHeight: 1.7,
            tabSize: 2,
            outline: "none",
          }}
        />
        <p className="muted" style={{ fontSize: 12 }}>
          {code.length.toLocaleString()} karakter · Maksimal 500 KB
        </p>
      </div>

      <div
        className="panel"
        style={{ padding: 18, marginTop: 20 }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
            flexWrap: "wrap",
          }}
        >
          <h2>JSON Response Detector</h2>
          <span className="tag">
            {detection.detected ? "Terdeteksi" : "Belum terdeteksi"}
          </span>
        </div>

        <p className="muted" style={{ marginTop: 10 }}>
          {detection.message}
        </p>

        {detection.preview && (
          <pre
            style={{
              overflowX: "auto",
              whiteSpace: "pre-wrap",
              overflowWrap: "anywhere",
              padding: 16,
              borderRadius: 12,
              background: "#100d1c",
              color: "#c4b5fd",
              fontSize: 13,
              marginTop: 14,
            }}
          >
            {detection.preview}
          </pre>
        )}

        {!detection.preview && detection.detected && (
          <p className="muted" style={{ fontSize: 13 }}>
            Contoh: gunakan object JSON statis dengan key dan string
            yang ditulis menggunakan tanda kutip ganda agar dapat
            dipreview otomatis.
          </p>
        )}
      </div>

      {message && (
        <div
          className="panel"
          role="status"
          style={{
            padding: 15,
            marginTop: 18,
            borderColor: isError
              ? "rgba(239,68,68,.4)"
              : "rgba(34,197,94,.35)",
          }}
        >
          <p>{message}</p>
        </div>
      )}

      <div
        style={{
          display: "flex",
          gap: 12,
          flexWrap: "wrap",
          marginTop: 22,
        }}
      >
        <button
          type="submit"
          className="button"
          disabled={saving}
        >
          {saving ? "Menyimpan..." : "Simpan API ke GitHub"}
        </button>

        <Link className="button secondary" href="/admin/apis">
          Kembali
        </Link>
      </div>
    </form>
  );
}

function slugify(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
