const router = require("express").Router();
const { param } = require("express-validator");
const { Media } = require("../models");
const { authenticate, authorize } = require("../middleware/auth");
const upload = require("../middleware/upload");
const s3Service = require("../services/s3Service");

// ── POST /api/media – upload one or more files ──────────────────
router.post(
  "/",
  authenticate,
  upload.array("files", 10),
  async (req, res, next) => {
    try {
      if (!req.files || req.files.length === 0) {
        return res.status(400).json({ error: "No files provided" });
      }

      const saved = await Promise.all(
        req.files.map(async (file) => {
          const folder = file.mimetype.startsWith("image/") ? "images" : "files";
          const { s3Key, url } = await s3Service.uploadFile(
            file.buffer,
            file.originalname,
            file.mimetype,
            folder
          );

          return Media.create({
            filename: s3Key.split("/").pop(),
            original_name: file.originalname,
            mime_type: file.mimetype,
            size: file.size,
            s3_key: s3Key,
            url,
            uploaded_by: req.user.id,
          });
        })
      );

      res.status(201).json({ data: saved });
    } catch (err) {
      next(err);
    }
  }
);

// ── GET /api/media ──────────────────────────────────────────────
router.get("/", authenticate, async (req, res, next) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 30;
    const offset = (page - 1) * limit;

    const where = {};
    if (req.query.type === "image") where.mime_type = { $like: "image/%" };

    const { count, rows } = await Media.findAndCountAll({
      where,
      order: [["created_at", "DESC"]],
      limit,
      offset,
    });

    res.json({
      data: rows,
      meta: { total: count, page, limit, pages: Math.ceil(count / limit) },
    });
  } catch (err) {
    next(err);
  }
});

// ── DELETE /api/media/:id ───────────────────────────────────────
router.delete(
  "/:id",
  [authenticate, authorize("admin", "editor"), param("id").isUUID()],
  async (req, res, next) => {
    try {
      const media = await Media.findByPk(req.params.id);
      if (!media) return res.status(404).json({ error: "Media not found" });

      await s3Service.deleteFile(media.s3_key);
      await media.destroy();
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
