import express from "express";
import pg from "pg";
import crypto from "node:crypto";

const { Pool } = pg;
const app = express();
app.use(express.json({ limit: "32kb" }));

const PORT = process.env.PORT || 3000;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN;
const DATABASE_URL = process.env.DATABASE_URL;
if (!ADMIN_TOKEN || !DATABASE_URL) {
  console.error("Set ADMIN_TOKEN and DATABASE_URL environment variables.");
  process.exit(1);
}
const pool = new Pool({
  connectionString: DATABASE_URL,
  ssl: process.env.PGSSLMODE === "disable" ? false : { rejectUnauthorized: false }
});

await pool.query(`
  CREATE TABLE IF NOT EXISTS license_keys (
    id BIGSERIAL PRIMARY KEY,
    key_hash TEXT UNIQUE NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    enabled BOOLEAN NOT NULL DEFAULT TRUE,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )
`);

const sha = value => crypto.createHash("sha256").update(value, "utf8").digest("hex");
const safeEqual = (a, b) => {
  const aa = Buffer.from(String(a || ""));
  const bb = Buffer.from(String(b || ""));
  return aa.length === bb.length && crypto.timingSafeEqual(aa, bb);
};
function admin(req, res, next) {
  const supplied = (req.headers.authorization || "").replace(/^Bearer\\s+/i, "");
  if (!safeEqual(supplied, ADMIN_TOKEN)) return res.status(401).json({ ok:false, error:"unauthorized" });
  next();
}
app.get("/health", (_req,res) => res.json({ ok:true, service:"Accthueso3k Key Server" }));

// General-purpose key validation API. APK integration requires matching its actual request/response contract.
app.post("/api/keys/validate", async (req,res) => {
  try {
    const key = String(req.body?.key || "").trim();
    if (!key || key.length > 256) return res.status(400).json({ ok:false, valid:false, error:"invalid_request" });
    const result = await pool.query(
      `SELECT enabled, expires_at FROM license_keys WHERE key_hash=$1 LIMIT 1`, [sha(key)]
    );
    const row = result.rows[0];
    const valid = !!row && row.enabled && (!row.expires_at || new Date(row.expires_at) > new Date());
    return res.json({ ok:true, valid, status: valid ? "accepted" : "rejected" });
  } catch (e) {
    console.error(e);
    return res.status(500).json({ ok:false, valid:false, error:"server_error" });
  }
});

app.get("/admin", (_req,res) => res.type("html").send(`<!doctype html>
<html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Accthueso3k - Quản lý Key</title>
<style>
body{font:16px system-ui;max-width:760px;margin:36px auto;padding:0 16px;background:#101827;color:#eef2ff}
input,button{font:inherit;padding:11px;border-radius:8px;border:1px solid #526078;margin:5px 0}
input{background:#182338;color:white;width:min(95%,420px)}button{cursor:pointer;background:#2563eb;color:white}
.card{background:#1b2940;padding:18px;border-radius:12px;margin:14px 0}pre{white-space:pre-wrap;overflow-wrap:anywhere}
small{color:#aab7ce}
</style>
<h1>Accthueso3k · Quản lý Key</h1>
<div class="card"><label>Admin token<br><input id="token" type="password" autocomplete="current-password"></label><br>
<label>Key mới<br><input id="key" value="Accthueso3k"></label><br>
<label>Ghi chú (tuỳ chọn)<br><input id="label" placeholder="Tên người dùng / thiết bị"></label><br>
<button onclick="createKey()">Tạo / kích hoạt Key</button>
<button onclick="listKeys()">Tải danh sách</button>
<pre id="out">Nhập admin token để bắt đầu.</pre></div>
<script>
const out=document.getElementById('out');
async function api(path,method='GET',body){
 const r=await fetch(path,{method,headers:{'Content-Type':'application/json','Authorization':'Bearer '+document.getElementById('token').value},body:body?JSON.stringify(body):undefined});
 const d=await r.json(); if(!r.ok) throw new Error(d.error||r.status); return d;
}
async function createKey(){try{const key=document.getElementById('key').value.trim();const label=document.getElementById('label').value;out.textContent=JSON.stringify(await api('/admin/api/keys','POST',{key,label}),null,2)}catch(e){out.textContent='Lỗi: '+e.message}}
async function listKeys(){try{out.textContent=JSON.stringify(await api('/admin/api/keys'),null,2)}catch(e){out.textContent='Lỗi: '+e.message}}
</script></html>`));

app.post("/admin/api/keys", admin, async (req,res) => {
  try {
    const key = String(req.body?.key || "").trim();
    const label = String(req.body?.label || "").slice(0,160);
    if (key.length < 4 || key.length > 256) return res.status(400).json({ok:false,error:"key_length_invalid"});
    const hash = sha(key);
    await pool.query(
      `INSERT INTO license_keys(key_hash,label,enabled) VALUES($1,$2,TRUE)
       ON CONFLICT(key_hash) DO UPDATE SET label=EXCLUDED.label, enabled=TRUE`,
      [hash,label]
    );
    res.json({ok:true,message:"Key đã được tạo/kích hoạt",key,label});
  } catch(e) { console.error(e); res.status(500).json({ok:false,error:"server_error"}); }
});
app.get("/admin/api/keys", admin, async (_req,res) => {
  try {
    const q = await pool.query(`SELECT id,label,enabled,expires_at,created_at FROM license_keys ORDER BY id DESC LIMIT 200`);
    res.json({ok:true,keys:q.rows});
  } catch(e) { console.error(e); res.status(500).json({ok:false,error:"server_error"}); }
});
app.post("/admin/api/keys/:id/disable", admin, async (req,res) => {
  try {
    const q = await pool.query(`UPDATE license_keys SET enabled=FALSE WHERE id=$1 RETURNING id`,[req.params.id]);
    if (!q.rowCount) return res.status(404).json({ok:false,error:"not_found"});
    res.json({ok:true,disabled:true});
  } catch(e) { console.error(e); res.status(500).json({ok:false,error:"server_error"}); }
});

app.listen(PORT, () => console.log(`Accthueso3k Key Server listening on ${PORT}`));
