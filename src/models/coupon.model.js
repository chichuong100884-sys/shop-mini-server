import pool from "../config/db.js";
import { HttpError } from "../utils/HttpError.js";

export async function findAvailable() {
    const [rows] = await pool.query(
        `SELECT code, percent, min_order AS minOrder, description
         FROM coupons
         WHERE active = 1
           AND (expires_at IS NULL OR expires_at > ?)
           AND (max_uses IS NULL OR used_count < max_uses)
         ORDER BY id`,
        [new Date()]
    );
    return rows;
}

// Kiểm tra mã giảm giá, trả về dòng trong bảng coupons hoặc báo lỗi 400.
// Truyền conn (trong transaction) để khóa dòng mã, tránh hai đơn cùng lấy lượt cuối cùng.
export async function check(codeRaw, subtotal, conn = null) {
    const code = String(codeRaw ?? "").trim().toUpperCase();
    const [rows] = await (conn ?? pool).query(
        `SELECT * FROM coupons WHERE code = ?${conn ? " FOR UPDATE" : ""}`,
        [code]
    );
    const coupon = rows[0];

    if (!coupon || !coupon.active) throw new HttpError(400, "Mã giảm giá không hợp lệ");
    if (coupon.expires_at && coupon.expires_at <= new Date()) throw new HttpError(400, "Mã giảm giá đã hết hạn");
    if (coupon.max_uses !== null && coupon.used_count >= coupon.max_uses) {
        throw new HttpError(400, "Mã giảm giá đã hết lượt sử dụng");
    }
    if (subtotal < coupon.min_order) {
        throw new HttpError(400, `Đơn hàng tối thiểu ${coupon.min_order.toLocaleString("vi-VN")}đ để dùng mã này`);
    }
    return coupon;
}