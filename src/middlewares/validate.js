// Kiểm tra dữ liệu đầu vào bằng schema zod.
// source: "body" | "query" | "params"
export const validate = (schema, source = "body") => (req, res, next) => {
    const result = schema.safeParse(req[source] ?? {});
    if (!result.success) {
        return res.status(400).json({
            message: "Dữ liệu không hợp lệ",
            errors: result.error.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
        });
    }
    // Express 5: req.query chỉ đọc, nên lưu dữ liệu đã kiểm tra vào req.valid
    req.valid = { ...req.valid, [source]: result.data };
    next();
};