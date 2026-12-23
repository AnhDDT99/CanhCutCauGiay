# Cánh Cụt Cầu Giấy – Hệ thống quản lý (bản demo giao diện)

> File ghi nhớ ngữ cảnh dự án. Mỗi lần quay lại làm tiếp (người hoặc AI), **đọc file này trước**.
> Cập nhật mục "Nhật ký thay đổi" và "Trạng thái" mỗi khi sửa demo.

## 1. Bối cảnh

- Tổ chức: **Cánh Cụt Cầu Giấy** (chi hội tình nguyện sinh viên). Gọi lãnh đạo là **Chi hội trưởng (CHT)** và **Chi hội phó (CHP)**, không phải "chỉ huy". Không gọi là "Đội TNV".
- Nguồn yêu cầu: đặc tả 9 module + cuộc phỏng vấn BA → **Master Spec V1.0** + các cập nhật sau đó + "6 điểm chốt cuối cùng". Phần 3 bên dưới là bản tóm tắt đã chốt.
- Mục tiêu của thư mục này: **demo giao diện chạy hoàn toàn trên máy** để xem luồng nghiệp vụ, trước khi làm bản thật (dự kiến Next.js + Supabase).
- **Riêng tư:** mọi thứ để local. Không đẩy lên claude.ai (artifact, docs), không upload. Dữ liệu demo chỉ nằm trong localStorage của trình duyệt trên máy này.
- Giao diện (v13, theo video mẫu "Financial CRM" người dùng gửi, **màu lấy từ logo**): khung trắng bo tròn trên nền xanh nhạt, thẻ trắng không viền, thẻ thành viên màu đậm (nằm gọn trong khung, **không** đè lên menu), cột bên phải ở bảng điều khiển. Có **giao diện tối** (`html[data-theme=dark]`, chỉ đổi biến màu ở cuối `style.css`; nút mặt trăng / mặt trời; nhớ theo máy; khi in vẫn dùng màu sáng), nên màu mới phải dùng biến, không viết mã màu cứng. **Trạng thái là chữ thường kèm chấm màu nhỏ, không dùng viên màu nhạt bo tròn** (người dùng: "dấu hiệu AI"). Màu: xanh đậm `#1772a3` (chủ đạo), xanh trời `#27a9e1`, đỏ `#f13e39` (điểm nhấn). Icon nét SVG tự vẽ, **không dùng emoji**. Người dùng chê **nút và link nhỏ tí**: nút tối thiểu cao 40px (`.btn.sm`), quay lại dùng `<a class="back">`, lệnh dạng chữ `a.small[onclick]` tự hiện thành nút; không dùng dòng "Trang chủ > …".

## 2. Cách chạy và cấu trúc

Mở `index.html` bằng Chrome/Edge, hoặc chạy máy chủ cục bộ (chỉ máy này truy cập được):

```
python -m http.server 8765 --bind 127.0.0.1 --directory D:\CDCNTT\demo_tnv
```

rồi mở http://127.0.0.1:8765. Tài khoản mẫu bấm chọn ở màn đăng nhập; mật khẩu `123456` (riêng `phong@tnv.vn` dùng mật khẩu tạm `tam1234` để thử luồng đổi mật khẩu lần đầu).

| File | Nội dung |
|---|---|
| `index.html` | Khung trang, nạp CSS/JS theo thứ tự dưới |
| `style.css` | Toàn bộ giao diện (biến màu ở `:root`) |
| `tongquan.js` | Bảng điều khiển: thẻ thành viên, biểu đồ đường / cột / vòng, cột bên phải, hình minh họa. Hiệu ứng (trong `style.css`) **chỉ chạy khi rê chuột hoặc bấm**, bình thường đứng yên. Không theo cài đặt "giảm chuyển động" của Windows, vì nhiều máy tắt sẵn hiệu ứng nên sẽ không thấy gì |
| `logo.png` | Logo Cánh Cụt Cầu Giấy đã cắt gọn (cũng là icon tab) |
| `data.js` | `BANS`, `seed()` dữ liệu mẫu. Đổi cấu trúc dữ liệu thì **tăng `v`** ở cả `data.js` và `core.js` (`DB_VERSION`) để trình duyệt nạp lại mẫu |
| `core.js` | Lưu trữ, tiện ích (`money`, `fdt`, `genCode`…), **danh mục quyền + hàm `can()`**, icon, modal, đăng nhập, khung layout, router |
| `views_1.js` | Bảng điều khiển, hồ sơ, nhân sự, phân quyền, audit log, nhiệm kỳ, cài đặt (logo) |
| `views_2.js` | Tài chính (phiếu thu/chi, sổ quỹ, đối soát, báo cáo, quỹ thành viên + tiền tham gia + khoản thu khác), kho & bán hàng (đơn, chi tiết đóng gói, đợt nhặt hàng, sản phẩm, công nợ + chi tiết công nợ từng TNV) |
| `views_3.js` | Chiến dịch + sự kiện + điểm danh + tiền tham gia + TNV ngoài, trang Quản lý form đăng ký, KGBC, khiếu nại, thông báo, hướng dẫn, tìm kiếm |
| `quy.js` | **Quỹ & các túi tiền**: túi tiền, chuyển / cấp tiền giữa túi, trang túi tiền + chi tiết túi, khoản thu khác, ghi nhận đã thu. Nạp sau `workflow.js` |
| `workflow.js` | **Bộ máy quy trình duyệt** (engine + trang thiết kế quy trình + loại đề xuất tự tạo + trang Đề xuất & xin phép). Nạp trước `quy.js` |
| `hoatdong.js` | Cấp bậc CTV / Thành viên, đăng ký hoạt động quý, phiếu nộp công việc / kế hoạch và tổng hợp link, file trong KGBC, nhắc việc khi đăng nhập |
| `gayquy.js` | Giá vốn trả về quỹ (`syncCogs`), thu / chi / lãi lỗ chiến dịch (`campPL`, `campFinance`, `finReport`), KPI, buổi gây quỹ tập thể, bảng kho, phiếu bù |
| `taitro.js` | Nhà tài trợ: hồ sơ, khoản tài trợ, đội tìm tài trợ, xếp hạng. Nạp sau cùng |
| `logo.png` | (tùy chọn) đặt file này vào thư mục là logo tự hiện; hoặc tải ảnh lên ở trang Cài đặt |

Kỹ thuật: HTML/CSS/JS thuần, router theo hash (`#route/param`), mỗi trang là `VIEWS[route].render()` trả về HTML. Không thư viện ngoài, không cần mạng.

## 3. Đặc tả đã chốt (tóm tắt)

### 3.1 Tổ chức và vai trò
- 6 ban chuyên môn: **Nhân sự (NS), Tài chính (TC), Hậu cần (HC), Tổ chức sự kiện (TCSK), Truyền thông (TT), Văn nghệ (VN)**. Mỗi người thuộc đúng 1 ban chính. Demo thêm "Ban Thường trực" làm ban gốc cho tài khoản SA/CHT/CHP.
- **BTT (Ban Thường trực)** khi bỏ phiếu tài chính gồm **CHT, CHP, TBTC**.
- Vai trò: Super Admin (SA), CHT (Admin), CHP, TBTC (kiêm thủ quỹ), TBNS, TBHC, TB, PB, TNV.

