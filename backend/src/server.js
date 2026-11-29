const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });
require("dotenv").config({ path: path.resolve(__dirname, "../../.env") });
require("dotenv").config();

const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const morgan = require("morgan");
const rateLimit = require("express-rate-limit");

const { sequelize, User } = require("./models");
const logger = require("./config/logger");
const errorHandler = require("./middleware/errorHandler");

const authRoutes = require("./routes/auth");
const postRoutes = require("./routes/posts");
const mediaRoutes = require("./routes/media");
const categoryRoutes = require("./routes/categories");
const userRoutes = require("./routes/users");

const app = express();
const PORT = process.env.PORT || 4000;

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
    crossOriginOpenerPolicy: false,
  })
);

app.use(
  cors({
    origin: (origin, callback) => {
      callback(null, true);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With", "Accept", "Origin"],
  })
);
app.options("*", cors());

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

app.get(["/health", "/api/health"], (_req, res) => res.json({ status: "ok", timestamp: new Date() }));

app.use("/api/auth", authRoutes);
app.use("/api/posts", postRoutes);
app.use("/api/media", mediaRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/users", userRoutes);

app.use((_req, res) => res.status(404).json({ error: "Route not found" }));

app.use(errorHandler);

async function start() {
  try {
    await sequelize.authenticate();
    logger.info("Database connection established.");

    const isSqlite = sequelize.getDialect() === "sqlite";
    await sequelize.sync(isSqlite ? {} : { alter: true });
    logger.info("Database schema synced.");

    try {
      const adminUser = await User.scope("withPassword").findOne({
        where: { email: "admin@techinnovations.com" },
      });
      if (!adminUser) {
        const seed = require("./seeds/01-admin-user");
        await seed.up(sequelize.getQueryInterface());
        logger.info("Admin user and sample data seeded.");
      } else {
        const isValid = await adminUser.verifyPassword("Admin@12345");
        if (!isValid) {
          const bcrypt = require("bcryptjs");
          const hash = await bcrypt.hash("Admin@12345", 12);
          await User.update(
            { password_hash: hash },
            { where: { email: "admin@techinnovations.com" } }
          );
          logger.info("Admin user credentials updated.");
        }
      }
    } catch (seedErr) {
      logger.warn("Admin check notice:", seedErr.message);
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
