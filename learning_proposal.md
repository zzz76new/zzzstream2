# Đề xuất cho /learn

## Vòng đời ghép nối QR trong React

Khi một effect tạo mã rồi cập nhật trạng thái tải, đưa trạng thái đó vào danh sách phụ thuộc có thể khiến cleanup tự hủy yêu cầu đang chạy. Gắn vòng đời yêu cầu với lúc mở tab và thao tác tạo lại. Hủy bộ đếm, polling và fetch khi rời tab.

## Kiểm tra hồi quy

- Mở tab QR, kiểm tra SVG, mã sáu ký tự và bộ đếm giảm. Chuyển tab khi mạng chậm rồi mở lại.
- Dùng hai phiên trình duyệt tách biệt. Xác minh TV chưa đăng nhập trước khi người dùng xác nhận và nhận đúng phiên HttpOnly sau đó.
- Thử mã hết hạn, xác nhận lặp và đổi token hai lần. Trên Neon, kiểm tra hai yêu cầu đồng thời chỉ cấp một phiên.
- Kiểm tra camera, TV và điện thoại thật trước khi kết luận luồng thiết bị hoạt động.
