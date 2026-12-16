import { Router } from "express";
import { optionalAuth, requireAuth } from "../middlewares/auth.js";
import { validate } from "../middlewares/validate.js";
import { orderCodeSchema, orderSchema } from "../validators/order.schema.js";
import * as orderController from "../controllers/order.controller.js";

const router = Router();

// Đơn của tôi: bắt buộc đăng nhập. Phải khai báo TRƯỚC /:code, nếu không "mine" bị hiểu là một mã đơn
router.get("/mine", requireAuth, orderController.getMine);

// Đặt hàng: khách đăng nhập (đơn gắn với tài khoản) hoặc khách vãng lai
router.post("/", optionalAuth, validate(orderSchema), orderController.create);

// Xem, thanh toán, hủy, hóa đơn: chủ đơn, admin, hoặc khách vãng lai kèm ?phone=
router.get("/:code", optionalAuth, validate(orderCodeSchema, "params"), orderController.getByCode);
router.get("/:code/invoice", optionalAuth, validate(orderCodeSchema, "params"), orderController.invoice);
router.post("/:code/pay", optionalAuth, validate(orderCodeSchema, "params"), orderController.pay);
router.post("/:code/cancel", optionalAuth, validate(orderCodeSchema, "params"), orderController.cancel);

export default router;