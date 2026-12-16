import * as Order from "../models/order.model.js";
import { HttpError } from "../utils/HttpError.js";

// Tìm đơn theo mã và kiểm tra quyền truy cập:
//  - admin: xem được mọi đơn
//  - khách đăng nhập: chỉ xem đơn của mình
//  - khách vãng lai: phải gửi kèm ?phone= đúng số điện thoại đã đặt hàng
// Không có quyền cũng trả 404 để không lộ đơn đó có tồn tại
async function loadOrderRow(req) {
    const row = await Order.findRowByCode(req.params.code);

    const isAdmin = req.user?.role === "admin";
    const isOwner = Boolean(row && req.user && row.user_id === req.user.id);
    const phone = typeof req.query.phone === "string" ? req.query.phone.trim() : "";
    const phoneOk = Boolean(row && phone && phone === String(row.phone).trim());

    if (!row || !(isAdmin || isOwner || phoneOk)) {
        throw new HttpError(404, "Không tìm thấy đơn hàng");
    }
    return row;
}

// userId luôn lấy từ token, không bao giờ lấy từ body do client gửi lên
export async function create(req, res) {
    const order = await Order.create({ ...req.valid.body, userId: req.user?.id ?? null });
    res.status(201).json(order);
}

export async function getMine(req, res) {
    res.json(await Order.findByUser(req.user.id));
}

export async function getByCode(req, res) {
    const row = await loadOrderRow(req);
    res.json(await Order.buildOrder(row));
}

export async function invoice(req, res) {
    const row = await loadOrderRow(req);
    res.json(await Order.getInvoice(row));
}

export async function pay(req, res) {
    const row = await loadOrderRow(req);
    res.json(await Order.pay(row.id));
}

export async function cancel(req, res) {
    const row = await loadOrderRow(req);
    const byAdmin = req.user?.role === "admin";
    res.json(await Order.cancel(row.id, byAdmin));
}

// ----- Quản trị (route đã được requireAdmin bảo vệ) -----
export async function stats(req, res) {
    res.json(await Order.getStats());
}

export async function list(req, res) {
    const { status } = req.valid?.query ?? {};
    res.json(await Order.findAll({ status }));
}

export async function updateStatus(req, res) {
    const row = await Order.findRowByCode(req.params.code);
    if (!row) throw new HttpError(404, "Không tìm thấy đơn hàng");
    res.json(await Order.changeStatus(row.id, req.valid.body.status, true));
}