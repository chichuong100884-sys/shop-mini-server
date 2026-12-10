import { Router } from "express";
import * as orderController from "../controllers/order.controller.js";
import { requireAdmin } from "../middlewares/auth.js";
import { validate } from "../middlewares/validate.js";
import { orderCodeSchema, orderListQuerySchema, statusBodySchema } from "../validators/order.schema.js";

const router = Router();
router.use(requireAdmin);

router.get("/stats", orderController.stats);
router.get("/orders", validate(orderListQuerySchema, "query"), orderController.list);
router.patch(
    "/orders/:code/status",
    validate(orderCodeSchema, "params"),
    validate(statusBodySchema),
    orderController.updateStatus
);

export default router;