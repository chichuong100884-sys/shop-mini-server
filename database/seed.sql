-- Dữ liệu mẫu. Tài khoản quản trị được tạo bởi database/setup.js (cần băm mật khẩu).

INSERT INTO categories (id, name) VALUES
    (1, 'Hồng Trà'),
    (2, 'Trà Bí Đao'),
    (3, 'Trà Xanh'),
    (4, 'Trà Ô Long'),
    (5, 'Trà Sữa');

INSERT INTO products (name, price, image, description, stock, category_id) VALUES
    ('Hồng Trà Đài Loan', 21000, '/fileuploads/H%E1%BB%93ng%20Tr%C3%A0%20%C4%90%C3%A0i%20Loan.jpg', 'Hồng trà đậm vị kiểu Đài Loan, hậu ngọt thanh, uống nóng hay lạnh đều ngon.', 30, 1),
    ('Trà Bí Đao Ngô Gia', 24000, '/fileuploads/Tr%C3%A0%20B%C3%AD%20%C4%90ao%20Ng%C3%B4%20Gia.jpg', 'Bí đao nấu chậm lấy vị ngọt mát tự nhiên, kết hợp trà thơm giải nhiệt.', 25, 2),
    ('Hồng Trà Bí Đao', 24000, '/fileuploads/H%E1%BB%93ng%20Tr%C3%A0%20B%C3%AD%20%C4%90ao.jpg', 'Hồng trà hòa cùng nước bí đao ngọt dịu, thanh mát, ít ngọt gắt.', 18, 1),
    ('Hồng Trà Vải Thiều', 24000, '/fileuploads/H%E1%BB%93ng%20Tr%C3%A0%20V%E1%BA%A3i%20Thi%E1%BB%81u.jpg', 'Hồng trà thơm kết hợp vị vải thiều ngọt thanh, hương trái cây dễ chịu.', 20, 1),
    ('Trà Xanh Hoa Nhài', 24000, '/fileuploads/Tr%C3%A0%20Xanh%20Hoa%20Nh%C3%A0i.jpg', 'Trà xanh ướp hoa nhài thơm nhẹ, vị chát dịu, rất dễ uống.', 22, 3),
    ('Trà Ô Long Bạch Đào', 24000, '/fileuploads/Tr%C3%A0%20%C3%94%20Long%20B%E1%BA%A1ch%20%C4%90%C3%A0o.jpg', 'Trà ô long rang thơm nồng kết hợp hương bạch đào ngọt mát.', 15, 4),
    ('Trà Xanh Bí Đao', 24000, '/fileuploads/Tr%C3%A0%20Xanh%20B%C3%AD%20%C4%90ao.jpg', 'Trà xanh thanh mát hòa cùng bí đao, giải nhiệt cho ngày nắng nóng.', 0, 3),
    ('Trà Sữa Đài Loan', 26000, '/fileuploads/Tr%C3%A0%20S%E1%BB%AFa%20%C4%90%C3%A0i%20Loan.jpg', 'Công thức trà sữa Đài Loan truyền thống: trà đậm, sữa béo, vị cân bằng.', 40, 5),
    ('Trà Sữa Uyên Ương', 26000, '/fileuploads/Tr%C3%A0%20S%E1%BB%AFa%20Uy%C3%AAn%20%C6%AF%C6%A1ng.jpg', 'Sự kết hợp độc đáo giữa trà và cà phê trong một ly trà sữa béo thơm.', 35, 5),
    ('Trà Xanh Sữa', 29000, '/fileuploads/Tr%C3%A0%20Xanh%20S%E1%BB%AFa.jpg', 'Trà xanh kết hợp sữa béo ngậy, vị chát nhẹ cân bằng với độ ngọt.', 28, 3),
    ('Trà Sữa Ô Long', 29000, '/fileuploads/Tr%C3%A0%20S%E1%BB%AFa%20%C3%94%20Long.jpg', 'Ô long rang thơm quyện cùng sữa tươi, hậu vị đậm đà khó quên.', 26, 5),
    ('Trà Sữa Vải Thiều', 29000, '/fileuploads/Tr%C3%A0%20S%E1%BB%AFa%20V%E1%BA%A3i%20Thi%E1%BB%81u.jpg', 'Trà sữa thơm béo thêm hương vải thiều ngọt thanh, lạ miệng và dễ uống.', 24, 5),
    ('Trà Sữa Trân Châu Đường Đen', 31000, '/fileuploads/Tr%C3%A0%20S%E1%BB%AFa%20Tr%C3%A2n%20Ch%C3%A2u%20%C4%90%C6%B0%E1%BB%9Dng%20%C4%90en.jpg', 'Món bán chạy nhất: trân châu dai mềm nấu từ đường đen, thơm béo hấp dẫn.', 50, 5),
    ('Trà Sữa Socola', 33000, '/fileuploads/Tr%C3%A0%20S%E1%BB%AFa%20Socola.jpg', 'Trà sữa hòa cùng socola đậm vị, béo ngọt, rất hợp với người thích đồ ngọt.', 12, 5),
    ('Trà Sữa Khoai Môn Nghiền', 35000, '/fileuploads/Tr%C3%A0%20S%E1%BB%AFa%20Khoai%20M%C3%B4n%20Nghi%E1%BB%81n.jpg', 'Khoai môn nghiền mịn thơm bùi, béo ngậy, màu tím bắt mắt.', 10, 5);

INSERT INTO coupons (code, percent, min_order, max_uses, description) VALUES
    ('TRASUA10', 10, 0, NULL, 'Giảm 10% cho mọi đơn hàng'),
    ('TRASUA20', 20, 100000, 100, 'Giảm 20% cho đơn từ 100.000đ');