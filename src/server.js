import app from "./app.js";
import pool from "./config/db.js";

const PORT = process.env.PORT || 3001;

// Thử kết nối CSDL trước khi mở cổng
try {
    await pool.query("SELECT 1");
    console.log(`Đã kết nối MySQL: ${process.env.DB_NAME}`);
} catch (err) {
    console.error("Không kết nối được MySQL:", err.message);
    process.exit(1);
}

app.listen(PORT, () => {
    console.log(`ShopMini API đang chạy tại http://localhost:${PORT}`);
});