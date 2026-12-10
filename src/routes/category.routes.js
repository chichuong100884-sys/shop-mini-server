import { Router } from "express";
import * as categoryController from "../controllers/category.controller.js";

const router = Router();
router.get("/", categoryController.getAll);

export default router;