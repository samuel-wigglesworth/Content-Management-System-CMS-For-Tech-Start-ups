/**
 * Seeds the initial admin user and sample content.
 * Run with: npm run db:seed
 */

const bcrypt = require("bcryptjs");
const { v4: uuidv4 } = require("uuid");

const ADMIN_ID = uuidv4();
const CAT_ID   = uuidv4();
const POST_ID  = uuidv4();

module.exports = {
  async up(queryInterface) {
    // Admin user
    await queryInterface.bulkInsert("users", [
      {
        id: ADMIN_ID,
        name: "CMS Admin",
        email: "admin@techinnovations.com",
        password_hash: await bcrypt.hash("Admin@12345", 12),
        role: "admin",
        is_active: true,
        created_at: new Date(),
        updated_at: new Date(),
      },
    ]);

    // Sample category
    await queryInterface.bulkInsert("categories", [
      {
        id: CAT_ID,
        name: "Technology",
        slug: "technology",
        description: "Tech news, tutorials, and deep dives",
        color: "#6366f1",
        created_at: new Date(),
        updated_at: new Date(),
      },
      {
        id: uuidv4(),
        name: "Marketing",
        slug: "marketing",
        description: "Campaigns, case studies, and growth tips",
        color: "#ec4899",
        created_at: new Date(),
        updated_at: new Date(),
      },
    ]);

    // Sample post
    await queryInterface.bulkInsert("posts", [
      {
        id: POST_ID,
        title: "Welcome to Tech Innovations CMS",
        slug: "welcome-to-tech-innovations-cms",
        excerpt: "Your new cloud-based content management system is ready to use.",
        content: `# Welcome to Tech Innovations CMS\n\nThis is your first post. Edit or delete it, then start creating your own content.\n\n## Features\n\n- Write and publish articles, pages, and marketing materials\n- Manage media assets in the S3-backed library\n- Invite team members with role-based access\n- Deliver content globally via CloudFront CDN\n`,
        status: "published",
        type: "article",
        author_id: ADMIN_ID,
        category_id: CAT_ID,
        view_count: 0,
        published_at: new Date(),
        created_at: new Date(),
        updated_at: new Date(),
      },
    ]);
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete("posts",      { id: POST_ID });
    await queryInterface.bulkDelete("categories", { id: CAT_ID });
    await queryInterface.bulkDelete("users",      { id: ADMIN_ID });
  },
};
