const jwt = require("jsonwebtoken");
const { User } = require("../models");

function signToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "7d" }
  );
}

async function register({ name, email, password, role = "author" }) {
  const existing = await User.findOne({ where: { email } });
  if (existing) {
    const err = new Error("Email already registered");
    err.status = 409;
    throw err;
  }

  const user = await User.create({ name, email, password_hash: password, role });
  const token = signToken(user);
  return { user, token };
}

async function login({ email, password }) {
  const user = await User.scope("withPassword").findOne({ where: { email } });
  if (!user || !user.is_active) {
    const err = new Error("Invalid credentials");
    err.status = 401;
    throw err;
  }

  const valid = await user.verifyPassword(password);
  if (!valid) {
    const err = new Error("Invalid credentials");
    err.status = 401;
    throw err;
  }

  await user.update({ last_login_at: new Date() });
  const token = signToken(user);

  // Strip sensitive field before returning
  const { password_hash, ...safeUser } = user.toJSON(); // eslint-disable-line no-unused-vars
  return { user: safeUser, token };
}

module.exports = { register, login };
