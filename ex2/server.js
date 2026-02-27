"use strict";
require("dotenv").config();
const express = require("express");
const cors    = require("cors");
const sql     = require("mssql");
const path    = require("path");
const dns     = require("dns").promises;
const net     = require("net");

const app  = express();
const PORT = process.env.PORT || 3000;

const DB_HOST     = process.env.DB_HOST     || "salarysql58";
const DB_INSTANCE = process.env.DB_INSTANCE || "SQL2017RESEARCH";
const DB_PORT     = process.env.DB_PORT ? parseInt(process.env.DB_PORT) : null;

const dbConfig = DB_PORT
  ? {
      server:   DB_HOST,
      port:     DB_PORT,
      database: process.env.DB_NAME     || "Salutary",
      user:     process.env.DB_USER     || "CompReadOnly",
      password: process.env.DB_PASSWORD || "",
      options: {
        encrypt:                false,
        trustServerCertificate: true,
        enableArithAbort:       true,
        connectTimeout:         30000,
        requestTimeout:         30000,
      },
      pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
    }
  : {
      server:   DB_HOST,
      database: process.env.DB_NAME     || "Salutary",
      user:     process.env.DB_USER     || "CompReadOnly",
      password: process.env.DB_PASSWORD || "",
      options: {
        encrypt:                false,
        trustServerCertificate: true,
        instanceName:           DB_INSTANCE,
        enableArithAbort:       true,
        connectTimeout:         30000,
        requestTimeout:         30000,
      },
      pool: { max: 10, min: 0, idleTimeoutMillis: 30000 },
    };

/* ── DEBUG HELPERS ── */
function log(tag, msg) { console.log(`[${new Date().toISOString()}] [${tag}] ${msg}`); }

async function debugDns(hostname) {
  log("DNS", `Resolving "${hostname}" ...`);
  try {
    const addrs = await dns.lookup(hostname, { all: true });
    addrs.forEach(a => log("DNS", `  ok ${a.address}  (IPv${a.family})`));
    return addrs;
  } catch (err) { log("DNS", `  FAILED: ${err.message}`); return []; }
}

function tcpProbe(host, port, timeoutMs = 5000) {
  return new Promise(resolve => {
    const sock = new net.Socket();
    const done = (ok, msg) => { sock.destroy(); resolve({ ok, msg }); };
    sock.setTimeout(timeoutMs);
    sock.on("connect", () => done(true, "OPEN"));
    sock.on("timeout", () => done(false, `TIMEOUT after ${timeoutMs}ms`));
    sock.on("error",   e  => done(false, e.message));
    sock.connect(port, host);
  });
}

async function runDiagnostics() {
  console.log("\n" + "=".repeat(70));
  log("DIAG", `Mode   : ${DB_PORT ? `Static port (DB_PORT=${DB_PORT})` : "Named instance (SQL Browser)"}`);
  log("DIAG", `Target : ${DB_HOST}\\${DB_INSTANCE} / ${dbConfig.database}`);
  log("DIAG", `User   : ${dbConfig.user}`);
  const addrs = await debugDns(DB_HOST);
  const ip    = addrs.length ? addrs[0].address : DB_HOST;
  const probe = await tcpProbe(ip, DB_PORT || 1433);
  log("TCP",  `  Port ${DB_PORT || 1433}: ${probe.ok ? "OPEN" : probe.msg}`);
  console.log("=".repeat(70) + "\n");
}

/* ── POOL ── */
let pool;
async function getPool() {
  if (!pool) {
    const mode = DB_PORT ? `${DB_HOST}:${DB_PORT}` : `${DB_HOST}\\${DB_INSTANCE}`;
    log("DB", `Connecting to ${mode} / ${dbConfig.database} ...`);
    const t0 = Date.now();
    try {
      pool = await sql.connect(dbConfig);
      log("DB", `Connected in ${Date.now() - t0}ms`);
    } catch (err) {
      log("DB", `FAILED after ${Date.now() - t0}ms — ${err.message}`);
      pool = null; throw err;
    }
  }
  return pool;
}

/* ── ALLOWED SORT COLUMNS ── */
const ALLOWED_SORT_COLS = new Set([
  "pid","full_name","work_email","job_function","job_start_date",
  "job_level","job_title","org_name","address1_city","address1_state","compensation",
]);

/* ── MIDDLEWARE ── */
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));

/* ── HEALTH ── */
app.get("/api/health", async (req, res) => {
  try {
    const p = await getPool();
    const r = await p.request().query("SELECT @@VERSION AS version");
    res.json({ status: "ok", db: dbConfig.database, version: r.recordset[0].version });
  } catch (err) { res.status(503).json({ status: "error", message: err.message }); }
});

