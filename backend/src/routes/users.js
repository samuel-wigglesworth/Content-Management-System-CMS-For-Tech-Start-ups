const router = require("express").Router();
const { body, param } = require("express-validator");
const { User } = require("../models");
const { authenticate, authorize } = require("../middleware/auth");

// All user-management routes require admin
const adminOnly = [authenticate, authorize("admin")];

// GET /api/users
router.get("/", adminOnly, async (_req, res, next) => {
  try {
    const users = await User.findAll({ order: [["created_at", "DESC"]] });
    res.json({ data: users });
  } catch (err) {
    next(err);
  }
});

// GET /api/users/:id
router.get("/:id", adminOnly, async (req, res, next) => {
  try {
    const user = await User.findByPk(req.params.id);
    if (!user) return res.status(404).json({ error: "User not found" });
    res.json({ data: user });
  } catch (err) {
    next(err);
  }
});

// PATCH /api/users/:id  - update role or active status
router.patch(
  "/:id",
  [
    ...adminOnly,
    param("id").isUUID(),
    body("role").optional().isIn(["admin", "editor", "author", "viewer"]),
    body("is_active").optional().isBoolean(),
    body("name").optional().trim().isLength({ min: 2, max: 100 }),
  ],
  async (req, res, next) => {
    try {
      const user = await User.findByPk(req.params.id);
      if (!user) return res.status(404).json({ error: "User not found" });
      await user.update(req.body);
      res.json({ data: user });
    } catch (err) {
      next(err);
    }
  }
);

// PATCH /api/users/me/profile - self-service profile update
router.patch("/me/profile", authenticate, async (req, res, next) => {
  try {
    const allowed = ["name", "avatar_url"];
    const updates = Object.fromEntries(
      Object.entries(req.body).filter(([k]) => allowed.includes(k))
    );
    await req.user.update(updates);
    res.json({ data: req.user });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