| Vai trò | Quyền chính |
|---|---|
| SA | Toàn quyền, xem mọi dữ liệu; không tính vào tỉ lệ vote BTT nhưng **phá hòa** |
| CHT | Toàn quyền quản trị, cấp tài khoản, xem mọi báo cáo/khiếu nại, xem danh tính khiếu nại ẩn danh |
| CHP | Xem toàn bộ tài chính/đơn, duyệt cấp cao, tạo chiến dịch/sự kiện, thay CHT khi được ủy quyền |
| TBTC | Kiểm tra phiếu chi, sổ quỹ, đối soát, xác nhận trả nợ, xem mọi phiếu/đơn |
| TBNS | Cấp/sửa/reset tài khoản, quản lý đăng ký, địa điểm, giờ tập trung, **điểm danh bù** |
| TBHC | Quản lý kho, **duyệt đơn hàng**, xem mọi đơn |
| TB/PB | Quản lý ban mình, duyệt cấp 1 phiếu, tạo KGBC, chỉ xem phiếu của ban mình |
| TNV | Tạo đơn, đề xuất chi, đăng ký/điểm danh, báo cáo, khiếu nại; **chỉ xem đơn và phiếu của mình** |

### 3.2 Phân quyền linh hoạt
- **Quyền cuối cùng = quyền mặc định của role + quyền cấp thêm − quyền bị loại trừ.**
- Admin chỉnh được **ma trận role × quyền** (mẫu quyền theo role) và cấp thêm/thu hồi từng quyền cho từng người.
- Mỗi quyền thuộc một khu vực (module) và là loại **Xem** hoặc **Thao tác**.
- **TB/PB cấp quyền cho TNV trong ban mình**, chỉ trong whitelist của ban, có hiệu lực đến khi thu hồi, để **thực hiện thật** (không chỉ xem). Không cấp chéo ban. Mọi lần cấp/thu hồi ghi log (ai cấp, lúc nào, ai thu hồi).

| Ban | Quyền TB/PB được cấp cho TNV |
|---|---|
| NS | `campaign.registration.manage`, `attendance.manual_checkin` |
| TC | `expense.review`, `fund.confirm`, `debt.confirm` |
| HC | `order.approve`, `inventory.manage` |
| TCSK | `report_space.create`, `event.manage` |
| TT | `report_space.create`, `post.publish` |
| VN | `report_space.create` |

- `campaign.create` (tạo chiến dịch và sự kiện) thuộc BTT (CHT/CHP), không nằm trong whitelist ban nào.
- Ủy quyền: CHT → CHP, TB → PB, có thời hạn; log ghi "người duyệt thực tế" và "người duyệt danh nghĩa".

### 3.3 Tài khoản và hồ sơ
- Tạo tài khoản: SA, CHT, TBNS. Email nội bộ hoặc cá nhân + mật khẩu tạm, bắt buộc đổi ở lần đăng nhập đầu.
- Quên mật khẩu: link qua email; không nhận được thì TBNS/Admin cấp mật khẩu tạm.
- Tự sửa: SĐT, quê quán, ảnh đại diện (URL), ngày sinh, mật khẩu. Họ tên/Ban/Role/Trạng thái chỉ Admin/TBNS sửa.
- Khóa/mở tài khoản; xóa thành viên (cảnh báo nếu còn nợ nhưng **không chặn**, nợ treo vẫn theo dõi); chuyển ban có lịch sử.
- Nhiệm kỳ: kết thúc nhiệm kỳ → xuất JSON/CSV; ẩn/xóa dữ liệu cũ sau khi đã xuất. Chỉ SA/Admin.

### 3.4 Thu – chi và sổ quỹ
- Phiếu: số tiền, lý do, minh chứng (URL), ban liên quan, **gắn chiến dịch/sự kiện (tùy chọn)**, phiếu thu có **nguồn thu**: lãi bán hàng, tài trợ, thu từ TNV, khác.
- Luồng duyệt mặc định (sửa được ở trang Quy trình duyệt): cấp 1 (TB/PB) → TBTC kiểm tra nếu > X → BTT bỏ phiếu nếu > Y. X, Y do Admin cấu hình, **không hồi tố** (chốt vào phiếu lúc tạo).
- Vote BTT: CHT, CHP, TBTC; duyệt khi **≥ 50% đồng ý**; hòa → SA quyết.
- 2 luồng: Đề xuất trước – mua sau; Mua khẩn cấp – nộp minh chứng sau.
- Sổ quỹ: từng giao dịch tiền mặt/ngân hàng, chờ xác nhận/đã xác nhận. Đối soát: (tiền mặt thực tế + ngân hàng thực tế) − số dư hệ thống.
- **Không ai sửa phiếu của người khác.** Xem: người gửi + người trong luồng duyệt; còn lại chỉ người có `finance.view` (BTT + cả Ban Tài chính). Xem §3.10.
- Báo cáo: theo ban, toàn tổ chức, **theo chiến dịch** (tổng thu theo nguồn, tổng chi, lãi/lỗ, so mục tiêu gây quỹ).
- **Quỹ & các túi tiền (bản v8)** — tổng tiền mặt + ngân hàng chia thành các túi, mỗi giao dịch sổ quỹ thuộc đúng một túi (`e.pot`; để trống thì tự suy theo nguồn / chiến dịch / sự kiện):
  - `quy:<nguồn>` **Quỹ chi hội**, tách theo nguồn hình thành: *quỹ thành viên (TNV đóng theo quý)* — luôn hiện riêng —, ủng hộ / tài trợ chung, bán hàng (tiền bán − tiền nhập hàng), dư kinh phí chương trình chuyển về, dư tiền tham gia TNV sung quỹ, khoản thu khác cộng vào quỹ, thu khác, số dư khóa trước.
  - `tg:<sự kiện>` **Tiền tham gia của TNV** (trước gọi là "phí sự kiện"; không gọi là quỹ): TNV đóng khi tham gia, chỉ dùng cho ăn uống, đi lại, sinh hoạt TNV. **Tách hẳn** khỏi kinh phí chương trình và quỹ; đếm riêng thành viên / TNV ngoài.
  - `ct:<chiến dịch>` **Kinh phí chương trình** (chi phí tổ chức). Thiếu → lấy quỹ bù; dư → chuyển về quỹ (nguồn "dư kinh phí chương trình").
  - `kt:<khoản thu>` **Khoản thu giữ riêng** (khoản thu khác chọn không cộng vào quỹ).
  - **Chuyển / cấp tiền** (`DB.transfers`, mã `CQ-`) — quyền `fund.confirm`: luôn ghi **từ túi nào → sang túi nào**, số tiền, lý do bắt buộc, người làm; không cho chuyển quá số dư túi nguồn; audit + báo người xem tiền. Chuyển được mọi chiều (tiền tham gia → quỹ / → kinh phí CT, quỹ → chương trình, khoản riêng ↔ quỹ…). Nút nhanh: "Sung quỹ", "Bù sang kinh phí CT", "Chuyển dư về quỹ", "Lấy quỹ bù thiếu".
  - Trang *Tài chính → Quỹ & các túi tiền* (`#finance/pots`): 4 bảng (Thu vào / Đã chi / Nhận chuyển / Chuyển đi / Còn lại), dòng kiểm tra *cộng các túi = tiền mặt + ngân hàng*, lịch sử chuyển. Chi tiết một túi `#finance/pot/<id>`.
  - Phiếu thu/chi và ghi sổ quỹ có ô **Túi tiền** (người xem tiền; mặc định "Tự động"), báo túi chi không đủ tiền; Ban Tài chính đổi túi được khi xác nhận sổ quỹ. Tiền nhập hàng trừ vào túi Bán hàng.
  - Chiến dịch: phần tài chính và báo cáo tổng kết khóa tách 2 cột lớn *Kinh phí chương trình* / *Tiền tham gia của TNV*; lãi bán hàng chỉ để tham khảo (tiền nằm ở quỹ · bán hàng).
