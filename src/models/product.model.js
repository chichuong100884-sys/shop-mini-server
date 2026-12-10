import pool from "../config/db.js";

// Đổi tên cột sang camelCase để front-end dùng thẳng
const SELECT_PRODUCT = `
    SELECT p.id, p.name, p.price, p.image, p.description, p.stock,
           p.category_id AS categoryId, c.name AS category
    FROM products p
    JOIN categories c ON c.id = p.category_id`;

// Tên cột không truyền qua ? được, nên lấy câu SQL từ bảng do mình viết
const ORDER_BY = {
    newest: "p.id DESC",
    oldest: "p.id ASC",
    price_asc: "p.price ASC, p.id ASC",
    price_desc: "p.price DESC, p.id ASC",
};

// % và _ là ký tự đặc biệt của LIKE, thêm \ để tìm đúng nghĩa đen
const escapeLike = (s) => s.replace(/[\\%_]/g, "\\$&");

export async function findAll({ keyword, categoryId, category, sort = "newest", page = 1, limit = 12 }) {
    const where = [];
    const params = [];

    if (keyword) {
        where.push("p.name LIKE ?");
        params.push(`%${escapeLike(keyword)}%`);
    }
    if (categoryId) {
        where.push("p.category_id = ?");
        params.push(categoryId);
    }
    if (category) {
        where.push("c.name = ?");
        params.push(category);
    }

    const whereSql = where.length ? `WHERE ${where.join(" AND ")}` : "";
    const offset = (page - 1) * limit;

    // Dấu ? là tham số: mysql2 tự escape giá trị, chống SQL Injection
    const [items] = await pool.query(
        `${SELECT_PRODUCT} ${whereSql} ORDER BY ${ORDER_BY[sort]} LIMIT ? OFFSET ?`,
        [...params, limit, offset]
    );
    const [[{ total }]] = await pool.query(
        `SELECT COUNT(*) AS total FROM products p JOIN categories c ON c.id = p.category_id ${whereSql}`,
        params
    );

    return { items, total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)) };
}

export async function findById(id) {
    const [rows] = await pool.query(`${SELECT_PRODUCT} WHERE p.id = ?`, [id]);
    return rows[0];
}

// Sản phẩm cùng danh mục (trừ chính nó)
export async function findSimilar(id, limit) {
    const [rows] = await pool.query(
        `${SELECT_PRODUCT}
         WHERE p.category_id = (SELECT category_id FROM products WHERE id = ?) AND p.id <> ?
         ORDER BY p.id
         LIMIT ?`,
        [id, id, limit]
    );
    return rows;
}

export async function create(data) {
    const [result] = await pool.query(
        `INSERT INTO products (name, price, image, description, stock, category_id)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [data.name, data.price, data.image, data.description, data.stock, data.categoryId]
    );
    return findById(result.insertId);
}

export async function update(id, data) {
    const [result] = await pool.query(
        `UPDATE products
         SET name = ?, price = ?, image = ?, description = ?, stock = ?, category_id = ?
         WHERE id = ?`,
        [data.name, data.price, data.image, data.description, data.stock, data.categoryId, id]
    );
    if (result.affectedRows === 0) return undefined;
    return findById(id);
}

export async function remove(id) {
    const [result] = await pool.query("DELETE FROM products WHERE id = ?", [id]);
    return result.affectedRows > 0;
}