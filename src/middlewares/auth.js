import * as User from "../models/user.model.js";
import { verifyToken } from "../utils/token.js";
import { HttpError } from "../utils/HttpError.js";

// Chạy cho mọi request (gắn trong app.js).
// Có header "Authorization: Bearer <token>" hợp lệ thì gắn req.user, ngược lại bỏ qua.
export async function loadUser(req, res, next) {
    const [scheme, token] = (req.headers.authorization || "").split(" ");
    if (scheme === "Bearer" && token) {
        try {
            const payload = verifyToken(token);
            const user = await User.findById(payload.sub);
            if (user) req.user = user;
        } catch {
            // Token sai hoặc hết hạn: coi như chưa đăng nhập, route cần đăng nhập sẽ trả 401
        }
    }
    next();
}

// Dùng ở route mà khách vãng lai vẫn được vào (đặt hàng, xem đơn bằng số điện thoại).
// loadUser đã gắn req.user rồi nên chỉ cần cho đi tiếp.
export function optionalAuth(req, res, next) {
    next();
}

// Bắt buộc đăng nhập
export function requireAuth(req, res, next) {
    if (!req.user) throw new HttpError(401, "Bạn cần đăng nhập");
    next();
}

// Phân quyền: chỉ cho phép các vai trò được liệt kê
export const requireRole =
    (...roles) =>
        (req, res, next) => {
            if (!req.user || !roles.includes(req.user.role)) {
                throw new HttpError(403, "Bạn không có quyền thực hiện thao tác này");
            }
            next();
        };

// Gộp sẵn: đăng nhập + phải là admin
export const requireAdmin = [requireAuth, requireRole("admin")];