- **Khoản thu khác** (`DB.collections`, mã `KTK-`; mỗi lần đóng mã `KT-`): Ban Tài chính (`dues.confirm`) tạo ở *Thu từ TNV → Khoản thu khác* hoặc nút "Tạo khoản thu" ở *Tổng quan* — tên, số tiền / người, hạn, gắn chương trình (tùy chọn), **cộng vào quỹ hoặc giữ riêng**, **mã QR**.
  - **Ai phải đóng**: chọn nhanh theo nhóm (tất cả thành viên đang hoạt động / từng ban / người đã đăng ký một sự kiện) rồi tick thêm, bỏ từng người (có ô tìm). Lưu thành danh sách cố định `uids` + mô tả `scopeDesc` (VD "Ban Hậu cần + 1 người chọn riêng"). Tài khoản khóa / tạm nghỉ không tính; TNV ngoài ghi nhận ở trang sự kiện.
  - Tạo xong **gửi thông báo đến đúng những người đó** (kèm "Có mã QR chuyển khoản"). "Sửa / thêm người" khi đang thu: người mới nhận thông báo khoản thu, người bị bỏ nhận thông báo không còn phải đóng, đổi tên / hạn / QR thì báo người chưa đóng. Người đã đóng / đã báo đóng không bỏ ra được; đã có người đóng thì khóa số tiền; đã có tiền vào sổ thì khóa nơi nhận tiền.
  - **Mã QR chuyển khoản**: mã chung của chi hội (`DB.config.qr` + `bank`: ngân hàng, số tài khoản, chủ tài khoản) đặt ở nút "Mã QR chung" (Ban Tài chính) hoặc *Cấu hình*; mỗi khoản thu chọn dùng mã chung / tải mã riêng / không gắn. Ảnh tải lên được thu nhỏ còn tối đa 480 px, lưu ngay trên máy. Thành viên thấy QR khi bấm "Tôi đã đóng" và link "Mã QR chuyển khoản" ở thẻ khoản cần đóng (quỹ quý, tiền tham gia dùng mã chung), kèm **nội dung chuyển khoản gợi ý** = mã khoản + mã TNV (VD `KTK-2026-001 TNV-010`) để đối chiếu sao kê. Dữ liệu mẫu dùng ảnh "QR MẪU" và tài khoản mẫu, không phải mã thật.
- **TNV ngoài** (không có tài khoản): người quản lý đăng ký sự kiện hoặc Ban Tài chính bấm "Thêm TNV ngoài" (họ tên, SĐT, trường / đơn vị, ghi chú; Ban Tài chính tích luôn "đã thu"). Lưu trong `e.regs` với `uid` dạng `g:…` + `guest{}`; tính vào chỉ tiêu, điểm danh, CSV (cột Loại / SĐT / đơn vị). Ban Tài chính bấm "Ghi nhận đã thu" cho từng người (cả thành viên nộp tiền mặt tại chỗ). Tiền vào túi tiền tham gia của sự kiện.

### 3.5 Kho và bán hàng
- Sản phẩm lẻ + combo (giá tự nhập hoặc tự tính từ giá lẻ có giảm %). Lô nhập: giá nhập, số lượng còn lại, cảnh báo sắp hết. Xuất kho lô cũ trước.
- Mọi TNV tạo đơn; đơn thuộc quản lý của TBHC, TBTC, BTT. **TNV chỉ xem đơn của mình**; người có `order.view_all` hoặc `order.approve` xem hết.
- **HC duyệt đơn.** Chưa duyệt → người tạo tự sửa. Đã duyệt → nhờ HC sửa hộ hoặc HC trả lại để sửa. Đơn đã thu tiền xong → liên hệ hỗ trợ.
- Đơn chưa thu tiền → ghi nợ cho TNV. **Trả nợ từng phần**, mỗi lần chờ TBTC xác nhận; hiện số còn nợ.
- Giao hàng: Chờ nhặt & đóng gói → Chờ TNV lấy → Chờ xác nhận bàn giao (hoặc Chưa thống nhất) → TNV đã nhận → Đã giao cho khách (thanh toán theo dõi riêng). Xem thêm §3.10. Địa chỉ dạng text. Lãi = doanh thu thực tế − giá nhập thực tế theo lô.

### 3.6 Chiến dịch và sự kiện (2 tầng)
- **Chiến dịch** (khung lớn): tên, mô tả Markdown, thời gian chung, mục tiêu gây quỹ (tùy chọn), trạng thái lên kế hoạch / đang diễn ra / đã kết thúc. **Không bắt buộc có sự kiện con khi tạo.**
- **Sự kiện con**: thời gian, địa điểm + GPS, giờ tập trung/khung điểm danh, hạn đăng ký, **giới hạn số lượng**, mô tả Markdown, file đính kèm (URL), **câu hỏi đăng ký động** (trả lời ngắn, đoạn văn, có/không, chọn một, chọn nhiều).
- Chiến dịch và sự kiện **do BTT (CHT/CHP) tạo**. Người tạo + Admin sửa được ngày giờ **bất kỳ lúc nào**; có log thay đổi và thông báo cho người đã đăng ký. TBNS (quyền `event.manage`) sửa thông tin vận hành: địa điểm, giờ tập trung, hạn đăng ký.
- TNV đăng ký **theo từng sự kiện**, được đăng ký **nhiều sự kiện trong cùng chiến dịch** nếu còn chỗ. Sau hạn vẫn đăng ký được nhưng gắn cờ **"Đăng ký muộn"**. Đủ số lượng → khóa form "Đã đủ số lượng" cho đến khi nâng giới hạn.
- Điểm danh: **check-in** trong khung giờ hợp lệ và trong **bán kính 500 m** (quá thì chặn); **check-out** ghi giờ ra. TBNS/người có `attendance.manual_checkin` check-in bù thủ công.
- **Tự động kết thúc:** 3 ngày sau giờ kết thúc nếu không ai bấm "Kết thúc" → `completed`.
- V2.0 (chưa làm): theo dõi GPS liên tục 3 phút/lần, cảnh báo đứng yên 20 phút, nút "Tôi đang nghỉ an toàn".

