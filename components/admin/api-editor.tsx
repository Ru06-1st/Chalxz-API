
function detectJson(code: string) {
  const patterns = [
    /(?:NextResponse|Response)\.json\s*\(/,
    /\b(?:res|response)\.json\s*\(/,
    /\bJSON\.stringify\s*\(/,
  ];

  let start = -1;

  for (const pattern of patterns) {
    const match = pattern.exec(code);

    if (match && (start === -1 || match.index < start)) {
      start = match.index + match[0].length;
    }
  }

  if (start === -1) {
    return {
      detected: false,
      preview: null,
      message: "Belum ditemukan pola response JSON.",
    };
  }

  // Cari object pertama setelah pemanggilan response.
  const objectStart = code.indexOf("{", start);

  if (objectStart === -1) {
    return {
      detected: true,
      preview: null,
      message: "Response ditemukan, tetapi object JSON tidak ditemukan.",
    };
  }

  let depth = 0;
  let quote = "";
  let escaped = false;
  let objectEnd = -1;

  for (let i = objectStart; i < code.length; i++) {
    const char = code[i];

    if (quote) {
      if (escaped) {
        escaped = false;
      } else if (char === "\\") {
        escaped = true;
      } else if (char === quote) {
        quote = "";
      }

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
        objectEnd = i;
        break;
      }
    }
  }

  if (objectEnd === -1) {
    return {
      detected: true,
      preview: null,
      message: "Object response belum lengkap.",
    };
  }

  const expression = code.slice(objectStart, objectEnd + 1);

  try {
    const parsed = JSON.parse(expression);

    return {
      detected: true,
      preview: JSON.stringify(parsed, null, 2),
      message: "JSON statis berhasil dideteksi.",
    };
  } catch {
    // Tidak menjalankan JavaScript.
    // Hanya memberikan informasi bahwa response dinamis ditemukan.
    return {
      detected: true,
      preview: JSON.stringify({
        _preview: "Simulasi struktur response",
        _note: "Nilai dinamis ditampilkan sebagai placeholder.",
      }, null, 2),
      message:
        "Response JSON terdeteksi. Beberapa nilai bersifat dinamis dan belum dievaluasi.",
    };
  }
}
