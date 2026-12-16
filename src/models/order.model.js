import pool, { withTransaction } from "../config/db.js";
import { ALL_STATUS, FREE_SHIP_THRESHOLD, SELLER, SHIPPING_FEE, STATUS_FLOW, STATUS_NOTE } from "../constants.js";
import { HttpError } from "../utils/HttpError.js";
import * as Coupon from "./coupon.model.js";

const ORDER_SUMMARY = `
    SELECT o.code, o.created_at AS createdAt, o.customer_name AS customerName, o.phone, o.total,
           o.status, o.payment_status AS paymentStatus, o.payment_method AS payment,
           (SELECT COALESCE(SUM(quantity), 0) FROM order_items WHERE order_id = o.id) AS itemCount
    FROM orders o`;

const withNumbers = (rows) => rows.map((r) => ({ ...r, itemCount: Number(r.itemCount) }));

// ============ Đọc đơn hàng ============
export async function findRowByCode(code) {
    const [rows] = await pool.query("SELECT * FROM orders WHERE code = ?", [code]);
    return rows[0];
}

const findRowById = async (id) => (await pool.query("SELECT * FROM orders WHERE id = ?", [id]))[0][0];

// Khóa dòng đơn hàng trong transaction để hai yêu cầu cùng lúc (hủy 2 lần, thanh toán 2 lần) không chạy song song
async function lockRow(conn, id) {
    const [rows] = await conn.query("SELECT * FROM orders WHERE id = ? FOR UPDATE", [id]);
    return rows[0];
}

// Ghép đơn hàng đầy đủ để trả về frontend
export async function buildOrder(row) {
    const [itemRows] = await pool.query(
        `SELECT oi.product_id AS id, oi.product_name AS name, oi.unit_price AS price, oi.quantity,
                p.image, p.description, p.stock, c.name AS category
         FROM order_items oi
         JOIN products p ON p.id = oi.product_id
         JOIN categories c ON c.id = p.category_id
         WHERE oi.order_id = ?
         ORDER BY oi.id`,
        [row.id]
    );
    const items = itemRows.map((r) => ({
        product: {
            id: r.id,
            name: r.name,
            price: r.price,
            image: r.image,
            category: r.category,
            stock: r.stock,
            description: r.description,
        },
        quantity: r.quantity,
    }));

    const [historyRows] = await pool.query(
        "SELECT status, note, created_at AS createdAt FROM order_status_history WHERE order_id = ? ORDER BY id",
        [row.id]
    );
    const [invoiceRows] = await pool.query("SELECT invoice_no FROM invoices WHERE order_id = ?", [row.id]);

    return {
        code: row.code,
        createdAt: row.created_at,
        status: row.status,
        paymentStatus: row.payment_status,
        payment: row.payment_method,
        couponCode: row.coupon_code,
        invoiceNo: invoiceRows[0] ? invoiceRows[0].invoice_no : null,
        customer: { name: row.customer_name, phone: row.phone, email: row.email, address: row.address, note: row.note },
        items,
        subtotal: row.subtotal,
        discount: row.discount,
        shipping: row.shipping,
        total: row.total,
        history: historyRows,
    };
}

export async function findByCode(code) {
    const row = await findRowByCode(code);
    return row ? buildOrder(row) : undefined;
}

export async function findByUser(userId) {
    const [rows] = await pool.query(`${ORDER_SUMMARY} WHERE o.user_id = ? ORDER BY o.id DESC`, [userId]);
    return withNumbers(rows);
}

export async function findAll({ status } = {}) {
    const [rows] = status
        ? await pool.query(`${ORDER_SUMMARY} WHERE o.status = ? ORDER BY o.id DESC LIMIT 200`, [status])
        : await pool.query(`${ORDER_SUMMARY} ORDER BY o.id DESC LIMIT 200`);
    return withNumbers(rows);
}

