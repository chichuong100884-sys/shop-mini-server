import { z } from "zod";

const email = z.string().trim().toLowerCase().pipe(z.email("Email không hợp lệ"));

export const registerSchema = z.object({
    name: z.string().trim().min(1, "Vui lòng nhập họ tên").max(100),
    email,
    phone: z.string().trim().regex(/^$|^(0|\+84)\d{9}$/, "Số điện thoại không hợp lệ").default(""),
    password: z.string().min(6, "Mật khẩu cần ít nhất 6 ký tự").max(100),
});

export const loginSchema = z.object({
    email: z.string().trim().toLowerCase().min(1, "Vui lòng nhập email"),
    password: z.string().min(1, "Vui lòng nhập mật khẩu"),
});