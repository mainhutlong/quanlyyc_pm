import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import "dotenv/config";
import mysql from "mysql2/promise";
import os from "os";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const mysqlConfig = {
  host: process.env.MYSQL_HOST || "localhost",
  port: Number(process.env.MYSQL_PORT) || 3306,
  user: process.env.MYSQL_USER || "root",
  password: process.env.MYSQL_PASSWORD || "Tdujsc@1412",
  database: process.env.MYSQL_DB || "db_request",
} as const;

let pool: mysql.Pool;

function normalizeStatusForMySQL(status: unknown): string {
  // DB currently stores Vietnamese statuses, but its ENUM may not include all UI options.
  // Normalize UI value -> DB value that is guaranteed to be accepted.
  const s = typeof status === "string" ? status.trim() : "";

  if (!s) return "Đã gửi";
  if (s === "Theo dõi") return "Đang theo dõi";
  if (s === "Đã tiếp nhận") return "Đang xử lý";

  const allowed = new Set([
    "Đã gửi",
    "Đang xử lý",
    "Đã xử lý",
    "Không thể xử lý",
    "Đang theo dõi",
  ]);

  return allowed.has(s) ? s : "Đã gửi";
}

function normalizeDateTimeForMySQL(value: unknown): string | null {
  // The UI sends datetime-local like "2026-03-03T15:30". MySQL accepts "YYYY-MM-DD HH:MM:SS".
  if (typeof value !== "string") return null;
  const v = value.trim();
  if (!v) return null;

  // Already MySQL-like
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(v)) return v;

  // datetime-local without seconds
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return `${v.replace("T", " ")}:00`;

  // ISO-ish with seconds
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/.test(v)) return v.replace("T", " ").slice(0, 19);

  return v;
}

async function initMySQL() {
  // Ensure the database exists to avoid ER_BAD_DB_ERROR ("Unknown database")
  const bootstrapConn = await mysql.createConnection({
    host: mysqlConfig.host,
    port: mysqlConfig.port,
    user: mysqlConfig.user,
    password: mysqlConfig.password,
  });
  await bootstrapConn.query(`CREATE DATABASE IF NOT EXISTS \`${mysqlConfig.database}\``);
  await bootstrapConn.end();

  pool = mysql.createPool({
    host: mysqlConfig.host,
    port: mysqlConfig.port,
    user: mysqlConfig.user,
    password: mysqlConfig.password,
    database: mysqlConfig.database,
    waitForConnections: true,
    connectionLimit: 10,
  });
}

