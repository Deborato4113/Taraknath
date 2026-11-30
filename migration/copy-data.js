// One-time copy: MySQL (Aiven) -> PostgreSQL (Neon).
//
//   MYSQL_URL="mysql://user:pass@host:port/db?ssl-mode=REQUIRED"
//   PG_URL="postgresql://user:pass@host/db?sslmode=require"
//   node copy-data.js --dry-run     (does everything, then rolls back)
//   node copy-data.js               (the real copy)
//
// Safety:
//  * MySQL is only READ. Nothing is ever written to or deleted from it.
//  * The whole copy runs in ONE Postgres transaction: if anything fails,
//    Postgres is left exactly as it was (empty).
//  * It refuses to run if any target table already has rows.
//  * Row counts and money totals are compared at the end and the copy is
//    rolled back if they differ.
//  * Emails are lowercased (Postgres compares text case-sensitively, the
//    app now always uses lowercase). Two accounts that differ only by case
//    stop the copy BEFORE anything is written, so you can decide.

const mysql = require("mysql2/promise");
const { Client } = require("pg");

const DRY = process.argv.includes("--dry-run");

// Parents before children, so foreign keys are satisfied.
const TABLES = [
  "users",
  "categories",
  "coupons",
  "newsletter_subscribers",
  "verification_tokens",
  "accounts",
  "sessions",
  "addresses",
  "products",
  "product_images",
  "reviews",
  "cart_items",
  "wishlist_items",
  "quote_requests",
  "quote_request_items",
  "orders",
  "order_items",
  "payments",
];

const LOWERCASE = { users: ["email"], newsletter_subscribers: ["email"] };
const BATCH = 200;

function die(msg) {
  console.error("\n✖ " + msg + "\n");
  process.exit(1);
}

