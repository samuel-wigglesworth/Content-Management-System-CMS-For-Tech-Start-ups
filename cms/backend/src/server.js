require("dotenv").config();

const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");

const { sequelize, User } = require("./models");
const logger = require("./config/logger");
const errorHandler = require("./middleware/errorHandler");

// Routes
const authRoutes = require("./routes/auth");
const postRoutes = require("./routes/posts");
const mediaRoutes = require("./routes/media");
const categoryRoutes = require("./routes/categories");
const userRoutes = require("./routes/users");

const app = express();
const PORT = process.env.PORT || 4000;

// ── Security & Middleware ────────────────────────────────────────
app.use(helmet());

const allowedOrigins = (process.env.ALLOWED_ORIGINS || "http://localhost:3000")
  .split(",")
  .map((o) => o.trim());

app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || allowedOrigins.includes("*") || allowedOrigins.includes(origin)) {
        return cb(null, true);
      }
      cb(new Error("Not allowed by CORS"));
    },
    credentials: true,
  })
);

app.use(
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 300,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: "Too many requests, please try again later." },
  })
);

app.use(morgan("combined", { stream: { write: (msg) => logger.info(msg.trim()) } }));
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));

// ── Health check ─────────────────────────────────────────────────
app.get(["/health", "/api/health"], (_req, res) => res.json({ status: "ok", timestamp: new Date() }));

// ── API Routes ────────────────────────────────────────────────────
app.use("/api/auth", authRoutes);
app.use("/api/posts", postRoutes);
app.use("/api/media", mediaRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/users", userRoutes);

// ── 404 ───────────────────────────────────────────────────────────
app.use((_req, res) => res.status(404).json({ error: "Route not found" }));

// ── Error handler ─────────────────────────────────────────────────
app.use(errorHandler);

// ── Boot ──────────────────────────────────────────────────────────
async function start() {
  try {
    await sequelize.authenticate();
    logger.info("Database connection established.");

    // Sync schema
    await sequelize.sync({ alter: true });
    logger.info("Database schema synced.");

    // Auto-seed default admin and initial content if not present
    try {
      const adminCount = await User.count({ where: { role: "admin" } });
      if (adminCount === 0) {
        const seed = require("./seeds/01-admin-user");
        await seed.up(sequelize.getQueryInterface());
        logger.info("Initial admin user and sample data seeded.");
      }
    } catch (seedErr) {
      logger.warn("Auto-seed check/execution notice:", seedErr.message);
    }

    app.listen(PORT, () => {
      logger.info(`CMS API running on http://localhost:${PORT}`);
    });
  } catch (err) {
    logger.error("Failed to start server:", err);
    process.exit(1);
  }
}

start();