### 3.7 Báo cáo công việc (KGBC)
- TB/PB tạo không gian, gắn với sự kiện hoặc họp thường kỳ, add thành viên. Không add Admin/CHT → Admin vẫn thấy metadata và **gắn cờ vi phạm**.
- Phân tầng: TNV báo trong ban; TB/PB báo trong BCH; BTT báo trong BTT. Thành viên cùng KGBC xem báo cáo của nhau.
- **Sửa KGBC / thêm người**: người tạo KGBC và Super Admin sửa được tên, loại, sự kiện và thêm / gỡ thành viên (lọc theo tên, mã TNV, ban). Người tạo luôn là thành viên. Người được thêm / bị gỡ nhận thông báo; audit ghi rõ ai thêm, ai gỡ. Người bị gỡ không xem và không báo cáo thêm được, báo cáo cũ của họ vẫn giữ.
- **Super Admin xem được mọi KGBC** kể cả khi chưa được add: mở xem toàn bộ báo cáo và tiến độ, tìm kiếm ra báo cáo, nhưng không nộp báo cáo ở KGBC mình chưa tham gia (muốn nộp thì tự add). CHT chưa được add vẫn chỉ xem thông tin tổng quát. Cờ vi phạm "chưa add Admin/CHT" vẫn giữ.
- Form: ngày, tiêu đề, nội dung chia sẻ, đã làm, kế hoạch tiếp theo, cần hỗ trợ (tag người), file đính kèm URL.
- **Báo cáo bù ngày trước được**, nhưng ghi lại thời điểm tạo. Ngày nghỉ không cần báo. Người viết sửa được báo cáo của mình; SA sửa tất cả.
- Xem theo người/ban/vai trò; lọc hôm nay/hôm qua/tháng này/tùy chọn; tiến độ X/Y.

### 3.8 Khiếu nại / phản ánh
- Gửi bất kỳ lúc nào; đối tượng chọn người (kể cả CHT/CHP) hoặc nhập text.
- **Mời thêm người** (`k.extra`, `kInvite`): người đang xử lý mời bất kỳ ai, mức "cùng xử lý" hoặc "chỉ trao đổi"; người bị phản ánh chỉ được mời trao đổi; gỡ được. Người được mời đọc cả trao đổi cũ. Phản ánh ẩn danh thì danh sách mời vẫn có tên người gửi (tránh lộ do thiếu tên) và người gửi không tự xử lý được.
- Trạng thái đổi bằng **nút** (Bắt đầu trao đổi, Xác nhận đã xử lý xong, Từ chối), không dùng ô chọn. **Có kết quả là khóa** (`kEnd`): không đổi trạng thái, không thêm / gỡ người; vẫn nhắn tin được. Kết quả bắt buộc ghi nội dung, lưu ở `k.result = { uid, at, note }` và hiện rõ ai xác nhận, lúc nào. Mọi thao tác nằm trong "Lịch sử xử lý" (tin có `sys: true`), Audit log cũng ghi, và báo cho mọi người tham gia.
- Ẩn danh với người bị phản ánh và người ngoài; **SA và CHT xem được danh tính thật**.
- Cấp Ban → TB/PB xử lý, BTT không thấy trừ khi được add. Vượt cấp → BTT xử lý. SA/Admin thấy tất cả.
- Trạng thái: **Mới tiếp nhận → Đang trao đổi → Đã xác nhận / Từ chối**. Có khung chat.

### 3.9 Thông báo, tiện ích, phi chức năng
- Chuông thông báo in-app (phiếu cần duyệt, được tag, phản hồi khiếu nại, sắp hết hạn đăng ký, đổi lịch sự kiện…). Trang hướng dẫn. Tìm kiếm toàn cục theo mã/tên.
- **Mã tự sinh**: `ORD-2026-001` đơn hàng, `EXP-…` phiếu chi, `CMP-…` chiến dịch, `EVT-…` sự kiện, `RPT-…` báo cáo.
- **Tiền**: VND, dạng `100.000đ`.
- Mobile-first cho TNV, PC cho quản lý. Ảnh/minh chứng chỉ lưu URL. Mọi thao tác xóa phải hỏi xác nhận.
- Lỗi mạng/API: báo người dùng + **CC thông báo lên CHT/SA**. Audit log mọi thao tác duyệt, cấp/thu hồi quyền, sửa/xóa.