function mysqlConfig(raw) {
  let u;
  try { u = new URL(raw); } catch { die("MYSQL_URL is not a valid URL."); }
  const needsSsl = u.searchParams.has("ssl-mode") || u.searchParams.has("ssl") || /aivencloud\.com$/.test(u.hostname);
  return {
    host: u.hostname,
    port: Number(u.port || 3306),
    user: decodeURIComponent(u.username),
    password: decodeURIComponent(u.password),
    database: decodeURIComponent(u.pathname.replace(/^\//, "")),
    // Prisma stores DATETIME as UTC. Read it as UTC, not as this PC's local time.
    timezone: "Z",
    dateStrings: false,
    decimalNumbers: false, // keep DECIMAL as exact strings
    // One-time copy of your own database: Aiven's CA isn't bundled with Node.
    ssl: needsSsl ? { rejectUnauthorized: false } : undefined,
  };
}

function convert(value, pgType) {
  if (value === null || value === undefined) return null;
  switch (pgType) {
    case "boolean":
      return Boolean(Number(value));
    case "timestamp without time zone":
    case "timestamp with time zone":
      // ISO string with Z; for "timestamp without time zone" Postgres keeps the
      // clock part as-is, which is the UTC time Prisma expects.
      return value instanceof Date ? value.toISOString() : String(value);
    case "integer":
    case "bigint":
    case "smallint":
      return Number(value);
    default:
      return Buffer.isBuffer(value) ? value.toString("utf8") : value;
  }
}

async function main() {
  if (!process.env.MYSQL_URL || !process.env.PG_URL) {
    die('Set MYSQL_URL and PG_URL first (see the comment at the top of this file).');
  }

  const my = await mysql.createConnection(mysqlConfig(process.env.MYSQL_URL)).catch((e) =>
    die("Can't connect to MySQL: " + e.message + "\n  (Is the Aiven service Running, and does it allow your IP?)")
  );
  const pg = new Client({ connectionString: process.env.PG_URL });
  await pg.connect().catch((e) => die("Can't connect to PostgreSQL: " + e.message));
  console.log(`Connected. Mode: ${DRY ? "DRY RUN (will roll back)" : "REAL COPY"}\n`);

  // ── 1. Source tables present? ────────────────────────────────────────
  const [srcRows] = await my.query("SELECT table_name AS t FROM information_schema.tables WHERE table_schema = DATABASE()");
  const srcTables = new Set(srcRows.map((r) => r.t || r.T || r.TABLE_NAME));
  const unknown = [...srcTables].filter((t) => !TABLES.includes(t) && t !== "_prisma_migrations");
  if (unknown.length) console.log("Note: these MySQL tables are NOT copied: " + unknown.join(", ") + "\n");

  // ── 2. Target tables present and empty? ──────────────────────────────
  const meta = {};
  for (const t of TABLES) {
    const { rows } = await pg.query(
      "SELECT column_name, data_type FROM information_schema.columns WHERE table_schema = 'public' AND table_name = $1 ORDER BY ordinal_position",
      [t]
    );
    if (!rows.length) die(`PostgreSQL has no table "${t}". Run "npx prisma db push" against Neon first.`);
    meta[t] = rows;
    const { rows: c } = await pg.query(`SELECT COUNT(*)::int AS n FROM "${t}"`);
    if (c[0].n > 0) die(`PostgreSQL table "${t}" already has ${c[0].n} rows. The target must be empty.`);
  }

  // ── 3. Read everything from MySQL ────────────────────────────────────
  const data = {};
  for (const t of TABLES) {
    if (!srcTables.has(t)) { data[t] = []; console.log(`  (MySQL has no "${t}" - treating as empty)`); continue; }
    const [rows] = await my.query(`SELECT * FROM \`${t}\``);
    data[t] = rows;
  }

  // ── 4. Lowercase emails; stop on case-only duplicates ────────────────
  for (const [t, cols] of Object.entries(LOWERCASE)) {
    for (const col of cols) {
      const seen = new Map();
      for (const r of data[t]) {
        if (r[col] == null) continue;
        const k = String(r[col]).trim().toLowerCase();
        if (seen.has(k)) {
          die(
            `Two rows in "${t}" have the same ${col} apart from upper/lower case:\n    ${seen.get(k)}\n    ${r[col]}\n` +
            "  Merge or delete one of them in MySQL (or tell Claude), then run this again. Nothing was written."
          );
        }
        seen.set(k, r[col]);
      }
      for (const r of data[t]) if (r[col] != null) r[col] = String(r[col]).trim().toLowerCase();
    }
  }

  // ── 5. Write, all in one transaction ─────────────────────────────────
  await pg.query("BEGIN");
  try {
    for (const t of TABLES) {
      const rows = data[t];
      if (!rows.length) { console.log(`  ${t.padEnd(24)} 0 rows`); continue; }

      const targetCols = meta[t];
      const srcCols = Object.keys(rows[0]);
      const cols = targetCols.filter((c) => srcCols.includes(c.column_name));
      const dropped = srcCols.filter((c) => !targetCols.some((x) => x.column_name === c));
      if (dropped.length) console.log(`  (${t}: MySQL columns not in Postgres, skipped: ${dropped.join(", ")})`);

      const colSql = cols.map((c) => `"${c.column_name}"`).join(", ");
      for (let i = 0; i < rows.length; i += BATCH) {
        const chunk = rows.slice(i, i + BATCH);
        const params = [];
        const tuples = chunk.map((r) => {
          const ph = cols.map((c) => {
            params.push(convert(r[c.column_name], c.data_type));
            return `$${params.length}`;
          });
          return `(${ph.join(", ")})`;
        });
        await pg.query(`INSERT INTO "${t}" (${colSql}) VALUES ${tuples.join(", ")}`, params);
      }
      console.log(`  ${t.padEnd(24)} ${rows.length} rows copied`);
    }

    // ── 6. Verify before committing ────────────────────────────────────
    console.log("\nChecking the copy...");
    let bad = 0;
    for (const t of TABLES) {
      const { rows } = await pg.query(`SELECT COUNT(*)::int AS n FROM "${t}"`);
      const ok = rows[0].n === data[t].length;
      if (!ok) { bad++; console.log(`  ✖ ${t}: MySQL ${data[t].length} vs Postgres ${rows[0].n}`); }
    }
    const money = [
      ["orders", "total"], ["orders", "subtotal"], ["order_items", "price"], ["payments", "amount"], ["products", "price"],
    ];
    for (const [t, c] of money) {
      if (!data[t].length || !meta[t].some((m) => m.column_name === c)) continue;
      const srcSum = data[t].reduce((a, r) => a + (r[c] == null ? 0 : Math.round(Number(r[c]) * 100)), 0);
      const { rows } = await pg.query(`SELECT COALESCE(SUM(ROUND("${c}" * 100)), 0)::bigint AS s FROM "${t}"`);
      const ok = String(rows[0].s) === String(srcSum);
      if (!ok) bad++;
      console.log(`  ${ok ? "✔" : "✖"} ${t}.${c} total: MySQL ${(srcSum / 100).toFixed(2)} vs Postgres ${(Number(rows[0].s) / 100).toFixed(2)}`);
    }
    for (const [t, c] of [["orders", "createdAt"], ["users", "createdAt"]]) {
      if (!data[t].length) continue;
      const srcMax = new Date(Math.max(...data[t].map((r) => new Date(r[c]).getTime()))).toISOString();
      const { rows } = await pg.query(`SELECT to_char(MAX("${c}"), 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS m FROM "${t}"`);
      const ok = rows[0].m === srcMax;
      if (!ok) bad++;
      console.log(`  ${ok ? "✔" : "✖"} ${t}.${c} newest: MySQL ${srcMax} vs Postgres ${rows[0].m}`);
    }
    if (bad) throw new Error(`${bad} check(s) failed`);
    console.log("  ✔ all row counts match");

    if (DRY) {
      await pg.query("ROLLBACK");
      console.log("\nDRY RUN finished: everything checked out and was rolled back. Postgres is still empty.\nRun again without --dry-run to copy for real.");
    } else {
      await pg.query("COMMIT");
      console.log("\n✔ DONE. The data is now in PostgreSQL.");
    }
  } catch (e) {
    await pg.query("ROLLBACK").catch(() => {});
    die("Copy failed and was rolled back (Postgres is unchanged): " + e.message);
  } finally {
    await my.end().catch(() => {});
    await pg.end().catch(() => {});
  }
}

main().catch((e) => die(e.stack || e.message));
