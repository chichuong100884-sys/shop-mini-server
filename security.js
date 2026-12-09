import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

// Mật khẩu được băm bằng scrypt kèm muối ngẫu nhiên, không bao giờ lưu mật khẩu gốc
export function hashPassword(password) {
    const salt = randomBytes(16).toString("hex");
    const hash = scryptSync(password, salt, 64).toString("hex");
    return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
    const [salt, hash] = String(stored).split(":");
    if (!salt || !hash) return false;
    const expected = Buffer.from(hash, "hex");
    const actual = scryptSync(password, salt, expected.length);
    return timingSafeEqual(expected, actual);
}

export function newToken() {
    return randomBytes(32).toString("hex");
}

// Database chỉ lưu bản băm của token để lộ database cũng không dùng được token
export function hashToken(token) {
    return createHash("sha256").update(token).digest("hex");
}