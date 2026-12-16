import pool from "../config/db.js";
import { hashPassword } from "../utils/security.js";

const [email, password, fullName = "Quản trị viên"] = process.argv.slice(2);
if (!email || !password) {
    console.log('Cách dùng: npm run create-admin -- admin@shop.vn MatKhau123 "Quản trị viên"');
    process.exit(1);
}

await pool.query(
    `INSERT INTO users (name, email, phone, password_hash, role, created_at)
     VALUES (?, ?, '', ?, 'admin', ?)
     ON DUPLICATE KEY UPDATE password_hash = VALUES(password_hash), role = 'admin'`,
    [fullName, email.toLowerCase(), hashPassword(password), new Date()]
);
console.log(`Đã tạo/cập nhật admin: ${email}`);
await pool.end();