### 3.10 Bổ sung sau v4 (bản v6)
- **Quy trình duyệt tự thiết kế** (`workflow.js`): mỗi loại giấy tờ (phiếu chi, phiếu thu, đơn hàng, loại đề xuất tự tạo) có một hoặc nhiều quy trình; chọn quy trình đang bật, khớp điều kiện (số tiền từ–đến, ban, luồng mua, có gắn chiến dịch), số ưu tiên nhỏ nhất. Mỗi bước: người duyệt (TB/PB ban của giấy tờ, TB/PB một ban cố định, theo role, theo quyền, người cụ thể), cách duyệt (1 người / tất cả / bỏ phiếu theo %, người phá hòa), chỉ áp dụng khi vượt X/Y/số tiền, khi bị từ chối (kết thúc / trả lại người gửi / về bước trước), cho phép người được ủy quyền, nhắc sau N ngày. Giấy tờ chụp lại quy trình lúc gửi (`doc.wf`), sửa quy trình thành phiên bản mới không ảnh hưởng giấy tờ đang chờ. Có tab "Thử quy trình" để giả lập.
- **Loại đề xuất tự tạo** (mượn đồ MUON, xin vắng VANG, mua đồng phục DP…): form kéo thả trường (chữ, đoạn, số, tiền, ngày, có/không, chọn một/nhiều) + quy trình riêng. Trang "Đề xuất & xin phép": cần tôi duyệt / của tôi / tất cả.
- **Tiền chỉ BTT + cả Ban Tài chính xem** (quyền `finance.view`; Ban Tài chính có qua "quyền mặc định theo ban" `DB.banPerms`). Người khác chỉ thấy phiếu mình gửi / phiếu cần mình duyệt, khoản mình phải nộp và công nợ của mình. Mục tiêu gây quỹ và thẻ tài chính chiến dịch cũng ẩn.
- **Quỹ thành viên 100.000đ/quý** (đổi ở Tài chính → Thiết lập tài chính) và **phí tham gia sự kiện** (người tạo sự kiện đặt trong form sự kiện). TNV đóng → bấm "Tôi đã đóng" → người có `dues.confirm` (mặc định Ban Tài chính) bấm "Đã nhận tiền" (ghi thu vào sổ quỹ, nguồn "Thu từ TNV", phí sự kiện tính vào thu của chiến dịch) hoặc "Chưa nhận" kèm lời nhắn. Tab Tổng hợp: lưới thành viên × quý, bảng phí từng sự kiện, nút nhắc người chưa đóng.
- **Bật/tắt và khóa module**: nhóm quyền "Truy cập module" (`view.members`, `view.finance`, `view.shop`, `view.campaigns`, `view.requests`, `view.kgbc`, `view.complaints`). Mặc định TNV không mở Nhân sự. Trang Cài đặt có bảng module × role và công tắc tắt hẳn module cho cả chi hội (`DB.modOff`). Mở URL module bị khóa thì hiện "Module đang bị khóa". Menu TNV mặc định: Bảng điều khiển, Thông tin cá nhân, Tài chính (đóng quỹ & phí, phiếu đề xuất của tôi), Kho & bán hàng (đơn của mình), Chiến dịch & sự kiện, Đề xuất & xin phép, Báo cáo công việc, Khiếu nại, Thông báo, Hướng dẫn, Cài đặt (phần cá nhân).
- **Đơn hàng**: trạng thái giao xem mục *Giao nhận* bên dưới; thanh toán là cột riêng. Chi tiết đơn `#shop/o/<id>`: SĐT, địa chỉ, ghi chú, danh sách đóng gói (combo tách thành từng món), lô lấy hàng, in phiếu. **Đợt nhặt hàng (WAV-…)**: gom đơn đã duyệt đang chờ lấy → danh sách nhặt tổng theo món + phiếu đóng gói từng đơn → "Đã nhặt & đóng xong" chuyển đơn sang Đã lấy. Sản phẩm: sửa, ngừng bán / bán lại, xóa (chỉ khi chưa có đơn, không trong combo, không còn lô). Form đơn có nút bỏ từng dòng sản phẩm.
- **Giao nhận hàng (bản v7)** — `o.status`: `cho_nhat` Chờ nhặt & đóng gói → `cho_lay` Đã đóng gói, chờ TNV lấy → `cho_xn` Chờ xác nhận bàn giao → `da_nhan` TNV đã nhận hàng → `da_giao` Đã giao cho khách; nhánh `tranh_chap` Chưa thống nhất.
  - Đóng gói: Hậu cần bấm "Đã đóng gói" **từng đơn** (ở chi tiết đơn hoặc trong đợt nhặt) hoặc **cả đợt** một lần. Đóng gói xong thì báo ngay TNV bán đơn đó đến lấy. Đợt tự chuyển "xong" khi mọi đơn đã đóng gói. Đơn còn thiếu hàng chưa đóng gói được.
  - Bàn giao: một trong hai bên bấm trước ("Tôi đã nhận hàng" phía TNV, "Đã giao hàng cho TNV" phía Hậu cần), bên còn lại **Xác nhận** (nút to) hoặc **Từ chối** (chữ nhỏ, bắt buộc lý do). Người bấm trước được "Rút lại" khi bên kia chưa trả lời.
  - Bên TNV là người bán; bên Hậu cần là người có quyền duyệt đơn / quản lý kho **và không phải người bán** → không ai tự xác nhận cả hai phía.
  - Từ chối → *Chưa thống nhất* (có thể sai sót hoặc gian lận): báo người bán, người báo trước và Hậu cần. Chỉ Hậu cần (không phải người bán) **mở lại bàn giao**, bắt buộc ghi kết quả kiểm tra → về *Chờ TNV lấy* để bàn giao lại từ đầu.
  - Sau khi nhận, **chỉ người tạo đơn (TNV bán)** bấm "Đã giao cho khách"; Hậu cần không xác nhận thay.
  - Mọi thao tác ghi vào `o.deliv` (nhật ký giao nhận ở chi tiết đơn) và audit log với "Họ tên (TNV-xxx)". Trả lại / Hậu cần sửa hộ đơn đã đóng gói → về Chờ nhặt để đóng lại; từ lúc bàn giao trở đi không sửa / trả lại đơn được.
- **Báo cáo lãi** có thêm phần *Tiền bán hàng*: doanh số đơn đã duyệt, **thực tế đã nhận** (thu khi bán + lần trả nợ đã xác nhận), chờ xác nhận, **TNV còn nợ**, và bảng theo từng người bán. Phần lãi giữ cách tính cũ (đơn đã thu đủ, đủ hàng) và ghi thêm phần lãi còn nằm trong đơn TNV chưa trả đủ.
- **Trang tổng quan** (tab đầu tiên, chỉ ai có quyền mới thấy):
  - *Tài chính → Tổng quan* (người xem được tiền): số dư, thu / chi / chênh lệch theo khoảng thời gian (tháng này, 3 tháng, cả khóa), phiếu chờ duyệt, chờ xác nhận sổ quỹ, chờ minh chứng, tổng thành viên còn phải nộp; biểu đồ cột thu và chi (xem được dạng bảng); phiếu chờ duyệt theo bước; thu theo nguồn; chi theo ban, theo chiến dịch; 5 khoản chi lớn nhất. Ô số bấm vào mở danh sách đã lọc.
  - *Tài chính → Ai đã đóng / còn nợ* (xem tiền, hoặc có `dues.confirm` / `debt.confirm`): mỗi thành viên một dòng gộp quỹ quý, phí sự kiện chưa đóng, nợ tiền hàng, khoản chờ xác nhận, tổng còn phải nộp; lọc theo ban, tên / mã TNV, "chỉ người còn nợ"; nhắc hàng loạt người đang lọc; xuất CSV (UTF-8, mở được bằng Excel).
  - *Kho & bán hàng → Tổng quan* (Hậu cần, người xem mọi đơn): đơn theo trạng thái (chờ duyệt, bị trả lại, chờ lấy, thiếu hàng, chờ giao, đã giao), doanh số, tiền hàng chưa thu, cần nhập thêm hàng; biểu đồ doanh số theo ngày / tuần / tháng; top người bán, sản phẩm bán chạy; lọc theo chiến dịch. Danh sách đơn có thêm lọc "Chỉ đơn đang thiếu hàng".
  - Màu biểu đồ: xanh đậm `#1772a3` (thu / doanh số), xanh nhạt `#6cc6ec` (chi), phân biệt bằng độ đậm nhạt; màu nhạt ít nổi trên nền trắng nên luôn có bảng số đi kèm.
- **Hết hàng vẫn cho đặt** (đặt trước): phần còn hàng được giữ ngay theo lô cũ trước, phần thiếu ghi vào `item.short` và báo người có `inventory.manage` (thông báo + việc cần làm + băng "Cần nhập thêm hàng" ở tab Sản phẩm). Hậu cần **vẫn duyệt được** đơn thiếu hàng; đơn thiếu chưa vào đợt nhặt hàng được. Nhập lô mới thì tự bù cho đơn đặt trước (`fillShortages`), **giá vốn phần thiếu lấy theo giá nhập của lô bù**. Báo cáo lãi chỉ tính đơn đã đủ hàng (đơn còn thiếu chưa có giá vốn cuối). Tab Sản phẩm có cột Đã nhập / Đã xuất cho đơn / Tồn kho / Đơn đang thiếu và cờ "Lệch sổ" nếu nhập − xuất ≠ tồn.
- **Chi tiết công nợ TNV** `#shop/debt/<uid>`: nợ tiền hàng theo từng đơn, lịch sử trả, quỹ/phí chưa đóng. TNV chỉ xem của mình; người có `debt.confirm` hoặc xem tiền xem được mọi người (bảng tổng hợp theo TNV).
- **Quản lý form đăng ký** (`#regs`): mọi form sự kiện của khóa, số đăng ký / chỉ tiêu, hạn, đăng ký muộn, check-in, phí, trạng thái form; xem câu trả lời, xuất CSV, khóa / mở lại form (`e.regClosed`).
- **Mã TNV** cho mỗi thành viên (`TNV-001`…, tự cấp khi tạo tài khoản). Mọi chỗ ghi người thực hiện (duyệt, tạo, sửa, xóa, xác nhận, log quy trình, audit log) hiện **"Họ tên (TNV-xxx)"**; audit lưu sẵn tên + mã lúc thao tác (`a.who`) để không mất khi xóa tài khoản.

