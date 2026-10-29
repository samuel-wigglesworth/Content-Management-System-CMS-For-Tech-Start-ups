const { Sequelize } = require("sequelize");
const path = require("path");

const dialect = process.env.DB_DIALECT || "mysql";

const sequelize =
  dialect === "sqlite"
    ? new Sequelize({
        dialect: "sqlite",
        storage: process.env.DB_STORAGE || path.join(__dirname, "../../../cms.sqlite"),
        logging: process.env.NODE_ENV === "development" ? console.log : false,
        define: {
          underscored: true,
          timestamps: true,
        },
      })
    : new Sequelize(
        process.env.DB_NAME,
        process.env.DB_USER,
        process.env.DB_PASSWORD,
        {
          host: process.env.DB_HOST || "localhost",
          port: parseInt(process.env.DB_PORT || "3306", 10),
          dialect: "mysql",
          logging: process.env.NODE_ENV === "development" ? console.log : false,
          pool: {
            max: 10,
            min: 0,
            acquire: 30000,
            idle: 10000,
          },
          define: {
            underscored: true,      // snake_case column names
            timestamps: true,
          },
        }
      );

module.exports = sequelize;
