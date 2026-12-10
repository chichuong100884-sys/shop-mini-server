-- ============================================================
--  TraSuaShop - cấu trúc database (MySQL / MariaDB)
--  Chạy lại file này sẽ XÓA và tạo lại toàn bộ bảng.
--  Collation utf8mb4_unicode_ci: tìm kiếm không phân biệt hoa thường và dấu.
-- ============================================================

SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS invoices, payments, order_status_history, order_items, orders,
                     coupons, products, categories, sessions, users;
SET FOREIGN_KEY_CHECKS = 1;

-- Người dùng: khách hàng và quản trị viên
CREATE TABLE users (
    id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
    email         VARCHAR(255) NOT NULL,
    name          VARCHAR(100) NOT NULL,
    phone         VARCHAR(20)  NOT NULL DEFAULT '',
    password_hash VARCHAR(255) NOT NULL,
    role          ENUM('customer', 'admin') NOT NULL DEFAULT 'customer',
    created_at    DATETIME NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_users_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Phiên đăng nhập (chỉ lưu bản băm SHA-256 của token)
CREATE TABLE sessions (
    token_hash CHAR(64) NOT NULL,
    user_id    INT UNSIGNED NOT NULL,
    expires_at DATETIME NOT NULL,
    PRIMARY KEY (token_hash),
    KEY idx_sessions_user (user_id),
    CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Danh mục và sản phẩm (giá lưu INT để mysql2 trả về số, DECIMAL sẽ thành chuỗi)
CREATE TABLE categories (
    id   INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name VARCHAR(100) NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_categories_name (name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE products (
    id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
    name        VARCHAR(200) NOT NULL,
    price       INT UNSIGNED NOT NULL,
    image       VARCHAR(500) NOT NULL DEFAULT '',
    description VARCHAR(2000) NOT NULL DEFAULT '',
    stock       INT UNSIGNED NOT NULL DEFAULT 0,
    category_id INT UNSIGNED NOT NULL,
    PRIMARY KEY (id),
    KEY idx_products_category (category_id),
    CONSTRAINT fk_products_category FOREIGN KEY (category_id) REFERENCES categories(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Mã giảm giá
CREATE TABLE coupons (
    id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
    code        VARCHAR(50) NOT NULL,
    percent     TINYINT UNSIGNED NOT NULL,
    min_order   INT UNSIGNED NOT NULL DEFAULT 0,
    max_uses    INT UNSIGNED NULL,                 -- NULL = không giới hạn
    used_count  INT UNSIGNED NOT NULL DEFAULT 0,
    expires_at  DATETIME NULL,                     -- NULL = không hết hạn
    active      TINYINT(1) NOT NULL DEFAULT 1,
    description VARCHAR(255) NOT NULL DEFAULT '',
    PRIMARY KEY (id),
    UNIQUE KEY uq_coupons_code (code),
    CONSTRAINT chk_coupons_percent CHECK (percent BETWEEN 1 AND 100)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Đơn hàng
CREATE TABLE orders (
    id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
    code           VARCHAR(20)  NOT NULL,
    user_id        INT UNSIGNED NULL,              -- NULL = khách vãng lai
    customer_name  VARCHAR(100) NOT NULL,
    phone          VARCHAR(20)  NOT NULL,
    email          VARCHAR(255) NOT NULL DEFAULT '',
    address        VARCHAR(255) NOT NULL,
    note           VARCHAR(500) NOT NULL DEFAULT '',
    status         ENUM('pending', 'preparing', 'shipping', 'completed', 'cancelled') NOT NULL DEFAULT 'pending',
    payment_method ENUM('cod', 'bank', 'wallet') NOT NULL,
    payment_status ENUM('unpaid', 'paid', 'refunded') NOT NULL DEFAULT 'unpaid',
    coupon_code    VARCHAR(50) NULL,
    subtotal       INT UNSIGNED NOT NULL,
    discount       INT UNSIGNED NOT NULL,
    shipping       INT UNSIGNED NOT NULL,
    total          INT UNSIGNED NOT NULL,
    created_at     DATETIME NOT NULL,
    updated_at     DATETIME NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_orders_code (code),
    KEY idx_orders_user (user_id),
    KEY idx_orders_status (status),
    CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Chi tiết đơn hàng (lưu cả tên và giá tại thời điểm mua)
-- Không có ON DELETE: xóa sản phẩm đã có trong đơn sẽ bị MySQL chặn (lỗi 409 ở API)
CREATE TABLE order_items (
    id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
    order_id     INT UNSIGNED NOT NULL,
    product_id   INT UNSIGNED NOT NULL,
    product_name VARCHAR(200) NOT NULL,
    unit_price   INT UNSIGNED NOT NULL,
    quantity     INT UNSIGNED NOT NULL,
    PRIMARY KEY (id),
    KEY idx_order_items_order (order_id),
    KEY idx_order_items_product (product_id),
    CONSTRAINT fk_items_order   FOREIGN KEY (order_id)   REFERENCES orders(id) ON DELETE CASCADE,
    CONSTRAINT fk_items_product FOREIGN KEY (product_id) REFERENCES products(id),
    CONSTRAINT chk_items_quantity CHECK (quantity > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Lịch sử đổi trạng thái đơn hàng
CREATE TABLE order_status_history (
    id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
    order_id   INT UNSIGNED NOT NULL,
    status     VARCHAR(20)  NOT NULL,
    note       VARCHAR(255) NOT NULL DEFAULT '',
    created_at DATETIME NOT NULL,
    PRIMARY KEY (id),
    KEY idx_history_order (order_id),
    CONSTRAINT fk_history_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Giao dịch thanh toán
CREATE TABLE payments (
    id              INT UNSIGNED NOT NULL AUTO_INCREMENT,
    order_id        INT UNSIGNED NOT NULL,
    method          ENUM('cod', 'bank', 'wallet') NOT NULL,
    amount          INT UNSIGNED NOT NULL,
    status          ENUM('pending', 'success', 'failed', 'refunded') NOT NULL DEFAULT 'pending',
    transaction_ref VARCHAR(100) NULL,
    created_at      DATETIME NOT NULL,
    paid_at         DATETIME NULL,
    PRIMARY KEY (id),
    KEY idx_payments_order (order_id),
    CONSTRAINT fk_payments_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Hóa đơn (xuất khi đơn đã thanh toán, lưu bản chụp thông tin người mua)
CREATE TABLE invoices (
    id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
    invoice_no     VARCHAR(30)  NOT NULL,
    order_id       INT UNSIGNED NOT NULL,
    issued_at      DATETIME NOT NULL,
    buyer_name     VARCHAR(100) NOT NULL,
    buyer_phone    VARCHAR(20)  NOT NULL,
    buyer_email    VARCHAR(255) NOT NULL DEFAULT '',
    buyer_address  VARCHAR(255) NOT NULL,
    subtotal       INT UNSIGNED NOT NULL,
    discount       INT UNSIGNED NOT NULL,
    shipping       INT UNSIGNED NOT NULL,
    total          INT UNSIGNED NOT NULL,
    payment_method VARCHAR(10)  NOT NULL,
    PRIMARY KEY (id),
    UNIQUE KEY uq_invoices_no (invoice_no),
    UNIQUE KEY uq_invoices_order (order_id),
    CONSTRAINT fk_invoices_order FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;