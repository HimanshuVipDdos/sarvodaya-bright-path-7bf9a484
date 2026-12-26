import { createClient } from "@supabase/supabase-js";
import crypto from "node:crypto";

const SUPABASE_URL = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error("Missing VITE_SUPABASE_URL/SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

const DRY_RUN = process.argv.includes("--dry-run");
const BUCKET = "public-assets";
const supabase = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false },
});

const TARGETS = [
  { table: "hero_slides", col: "image_url", idCol: "id" },
  { table: "batches", col: "thumbnail_url", idCol: "id" },
  { table: "faculty", col: "photo_url", idCol: "id" },
  { table: "results", col: "photo_url", idCol: "id" },
];

async function ensureBucket() {
  if (DRY_RUN) return;
  const { data: buckets, error } = await supabase.storage.listBuckets();
  if (error) throw error;
  if (!buckets?.some((b) => b.name === BUCKET)) {
    const { error: createErr } = await supabase.storage.createBucket(BUCKET, {
      public: true,
    });
    if (createErr && !String(createErr.message).toLowerCase().includes("already exists")) {
      throw createErr;
    }
    console.log(`Created public bucket: ${BUCKET}`);
  }
}

function parseDataUrl(dataUrl) {
  const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s.exec(dataUrl.trim());
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const extMap = {
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/gif": "gif",
    "image/svg+xml": "svg",
  };
  const ext = extMap[mime] || "jpg";
  const buffer = Buffer.from(match[2], "base64");
  return { mime, ext, buffer };
}

async function run() {
  await ensureBucket();
  let totalFound = 0;
  let totalMigrated = 0;
  let totalBytes = 0;

  for (const t of TARGETS) {
    const { data: rows, error } = await supabase
      .from(t.table)
      .select(`${t.idCol}, ${t.col}`);
    if (error) {
      console.warn(`Skipping ${t.table}.${t.col}: ${error.message}`);
      continue;
    }

    const base64Rows = (rows || []).filter(
      (r) => typeof r[t.col] === "string" && r[t.col].trim().startsWith("data:image/"),
    );
    if (base64Rows.length === 0) {
      console.log(`${t.table}.${t.col}: 0 base64 images`);
      continue;
    }

    console.log(`${t.table}.${t.col}: found ${base64Rows.length} base64 images`);
    for (const row of base64Rows) {
      totalFound += 1;
      const parsed = parseDataUrl(row[t.col]);
      if (!parsed) {
        console.warn(`  Invalid data URL on ${t.table} id=${row[t.idCol]}`);
        continue;
      }
      totalBytes += parsed.buffer.length;
      const hash = crypto.createHash("sha1").update(parsed.buffer).digest("hex").slice(0, 12);
      const path = `${t.table}/${row[t.idCol]}-${hash}.${parsed.ext}`;

      if (DRY_RUN) {
        console.log(`  [DRY RUN] Would upload ${path} (${Math.round(parsed.buffer.length / 1024)} KB)`);
        continue;
      }

      const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, parsed.buffer, {
        contentType: parsed.mime,
        cacheControl: "31536000",
        upsert: true,
      });
      if (upErr) {
        console.error(`  Upload failed for ${path}: ${upErr.message}`);
        continue;
      }

      const { data: pub } = supabase.storage.from(BUCKET).getPublicUrl(path);
      const publicUrl = pub.publicUrl;

      const { error: updErr } = await supabase
        .from(t.table)
        .update({ [t.col]: publicUrl })
        .eq(t.idCol, row[t.idCol]);
      if (updErr) {
        console.error(`  DB update failed for ${t.table} id=${row[t.idCol]}: ${updErr.message}`);
        continue;
      }

      totalMigrated += 1;
      console.log(`  Migrated ${t.table} id=${row[t.idCol]} -> ${publicUrl}`);
    }
  }

  console.log(
    `\nSummary (${DRY_RUN ? "DRY RUN" : "LIVE"}): found=${totalFound}, migrated=${totalMigrated}, total_size=${Math.round(totalBytes / 1024)} KB`,
  );
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