export async function getInvoice(order) {
    const [invRows] = await pool.query("SELECT * FROM invoices WHERE order_id = ?", [order.id]);
    const inv = invRows[0];
    if (!inv) throw new HttpError(404, "Đơn hàng chưa có hóa đơn (hóa đơn được xuất sau khi thanh toán)");

    const [items] = await pool.query(
        `SELECT product_name AS name, unit_price AS unitPrice, quantity, unit_price * quantity AS amount
         FROM order_items WHERE order_id = ? ORDER BY id`,
        [order.id]
    );
    return {
        invoiceNo: inv.invoice_no,
        issuedAt: inv.issued_at,
        orderCode: order.code,
        paymentMethod: inv.payment_method,
        seller: SELLER,
        buyer: { name: inv.buyer_name, phone: inv.buyer_phone, email: inv.buyer_email, address: inv.buyer_address },
        items,
        subtotal: inv.subtotal,
        discount: inv.discount,
        shipping: inv.shipping,
        total: inv.total,
    };
}

// ============ Đặt hàng (TRANSACTION) ============
async function addHistory(conn, orderId, status) {
    await conn.query(
        "INSERT INTO order_status_history (order_id, status, note, created_at) VALUES (?, ?, ?, ?)",
        [orderId, status, STATUS_NOTE[status] ?? "", new Date()]
    );
}

export async function create({ customer, items, payment, coupon, userId = null }) {
    const code = await withTransaction(async (conn) => {
        // Gộp các dòng trùng sản phẩm, khóa theo thứ tự id tăng dần để hai đơn cùng lúc không bị deadlock
        const wanted = new Map();
        for (const { productId, quantity } of items) {
            wanted.set(productId, (wanted.get(productId) ?? 0) + quantity);
        }
        const productIds = [...wanted.keys()].sort((a, b) => a - b);

        const lines = [];
        let subtotal = 0;
        for (const productId of productIds) {
            const quantity = wanted.get(productId);
            // FOR UPDATE: khóa dòng sản phẩm cho tới khi commit, tránh hai người mua cùng lúc
            const [rows] = await conn.query("SELECT id, name, price, stock FROM products WHERE id = ? FOR UPDATE", [
                productId,
            ]);
            const product = rows[0];
            if (!product) throw new HttpError(400, `Sản phẩm #${productId} không tồn tại`);
            if (product.stock < quantity) {
                throw new HttpError(
                    409,
                    product.stock === 0 ? `"${product.name}" đã hết hàng` : `"${product.name}" chỉ còn ${product.stock} ly`
                );
            }
            subtotal += product.price * quantity; // giá lấy từ CSDL, không tin giá client gửi lên
            lines.push({ product, quantity });
        }

        // Server tự tính tiền, không tin số tiền từ trình duyệt
        const couponRow = coupon ? await Coupon.check(coupon, subtotal, conn) : null;
        const discount = couponRow ? Math.round((subtotal * couponRow.percent) / 100) : 0;
        const shipping = subtotal >= FREE_SHIP_THRESHOLD ? 0 : SHIPPING_FEE;
        const total = subtotal - discount + shipping;

        const orderCode = "TS" + Date.now().toString().slice(-8) + Math.floor(Math.random() * 90 + 10);
        const now = new Date();

        const [result] = await conn.query(
            `INSERT INTO orders
             (code, user_id, customer_name, phone, email, address, note, status, payment_method,
              payment_status, coupon_code, subtotal, discount, shipping, total, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, 'unpaid', ?, ?, ?, ?, ?, ?, ?)`,
            [
                orderCode, userId, customer.name, customer.phone, customer.email, customer.address, customer.note,
                payment, couponRow ? couponRow.code : null,
                subtotal, discount, shipping, total, now, now,
            ]
        );
        const orderId = result.insertId;

        for (const { product, quantity } of lines) {
            await conn.query(
                "INSERT INTO order_items (order_id, product_id, product_name, unit_price, quantity) VALUES (?, ?, ?, ?, ?)",
                [orderId, product.id, product.name, product.price, quantity]
            );
            // Chỉ trừ kho khi còn đủ hàng (lớp bảo vệ thứ hai ngoài FOR UPDATE)
            const [upd] = await conn.query("UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?", [
                quantity, product.id, quantity,
            ]);
            if (upd.affectedRows !== 1) throw new HttpError(409, `"${product.name}" vừa hết hàng, vui lòng thử lại`);
        }

        if (couponRow) await conn.query("UPDATE coupons SET used_count = used_count + 1 WHERE id = ?", [couponRow.id]);

        await conn.query(
            "INSERT INTO payments (order_id, method, amount, status, created_at) VALUES (?, ?, ?, 'pending', ?)",
            [orderId, payment, total, now]
        );
        await addHistory(conn, orderId, "pending");

        return orderCode;
    });

    return findByCode(code);
}

