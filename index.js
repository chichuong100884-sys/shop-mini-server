import express from "express";
import { db, transaction } from "./db.js";
import { hashPassword, hashToken, newToken, verifyPassword } from "./security.js";

const app = express();
const PORT = process.env.PORT || 3001;

// Quy tắc tính tiền: phải khớp với src/utils/order.ts ở frontend
const FREE_SHIP_THRESHOLD = 150000;
const SHIPPING_FEE = 15000;

const PAYMENTS = ["cod", "bank", "wallet"];
const STATUS_FLOW = ["pending", "preparing", "shipping", "completed"];
const ALL_STATUS = [...STATUS_FLOW, "cancelled"];
const STATUS_NOTE = {
    pending: "Đơn hàng đã được tiếp nhận",
    preparing: "Quán đang pha chế đồ uống",
    shipping: "Đơn hàng đang trên đường giao đến bạn",
    completed: "Giao hàng thành công",
    cancelled: "Đơn hàng đã bị hủy",
};

const SESSION_DAYS = 7;

// true: khách tự bấm "Xác nhận đã thanh toán" (dùng để demo).
// false: chỉ quản trị viên mới xác nhận được. Khi có cổng thanh toán thật hãy đặt DEMO_PAYMENTS=false.
const DEMO_PAYMENTS = process.env.DEMO_PAYMENTS !== "false";

const SELLER = {
    name: "CÔNG TY TNHH TRASUASHOP",
    address: "123 Đường Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh",
    taxCode: "0123456789",
    phone: "1900 0000",
};

class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

const nowIso = () => new Date().toISOString();

// ============ Middleware ============
// Cho phép trang React (localhost:5173) gọi API (localhost:3001)
app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", process.env.CLIENT_ORIGIN || "*");
    res.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.header("Access-Control-Allow-Methods", "GET,POST,PATCH,OPTIONS");
    if (req.method === "OPTIONS") return res.sendStatus(204);
    next();
});
app.use(express.json());

// Đọc token trong header Authorization và gắn người dùng vào req.user (nếu có)
app.use((req, res, next) => {
    req.user = null;
    req.token = "";
    const header = req.headers.authorization ?? "";
    if (header.startsWith("Bearer ")) {
        req.token = header.slice(7);
        const user = db
            .prepare(
                `SELECT u.id, u.email, u.name, u.phone, u.role
                 FROM sessions s JOIN users u ON u.id = s.user_id
                 WHERE s.token_hash = ? AND s.expires_at > ?`
            )
            .get(hashToken(req.token), nowIso());
        if (user) req.user = user;
    }
    next();
});

const requireAuth = (req, res, next) =>
    req.user ? next() : next(new HttpError(401, "Vui lòng đăng nhập"));

const requireAdmin = (req, res, next) => {
    if (!req.user) return next(new HttpError(401, "Vui lòng đăng nhập"));
    if (req.user.role !== "admin") return next(new HttpError(403, "Bạn không có quyền quản trị"));
    next();
};

// ============ Hàm dùng chung ============
const PRODUCT_SELECT = `
    SELECT p.id, p.name, p.price, p.image, p.description, p.stock, c.name AS category
    FROM products p
    JOIN categories c ON c.id = p.category_id
`;

const ORDER_SUMMARY = `
    SELECT o.code, o.created_at AS createdAt, o.customer_name AS customerName, o.phone, o.total,
           o.status, o.payment_status AS paymentStatus, o.payment_method AS payment,
           (SELECT COALESCE(SUM(quantity), 0) FROM order_items WHERE order_id = o.id) AS itemCount
    FROM orders o
`;

function parseId(value) {
    const id = Number(value);
    if (!Number.isInteger(id) || id < 1) throw new HttpError(400, "Mã không hợp lệ");
    return id;
}

const getOrderRow = (id) => db.prepare("SELECT * FROM orders WHERE id = ?").get(id);

function addHistory(orderId, status) {
    db.prepare("INSERT INTO order_status_history (order_id, status, note, created_at) VALUES (?, ?, ?, ?)").run(
        orderId,
        status,
        STATUS_NOTE[status] ?? "",
        nowIso()
    );
}

