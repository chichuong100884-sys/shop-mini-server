import { z } from "zod";

export const couponCheckSchema = z.object({
    code: z.string().trim().min(1, "Vui lòng nhập mã giảm giá").max(50),
    subtotal: z.coerce.number().min(0).default(0),
});