// ============ Thanh toán, hủy, đổi trạng thái (mỗi hàm chạy trong một transaction) ============
// Xuất hóa đơn (mỗi đơn chỉ có một hóa đơn)
async function issueInvoice(conn, order) {
    const [exists] = await conn.query("SELECT id FROM invoices WHERE order_id = ?", [order.id]);
    if (exists.length) return;

    // Chèn với số hóa đơn tạm rồi đặt số thật theo id, nên hai đơn cùng lúc không bao giờ trùng số
    const [result] = await conn.query(
        `INSERT INTO invoices
         (invoice_no, order_id, issued_at, buyer_name, buyer_phone, buyer_email, buyer_address,
          subtotal, discount, shipping, total, payment_method)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            `TMP-${order.id}`, order.id, new Date(), order.customer_name, order.phone, order.email, order.address,
            order.subtotal, order.discount, order.shipping, order.total, order.payment_method,
        ]
    );
    const invoiceNo = `HD${new Date().getFullYear()}${String(result.insertId).padStart(6, "0")}`;
    await conn.query("UPDATE invoices SET invoice_no = ? WHERE id = ?", [invoiceNo, result.insertId]);
}

// Ghi nhận thanh toán thành công và xuất hóa đơn
async function settlePayment(conn, order, ref) {
    if (order.payment_status === "paid") throw new HttpError(409, "Đơn hàng đã được thanh toán");
    if (order.status === "cancelled") throw new HttpError(409, "Đơn hàng đã bị hủy");

    const now = new Date();
    const [updated] = await conn.query(
        "UPDATE payments SET status = 'success', paid_at = ?, transaction_ref = ? WHERE order_id = ? AND status = 'pending'",
        [now, ref, order.id]
    );
    if (updated.affectedRows === 0) {
        await conn.query(
            "INSERT INTO payments (order_id, method, amount, status, transaction_ref, created_at, paid_at) VALUES (?, ?, ?, 'success', ?, ?, ?)",
            [order.id, order.payment_method, order.total, ref, now, now]
        );
    }
    await conn.query("UPDATE orders SET payment_status = 'paid', updated_at = ? WHERE id = ?", [now, order.id]);
    await issueInvoice(conn, order);
}

export async function pay(orderId) {
    await withTransaction(async (conn) => {
        const order = await lockRow(conn, orderId);
        await settlePayment(conn, order, `${order.payment_method.toUpperCase()}-${Date.now()}`);
    });
    return buildOrder(await findRowById(orderId));
}

// Hủy đơn: hoàn kho, hoàn lượt dùng mã, hoàn tiền nếu đã thanh toán
async function cancelOrder(conn, order, byAdmin) {
    if (order.status === "cancelled" || order.status === "completed") {
        throw new HttpError(409, "Đơn hàng đã kết thúc, không thể hủy");
    }
    if (!byAdmin && order.status !== "pending") {
        throw new HttpError(409, "Quán đã bắt đầu pha chế, vui lòng gọi hotline 1900 0000 để hủy");
    }

    // Cộng lại tồn kho cho từng sản phẩm (theo id tăng dần, cùng thứ tự với lúc đặt hàng)
    const [items] = await conn.query(
        "SELECT product_id, quantity FROM order_items WHERE order_id = ? ORDER BY product_id",
        [order.id]
    );
    for (const item of items) {
        await conn.query("UPDATE products SET stock = stock + ? WHERE id = ?", [item.quantity, item.product_id]);
    }
    if (order.coupon_code) {
        await conn.query("UPDATE coupons SET used_count = GREATEST(used_count, 1) - 1 WHERE code = ?", [
            order.coupon_code,
        ]);
    }

    const wasPaid = order.payment_status === "paid";
    await conn.query("UPDATE payments SET status = ? WHERE order_id = ? AND status IN ('pending', 'success')", [
        wasPaid ? "refunded" : "failed",
        order.id,
    ]);
    await conn.query("UPDATE orders SET status = 'cancelled', payment_status = ?, updated_at = ? WHERE id = ?", [
        wasPaid ? "refunded" : order.payment_status,
        new Date(),
        order.id,
    ]);
    await addHistory(conn, order.id, "cancelled");
}

export async function cancel(orderId, byAdmin) {
    await withTransaction(async (conn) => cancelOrder(conn, await lockRow(conn, orderId), byAdmin));
    return buildOrder(await findRowById(orderId));
}

// Chuyển đơn sang bước kế tiếp (hoặc hủy)
export async function changeStatus(orderId, next, byAdmin) {
    await withTransaction(async (conn) => {
        const order = await lockRow(conn, orderId);
        if (!ALL_STATUS.includes(next)) throw new HttpError(400, "Trạng thái không hợp lệ");
        if (order.status === "completed" || order.status === "cancelled") {
            throw new HttpError(409, "Đơn hàng đã kết thúc, không thể đổi trạng thái");
        }
        if (next === "cancelled") return cancelOrder(conn, order, byAdmin);
        if (STATUS_FLOW.indexOf(next) !== STATUS_FLOW.indexOf(order.status) + 1) {
            throw new HttpError(400, "Chỉ được chuyển sang bước kế tiếp");
        }

        await conn.query("UPDATE orders SET status = ?, updated_at = ? WHERE id = ?", [next, new Date(), order.id]);
        await addHistory(conn, order.id, next);

        // Giao xong mà chưa thanh toán (COD): coi như đã thu tiền mặt
        if (next === "completed" && order.payment_status === "unpaid") {
            await settlePayment(conn, await lockRow(conn, order.id), `CASH-${Date.now()}`);
        }
    });
    return buildOrder(await findRowById(orderId));
}

// ============ Thống kê cho quản trị ============
export async function getStats() {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const [[orders], [[customers]], [[revenue]], [[today]], [byStatusRows], [topProducts]] = await Promise.all([
        pool.query("SELECT COUNT(*) AS n FROM orders"),
        pool.query("SELECT COUNT(*) AS n FROM users WHERE role = 'customer'"),
        pool.query("SELECT COALESCE(SUM(amount), 0) AS n FROM payments WHERE status = 'success'"),
        pool.query("SELECT COALESCE(SUM(amount), 0) AS n FROM payments WHERE status = 'success' AND paid_at >= ?", [
            startOfToday,
        ]),
        pool.query("SELECT status, COUNT(*) AS n FROM orders GROUP BY status"),
        pool.query(
            `SELECT oi.product_name AS name, SUM(oi.quantity) AS sold
             FROM order_items oi JOIN orders o ON o.id = oi.order_id
             WHERE o.status <> 'cancelled'
             GROUP BY oi.product_id, oi.product_name
             ORDER BY sold DESC
             LIMIT 5`
        ),
    ]);

    const byStatus = Object.fromEntries(ALL_STATUS.map((s) => [s, 0]));
    for (const r of byStatusRows) byStatus[r.status] = r.n;

    return {
        totalOrders: orders[0].n,
        customers: customers.n,
        revenue: Number(revenue.n),
        todayRevenue: Number(today.n),
        byStatus,
        topProducts: topProducts.map((r) => ({ name: r.name, sold: Number(r.sold) })),
    };
}
