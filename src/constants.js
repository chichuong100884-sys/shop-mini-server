// Quy tắc tính tiền: phải khớp với src/utils/order.ts ở frontend
export const FREE_SHIP_THRESHOLD = 150000;
export const SHIPPING_FEE = 15000;

export const PAYMENTS = ["cod", "bank", "wallet"];
export const STATUS_FLOW = ["pending", "preparing", "shipping", "completed"];
export const ALL_STATUS = [...STATUS_FLOW, "cancelled"];
export const STATUS_NOTE = {
    pending: "Đơn hàng đã được tiếp nhận",
    preparing: "Quán đang pha chế đồ uống",
    shipping: "Đơn hàng đang trên đường giao đến bạn",
    completed: "Giao hàng thành công",
    cancelled: "Đơn hàng đã bị hủy",
};

export const SESSION_DAYS = 7;

// true: khách tự bấm "Xác nhận đã thanh toán" (dùng để demo).
// false: chỉ quản trị viên mới xác nhận được.
export const DEMO_PAYMENTS = process.env.DEMO_PAYMENTS !== "false";

export const SELLER = {
    name: "CÔNG TY TNHH TRASUASHOP",
    address: "123 Đường Nguyễn Huệ, Quận 1, TP. Hồ Chí Minh",
    taxCode: "0123456789",
    phone: "1900 0000",
};