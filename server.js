// Express creates the web server and handles browser requests (API routes).
const express = require("express");
// path helps build file locations that work across operating systems.
const path = require("path");
// fs checks whether the database folder exists and creates it if needed.
const fs = require("fs");
// better-sqlite3 lets this server save and retrieve information in SQLite.
const Database = require("better-sqlite3");

// Create the Express application that receives website requests.
const app = express();
// Use the hosting provider's port if supplied; otherwise use port 3000 locally.
const PORT = process.env.PORT || 3000;
// Keep the database in a "data" folder beside this server file.
const DATA_DIR = path.join(__dirname, "data");
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);
// Open (or create) the database file. Data remains saved between restarts.
const db = new Database(path.join(DATA_DIR, "campusconnect.db"));

// WAL mode helps SQLite handle reads and writes more smoothly.
db.pragma("journal_mode = WAL");

// Create the two database tables if they do not already exist.
// "resources" stores the school's equipment; "requests" stores reservations.
db.exec(`
  CREATE TABLE IF NOT EXISTS resources (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    location TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    available INTEGER NOT NULL DEFAULT 1,
    condition TEXT NOT NULL DEFAULT 'Good',
    description TEXT DEFAULT ''
  );
  CREATE TABLE IF NOT EXISTS requests (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    resource_id INTEGER NOT NULL,
    requester TEXT NOT NULL,
    department TEXT NOT NULL,
    start_date TEXT NOT NULL,
    end_date TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1,
    purpose TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Pending',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY(resource_id) REFERENCES resources(id)
  );
`);

// Add sample inventory only the first time the database is empty.
const count = db.prepare("SELECT COUNT(*) AS n FROM resources").get().n;
if (count === 0) {
  const insert = db.prepare(`INSERT INTO resources
    (name, category, location, quantity, available, condition, description)
    VALUES (?, ?, ?, ?, ?, ?, ?)`);
  const seed = [
    ["Chromebook Cart A", "Technology", "Media Center", 30, 24, "Good", "Shared student Chromebook cart"],
    ["Portable Projector", "Technology", "Main Office", 5, 3, "Good", "HDMI projector for classroom presentations"],
    ["Science Lab Kit", "Classroom Supplies", "Science Wing", 12, 9, "Excellent", "Reusable lab equipment kit"],
    ["Folding Tables", "Facilities", "Storage Room 2", 20, 16, "Good", "Six-foot folding tables for school events"],
    ["Wireless Microphone Set", "Audio & Visual", "Auditorium", 4, 2, "Good", "Wireless microphone set with receiver"],
    ["Art Supply Bin", "Classroom Supplies", "Art Room", 15, 11, "Fair", "Shared drawing and painting supplies"]
  ];
  const tx = db.transaction(items => items.forEach(item => insert.run(...item)));
  tx(seed);
}

// Convert incoming JSON request bodies into JavaScript objects.
app.use(express.json());
// Make files in /public available to the browser (HTML, CSS, and front-end JS).
app.use(express.static(path.join(__dirname, "public")));

// Reusable SQL query for listing all resources in alphabetical order.
const resourceSelect = `
  SELECT id, name, category, location, quantity, available, condition, description
  FROM resources ORDER BY name
`;

// GET /api/resources: return inventory, optionally filtered by category/search text.
app.get("/api/resources", (req, res) => {
  const { search = "", category = "All" } = req.query;
  let sql = resourceSelect;
  let rows = db.prepare(sql).all();
  if (category !== "All") rows = rows.filter(r => r.category === category);
  if (search.trim()) {
    const q = search.toLowerCase();
    rows = rows.filter(r => [r.name, r.category, r.location, r.description].some(v => String(v).toLowerCase().includes(q)));
  }
  res.json(rows);
});

// POST /api/resources: validate and add a new inventory item.
app.post("/api/resources", (req, res) => {
  try {
    const { name, category, location, quantity, available, condition, description } = req.body || {};
    if (typeof name !== "string" || !name.trim() || typeof category !== "string" || !category.trim() || typeof location !== "string" || !location.trim()) {
      return res.status(400).json({ error: "Please enter a resource name, choose a category, and enter a location." });
    }
    const total = Number(quantity);
    const inStock = Number(available);
    if (!Number.isInteger(total) || total < 1 || total > 999) {
      return res.status(400).json({ error: "Total units must be a whole number from 1 to 999." });
    }
    if (!Number.isInteger(inStock) || inStock < 0 || inStock > total) {
      return res.status(400).json({ error: "Available units must be a whole number between 0 and the total units." });
    }
    const result = db.prepare(`INSERT INTO resources
      (name, category, location, quantity, available, condition, description)
      VALUES (?, ?, ?, ?, ?, ?, ?)`).run(
        name.trim(), category.trim(), location.trim(), total, inStock,
        condition || "Good", typeof description === "string" ? description.trim() : ""
      );
    res.status(201).json(db.prepare("SELECT * FROM resources WHERE id = ?").get(result.lastInsertRowid));
  } catch (error) {
    console.error("Unable to create inventory resource:", error);
    res.status(500).json({ error: "The item could not be saved. Check the server terminal for details, then try again." });
  }
});

// PATCH /api/resources/:id: update the details of one existing inventory item.
app.patch("/api/resources/:id", (req, res) => {
  const current = db.prepare("SELECT * FROM resources WHERE id = ?").get(req.params.id);
  if (!current) return res.status(404).json({ error: "Resource not found." });
  const next = { ...current, ...req.body };
  const quantity = Math.max(1, Number(next.quantity) || 1);
  const available = Math.min(quantity, Math.max(0, Number(next.available) || 0));
  db.prepare(`UPDATE resources SET name=?, category=?, location=?, quantity=?, available=?, condition=?, description=? WHERE id=?`)
    .run(next.name, next.category, next.location, quantity, available, next.condition, next.description, req.params.id);
  res.json(db.prepare("SELECT * FROM resources WHERE id = ?").get(req.params.id));
});

