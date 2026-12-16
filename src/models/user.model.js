import pool from "../config/db.js";

// Cột trong CSDL là name, nhưng API trả về fullName để khớp với client
const PUBLIC_FIELDS = "id, name AS fullName, email, phone, role, created_at AS createdAt";

export async function findByEmail(email) {
    // Lấy cả password_hash để so sánh khi đăng nhập
    const [rows] = await pool.query(
        `SELECT ${PUBLIC_FIELDS}, password_hash AS passwordHash FROM users WHERE email = ?`,
        [email]
    );
    return rows[0];
}

export async function findById(id) {
    const [rows] = await pool.query(`SELECT ${PUBLIC_FIELDS} FROM users WHERE id = ?`, [id]);
    return rows[0];
}

export async function create({ fullName, email, passwordHash, phone = "", role = "customer" }) {
    const [result] = await pool.query(
        "INSERT INTO users (name, email, phone, password_hash, role, created_at) VALUES (?, ?, ?, ?, ?, ?)",
        [fullName, email, phone, passwordHash, role, new Date()]
    );
    return findById(result.insertId);
}