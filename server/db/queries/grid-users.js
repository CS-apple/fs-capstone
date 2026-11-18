import db from "#db/client";
import bcrypt from "bcrypt";

export async function createUser(username, password) {
  const sql = `INSERT INTO users (username, password) VALUES ($1, $2) RETURNING id, username`;
  const hashedPassword = await bcrypt.hash(password, 10);
  const { rows: [user] } = await db.query(sql, [username, hashedPassword]);
  return user;
}

// Returns the user (without password hash) if the credentials match, else null
export async function getUserWithUsernameAndPassword(username, password) {
  const sql = `SELECT * FROM users WHERE username = $1`;
  const { rows: [user] } = await db.query(sql, [username]);
  if (!user) return null;
  const isValid = await bcrypt.compare(password, user.password);
  if (!isValid) return null;
  return { id: user.id, username: user.username };
}

export async function getUserById(id) {
  const sql = `SELECT id, username FROM users WHERE id = $1`;
  const { rows: [user] } = await db.query(sql, [id]);
  return user ?? null;
}
