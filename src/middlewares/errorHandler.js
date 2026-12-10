export function notFound(req, res) {
    res.status(404).json({ message: `Không tìm thấy ${req.method} ${req.originalUrl}` });
}

// Middleware lỗi có 4 tham số. Express 5 tự chuyển lỗi của hàm async tới đây.
// eslint-disable-next-line no-unused-vars
export function errorHandler(err, req, res, next) {
    if (res.headersSent) return next(err);

    // JSON gửi lên bị sai cú pháp
    if (err.type === "entity.parse.failed") {
        return res.status(400).json({ message: "Dữ liệu gửi lên không phải JSON hợp lệ" });
    }
    // Lỗi từ MySQL
    if (err.code === "ER_NO_REFERENCED_ROW_2") {
        return res.status(400).json({ message: "Dữ liệu tham chiếu không tồn tại (ví dụ: sai categoryId)" });
    }
    if (err.code === "ER_ROW_IS_REFERENCED_2") {
        return res.status(409).json({ message: "Không xóa được vì dữ liệu đang được sử dụng (ví dụ: đã có đơn hàng)" });
    }
    if (err.code === "ER_DUP_ENTRY") {
        return res.status(409).json({ message: "Dữ liệu bị trùng" });
    }

    const status = err.status || 500;
    if (status === 500) console.error(err);
    res.status(status).json({ message: status === 500 ? "Lỗi máy chủ, vui lòng thử lại sau" : err.message });
}