/* ── DEBUG ENDPOINTS ── */
app.get("/api/debug/tables", async (req, res) => {
  try {
    const p = await getPool();
    const r = await p.request().query(
      "SELECT TABLE_SCHEMA, TABLE_NAME, TABLE_TYPE FROM INFORMATION_SCHEMA.TABLES ORDER BY TABLE_NAME"
    );
    res.json(r.recordset);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get("/api/debug/columns/:table", async (req, res) => {
  try {
    const p = await getPool();
    const r = await p.request()
      .input("tbl", sql.NVarChar(200), req.params.table)
      .query("SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE, CHARACTER_MAXIMUM_LENGTH FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME=@tbl ORDER BY ORDINAL_POSITION");
    res.json(r.recordset);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get("/api/debug/sample", async (req, res) => {
  try {
    const p = await getPool();
    const r = await p.request().query("SELECT TOP 3 * FROM [dbo].[tbl_contact]");
    res.json(r.recordset);
  } catch (err) { res.status(500).json({ error: err.message }); }
});

/* ── SEARCH
   UI field      → DB column
   contactID     → pid
   name          → full_name / first_name / last_name
   email         → work_email / personal_email
   jobFunction   → job_function   (was: department)
   jobLevel      → job_level      (was: salaryGrade)
   orgName       → org_name
   city          → address1_city
   state         → address1_state
   industry      → industry
── */
app.post("/api/contacts/search", async (req, res) => {
  try {
    const {
      contactID   = "",
      name        = "",
      email       = "",
      jobFunction = "",
      jobLevel    = "",
      orgName     = "",
      city        = "",
      state       = "",
      industry    = "",
      page        = 1,
      pageSize    = 10,
      sortCol     = "pid",
      sortDir     = "asc",
    } = req.body;

    const safeCol = ALLOWED_SORT_COLS.has(sortCol) ? sortCol : "pid";
    const safeDir = sortDir === "desc" ? "DESC" : "ASC";
    const size    = Math.min(Math.max(parseInt(pageSize) || 10, 1), 200);
    const offset  = (Math.max(parseInt(page) || 1, 1) - 1) * size;

    const p    = await getPool();
    const req2 = p.request();
    const cond = [];

    if (contactID.trim()) {
      cond.push("CAST(pid AS NVARCHAR(50)) LIKE '%' + @pid + '%'");
      req2.input("pid", sql.NVarChar(50), contactID.trim());
    }
    if (name.trim()) {
      cond.push("(full_name LIKE '%'+@name+'%' OR first_name LIKE '%'+@name+'%' OR last_name LIKE '%'+@name+'%')");
      req2.input("name", sql.NVarChar(200), name.trim());
    }
    if (email.trim()) {
      cond.push("(work_email LIKE '%'+@email+'%' OR personal_email LIKE '%'+@email+'%')");
      req2.input("email", sql.NVarChar(200), email.trim());
    }
    if (jobFunction.trim()) {
      cond.push("job_function = @jobFunction");
      req2.input("jobFunction", sql.NVarChar(255), jobFunction.trim());
    }
    if (jobLevel.trim()) {
      cond.push("job_level = @jobLevel");
      req2.input("jobLevel", sql.NVarChar(255), jobLevel.trim());
    }
    if (orgName.trim()) {
      cond.push("org_name LIKE '%'+@orgName+'%'");
      req2.input("orgName", sql.NVarChar(512), orgName.trim());
    }
    if (city.trim()) {
      cond.push("address1_city LIKE '%'+@city+'%'");
      req2.input("city", sql.NVarChar(512), city.trim());
    }
    if (state.trim()) {
      cond.push("address1_state = @state");
      req2.input("state", sql.VarChar(2), state.trim().toUpperCase().substring(0,2));
    }
    if (industry.trim()) {
      cond.push("industry LIKE '%'+@industry+'%'");
      req2.input("industry", sql.NVarChar(512), industry.trim());
    }

    const where = cond.length ? "WHERE " + cond.join(" AND ") : "";

    const countRes = await req2.query(`SELECT COUNT(*) AS total FROM [dbo].[tbl_contact] ${where}`);
    const total    = countRes.recordset[0].total;

    req2.input("offset", sql.Int, offset);
    req2.input("size",   sql.Int, size);

    const dataRes = await req2.query(`
      SELECT
        pid,
        ISNULL(full_name, LTRIM(ISNULL(first_name,'') + ' ' + ISNULL(last_name,''))) AS full_name,
        first_name,
        last_name,
        work_email,
        personal_email,
        phone_1_dd,
        phone_mobile,
        job_title,
        job_function,
        job_level,
        job_start_date,
        org_name,
        org_domain,
        address1_city,
        address1_state,
        compensation,
        industry,
        linkedin_url
      FROM [dbo].[tbl_contact]
      ${where}
      ORDER BY [${safeCol}] ${safeDir}
      OFFSET @offset ROWS FETCH NEXT @size ROWS ONLY
    `);

    res.json({ total, page: parseInt(page)||1, pageSize: size, data: dataRes.recordset });

  } catch (err) {
    console.error("[/api/contacts/search]", err.message);
    res.status(500).json({ error: "Query failed", detail: err.message });
  }
});

/* ── DROPDOWNS ── */
app.get("/api/contacts/departments", async (req, res) => {
  try {
    const p = await getPool();
    const r = await p.request().query(
      "SELECT DISTINCT job_function AS val FROM [dbo].[tbl_contact] WHERE job_function IS NOT NULL AND job_function<>'' ORDER BY job_function"
    );
    res.json(r.recordset.map(r => r.val));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get("/api/contacts/grades", async (req, res) => {
  try {
    const p = await getPool();
    const r = await p.request().query(
      "SELECT DISTINCT job_level AS val FROM [dbo].[tbl_contact] WHERE job_level IS NOT NULL AND job_level<>'' ORDER BY job_level"
    );
    res.json(r.recordset.map(r => r.val));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

app.get("/api/contacts/industries", async (req, res) => {
  try {
    const p = await getPool();
    const r = await p.request().query(
      "SELECT DISTINCT industry AS val FROM [dbo].[tbl_contact] WHERE industry IS NOT NULL AND industry<>'' ORDER BY industry"
    );
    res.json(r.recordset.map(r => r.val));
  } catch (err) { res.status(500).json({ error: err.message }); }
});

/* ── START ── */
app.listen(PORT, async () => {
  console.log(`[Server] Salutary Search running at http://localhost:${PORT}`);
  await runDiagnostics();
  getPool().catch(err => console.error("[DB] Initial connection failed:", err.message));
});

process.on("SIGINT", async () => {
  console.log("\n[Server] Shutting down...");
  if (pool) await pool.close();
  process.exit(0);
});