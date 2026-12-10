import * as User from "../models/user.model.js";
import { HttpError } from "../utils/HttpError.js";
import { hashToken } from "../utils/security.js";

// Đọc token trong header Authorization và gắn người dùng vào req.user (nếu có)
export async function loadUser(req, res, next) {
    req.user = null;
    req.token = "";
    const header = req.headers.authorization ?? "";
    if (header.startsWith("Bearer ")) {
        req.token = header.slice(7);
        req.user = (await User.findBySession(hashToken(req.token))) ?? null;
    }
    next();
}

export const requireAuth = (req, res, next) =>
    req.user ? next() : next(new HttpError(401, "Vui lòng đăng nhập"));

export const requireAdmin = (req, res, next) => {
    if (!req.user) return next(new HttpError(401, "Vui lòng đăng nhập"));
    if (req.user.role !== "admin") return next(new HttpError(403, "Bạn không có quyền quản trị"));
    next();
};