import { z } from "zod";

export const productSchema = z.object({
    name: z.string().trim().min(2, "Tên sản phẩm tối thiểu 2 ký tự").max(200),
    price: z.coerce.number().int().min(0, "Giá không được âm"),
    stock: z.coerce.number().int().min(0, "Tồn kho không được âm").default(0),
    categoryId: z.coerce.number({ error: "Chưa chọn danh mục" }).int().positive("Chưa chọn danh mục"),
    image: z.string().trim().max(500).default(""),
    description: z.string().trim().max(2000).default(""),
});

export const productQuerySchema = z.object({
    keyword: z.string().trim().optional(),
    categoryId: z.coerce.number().int().positive().optional(),
    category: z.string().trim().optional(), // lọc theo tên danh mục (frontend đang dùng)
    sort: z.enum(["newest", "oldest", "price_asc", "price_desc"]).default("newest"),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(12),
});

export const similarQuerySchema = z.object({
    limit: z.coerce.number().int().min(1).max(12).default(3),
});

export const idParamSchema = z.object({
    id: z.coerce.number().int().positive("id phải là số nguyên dương"),
});