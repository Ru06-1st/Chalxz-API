
"use client";

import { useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { parse } from "@babel/parser";

type Tier = "free" | "premium" | "pro";

type DetectionResult = {
  detected: boolean;
  preview: string | null;
  message: string;
  dynamic: boolean;
};

const MAX_CODE_SIZE = 500 * 1024;

function detectJson(code: string): DetectionResult {
  if (!code.trim()) {
    return {
      detected: false,
      preview: null,
      message: "Tulis kode JavaScript untuk mendeteksi response JSON.",
      dynamic: false,
    };
  }

  let ast: any;

  try {
    ast = parse(code, {
      sourceType: "unambiguous",
      plugins: ["jsx"],
      errorRecovery: false,
    });
  } catch (error) {
    return {
      detected: false,
      preview: null,
      message:
        error instanceof Error
          ? `Sintaks JavaScript tidak valid: ${error.message}`
          : "Sintaks JavaScript tidak valid.",
      dynamic: false,
    };
  }

  const candidates: any[] = [];

  function getPropertyName(node: any): string | null {
    if (!node) return null;

    if (!node.computed && node.property?.type === "Identifier") {
      return node.property.name;
    }

    if (node.computed && node.property?.type === "StringLiteral") {
      return node.property.value;
    }

    return null;
  }

  function isJsonCall(node: any): boolean {
    if (node?.type !== "CallExpression") return false;

    const callee = node.callee;

    if (callee?.type !== "MemberExpression") return false;

    const property = getPropertyName(callee);

    if (property === "stringify") {
      return (
        callee.object?.type === "Identifier" &&
        callee.object.name === "JSON"
      );
    }

    if (property !== "json") return false;

    const object = callee.object;

    if (object?.type === "Identifier") {
      return ["NextResponse", "Response", "res", "response"].includes(
        object.name
      );
    }

    // Mendukung pola: res.status(200).json({...})
    if (object?.type === "CallExpression") {
      return true;
    }

    return false;
  }

  function walk(node: any) {
    if (!node || typeof node !== "object") return;

    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }

    if (isJsonCall(node) && node.arguments?.length > 0) {
      candidates.push(node);
    }

    for (const [key, value] of Object.entries(node)) {
      if (
        key === "loc" ||
        key === "start" ||
        key === "end" ||
        key === "extra" ||
        key === "comments" ||
        key === "tokens"
      ) {
        continue;
      }

      if (value && typeof value === "object") {
        walk(value);
      }
    }
  }

  walk(ast);

  if (candidates.length === 0) {
    return {
      detected: false,
      preview: null,
      message:
        "Belum ditemukan response JSON. Gunakan res.json(), Response.json(), NextResponse.json(), atau JSON.stringify().",
      dynamic: false,
    };
  }

  candidates.sort(
    (a, b) => (a.start ?? 0) - (b.start ?? 0)
  );

  const responseCall = candidates[0];
  const expression = responseCall.arguments[0];

  let hasDynamicValue = false;

  function dynamicValue(node: any): string {
    hasDynamicValue = true;

    if (!node) return "[Nilai dinamis]";

    const source = code.slice(node.start, node.end).trim();

    return source
      ? `[Dynamic: ${source.slice(0, 80)}]`
      : "[Nilai dinamis]";
  }

  function getKey(property: any): string {
    const key = property.key;

    if (!property.computed) {
      if (key?.type === "Identifier") return key.name;
      if (key?.type === "StringLiteral") return key.value;
      if (key?.type === "NumericLiteral") return String(key.value);
    }

    if (key?.type === "StringLiteral") return key.value;
    if (key?.type === "NumericLiteral") return String(key.value);

    return dynamicValue(key);
  }

  function convertNode(node: any): any {
    if (!node) return "[Nilai kosong]";

    switch (node.type) {
      case "ObjectExpression": {
        const result: Record<string, any> = {};

        for (const property of node.properties) {
          if (property.type === "SpreadElement") {
            result["...spread"] = dynamicValue(property.argument);
            continue;
          }

          if (property.type === "ObjectMethod") {
            result[getKey(property)] = "[Method]";
            hasDynamicValue = true;
            continue;
          }

          if (property.type !== "ObjectProperty") continue;

          const key = getKey(property);

          result[key] = convertNode(property.value);
        }

        return result;
      }

      case "ArrayExpression":
        return node.elements.map((item: any) =>
          item ? convertNode(item) : null
        );

      case "StringLiteral":
        return node.value;

      case "NumericLiteral":
        return node.value;

      case "BooleanLiteral":
        return node.value;

      case "NullLiteral":
        return null;

      case "BigIntLiteral":
        return `[BigInt: ${node.value}]`;

      case "TemplateLiteral": {
        if (node.expressions.length === 0) {
          return node.quasis
            .map((item: any) => item.value.cooked ?? item.value.raw)
            .join("");
        }

        return dynamicValue(node);
      }

      case "UnaryExpression": {
        if (
          node.operator === "-" &&
          node.argument?.type === "NumericLiteral"
        ) {
          return -node.argument.value;
        }

        if (
          node.operator === "+" &&
          node.argument?.type === "NumericLiteral"
        ) {
          return node.argument.value;
        }

        if (
          node.operator === "!" &&
          node.argument?.type === "BooleanLiteral"
        ) {
          return !node.argument.value;
        }

        return dynamicValue(node);
      }

      case "Identifier":
      case "CallExpression":
      case "MemberExpression":
      case "BinaryExpression":
      case "LogicalExpression":
      case "ConditionalExpression":
      case "AwaitExpression":
      case "ArrowFunctionExpression":
      case "FunctionExpression":
      case "NewExpression":
      case "OptionalCallExpression":
        return dynamicValue(node);

      default:
        return dynamicValue(node);
    }
  }

  try {
    let previewData: any;

    if (
      expression.type === "ObjectExpression" ||
      expression.type === "ArrayExpression"
    ) {
      previewData = convertNode(expression);
    } else if (
      responseCall.callee?.property?.name === "stringify" &&
      expression.type === "StringLiteral"
    ) {
      try {
        previewData = JSON.parse(expression.value);
      } catch {
        previewData = expression.value;
      }
    } else {
      previewData = convertNode(expression);
    }

    return {
      detected: true,
      preview: JSON.stringify(previewData, null, 2),
      dynamic: hasDynamicValue,
      message: hasDynamicValue
        ? "Response JSON berhasil dideteksi. Nilai dinamis ditampilkan sebagai placeholder dan tidak dieksekusi."
        : "JSON statis berhasil dideteksi.",
    };
  } catch {
    return {
      detected: true,
      preview: null,
      dynamic: true,
      message:
        "Response JSON ditemukan, tetapi struktur tersebut belum bisa dibuatkan preview.",
    };
  }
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
    message: "API berhasil dijalankan",
    timestamp: Date.now(),
    user: {
      name: "Guest",
      premium: false
    }
  });
}`
  );

  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);

  const detection = useMemo(() => detectJson(code), [code]);

  const codeSize = useMemo(
    () => new TextEncoder().encode(code).length,
    [code]
  );

  function updateName(value: string) {
    setName(value);

    if (!slug || slug === slugify(name)) {
      setSlug(slugify(value));
    }
  }

  async function saveApi(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    setMessage("");
    setIsError(false);

    if (codeSize > MAX_CODE_SIZE) {
      setIsError(true);
      setMessage("Ukuran kode melebihi batas maksimal 500 KB.");
      return;
    }

    if (!name.trim() || !slug.trim() || !code.trim()) {
      setIsError(true);
      setMessage("Nama, slug, dan kode API wajib diisi.");
      return;
    }

    setSaving(true);

    try {
      const response = await fetch("/api/admin/apis", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          name: name.trim(),
          slug: slug.trim().toLowerCase(),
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
          {codeSize.toLocaleString()} byte · Maksimal 500 KB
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

        {detection.dynamic && (
          <p className="muted" style={{ fontSize: 12, marginTop: 12 }}>
            * Preview hanya menunjukkan struktur JSON. Nilai dinamis
            tidak dijalankan atau dihitung.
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
          disabled={saving || codeSize > MAX_CODE_SIZE}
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