// Kiểm tra mã giảm giá, trả về dòng trong bảng coupons hoặc báo lỗi
function checkCoupon(codeRaw, subtotal) {
    const code = String(codeRaw ?? "").trim().toUpperCase();
    const coupon = db.prepare("SELECT * FROM coupons WHERE code = ?").get(code);
    if (!coupon || !coupon.active) throw new HttpError(400, "Mã giảm giá không hợp lệ");
    if (coupon.expires_at && coupon.expires_at <= nowIso()) throw new HttpError(400, "Mã giảm giá đã hết hạn");
    if (coupon.max_uses !== null && coupon.used_count >= coupon.max_uses) {
        throw new HttpError(400, "Mã giảm giá đã hết lượt sử dụng");
    }
    if (subtotal < coupon.min_order) {
        throw new HttpError(400, `Đơn hàng tối thiểu ${coupon.min_order.toLocaleString("vi-VN")}đ để dùng mã này`);
    }
    return coupon;
}

// Ghép đơn hàng đầy đủ để trả về frontend
function buildOrder(row) {
    const items = db
        .prepare(
            `SELECT oi.product_id AS id, oi.product_name AS name, oi.unit_price AS price, oi.quantity,
                    p.image, p.description, p.stock, c.name AS category
             FROM order_items oi
             JOIN products p ON p.id = oi.product_id
             JOIN categories c ON c.id = p.category_id
             WHERE oi.order_id = ?
             ORDER BY oi.id`
        )
        .all(row.id)
        .map((r) => ({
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

    const history = db
        .prepare("SELECT status, note, created_at FROM order_status_history WHERE order_id = ? ORDER BY id")
        .all(row.id)
        .map((h) => ({ status: h.status, note: h.note, createdAt: h.created_at }));

    const invoice = db.prepare("SELECT invoice_no FROM invoices WHERE order_id = ?").get(row.id);

    return {
        code: row.code,
        createdAt: row.created_at,
        status: row.status,
        paymentStatus: row.payment_status,
        payment: row.payment_method,
        couponCode: row.coupon_code,
        invoiceNo: invoice ? invoice.invoice_no : null,
        customer: {
            name: row.customer_name,
            phone: row.phone,
            email: row.email,
            address: row.address,
            note: row.note,
        },
        items,
        subtotal: row.subtotal,
        discount: row.discount,
        shipping: row.shipping,
        total: row.total,
        history,
    };
}

// Chỉ chủ đơn, quản trị viên, hoặc người nhập đúng số điện thoại mới xem được đơn
function getAuthorizedOrder(req) {
    const row = db.prepare("SELECT * FROM orders WHERE code = ?").get(String(req.params.code));
    const phone = String(req.query.phone ?? req.body?.phone ?? "").trim();
    const allowed =
        row &&
        ((req.user && (req.user.role === "admin" || row.user_id === req.user.id)) ||
            (phone !== "" && phone === row.phone));
    // Cùng một thông báo cho cả hai trường hợp để không lộ mã đơn nào tồn tại
    if (!allowed) throw new HttpError(404, "Không tìm thấy đơn hàng");
    return row;
}

// Xuất hóa đơn (mỗi đơn chỉ có một hóa đơn)
function issueInvoice(orderId) {
    if (db.prepare("SELECT id FROM invoices WHERE order_id = ?").get(orderId)) return;
    const o = getOrderRow(orderId);
    const next = db.prepare("SELECT COALESCE(MAX(id), 0) + 1 AS n FROM invoices").get().n;
    const invoiceNo = `HD${new Date().getFullYear()}${String(next).padStart(6, "0")}`;
    db.prepare(
        `INSERT INTO invoices
         (invoice_no, order_id, issued_at, buyer_name, buyer_phone, buyer_email, buyer_address,
          subtotal, discount, shipping, total, payment_method)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
        invoiceNo, o.id, nowIso(), o.customer_name, o.phone, o.email, o.address,
        o.subtotal, o.discount, o.shipping, o.total, o.payment_method
    );
}

// Ghi nhận thanh toán thành công và xuất hóa đơn
function settlePayment(order, ref) {
    if (order.payment_status === "paid") throw new HttpError(409, "Đơn hàng đã được thanh toán");
    if (order.status === "cancelled") throw new HttpError(409, "Đơn hàng đã bị hủy");
    const now = nowIso();
    const updated = db
        .prepare(
            "UPDATE payments SET status = 'success', paid_at = ?, transaction_ref = ? WHERE order_id = ? AND status = 'pending'"
        )
        .run(now, ref, order.id);
    if (updated.changes === 0) {
        db.prepare(
            "INSERT INTO payments (order_id, method, amount, status, transaction_ref, created_at, paid_at) VALUES (?, ?, ?, 'success', ?, ?, ?)"
        ).run(order.id, order.payment_method, order.total, ref, now, now);
    }
    db.prepare("UPDATE orders SET payment_status = 'paid', updated_at = ? WHERE id = ?").run(now, order.id);
    issueInvoice(order.id);
}

// Hủy đơn: hoàn kho, hoàn lượt dùng mã, hoàn tiền nếu đã thanh toán
function cancelOrder(order, byAdmin) {
    if (order.status === "cancelled" || order.status === "completed") {
        throw new HttpError(409, "Đơn hàng đã kết thúc, không thể hủy");
    }
    if (!byAdmin && order.status !== "pending") {
        throw new HttpError(409, "Quán đã bắt đầu pha chế, vui lòng gọi hotline 1900 0000 để hủy");
    }

    const restock = db.prepare("UPDATE products SET stock = stock + ? WHERE id = ?");
    for (const item of db.prepare("SELECT product_id, quantity FROM order_items WHERE order_id = ?").all(order.id)) {
        restock.run(item.quantity, item.product_id);
    }
    if (order.coupon_code) {
        db.prepare("UPDATE coupons SET used_count = MAX(used_count - 1, 0) WHERE code = ?").run(order.coupon_code);
    }

    const wasPaid = order.payment_status === "paid";
    db.prepare("UPDATE payments SET status = ? WHERE order_id = ? AND status IN ('pending', 'success')").run(
        wasPaid ? "refunded" : "failed",
        order.id
    );
    db.prepare("UPDATE orders SET status = 'cancelled', payment_status = ?, updated_at = ? WHERE id = ?").run(
        wasPaid ? "refunded" : order.payment_status,
        nowIso(),
        order.id
    );
    addHistory(order.id, "cancelled");
}

// Chuyển đơn sang bước kế tiếp
function advanceOrder(order, next, byAdmin) {
    if (!ALL_STATUS.includes(next)) throw new HttpError(400, "Trạng thái không hợp lệ");
    if (order.status === "completed" || order.status === "cancelled") {
        throw new HttpError(409, "Đơn hàng đã kết thúc, không thể đổi trạng thái");
    }
    if (next === "cancelled") return cancelOrder(order, byAdmin);
    if (STATUS_FLOW.indexOf(next) !== STATUS_FLOW.indexOf(order.status) + 1) {
        throw new HttpError(400, "Chỉ được chuyển sang bước kế tiếp");
    }

    db.prepare("UPDATE orders SET status = ?, updated_at = ? WHERE id = ?").run(next, nowIso(), order.id);
    addHistory(order.id, next);

    // Giao xong mà chưa thanh toán (COD): coi như đã thu tiền mặt
    if (next === "completed" && order.payment_status === "unpaid") {
        settlePayment(getOrderRow(order.id), `CASH-${Date.now()}`);
    }
}

// ============ API tài khoản ============
function startSession(userId) {
    const token = newToken();
    const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
    db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(nowIso());
    db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").run(
        hashToken(token),
        userId,
        expires
    );
    return token;
}

const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name, phone: u.phone, role: u.role });

app.post("/api/auth/register", (req, res) => {
    const body = req.body ?? {};
    const name = String(body.name ?? "").trim();
    const email = String(body.email ?? "").trim().toLowerCase();
    const phone = String(body.phone ?? "").trim();
    const password = String(body.password ?? "");

    if (!name) throw new HttpError(400, "Vui lòng nhập họ tên");
    if (!/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, "Email không hợp lệ");
    if (phone && !/^(0|\+84)\d{9}$/.test(phone)) throw new HttpError(400, "Số điện thoại không hợp lệ");
    if (password.length < 6) throw new HttpError(400, "Mật khẩu cần ít nhất 6 ký tự");
    if (db.prepare("SELECT id FROM users WHERE email = ?").get(email)) {
        throw new HttpError(409, "Email này đã được đăng ký");
    }

    const result = db
        .prepare(
            "INSERT INTO users (email, name, phone, password_hash, role, created_at) VALUES (?, ?, ?, ?, 'customer', ?)"
        )
        .run(email, name, phone, hashPassword(password), nowIso());
    const user = db
        .prepare("SELECT id, email, name, phone, role FROM users WHERE id = ?")
        .get(result.lastInsertRowid);

    res.status(201).json({ token: startSession(user.id), user: publicUser(user) });
});

app.post("/api/auth/login", (req, res) => {
    const email = String(req.body?.email ?? "").trim().toLowerCase();
    const password = String(req.body?.password ?? "");
    const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);

    if (!user || !verifyPassword(password, user.password_hash)) {
        throw new HttpError(401, "Email hoặc mật khẩu không đúng");
    }
    res.json({ token: startSession(user.id), user: publicUser(user) });
});

app.post("/api/auth/logout", (req, res) => {
    if (req.token) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(req.token));
    res.json({ ok: true });
});

app.get("/api/auth/me", requireAuth, (req, res) => {
    res.json(publicUser(req.user));
});

// ============ API sản phẩm ============
app.get("/api/health", (req, res) => {
    res.json({ ok: true });
});

app.get("/api/categories", (req, res) => {
    res.json(db.prepare("SELECT name FROM categories ORDER BY id").all().map((r) => r.name));
});

app.get("/api/products", (req, res) => {
    const category = typeof req.query.category === "string" ? req.query.category.trim() : "";
    const rows = category
        ? db.prepare(`${PRODUCT_SELECT} WHERE c.name = ? ORDER BY p.id`).all(category)
        : db.prepare(`${PRODUCT_SELECT} ORDER BY p.id`).all();
    res.json(rows);
});

app.get("/api/products/:id", (req, res) => {
    const product = db.prepare(`${PRODUCT_SELECT} WHERE p.id = ?`).get(parseId(req.params.id));
    if (!product) throw new HttpError(404, "Không tìm thấy sản phẩm");
    res.json(product);
});

app.get("/api/products/:id/similar", (req, res) => {
    const id = parseId(req.params.id);
    const limit = Math.min(12, Math.max(1, Number(req.query.limit) || 3));
    res.json(
        db
            .prepare(
                `${PRODUCT_SELECT}
                 WHERE p.category_id = (SELECT category_id FROM products WHERE id = ?) AND p.id != ?
                 ORDER BY p.id
                 LIMIT ?`
            )
            .all(id, id, limit)
    );
});

// ============ API mã giảm giá ============
app.get("/api/coupons", (req, res) => {
    res.json(
        db
            .prepare(
                `SELECT code, percent, min_order AS minOrder, description
                 FROM coupons
                 WHERE active = 1
                   AND (expires_at IS NULL OR expires_at > ?)
                   AND (max_uses IS NULL OR used_count < max_uses)
                 ORDER BY id`
            )
            .all(nowIso())
    );
});

app.post("/api/coupons/validate", (req, res) => {
    const subtotal = Number(req.body?.subtotal) || 0;
    const c = checkCoupon(req.body?.code, subtotal);
    res.json({ code: c.code, percent: c.percent, minOrder: c.min_order, description: c.description });
});

// ============ API đơn hàng ============
app.post("/api/orders", (req, res) => {
    const { customer = {}, items, payment, coupon } = req.body ?? {};

    const name = String(customer.name ?? "").trim();
    const phone = String(customer.phone ?? "").trim();
    const email = String(customer.email ?? "").trim();
    const address = String(customer.address ?? "").trim();
    const note = String(customer.note ?? "").trim();

    if (!name) throw new HttpError(400, "Vui lòng nhập họ tên");
    if (!/^(0|\+84)\d{9}$/.test(phone)) throw new HttpError(400, "Số điện thoại không hợp lệ");
    if (email && !/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, "Email không hợp lệ");
    if (!address) throw new HttpError(400, "Vui lòng nhập địa chỉ giao hàng");
    if (!PAYMENTS.includes(payment)) throw new HttpError(400, "Phương thức thanh toán không hợp lệ");

    // Gộp các dòng trùng sản phẩm
    const wanted = new Map();
    for (const item of Array.isArray(items) ? items : []) {
        const productId = Number(item?.productId);
        const quantity = Number(item?.quantity);
        if (!Number.isInteger(productId) || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
            throw new HttpError(400, "Sản phẩm trong giỏ hàng không hợp lệ");
        }
        wanted.set(productId, (wanted.get(productId) ?? 0) + quantity);
    }
    if (wanted.size === 0) throw new HttpError(400, "Giỏ hàng đang trống");

    const orderCode = transaction(() => {
        const findProduct = db.prepare("SELECT id, name, price, stock FROM products WHERE id = ?");
        const lines = [];
        let subtotal = 0;

        for (const [productId, quantity] of wanted) {
            const product = findProduct.get(productId);
            if (!product) throw new HttpError(404, `Sản phẩm #${productId} không tồn tại`);
            if (product.stock < quantity) {
                throw new HttpError(
                    409,
                    product.stock === 0 ? `${product.name} đã hết hàng` : `${product.name} chỉ còn ${product.stock} ly`
                );
            }
            subtotal += product.price * quantity;
            lines.push({ product, quantity });
        }

        // Server tự tính tiền, không tin số tiền từ trình duyệt
        const couponRow = coupon ? checkCoupon(coupon, subtotal) : null;
        const discount = couponRow ? Math.round((subtotal * couponRow.percent) / 100) : 0;
        const shipping = subtotal >= FREE_SHIP_THRESHOLD ? 0 : SHIPPING_FEE;
        const total = subtotal - discount + shipping;

        const code = "TS" + Date.now().toString().slice(-8) + Math.floor(Math.random() * 90 + 10);
        const now = nowIso();

        const result = db
            .prepare(
                `INSERT INTO orders
                 (code, user_id, customer_name, phone, email, address, note, status, payment_method,
                  payment_status, coupon_code, subtotal, discount, shipping, total, created_at, updated_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, 'unpaid', ?, ?, ?, ?, ?, ?, ?)`
            )
            .run(
                code, req.user ? req.user.id : null, name, phone, email, address, note, payment,
                couponRow ? couponRow.code : null,
                subtotal, discount, shipping, total, now, now
            );
        const orderId = result.lastInsertRowid;

        const insertItem = db.prepare(
            "INSERT INTO order_items (order_id, product_id, product_name, unit_price, quantity) VALUES (?, ?, ?, ?, ?)"
        );
        // Chỉ trừ kho khi còn đủ hàng, tránh hai người mua cùng lúc làm kho bị âm
        const decreaseStock = db.prepare("UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?");

        for (const { product, quantity } of lines) {
            insertItem.run(orderId, product.id, product.name, product.price, quantity);
            if (decreaseStock.run(quantity, product.id, quantity).changes !== 1) {
                throw new HttpError(409, `${product.name} vừa hết hàng, vui lòng thử lại`);
            }
        }

        if (couponRow) db.prepare("UPDATE coupons SET used_count = used_count + 1 WHERE id = ?").run(couponRow.id);

        db.prepare(
            "INSERT INTO payments (order_id, method, amount, status, created_at) VALUES (?, ?, ?, 'pending', ?)"
        ).run(orderId, payment, total, now);
        addHistory(orderId, "pending");

        return code;
    });

    const row = db.prepare("SELECT * FROM orders WHERE code = ?").get(orderCode);
    res.status(201).json(buildOrder(row));
});