### 3.11 Bổ sung bản v10
(Chỗ nào khác các mục trên thì theo mục này.)
- **TNV không thấy** số người đang hoạt động (chỉ ai mở được module Nhân sự mới thấy) và **không thấy tồn kho**: chỉ có bảng giá; đơn thiếu hàng hiện "Chờ hàng về", không hiện số thiếu.
- **Cấp bậc** (`u.level`): *Cộng tác viên (CTV)* thấp hơn *Thành viên (TV)* một bậc. CTV đăng ký sự kiện, bán hàng, có KPI, **không giữ chức vụ**, đóng quỹ quý **mức riêng** (`config.duesCTV`). "Xét lên Thành viên" ở trang Nhân sự, có lịch sử. Bộ lọc cấp bậc ở Nhân sự, đăng ký quý, quỹ, ai còn nợ, KPI.
- **Đăng ký hoạt động quý** (`#quarter`, `DB.qrounds`, `DB.qregs`): Ban Nhân sự / Tài chính / CHP (`quarter.manage`) mở đợt, chốt mức quỹ. **Đăng ký rồi mới phát sinh quỹ quý**; không đăng ký thì không hoạt động quý đó, không đóng quỹ, không nhận KPI, vẫn đăng nhập được.
  - **Mở nhiều quý một lần** (v11): chọn trong quý này và 4 quý tiếp theo, hạn riêng từng quý, mức quỹ chung; mỗi người nhận một thông báo. TNV cũng đăng ký nhiều quý một lần.
  - **Kiểu đăng ký** (`qregs.scope`): chỉ Chi hội (`ch`), chỉ Hội (`hoi`), cả hai (`both`). Quỹ Chi hội và quỹ Hội có mức riêng (`TV`, `CTV`, `HTV`, `HCTV`); **cả hai thì đóng tổng hai mức**. Đã báo đóng thì không đổi kiểu được.
  - **Đến quý nào mới tính nợ quý đó** (`qDue`); quý sau được đóng trước. CTV lên Thành viên thì các quý chưa tới, chưa đóng tính lại theo mức mới (`qReprice`).
  - **Thiết lập tài chính** (`#finance/config`, bản v12) là nơi duy nhất đặt mức quỹ quý, mã QR chung, ngưỡng X / Y, mốc hạng tài trợ. Mở quý thì tự lấy mức ở đây. Đổi mức quỹ thì tick quý đã mở cần áp dụng (quý sau tick sẵn, quý này thì không): người chưa đóng tính lại và được báo (`saveDuesCfg`, `qRepriceRound`), ai đã đóng / chờ xác nhận giữ số cũ. Ai đổi được mức quỹ: `canDuesCfg` (`fin.config`, hoặc có cả `quarter.manage` và `dues.confirm`, mặc định Trưởng ban Tài chính).
  - "Sửa đợt này" ở trang đăng ký quý chỉ đổi hạn và lời nhắn.
  - **Quỹ Hội là tiền thu hộ**: vào túi `hoi:thu`, không cộng vào Quỹ chi hội; nộp lên Hội thì bấm "Đã nộp lên Hội" (ghi chi từ túi này).
  - Chỉ đăng ký ở Hội: không tính là hoạt động ở Chi hội, không được giao KPI.
- **Tiền bán hàng thuộc chiến dịch của đơn**. Quỹ bán hàng ứng tiền nhập; tiền đơn về tới đâu thì **tự chuyển phần giá vốn tương ứng về Quỹ bán hàng** (`transfers.kind = 'gia_von'`), chiến dịch giữ lãi. Đơn không gắn chiến dịch: tiền vào Quỹ bán hàng.
- **Lãi / lỗ chiến dịch** hai cột: *Tạm tính* (đơn đã duyệt, cam kết, chờ xác nhận) và *Thực tế* (chỉ tiền đã xác nhận). Tiền quỹ cấp không tính là thu; tiền tham gia của TNV tách riêng.
- **KPI bán hàng** (`#shop/kpi`, `kpi.manage`): theo đợt của chiến dịch, chỉ giao cho người đã đăng ký quý; tính doanh số đơn **đã duyệt**, có cột tiền đã về; xem theo ban, từng người; chỉnh riêng từng người hoặc chia lại theo kết quả đợt trước.
- **Buổi gây quỹ tập thể** (sự kiện tích "Gây quỹ tập thể"): lấy người từ danh sách đăng ký, thêm / bỏ / chỉnh riêng, phần còn lại tự chia đều và **trừ vào chỉ tiêu KPI**. Hàng bán tại buổi là một đơn có `sessionId`.
- **Bảng kho** (`#shop/kho`): đã nhập, khách đặt, chưa giao, đang giao, đã giao, mất hỏng, đang trong kho, còn bán được, cần nhập thêm.
- **Phiếu bù** (`#shop/bu`, mã `BU-`): mất hàng hoặc thiếu tiền; người làm mất bù tiền (đóng như khoản khác, mã `TB-`), bù hàng, hoặc lấy túi tiền khác bù. Người lập không tự duyệt.
- **Nhà tài trợ** (`#sponsors`): hiện kim do Ban Tài chính xác nhận mới vào sổ quỹ; hiện vật, dịch vụ quy đổi ra tiền **chỉ để xếp hạng**. Hạng cấu hình được. Đội tìm tài trợ có KGBC riêng; TNV chỉ thấy nhà tài trợ mình hoặc đội mình phụ trách.
- **Phiếu nộp** trong KGBC (`#kgbc/<id>/tasks`): công việc `CV-`, kế hoạch `KH-`, có hạn nộp, link + file (≤ 500 KB), đạt / yêu cầu sửa; tab tổng hợp link & file lọc theo ngày, người, xuất CSV.
- **Form đơn hàng**: ô sản phẩm mặc định trống; người đang có KPI được chọn sẵn chiến dịch của đợt đó.
- **Điện thoại**: thanh điều hướng dưới, bảng thành thẻ (`labelTables`, bảng `.matrix` và `.pl` giữ dạng bảng), form toàn màn hình.

## 4. Giả định của demo (chưa được chốt, đổi dễ)

