import pool from "../config/db.js";

const PUBLIC_COLUMNS = "id, email, name, phone, role";

export async function findByEmail(email) {
    const [rows] = await pool.query("SELECT * FROM users WHERE email = ?", [email]);
    return rows[0];
}

export async function findPublicById(id) {
    const [rows] = await pool.query(`SELECT ${PUBLIC_COLUMNS} FROM users WHERE id = ?`, [id]);
    return rows[0];
}

export async function create({ email, name, phone, passwordHash }) {
    const [result] = await pool.query(
        "INSERT INTO users (email, name, phone, password_hash, role, created_at) VALUES (?, ?, ?, ?, 'customer', ?)",
        [email, name, phone, passwordHash, new Date()]
    );
    return findPublicById(result.insertId);
}

export async function createSession(userId, tokenHash, expiresAt) {
    await pool.query("DELETE FROM sessions WHERE expires_at <= ?", [new Date()]);
    await pool.query("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)", [
        tokenHash,
        userId,
        expiresAt,
    ]);
}

export async function findBySession(tokenHash) {
    const [rows] = await pool.query(
        `SELECT u.id, u.email, u.name, u.phone, u.role
         FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.token_hash = ? AND s.expires_at > ?`,
        [tokenHash, new Date()]
    );
    return rows[0];
}

export async function deleteSession(tokenHash) {
    await pool.query("DELETE FROM sessions WHERE token_hash = ?", [tokenHash]);
}