// Phải đặt trước /api/orders/:code
app.get("/api/orders/mine", requireAuth, (req, res) => {
    res.json(db.prepare(`${ORDER_SUMMARY} WHERE o.user_id = ? ORDER BY o.id DESC`).all(req.user.id));
});

app.get("/api/orders/:code", (req, res) => {
    res.json(buildOrder(getAuthorizedOrder(req)));
});

app.get("/api/orders/:code/invoice", (req, res) => {
    const order = getAuthorizedOrder(req);
    const inv = db.prepare("SELECT * FROM invoices WHERE order_id = ?").get(order.id);
    if (!inv) throw new HttpError(404, "Đơn hàng chưa có hóa đơn (hóa đơn được xuất sau khi thanh toán)");

    const items = db
        .prepare(
            `SELECT product_name AS name, unit_price AS unitPrice, quantity, unit_price * quantity AS amount
             FROM order_items WHERE order_id = ? ORDER BY id`
        )
        .all(order.id);

    res.json({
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
    });
});

app.post("/api/orders/:code/pay", (req, res) => {
    const order = getAuthorizedOrder(req);
    const isAdmin = req.user?.role === "admin";
    if (!isAdmin && !DEMO_PAYMENTS) throw new HttpError(403, "Thanh toán sẽ được quán xác nhận sau khi nhận tiền");
    if (order.payment_method === "cod" && !isAdmin) {
        throw new HttpError(400, "Đơn COD được thanh toán khi nhận hàng");
    }
    transaction(() => settlePayment(order, `${order.payment_method.toUpperCase()}-${Date.now()}`));
    res.json(buildOrder(getOrderRow(order.id)));
});