| Chỗ chưa rõ | Demo đang làm | Chỗ sửa |
|---|---|---|
| Mã phiếu thu, khiếu nại | `INC-2026-001`, `CPL-2026-001` | `CODE` trong `core.js` |
| Năm trong mã | Năm dương lịch lúc tạo | `genCode()` |
| TBTC kiểm tra luôn hay chỉ khi > X | Chỉ khi > X (cài trong quy trình "Phiếu chi tiêu chuẩn") | trang Quy trình duyệt |
| Bước không tìm được người duyệt | Chuyển cho Super Admin duyệt | `resolveApprovers` trong `workflow.js` |
| Bỏ phiếu | Thông qua khi số đồng ý **lớn hơn hẳn** % đặt ra; hòa thì người phá hòa quyết | `wfTally` |
| Người gửi tự duyệt | Không bao giờ; SA không tự vào các bước "TB/PB" và "theo quyền" | `resolveApprovers` |
| Quyền cũ `expense.view_all`, `fin.report` | Gộp vào `finance.view`; TBHC bỏ `shop.profit` | `PERMS`, `ROLE_DEFAULTS` |
| Ai phải đóng quỹ quý | Người đã đăng ký hoạt động quý đó, không phải SA; mức quỹ theo đợt, giữ nguyên từ lúc báo đóng | `duesRequired` trong `views_2.js` |
| Hủy đăng ký sự kiện đã đóng phí | Chặn, nhắn liên hệ Ban Tài chính để hoàn phí | `evCancel` |
| Mã khoản đóng quỹ / phí | Chung tiền tố `QUY-` | `CODE.dues` |
| Mã TNV | `TNV-001` theo thứ tự, không theo năm | `nextMemberCode` trong `core.js` |
| Đăng ký sau hạn | Vẫn cho, gắn cờ muộn, đến khi sự kiện kết thúc | `canRegister` trong `views_3.js` |
| Check-out | Từ lúc check-in đến 2 giờ sau khi sự kiện kết thúc; không chặn khoảng cách, chỉ ghi lại | `checkoutOpen` |
| Sửa ngày khi sự kiện đã kết thúc | Không tự mở lại; có nút "Mở lại" cho người tạo/Admin | `reopenEvent` |
| Kết thúc chiến dịch | Kết thúc luôn các sự kiện con chưa kết thúc | `completeCampaign` |
| `post.publish` | Có trong danh mục quyền nhưng chưa có module đăng bài | — |
| Mốc hạng tài trợ | Đồng 500k, Bạc 2 triệu, Vàng 5 triệu, Kim cương 10 triệu | Tài chính → Thiết lập tài chính |
| Quỹ quý CTV | 50.000đ (số mẫu, chưa chốt) | Tài chính → Thiết lập tài chính |
| Quỹ Hội mỗi quý | Thành viên 50.000đ, CTV 30.000đ (số mẫu, chưa chốt) | Tài chính → Thiết lập tài chính |
| Tiền quỹ Hội | Chi hội thu hộ, để túi riêng | `hoi:thu` trong `quy.js` |
| Người chỉ đăng ký ở Hội | Không nhận KPI, không tính vào số người hoạt động của Chi hội | `qActive` trong `hoatdong.js` |
| Ban Thường trực | Dùng làm "ban" cho SA/CHT/CHP | `BANS` trong `data.js` |

## 4b. Yêu cầu cho bản dùng thật
- **Ảnh, tệp tải lên đẩy thẳng về Google Drive** (người dùng chốt 23/12/2026): thao tác như tải tệp lên Drive, hệ thống chỉ lưu link, không lo dung lượng. Demo chưa nối Drive nên tệp vẫn lưu trong trình duyệt và giới hạn 500 KB; khi nối Drive thì bỏ giới hạn này. Áp dụng cho phiếu nộp, ảnh chuyển khoản, QR, logo.

## 5. Câu hỏi còn mở (hỏi lại người dùng khi cần)
- Danh sách ban chính thức đã đủ 6 chưa; SA/CHT/CHP có thuộc ban chuyên môn nào không.
- Mã viết tắt vai trò (CHT/CHP) có giữ nguyên không.
- TBNS có được sửa ngày tổ chức (không chỉ giờ tập trung) không.
- Quy tắc check-out chính thức.
- Mã cho phiếu thu và khiếu nại.

## 6. Trạng thái demo so với đặc tả
**Đã làm đủ §3.1–3.10** (bản dữ liệu hiện tại `DB_VERSION = 11`; số liệu sau là của bản v9, bản v10 xem nhật ký, kiểm tra ngày 15/12/2026: 1.062 lượt hiển thị trang × tài khoản không lỗi; chạy thử phiếu chi 3 bước + bỏ phiếu BTT, trả lại/về bước trước ở đề xuất, đơn hàng trả lại → sửa → duyệt → đợt nhặt → đã lấy → đã giao, quỹ quý + phí sự kiện báo/xác nhận/từ chối, khóa module, quyền theo ban, xóa/ngừng bán sản phẩm, khóa form đăng ký, sửa quy trình lên phiên bản 2; mobile 375 px không tràn ngang):
- Phân quyền linh hoạt: ma trận role sửa được, cấp thêm/loại trừ từng người, TB/PB bật-tắt quyền trong whitelist của ban, lịch sử cấp/thu hồi, ủy quyền.
- Mã tự sinh ORD/EXP/INC/CMP/EVT/RPT/CPL, QUY (quỹ quý), TG (tiền tham gia), KTK/KT (khoản thu khác), CQ (chuyển quỹ), tiền dạng `100.000đ`, logo tải lên ở trang Cài đặt hoặc file `logo.png`.
- Thu–chi: nguồn thu, gắn chiến dịch/sự kiện, phạm vi xem theo quyền, báo cáo theo ban và theo chiến dịch (lãi bán hàng, tài trợ, TNV, khác, mục tiêu gây quỹ).
- Bán hàng: HC duyệt / trả lại / sửa hộ, người bán tự sửa khi chưa duyệt, xóa có xác nhận (hoàn kho), khóa khi đã thu đủ; công nợ trả từng phần, TBTC xác nhận từng lần.
- Chiến dịch 2 tầng: sự kiện con, đăng ký nhiều sự kiện, giới hạn số lượng, đăng ký muộn, check-in GPS 500 m (có nút mô phỏng gần/xa), check-out, check-in bù, tự kết thúc sau 3 ngày, nút "Mở lại", sửa ngày bất kỳ lúc nào kèm log + thông báo.
- KGBC: gắn sự kiện, báo cáo bù ngày trước, sửa báo cáo của mình (SA/`report.edit_all` sửa tất cả).
- Khiếu nại: 4 trạng thái, SA + CHT xem danh tính người ẩn danh.
- Lỗi hệ thống: báo cho người có `error.receive` (nút "Giả lập lỗi mạng" ở Audit log → Lỗi hệ thống).

**Chưa làm:** module đăng bài truyền thông (`post.publish` chỉ là quyền), theo dõi GPS liên tục (V2.0), tính điểm hỗ trợ chéo ban (V2.0), gửi email thật, đăng nhập/bảo mật thật (demo lưu mật khẩu dạng chữ trong localStorage, **không dùng cho dữ liệu thật**).

