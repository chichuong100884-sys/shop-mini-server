import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { hashPassword } from "./security.js";

const DB_PATH = fileURLToPath(new URL("./trasuashop.db", import.meta.url));

export const db = new DatabaseSync(DB_PATH);

db.exec("PRAGMA foreign_keys = ON");

// Cấu trúc bảng nằm trong schema.sql cho dễ đọc
db.exec(readFileSync(new URL("./schema.sql", import.meta.url), "utf8"));

// Chạy nhiều lệnh trong một transaction: lỗi ở đâu thì hoàn tác tất cả
export function transaction(fn) {
    db.exec("BEGIN");
    try {
        const result = fn();
        db.exec("COMMIT");
        return result;
    } catch (err) {
        db.exec("ROLLBACK");
        throw err;
    }
}

// ============ Dữ liệu mẫu ============
// Ảnh nằm trong public/fileuploads, tên file trùng tên sản phẩm
const img = (file) => `/fileuploads/${encodeURIComponent(file)}.jpg`;

const SEED_PRODUCTS = [
    ["Hồng Trà Đài Loan", 21000, "Hồng Trà", 30, "Hồng trà đậm vị kiểu Đài Loan, hậu ngọt thanh, uống nóng hay lạnh đều ngon."],
    ["Trà Bí Đao Ngô Gia", 24000, "Trà Bí Đao", 25, "Bí đao nấu chậm lấy vị ngọt mát tự nhiên, kết hợp trà thơm giải nhiệt."],
    ["Hồng Trà Bí Đao", 24000, "Hồng Trà", 18, "Hồng trà hòa cùng nước bí đao ngọt dịu, thanh mát, ít ngọt gắt."],
    ["Hồng Trà Vải Thiều", 24000, "Hồng Trà", 20, "Hồng trà thơm kết hợp vị vải thiều ngọt thanh, hương trái cây dễ chịu."],
    ["Trà Xanh Hoa Nhài", 24000, "Trà Xanh", 22, "Trà xanh ướp hoa nhài thơm nhẹ, vị chát dịu, rất dễ uống."],
    ["Trà Ô Long Bạch Đào", 24000, "Trà Ô Long", 15, "Trà ô long rang thơm nồng kết hợp hương bạch đào ngọt mát."],
    ["Trà Xanh Bí Đao", 24000, "Trà Xanh", 0, "Trà xanh thanh mát hòa cùng bí đao, giải nhiệt cho ngày nắng nóng."],
    ["Trà Sữa Đài Loan", 26000, "Trà Sữa", 40, "Công thức trà sữa Đài Loan truyền thống: trà đậm, sữa béo, vị cân bằng."],
    ["Trà Sữa Uyên Ương", 26000, "Trà Sữa", 35, "Sự kết hợp độc đáo giữa trà và cà phê trong một ly trà sữa béo thơm."],
    ["Trà Xanh Sữa", 29000, "Trà Xanh", 28, "Trà xanh kết hợp sữa béo ngậy, vị chát nhẹ cân bằng với độ ngọt."],
    ["Trà Sữa Ô Long", 29000, "Trà Sữa", 26, "Ô long rang thơm quyện cùng sữa tươi, hậu vị đậm đà khó quên."],
    ["Trà Sữa Vải Thiều", 29000, "Trà Sữa", 24, "Trà sữa thơm béo thêm hương vải thiều ngọt thanh, lạ miệng và dễ uống."],
    ["Trà Sữa Trân Châu Đường Đen", 31000, "Trà Sữa", 50, "Món bán chạy nhất: trân châu dai mềm nấu từ đường đen, thơm béo hấp dẫn."],
    ["Trà Sữa Socola", 33000, "Trà Sữa", 12, "Trà sữa hòa cùng socola đậm vị, béo ngọt, rất hợp với người thích đồ ngọt."],
    ["Trà Sữa Khoai Môn Nghiền", 35000, "Trà Sữa", 10, "Khoai môn nghiền mịn thơm bùi, béo ngậy, màu tím bắt mắt."],
];

// [mã, % giảm, đơn tối thiểu, số lượt tối đa, mô tả]
const SEED_COUPONS = [
    ["TRASUA10", 10, 0, null, "Giảm 10% cho mọi đơn hàng"],
    ["TRASUA20", 20, 100000, 100, "Giảm 20% cho đơn từ 100.000đ"],
];

const ADMIN_EMAIL = "admin@trasuashop.vn";

if (db.prepare("SELECT COUNT(*) AS n FROM products").get().n === 0) {
    transaction(() => {
        const insertCategory = db.prepare("INSERT OR IGNORE INTO categories (name) VALUES (?)");
        const findCategory = db.prepare("SELECT id FROM categories WHERE name = ?");
        const insertProduct = db.prepare(
            "INSERT INTO products (name, price, image, description, stock, category_id) VALUES (?, ?, ?, ?, ?, ?)"
        );
        for (const [name, price, category, stock, description] of SEED_PRODUCTS) {
            insertCategory.run(category);
            insertProduct.run(name, price, img(name), description, stock, findCategory.get(category).id);
        }
    });
    console.log(`Đã thêm ${SEED_PRODUCTS.length} sản phẩm mẫu`);
}

if (db.prepare("SELECT COUNT(*) AS n FROM coupons").get().n === 0) {
    const insertCoupon = db.prepare(
        "INSERT INTO coupons (code, percent, min_order, max_uses, description) VALUES (?, ?, ?, ?, ?)"
    );
    for (const c of SEED_COUPONS) insertCoupon.run(...c);
    console.log(`Đã thêm ${SEED_COUPONS.length} mã giảm giá mẫu`);
}

if (!db.prepare("SELECT id FROM users WHERE email = ?").get(ADMIN_EMAIL)) {
    const password = process.env.ADMIN_PASSWORD || "admin123";
    db.prepare(
        "INSERT INTO users (email, name, phone, password_hash, role, created_at) VALUES (?, ?, ?, ?, 'admin', ?)"
    ).run(ADMIN_EMAIL, "Quản trị viên", "", hashPassword(password), new Date().toISOString());
    console.log(`Đã tạo tài khoản quản trị: ${ADMIN_EMAIL}`);
}