app.post("/api/orders/:code/cancel", (req, res) => {
    const order = getAuthorizedOrder(req);
    transaction(() => cancelOrder(order, req.user?.role === "admin"));
    res.json(buildOrder(getOrderRow(order.id)));
});

// ============ API quản trị ============
app.get("/api/admin/stats", requireAdmin, (req, res) => {
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);

    const byStatus = {};
    for (const s of ALL_STATUS) byStatus[s] = 0;
    for (const r of db.prepare("SELECT status, COUNT(*) AS n FROM orders GROUP BY status").all()) {
        byStatus[r.status] = r.n;
    }

    res.json({
        totalOrders: db.prepare("SELECT COUNT(*) AS n FROM orders").get().n,
        customers: db.prepare("SELECT COUNT(*) AS n FROM users WHERE role = 'customer'").get().n,
        revenue: db.prepare("SELECT COALESCE(SUM(amount), 0) AS n FROM payments WHERE status = 'success'").get().n,
        todayRevenue: db
            .prepare("SELECT COALESCE(SUM(amount), 0) AS n FROM payments WHERE status = 'success' AND paid_at >= ?")
            .get(startOfToday.toISOString()).n,
        byStatus,
        topProducts: db
            .prepare(
                `SELECT oi.product_name AS name, SUM(oi.quantity) AS sold
                 FROM order_items oi JOIN orders o ON o.id = oi.order_id
                 WHERE o.status != 'cancelled'
                 GROUP BY oi.product_id
                 ORDER BY sold DESC
                 LIMIT 5`
            )
            .all(),
    });
});

