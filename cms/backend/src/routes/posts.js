const router = require("express").Router();
const { body, query, param, validationResult } = require("express-validator");
const { Op } = require("sequelize");
const slugify = require("slugify");
const { Post, User, Category, Tag } = require("../models");
const { authenticate, authorize } = require("../middleware/auth");

const canWrite = [authenticate, authorize("admin", "editor", "author")];
const canDelete = [authenticate, authorize("admin", "editor")];

// ── GET /api/posts ──────────────────────────────────────────────
router.get(
  "/",
  [
    query("page").optional().isInt({ min: 1 }).toInt(),
    query("limit").optional().isInt({ min: 1, max: 100 }).toInt(),
    query("status").optional().isIn(["draft", "published", "archived"]),
    query("type").optional().isIn(["article", "page", "marketing"]),
    query("search").optional().trim(),
    query("category").optional().trim(),
    query("tag").optional().trim(),
  ],
  async (req, res, next) => {
    try {
      const page = req.query.page || 1;
      const limit = req.query.limit || 20;
      const offset = (page - 1) * limit;

      const where = {};
      if (req.query.status) where.status = req.query.status;
      if (req.query.type) where.type = req.query.type;
      if (req.query.search) {
        where[Op.or] = [
          { title: { [Op.like]: `%${req.query.search}%` } },
          { excerpt: { [Op.like]: `%${req.query.search}%` } },
        ];
      }

      const include = [
        { model: User, as: "author", attributes: ["id", "name", "avatar_url"] },
        { model: Category, as: "category" },
        { model: Tag, as: "tags", through: { attributes: [] } },
      ];

      // Filter by category slug
      if (req.query.category) {
        include[1].where = { slug: req.query.category };
        include[1].required = true;
      }

      const { count, rows } = await Post.findAndCountAll({
        where,
        include,
        order: [["created_at", "DESC"]],
        limit,
        offset,
        distinct: true,
      });

      res.json({
        data: rows,
        meta: { total: count, page, limit, pages: Math.ceil(count / limit) },
      });
    } catch (err) {
      next(err);
    }
  }
);

// ── GET /api/posts/:slug ────────────────────────────────────────
router.get("/:slug", async (req, res, next) => {
  try {
    const post = await Post.findOne({
      where: { slug: req.params.slug },
      include: [
        { model: User, as: "author", attributes: ["id", "name", "avatar_url"] },
        { model: Category, as: "category" },
        { model: Tag, as: "tags", through: { attributes: [] } },
      ],
    });
    if (!post) return res.status(404).json({ error: "Post not found" });

    // Increment view count (fire-and-forget)
    post.increment("view_count").catch(() => {});

    res.json({ data: post });
  } catch (err) {
    next(err);
  }
});

// ── POST /api/posts ─────────────────────────────────────────────
router.post(
  "/",
  [...canWrite,
    body("title").trim().isLength({ min: 3, max: 255 }),
    body("content").notEmpty(),
    body("status").optional().isIn(["draft", "published", "archived"]),
    body("type").optional().isIn(["article", "page", "marketing"]),
    body("tags").optional().isArray(),
  ],
  async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(422).json({ errors: errors.array() });

    try {
      const { tags = [], ...postData } = req.body;
      postData.author_id = req.user.id;
      postData.slug = slugify(postData.title, { lower: true, strict: true });

      if (postData.status === "published" && !postData.published_at) {
        postData.published_at = new Date();
      }

      const post = await Post.create(postData);

      // Attach tags
      if (tags.length) {
        const tagRecords = await Promise.all(
          tags.map((name) =>
            Tag.findOrCreate({
              where: { slug: slugify(name, { lower: true, strict: true }) },
              defaults: { name, slug: slugify(name, { lower: true, strict: true }) },
            }).then(([t]) => t)
          )
        );
        await post.setTags(tagRecords);
      }

      const full = await Post.findByPk(post.id, {
        include: [
          { model: User, as: "author", attributes: ["id", "name"] },
          { model: Category, as: "category" },
          { model: Tag, as: "tags", through: { attributes: [] } },
        ],
      });

      res.status(201).json({ data: full });
    } catch (err) {
      next(err);
    }
  }
);

// ── PUT /api/posts/:id ──────────────────────────────────────────
router.put(
  "/:id",
  [...canWrite,
    param("id").isUUID(),
    body("title").optional().trim().isLength({ min: 3, max: 255 }),
    body("status").optional().isIn(["draft", "published", "archived"]),
    body("tags").optional().isArray(),
  ],
  async (req, res, next) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(422).json({ errors: errors.array() });

    try {
      const post = await Post.findByPk(req.params.id);
      if (!post) return res.status(404).json({ error: "Post not found" });

      // Authors can only edit their own posts
      if (req.user.role === "author" && post.author_id !== req.user.id) {
        return res.status(403).json({ error: "Cannot edit another author's post" });
      }

      const { tags, ...updates } = req.body;

      if (updates.title) {
        updates.slug = slugify(updates.title, { lower: true, strict: true });
      }
      if (updates.status === "published" && !post.published_at) {
        updates.published_at = new Date();
      }

      await post.update(updates);

      if (Array.isArray(tags)) {
        const tagRecords = await Promise.all(
          tags.map((name) =>
            Tag.findOrCreate({
              where: { slug: slugify(name, { lower: true, strict: true }) },
              defaults: { name, slug: slugify(name, { lower: true, strict: true }) },
            }).then(([t]) => t)
          )
        );
        await post.setTags(tagRecords);
      }

      const full = await Post.findByPk(post.id, {
        include: [
          { model: User, as: "author", attributes: ["id", "name"] },
          { model: Category, as: "category" },
          { model: Tag, as: "tags", through: { attributes: [] } },
        ],
      });

      res.json({ data: full });
    } catch (err) {
      next(err);
    }
  }
);

// ── DELETE /api/posts/:id ───────────────────────────────────────
router.delete("/:id", [...canDelete, param("id").isUUID()], async (req, res, next) => {
  try {
    const post = await Post.findByPk(req.params.id);
    if (!post) return res.status(404).json({ error: "Post not found" });
    await post.destroy();
    res.status(204).send();
  } catch (err) {
    next(err);
  }
});

module.exports = router;
