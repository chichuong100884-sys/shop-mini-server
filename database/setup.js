// Tạo database, chạy schema.sql + seed.sql và tạo tài khoản quản trị.
// Chạy: npm run setup   (chạy lại sẽ xóa sạch dữ liệu cũ)
import mysql from "mysql2/promise";
import { readFileSync } from "node:fs";
import { hashPassword } from "../src/utils/security.js";

const dbName = process.env.DB_NAME || "shopmini";
if (!/^\w+$/.test(dbName)) {
    console.error("DB_NAME chỉ được gồm chữ, số và dấu gạch dưới");
    process.exit(1);
}
const read = (file) => readFileSync(new URL(file, import.meta.url), "utf8");

let conn;
try {
    conn = await mysql.createConnection({
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT || 3306),
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        charset: "utf8mb4",
        timezone: "Z",
        multipleStatements: true, // chỉ dùng ở script này để chạy cả file .sql
    });

    await conn.query(
        `CREATE DATABASE IF NOT EXISTS \`${dbName}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await conn.query(`USE \`${dbName}\``);
    await conn.query(read("./schema.sql"));
    await conn.query(read("./seed.sql"));

    const adminEmail = "admin@trasuashop.vn";
    await conn.query(
        "INSERT INTO users (email, name, phone, password_hash, role, created_at) VALUES (?, ?, '', ?, 'admin', ?)",
        [adminEmail, "Quản trị viên", hashPassword(process.env.ADMIN_PASSWORD || "admin123"), new Date()]
    );

    console.log(`Đã tạo database "${dbName}" với dữ liệu mẫu`);
    console.log(`Tài khoản quản trị: ${adminEmail}`);
} catch (err) {
    console.error("Không thiết lập được database:", err.message);
    process.exitCode = 1;
} finally {
    await conn?.end();
}