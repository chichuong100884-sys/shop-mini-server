import { Router } from "express";
import * as orderController from "../controllers/order.controller.js";
import { requireAdmin, requireAuth } from "../middlewares/auth.js";
import { validate } from "../middlewares/validate.js";
import {
    orderCodeSchema,
    orderListQuerySchema,
    orderSchema,
    phoneQuerySchema,
    statusBodySchema,
} from "../validators/order.schema.js";

const router = Router();
const byCode = validate(orderCodeSchema, "params");
const withPhone = validate(phoneQuerySchema, "query");

router.post("/", validate(orderSchema), orderController.create);
router.get("/", requireAdmin, validate(orderListQuerySchema, "query"), orderController.list); // ?status=pending
router.get("/mine", requireAuth, orderController.getMine); // phải đặt trước /:code

router.get("/:code", byCode, withPhone, orderController.getByCode);
router.get("/:code/invoice", byCode, withPhone, orderController.getInvoice);
router.post("/:code/pay", byCode, withPhone, orderController.pay);
router.post("/:code/cancel", byCode, withPhone, orderController.cancel);
router.patch("/:code/status", requireAdmin, byCode, validate(statusBodySchema), orderController.updateStatus);

export default router;