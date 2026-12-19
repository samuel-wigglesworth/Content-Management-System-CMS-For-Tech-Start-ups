const sequelize = require("../config/database");
const User = require("./User");
const Post = require("./Post");
const Category = require("./Category");
const Tag = require("./Tag");
const Media = require("./Media");

User.hasMany(Post, { foreignKey: "author_id", as: "posts" });
Post.belongsTo(User, { foreignKey: "author_id", as: "author" });

Category.hasMany(Post, { foreignKey: "category_id", as: "posts" });
Post.belongsTo(Category, { foreignKey: "category_id", as: "category" });

Post.belongsToMany(Tag, { through: "post_tags", foreignKey: "post_id", as: "tags" });
Tag.belongsToMany(Post, { through: "post_tags", foreignKey: "tag_id", as: "posts" });

User.hasMany(Media, { foreignKey: "uploaded_by", as: "uploads" });
Media.belongsTo(User, { foreignKey: "uploaded_by", as: "uploader" });

module.exports = { sequelize, User, Post, Category, Tag, Media };
