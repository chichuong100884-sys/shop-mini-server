import { Router } from "express";
import * as couponController from "../controllers/coupon.controller.js";
import { validate } from "../middlewares/validate.js";
import { couponCheckSchema } from "../validators/coupon.schema.js";

const router = Router();
router.get("/", couponController.getAll);
router.post("/validate", validate(couponCheckSchema), couponController.validate);

export default router;