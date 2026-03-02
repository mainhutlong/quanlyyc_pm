import express from "express";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("support.db");

// Initialize database with migration support
db.exec(`
  CREATE TABLE IF NOT EXISTS requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    content TEXT NOT NULL,
    department TEXT NOT NULL,
    request_time TEXT NOT NULL,
    receiver TEXT NOT NULL,
    status TEXT DEFAULT 'Đã gửi',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )
`);

// Migration: Add error_details and evidence_image if they don't exist
try {
  db.prepare("ALTER TABLE requests ADD COLUMN error_details TEXT").run();
} catch (e) {}
try {
  db.prepare("ALTER TABLE requests ADD COLUMN evidence_image TEXT").run();
} catch (e) {}

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '10mb' }));

  // API Routes
  app.get("/api/requests", (req, res) => {
    try {
      const rows = db.prepare("SELECT * FROM requests ORDER BY created_at DESC").all();
      res.json(rows);
    } catch (error) {
      res.status(500).json({ error: "Failed to fetch requests" });
    }
  });

  app.post("/api/requests", (req, res) => {
    const { content, department, request_time, receiver, status, error_details, evidence_image } = req.body;
    try {
      const info = db.prepare(
        "INSERT INTO requests (content, department, request_time, receiver, status, error_details, evidence_image) VALUES (?, ?, ?, ?, ?, ?, ?)"
      ).run(content, department, request_time, receiver, status || "Đã gửi", error_details, evidence_image);
      
      const newRequest = db.prepare("SELECT * FROM requests WHERE id = ?").get(info.lastInsertRowid);
      res.status(201).json(newRequest);
    } catch (error) {
      res.status(500).json({ error: "Failed to create request" });
    }
  });

  app.put("/api/requests/:id", (req, res) => {
    const { id } = req.params;
    const { content, department, request_time, receiver, status, error_details, evidence_image } = req.body;
    try {
      db.prepare(
        "UPDATE requests SET content = ?, department = ?, request_time = ?, receiver = ?, status = ?, error_details = ?, evidence_image = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?"
      ).run(content, department, request_time, receiver, status, error_details, evidence_image, id);
      
      const updatedRequest = db.prepare("SELECT * FROM requests WHERE id = ?").get(id);
      res.json(updatedRequest);
    } catch (error) {
      res.status(500).json({ error: "Failed to update request" });
    }
  });

  app.delete("/api/requests/:id", (req, res) => {
    const { id } = req.params;
    try {
      const requestId = parseInt(id, 10);
      if (isNaN(requestId)) {
        return res.status(400).json({ error: "Invalid ID format" });
      }
      
      const result = db.prepare("DELETE FROM requests WHERE id = ?").run(requestId);
      
      if (result.changes === 0) {
        return res.status(404).json({ error: "Request not found" });
      }
      
      res.json({ success: true });
    } catch (error) {
      console.error("Delete error:", error);
      res.status(500).json({ error: "Failed to delete request" });
    }
  });

  app.get("/api/stats", (req, res) => {
    try {
      const total = db.prepare("SELECT COUNT(*) as count FROM requests").get() as any;
      const byStatus = db.prepare("SELECT status, COUNT(*) as count FROM requests GROUP BY status").all() as any[];
      const completed = db.prepare("SELECT COUNT(*) as count FROM requests WHERE status = 'Đã xử lý'").get() as any;
      const processing = db.prepare("SELECT COUNT(*) as count FROM requests WHERE status = 'Đang xử lý'").get() as any;
      
      // Daily stats for the last 14 days
      const daily = db.prepare(`
        SELECT date(request_time) as date, COUNT(*) as count 
        FROM requests 
        GROUP BY date(request_time) 
        ORDER BY date(request_time) ASC 
        LIMIT 14
      `).all() as any[];

      // Monthly stats for the current year
      const monthly = db.prepare(`
        SELECT strftime('%Y-%m', request_time) as month, COUNT(*) as count 
        FROM requests 
        GROUP BY month 
        ORDER BY month ASC
      `).all() as any[];

      res.json({
        total: total.count,
        byStatus,
        completed: completed.count,
        processing: processing.count,
        daily,
        monthly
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
  });
}

startServer();
