import * as Coupon from "../models/coupon.model.js";

export async function getAll(req, res) {
    res.json(await Coupon.findAvailable());
}

export async function validate(req, res) {
    const { code, subtotal } = req.valid.body;
    const c = await Coupon.check(code, subtotal);
    res.json({ code: c.code, percent: c.percent, minOrder: c.min_order, description: c.description });
}