// DELETE /api/resources/:id: remove an item only if it has no request history.
app.delete("/api/resources/:id", (req, res) => {
  const linked = db.prepare("SELECT COUNT(*) AS n FROM requests WHERE resource_id = ?").get(req.params.id).n;
  if (linked) return res.status(409).json({ error: "This resource has request history and cannot be deleted. You can edit its availability instead." });
  const result = db.prepare("DELETE FROM resources WHERE id = ?").run(req.params.id);
  if (!result.changes) return res.status(404).json({ error: "Resource not found." });
  res.json({ success: true });
});

// GET /api/requests: return reservations along with the name of each requested item.
app.get("/api/requests", (req, res) => {
  const rows = db.prepare(`SELECT requests.*, resources.name AS resource_name, resources.category
    FROM requests JOIN resources ON resources.id = requests.resource_id
    ORDER BY requests.created_at DESC, requests.id DESC`).all();
  res.json(rows);
});

// POST /api/requests: check availability and create a new pending reservation.
app.post("/api/requests", (req, res) => {
  const { resource_id, requester, department, start_date, end_date, quantity, purpose } = req.body;
  if (!resource_id || !requester?.trim() || !department?.trim() || !start_date || !end_date) {
    return res.status(400).json({ error: "Please complete all required request fields." });
  }
  if (end_date < start_date) return res.status(400).json({ error: "The end date must be on or after the start date." });
  const resource = db.prepare("SELECT * FROM resources WHERE id = ?").get(resource_id);
  if (!resource) return res.status(404).json({ error: "Resource not found." });
  const amount = Math.max(1, Number(quantity) || 1);
  if (amount > resource.available) return res.status(400).json({ error: `Only ${resource.available} unit(s) are currently available.` });
  const result = db.prepare(`INSERT INTO requests
    (resource_id, requester, department, start_date, end_date, quantity, purpose)
    VALUES (?, ?, ?, ?, ?, ?, ?)`).run(resource_id, requester.trim(), department.trim(), start_date, end_date, amount, purpose || "");
  res.status(201).json({ id: result.lastInsertRowid, message: "Request submitted for review." });
});

// PATCH /api/requests/:id/status: approve, reject, or reopen a reservation.
// Approval reduces available stock; moving away from Approved restores that stock.
app.patch("/api/requests/:id/status", (req, res) => {
  const { status } = req.body;
  if (!["Approved", "Rejected", "Pending"].includes(status)) return res.status(400).json({ error: "Invalid request status." });
  const request = db.prepare("SELECT * FROM requests WHERE id = ?").get(req.params.id);
  if (!request) return res.status(404).json({ error: "Request not found." });
  if (request.status !== "Approved" && status === "Approved") {
    const resource = db.prepare("SELECT * FROM resources WHERE id = ?").get(request.resource_id);
    if (resource.available < request.quantity) return res.status(400).json({ error: "Not enough units are currently available to approve this request." });
    db.prepare("UPDATE resources SET available = available - ? WHERE id = ?").run(request.quantity, request.resource_id);
  } else if (request.status === "Approved" && status !== "Approved") {
    db.prepare("UPDATE resources SET available = MIN(quantity, available + ?) WHERE id = ?").run(request.quantity, request.resource_id);
  }
  db.prepare("UPDATE requests SET status = ? WHERE id = ?").run(status, req.params.id);
  res.json({ success: true });
});

// DELETE /api/requests/:id: remove a reservation and restore stock if it was approved.
app.delete("/api/requests/:id", (req, res) => {
  const request = db.prepare("SELECT * FROM requests WHERE id = ?").get(req.params.id);
  if (!request) return res.status(404).json({ error: "Request not found." });

  // Keep the stock adjustment and deletion together so they cannot get out of sync.
  const removeRequest = db.transaction(() => {
    if (request.status === "Approved") {
      db.prepare("UPDATE resources SET available = MIN(quantity, available + ?) WHERE id = ?")
        .run(request.quantity, request.resource_id);
    }
    db.prepare("DELETE FROM requests WHERE id = ?").run(req.params.id);
  });

  try {
    removeRequest();
    res.json({ success: true });
  } catch (error) {
    console.error("Unable to delete reservation request:", error);
    res.status(500).json({ error: "The request could not be deleted. Please try again." });
  }
});

// GET /api/stats: calculate the totals displayed on the dashboard.
app.get("/api/stats", (req, res) => {
  const resources = db.prepare("SELECT COUNT(*) AS n, COALESCE(SUM(quantity),0) AS total, COALESCE(SUM(available),0) AS available FROM resources").get();
  const requests = db.prepare("SELECT COUNT(*) AS total, SUM(CASE WHEN status='Pending' THEN 1 ELSE 0 END) AS pending, SUM(CASE WHEN status='Approved' THEN 1 ELSE 0 END) AS approved FROM requests").get();
  const categories = db.prepare("SELECT category, COUNT(*) AS count FROM resources GROUP BY category ORDER BY count DESC").all();
  res.json({ resourceTypes: resources.n, totalUnits: resources.total, availableUnits: resources.available, pending: requests.pending || 0, approved: requests.approved || 0, requestCount: requests.total || 0, categories });
});

// Send the main page for browser routes that are not API endpoints.
app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

// Start the website server and print its local address in the terminal.
app.listen(PORT, () => console.log(`CampusConnect is running at http://localhost:${PORT}`));
