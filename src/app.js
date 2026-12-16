import express from "express";
import { z } from "zod";
import helmet from "helmet";
import { errorHandler, notFound } from "./middlewares/errorHandler.js";
import { loadUser } from "./middlewares/auth.js";
import adminRoutes from "./routes/admin.routes.js";
import authRoutes from "./routes/auth.routes.js";
import categoryRoutes from "./routes/category.routes.js";
import couponRoutes from "./routes/coupon.routes.js";
import orderRoutes from "./routes/order.routes.js";
import productRoutes from "./routes/product.routes.js";

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error("Thiếu JWT_SECRET trong .env (cần ít nhất 32 ký tự)");
}

// Thông báo lỗi kiểm tra dữ liệu bằng tiếng Việt
z.config(z.locales.vi());

const app = express();

app.use(helmet()); // header bảo mật mặc định

// Cho phép trang React (localhost:5173) gọi API (localhost:3001)
app.use((req, res, next) => {
    res.header("Access-Control-Allow-Origin", process.env.CLIENT_ORIGIN || "*");
    res.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.header("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
    if (req.method === "OPTIONS") return res.sendStatus(204);
    next();
});

app.use(express.json({ limit: "100kb" })); // giới hạn kích thước body
app.use(loadUser); // gắn req.user nếu có token hợp lệ

app.get("/api/health", (req, res) => {
    res.json({ status: "ok", time: new Date().toISOString() });
});

app.use("/api/auth", authRoutes);
app.use("/api/products", productRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/coupons", couponRoutes);
app.use("/api/orders", orderRoutes);
app.use("/api/admin", adminRoutes);

app.use(notFound); // sau tất cả route
app.use(errorHandler); // luôn đặt cuối cùng

export default app;