const router = require("express").Router();
const { body, param } = require("express-validator");
const slugify = require("slugify");
const { Category } = require("../models");
const { authenticate, authorize } = require("../middleware/auth");

const adminEditor = [authenticate, authorize("admin", "editor")];

router.get("/", async (_req, res, next) => {
  try {
    const categories = await Category.findAll({ order: [["name", "ASC"]] });
    res.json({ data: categories });
  } catch (err) {
    next(err);
  }
});

router.post(
  "/",
  [...adminEditor, body("name").trim().notEmpty()],
  async (req, res, next) => {
    try {
      const slug = slugify(req.body.name, { lower: true, strict: true });
      const cat = await Category.create({ ...req.body, slug });
      res.status(201).json({ data: cat });
    } catch (err) {
      next(err);
    }
  }
);

router.put(
  "/:id",
  [...adminEditor, param("id").isUUID()],
  async (req, res, next) => {
    try {
      const cat = await Category.findByPk(req.params.id);
      if (!cat) return res.status(404).json({ error: "Category not found" });
      if (req.body.name) {
        req.body.slug = slugify(req.body.name, { lower: true, strict: true });
      }
      await cat.update(req.body);
      res.json({ data: cat });
    } catch (err) {
      next(err);
    }
  }
);

router.delete(
  "/:id",
  [...adminEditor, param("id").isUUID()],
  async (req, res, next) => {
    try {
      const cat = await Category.findByPk(req.params.id);
      if (!cat) return res.status(404).json({ error: "Category not found" });
      await cat.destroy();
      res.status(204).send();
    } catch (err) {
      next(err);
    }
  }
);

module.exports = router;
