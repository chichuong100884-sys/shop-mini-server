import { DEMO_PAYMENTS } from "../constants.js";
import * as Order from "../models/order.model.js";
import { HttpError } from "../utils/HttpError.js";

// Chỉ chủ đơn, quản trị viên, hoặc người nhập đúng số điện thoại mới xem được đơn
async function getAuthorizedRow(req) {
    const row = await Order.findRowByCode(req.valid.params.code);
    const phone = req.valid.query?.phone ?? "";
    const allowed =
        row &&
        ((req.user && (req.user.role === "admin" || row.user_id === req.user.id)) ||
            (phone !== "" && phone === row.phone));
    // Cùng một thông báo cho cả hai trường hợp để không lộ mã đơn nào tồn tại
    if (!allowed) throw new HttpError(404, "Không tìm thấy đơn hàng");
    return row;
}

export async function create(req, res) {
    const order = await Order.create({ ...req.valid.body, userId: req.user ? req.user.id : null });
    res.status(201).json(order);
}

export async function getMine(req, res) {
    res.json(await Order.findByUser(req.user.id));
}

export async function getByCode(req, res) {
    res.json(await Order.buildOrder(await getAuthorizedRow(req)));
}

export async function getInvoice(req, res) {
    res.json(await Order.getInvoice(await getAuthorizedRow(req)));
}

export async function pay(req, res) {
    const row = await getAuthorizedRow(req);
    const isAdmin = req.user?.role === "admin";
    if (!isAdmin && !DEMO_PAYMENTS) throw new HttpError(403, "Thanh toán sẽ được quán xác nhận sau khi nhận tiền");
    if (row.payment_method === "cod" && !isAdmin) {
        throw new HttpError(400, "Đơn COD được thanh toán khi nhận hàng");
    }
    res.json(await Order.pay(row.id));
}

export async function cancel(req, res) {
    const row = await getAuthorizedRow(req);
    res.json(await Order.cancel(row.id, req.user?.role === "admin"));
}

// ----- Quản trị -----
export async function list(req, res) {
    res.json(await Order.findAll(req.valid.query));
}

export async function updateStatus(req, res) {
    const row = await Order.findRowByCode(req.valid.params.code);
    if (!row) throw new HttpError(404, "Không tìm thấy đơn hàng");
    res.json(await Order.changeStatus(row.id, req.valid.body.status, true));
}

export async function stats(req, res) {
    res.json(await Order.getStats());
}