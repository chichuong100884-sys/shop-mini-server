import mysql from "mysql2/promise";

// Pool: giữ sẵn một nhóm kết nối, dùng lại cho nhiều request
const pool = mysql.createPool({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT || 3306),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    charset: "utf8mb4",
    timezone: "Z", // lưu và đọc giờ theo UTC, JSON trả về dạng ISO
    decimalNumbers: true, // SUM() trả về số chứ không phải chuỗi
    waitForConnections: true,
    connectionLimit: 10,
});

export default pool;

// Chạy nhiều lệnh trong một TRANSACTION: hoặc tất cả thành công, hoặc không có gì thay đổi.
// fn nhận một kết nối riêng (conn); mọi câu lệnh trong transaction phải dùng conn này.
export async function withTransaction(fn) {
    const conn = await pool.getConnection();
    try {
        await conn.beginTransaction();
        const result = await fn(conn);
        await conn.commit();
        return result;
    } catch (err) {
        await conn.rollback();
        throw err;
    } finally {
        conn.release();
    }
}