app.get("/api/admin/orders", requireAdmin, (req, res) => {
    const status = String(req.query.status ?? "");
    const rows = ALL_STATUS.includes(status)
        ? db.prepare(`${ORDER_SUMMARY} WHERE o.status = ? ORDER BY o.id DESC LIMIT 200`).all(status)
        : db.prepare(`${ORDER_SUMMARY} ORDER BY o.id DESC LIMIT 200`).all();
    res.json(rows);
});

app.patch("/api/admin/orders/:code/status", requireAdmin, (req, res) => {
    const order = db.prepare("SELECT * FROM orders WHERE code = ?").get(String(req.params.code));
    if (!order) throw new HttpError(404, "Không tìm thấy đơn hàng");
    transaction(() => advanceOrder(order, String(req.body?.status ?? ""), true));
    res.json(buildOrder(getOrderRow(order.id)));
});

// ============ Xử lý lỗi ============
app.use("/api", (req, res) => {
    res.status(404).json({ message: "Không tìm thấy đường dẫn API" });
});

app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err.type === "entity.parse.failed") {
        return res.status(400).json({ message: "Dữ liệu gửi lên không hợp lệ" });
    }
    const status = err instanceof HttpError ? err.status : 500;
    if (status === 500) console.error(err);
    res.status(status).json({ message: status === 500 ? "Lỗi máy chủ" : err.message });
});

app.listen(PORT, () => {
    console.log(`API TraSuaShop chạy tại http://localhost:${PORT}`);
});