async function startServer() {
  const app = express();
  const PORT = 4000;

  app.use(express.json({ limit: '10mb' }));

  try {
    await initMySQL();
  } catch (error) {
    console.error("MySQL connection/init failed:", error);
    process.exit(1);
  }

  // Initialize database schema in MySQL
  await pool.query(`
    CREATE TABLE IF NOT EXISTS yeu_cau (
      id INT PRIMARY KEY AUTO_INCREMENT,
      noi_dung TEXT NOT NULL,
      don_vi VARCHAR(150) NOT NULL,
      nguoi_nhan VARCHAR(100) NULL,
      thoi_gian_gui DATETIME NULL DEFAULT CURRENT_TIMESTAMP,
      trang_thai VARCHAR(50) NULL,
      chi_tiet_loi TEXT NULL,
      hinh_anh TEXT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    )
  `);

  // Make sure we can store base64 images too (TEXT may be too small)
  try {
    await pool.query(`ALTER TABLE yeu_cau MODIFY COLUMN hinh_anh LONGTEXT NULL`);
  } catch {}

  // API Routes
  app.get("/api/requests", async (req, res) => {
    try {
      const [rows] = await pool.query(`
        SELECT
          id,
          noi_dung AS content,
          don_vi AS department,
          thoi_gian_gui AS request_time,
          nguoi_nhan AS receiver,
          CASE
            WHEN trang_thai = 'Đang theo dõi' THEN 'Theo dõi'
            WHEN trang_thai IS NULL OR trang_thai = '' THEN 'Đã gửi'
            ELSE trang_thai
          END AS status,
          chi_tiet_loi AS error_details,
          hinh_anh AS evidence_image,
          created_at,
          updated_at
        FROM yeu_cau
        ORDER BY created_at DESC
      `);
      res.json(rows);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch requests" });
    }
  });

  app.post("/api/requests", async (req, res) => {
    const { content, department, request_time, receiver, status, error_details, evidence_image } = req.body;
    try {
      const [result] = await pool.execute(
        "INSERT INTO yeu_cau (noi_dung, don_vi, thoi_gian_gui, nguoi_nhan, trang_thai, chi_tiet_loi, hinh_anh) VALUES (?, ?, ?, ?, ?, ?, ?)",
        [
          content,
          department,
          normalizeDateTimeForMySQL(request_time),
          receiver,
          normalizeStatusForMySQL(status),
          error_details,
          evidence_image,
        ]
      );

      const insertId = (result as mysql.ResultSetHeader).insertId;
      const [rows] = await pool.query(
        `
          SELECT
            id,
            noi_dung AS content,
            don_vi AS department,
            thoi_gian_gui AS request_time,
            nguoi_nhan AS receiver,
            CASE
              WHEN trang_thai = 'Đang theo dõi' THEN 'Theo dõi'
              WHEN trang_thai IS NULL OR trang_thai = '' THEN 'Đã gửi'
              ELSE trang_thai
            END AS status,
            chi_tiet_loi AS error_details,
            hinh_anh AS evidence_image,
            created_at,
            updated_at
          FROM yeu_cau
          WHERE id = ?
        `,
        [insertId]
      );
      const newRequest = Array.isArray(rows) ? rows[0] : rows;
      res.status(201).json(newRequest);
    } catch (error) {
      res.status(500).json({ error: "Failed to create request" });
    }
  });

  app.put("/api/requests/:id", async (req, res) => {
    const { id } = req.params;
    const { content, department, request_time, receiver, status, error_details, evidence_image } = req.body;
    try {
      await pool.execute(
        "UPDATE yeu_cau SET noi_dung = ?, don_vi = ?, thoi_gian_gui = ?, nguoi_nhan = ?, trang_thai = ?, chi_tiet_loi = ?, hinh_anh = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
        [
          content,
          department,
          normalizeDateTimeForMySQL(request_time),
          receiver,
          normalizeStatusForMySQL(status),
          error_details,
          evidence_image,
          id,
        ]
      );

      const [rows] = await pool.query(
        `
          SELECT
            id,
            noi_dung AS content,
            don_vi AS department,
            thoi_gian_gui AS request_time,
            nguoi_nhan AS receiver,
            CASE
              WHEN trang_thai = 'Đang theo dõi' THEN 'Theo dõi'
              WHEN trang_thai IS NULL OR trang_thai = '' THEN 'Đã gửi'
              ELSE trang_thai
            END AS status,
            chi_tiet_loi AS error_details,
            hinh_anh AS evidence_image,
            created_at,
            updated_at
          FROM yeu_cau
          WHERE id = ?
        `,
        [id]
      );
      const updatedRequest = Array.isArray(rows) ? rows[0] : rows;
      res.json(updatedRequest);
    } catch (error) {
      res.status(500).json({ error: "Failed to update request" });
    }
  });

  app.delete("/api/requests/:id", async (req, res) => {
    const { id } = req.params;
    try {
      const requestId = parseInt(id, 10);
      if (isNaN(requestId)) {
        return res.status(400).json({ error: "Invalid ID format" });
      }

      const [result] = await pool.execute("DELETE FROM yeu_cau WHERE id = ?", [requestId]);
      const affectedRows = (result as mysql.ResultSetHeader).affectedRows;

      if (affectedRows === 0) {
        return res.status(404).json({ error: "Request not found" });
      }

      res.json({ success: true });
    } catch (error) {
      console.error("Delete error:", error);
      res.status(500).json({ error: "Failed to delete request" });
    }
  });

  app.get("/api/stats", async (req, res) => {
    try {
      const [totalRows] = await pool.query("SELECT COUNT(*) as count FROM yeu_cau");
      const total = Array.isArray(totalRows) ? (totalRows[0] as any) : (totalRows as any);

      const [byStatus] = await pool.query(`
        SELECT
          CASE
            WHEN trang_thai = 'Đang theo dõi' THEN 'Theo dõi'
            WHEN trang_thai IS NULL OR trang_thai = '' THEN 'Đã gửi'
            ELSE trang_thai
          END AS status,
          COUNT(*) as count
        FROM yeu_cau
        GROUP BY status
      `);

      const [completedRows] = await pool.query("SELECT COUNT(*) as count FROM yeu_cau WHERE trang_thai = 'Đã xử lý'");
      const completed = Array.isArray(completedRows) ? (completedRows[0] as any) : (completedRows as any);

      const [processingRows] = await pool.query("SELECT COUNT(*) as count FROM yeu_cau WHERE trang_thai = 'Đang xử lý'");
      const processing = Array.isArray(processingRows) ? (processingRows[0] as any) : (processingRows as any);

      // Daily stats for the last 14 days
      const [daily] = await pool.query(`
        SELECT DATE(thoi_gian_gui) as date, COUNT(*) as count 
        FROM yeu_cau 
        GROUP BY DATE(thoi_gian_gui) 
        ORDER BY DATE(thoi_gian_gui) ASC 
        LIMIT 14
      `);

      // Monthly stats for the current year
      const [monthly] = await pool.query(`
        SELECT DATE_FORMAT(thoi_gian_gui, '%Y-%m') as month, COUNT(*) as count 
        FROM yeu_cau 
        GROUP BY month 
        ORDER BY month ASC
      `);

      res.json({
        total: total.count,
        byStatus,
        completed: completed.count,
        processing: processing.count,
        daily,
        monthly,
      });
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch stats" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
    const interfaces = os.networkInterfaces();
  let localIp = "localhost";

  for (const name of Object.keys(interfaces)) {
    for (const net of interfaces[name] || []) {
      if (net.family === "IPv4" && !net.internal) {
        localIp = net.address;
      }
    }
  }

  console.log(`Server running at:`);
  console.log(`➜ Local:   http://localhost:${PORT}`);
  console.log(`➜ Network: http://${localIp}:${PORT}`);
  });
}

startServer();
