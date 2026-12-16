import { z } from "zod";

export const registerSchema = z.object({
    fullName: z.string().trim().min(2, "Họ tên tối thiểu 2 ký tự").max(100),
    email: z.string().trim().toLowerCase().pipe(z.email("Email không hợp lệ")),
    password: z
        .string()
        .min(8, "Mật khẩu tối thiểu 8 ký tự")
        .regex(/[A-Za-z]/, "Mật khẩu phải có chữ")
        .regex(/\d/, "Mật khẩu phải có số"),
});

export const loginSchema = z.object({
    email: z.string().trim().toLowerCase().pipe(z.email("Email không hợp lệ")),
    password: z.string().min(1, "Nhập mật khẩu"),
});