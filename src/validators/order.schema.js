import { z } from "zod";
import { ALL_STATUS, PAYMENTS } from "../constants.js";

export const orderSchema = z.object({
    customer: z.object({
        name: z.string().trim().min(2, "Họ tên tối thiểu 2 ký tự").max(100),
        phone: z.string().trim().regex(/^(0|\+84)\d{9}$/, "Số điện thoại không hợp lệ"),
        email: z.string().trim().max(255).regex(/^$|^\S+@\S+\.\S+$/, "Email không hợp lệ").default(""),
        address: z.string().trim().min(5, "Địa chỉ quá ngắn").max(255),
        note: z.string().trim().max(500).default(""),
    }),
    payment: z.enum(PAYMENTS, { error: "Phương thức thanh toán không hợp lệ" }),
    coupon: z.string().trim().max(50).optional(),
    items: z
        .array(
            z.object({
                productId: z.coerce.number().int().positive("Mã sản phẩm không hợp lệ"),
                quantity: z.coerce.number().int().min(1, "Số lượng tối thiểu là 1").max(99, "Tối đa 99 mỗi món"),
            })
        )
        .min(1, "Giỏ hàng đang trống"),
});

export const orderCodeSchema = z.object({
    code: z.string().trim().min(1).max(30),
});

// Khách vãng lai xem đơn bằng số điện thoại đã dùng khi đặt hàng
export const phoneQuerySchema = z.object({
    phone: z.string().trim().max(20).optional(),
});

// ?status= để trống thì coi như không lọc
export const orderListQuerySchema = z.object({
    status: z.preprocess(
        (v) => (v === "" ? undefined : v),
        z.enum(ALL_STATUS, { error: "Trạng thái không hợp lệ" }).optional()
    ),
});

export const statusBodySchema = z.object({
    status: z.enum(ALL_STATUS, { error: "Trạng thái không hợp lệ" }),
});