**Cách kiểm tra nhanh sau khi sửa:** chạy server (mục 2), mở trang, trong console chạy vòng `ME = user(uid)` + `history.replaceState(null,'','#route')` + `render()` qua mọi route, đọc `#content.textContent` tìm "undefined/NaN/Không hiển thị được" và xem `DB.errors`. Xong thì `localStorage.removeItem('tnv_demo_v1')` để nạp lại mẫu.

## 7. Nhật ký thay đổi
- 23/12/2026 – **nút chỉ có chữ, không đặt dấu + hay biểu tượng trước chữ** (người dùng yêu cầu). Biểu tượng chỉ còn ở menu, thanh trên và nút không có chữ (đóng, xóa).
- 23/12/2026 – khiếu nại: mời thêm người xử lý, trạng thái thành nút bấm (§3.8).
- 23/12/2026 – phiếu tạo / sửa đơn và phiếu buổi gây quỹ hiện thành tiền từng dòng và **tổng tiền** ngay khi nhập (`orderSum`); sửa đơn giữ giá lúc đặt. Tạm thời **không ghi tiền ship** (người dùng quyết định).
- 23/12/2026 – máy tính: bảng rộng hơn khung thì tự thu gọn, vẫn không vừa thì thành thẻ (`fitTables`). Dưới 1100 px dùng menu trượt và thanh dưới.
- 23/12/2026 – bản v14.1, sửa điện thoại (≤ 860 px, kiểm tra tới 320 px): **không được có phần nào phải kéo ngang hay lòi ra ngoài**. Mọi bảng thành thẻ (kể cả bảng ma trận quyền: ô tích xếp lưới 4 cột); hơn 3 tab thì gộp thành ô chọn `.tabsel` (tạo trong `render()`); chữ trạng thái và nút được xuống dòng; khung thông báo nằm gọn màn hình. Khi kiểm tra phải đo từng phần tử so với `documentElement.clientWidth`, đừng dùng `innerWidth` (trình duyệt điện thoại tự nới `innerWidth` theo trang nên không phát hiện được tràn).
- 23/12/2026 – bản v14: giao diện sáng / tối; bỏ viên màu trạng thái; hàng tổng quan (`secDash` trong `tongquan.js`: 4 số, thanh ngang, vòng tròn) ở Nhân sự, Chiến dịch & sự kiện, Nhà tài trợ, Đề xuất, Báo cáo công việc, Khiếu nại, chỉ tính dữ liệu người xem được phép thấy.
- 23/12/2026 – bản v13: giao diện mới theo video mẫu, màu theo logo; bảng điều khiển có biểu đồ, cột bên phải ẩn hiện được; nút to hơn; hiệu ứng chuyển động; báo "Trang chưa tải đủ" khi thiếu file. Ô chọn vai trò và "Nạp lại dữ liệu mẫu" chuyển xuống cuối menu. Nghiệp vụ và dữ liệu không đổi.
- 23/12/2026 – bản v12: gom mức quỹ, mã QR, ngưỡng duyệt, mốc hạng tài trợ vào một tab Thiết lập tài chính; form đăng ký quý bỏ phần nhập mức quỹ.
- 23/12/2026 – bản v11: mở / đăng ký nhiều quý một lần; đăng ký chỉ Chi hội, chỉ Hội hoặc cả hai (quỹ bằng tổng); đến quý nào mới tính nợ quý đó, đóng trước được; túi thu hộ quỹ Hội và nút nộp lên Hội; bộ lọc theo kiểu đăng ký; sửa được mức quỹ, hạn, lời nhắn của đợt đã mở.
- 23/12/2026 – bản v10: các mục ở §3.11, sửa giao diện điện thoại. Bước "Đã giao cho khách" chỉ người tạo đơn xác nhận.
- Bản đầu: 9 module theo đặc tả gốc.
- Chiến dịch: giới hạn số lượng, mô tả Markdown, file đính kèm, câu hỏi đăng ký động, xuất CSV.
- Giao diện: chuyển sang kiểu admin xanh dương/trắng, icon SVG, bỏ emoji.
- Đủ 7 ban (thêm TCSK, Văn nghệ); đổi "Chỉ huy" → "Chi hội"; tên tổ chức "Cánh Cụt Cầu Giấy".
- 15/12/2026 – bản v4: viết lại theo đặc tả cuối (6 điểm chốt + BA chat): thêm vai trò TBHC, phân quyền linh hoạt, mã tự sinh, logo, chiến dịch nhiều sự kiện + check-in/out, duyệt đơn HC, trả nợ từng phần, báo cáo tài chính theo chiến dịch, báo cáo bù, trạng thái khiếu nại, kênh báo lỗi. Bản trước v4 được sao lưu tạm trong scratchpad của phiên (có thể đã bị xóa).
- 15/12/2026 – bản v9: khoản thu khác chọn người theo nhóm (cả chi hội đang hoạt động / ban / người đăng ký sự kiện) + tick từng người, sửa / thêm người khi đang thu (thông báo người mới, người bị bỏ), mã QR chuyển khoản (mã chung + mã riêng từng khoản, nội dung chuyển khoản gợi ý).
- 15/12/2026 – bản v8 (quỹ & túi tiền): tách Quỹ chi hội theo nguồn (quỹ TNV đóng hiện riêng), tiền tham gia của TNV tách riêng theo sự kiện (đổi tên từ "phí sự kiện"), kinh phí chương trình theo chiến dịch, khoản thu khác (cộng quỹ / giữ riêng), chuyển / cấp tiền giữa các túi ghi rõ từ đâu sang đâu, TNV ngoài, ghi nhận đã thu; Tổng quan tài chính + báo cáo tổng kết theo túi. Tổng quan bán hàng: thẻ "Người bán nhiều nhất" / "Sản phẩm bán chạy" có "Xem tất cả", thêm khoảng "Tất cả thời gian".
- 15/12/2026 – KGBC: người tạo và Super Admin sửa KGBC, thêm / gỡ thành viên; Super Admin xem được mọi KGBC kể cả khi chưa được add.
- 15/12/2026 – bản v7: giao nhận hai bên xác nhận (đóng gói từng đơn / cả đợt, bàn giao, từ chối → chưa thống nhất → Hậu cần mở lại, giao khách); báo cáo lãi thêm thực thu và TNV còn nợ; trang tổng quan đơn hàng / thu chi / ai còn nợ; hết hàng vẫn cho đặt; sửa lưới bị tràn ngang trên điện thoại.
- 15/12/2026 – bản v6: quy trình duyệt tự thiết kế + loại đề xuất tự tạo (`workflow.js`), phiếu/đơn chạy theo quy trình; chỉ BTT + Ban Tài chính xem tiền, quyền mặc định theo ban; quỹ thành viên theo quý + phí tham gia sự kiện; bật/tắt, khóa module theo quyền; đơn hàng Chờ lấy/Đã lấy/Đã giao, chi tiết đóng gói, đợt nhặt hàng, sửa/ngừng bán/xóa sản phẩm; chi tiết công nợ TNV; trang Quản lý form đăng ký; mã TNV và "Họ tên (mã)" ở mọi log thao tác; ô Nguồn thu ẩn khi ghi khoản Chi.
