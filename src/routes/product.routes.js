import { Router } from "express";
import * as productController from "../controllers/product.controller.js";
import { requireAdmin } from "../middlewares/auth.js";
import { validate } from "../middlewares/validate.js";
import { idParamSchema, productQuerySchema, productSchema, similarQuerySchema } from "../validators/product.schema.js";

const router = Router();

// Xem sản phẩm: ai cũng được
router.get("/", validate(productQuerySchema, "query"), productController.getAll);
router.get("/:id", validate(idParamSchema, "params"), productController.getById);
router.get(
    "/:id/similar",
    validate(idParamSchema, "params"),
    validate(similarQuerySchema, "query"),
    productController.getSimilar
);

// Thêm, sửa, xóa: chỉ admin
router.post("/", ...requireAdmin, validate(productSchema), productController.create);
router.put("/:id", ...requireAdmin, validate(idParamSchema, "params"), validate(productSchema), productController.update);
router.delete("/:id", ...requireAdmin, validate(idParamSchema, "params"), productController.remove);

export default router;