// Dữ liệu mẫu cho bản demo. Toàn bộ chỉ lưu trong localStorage của trình duyệt trên máy này.
// Ban Thường trực (gốc của SA/CHT/CHP) + 6 ban chuyên môn theo đặc tả: NS, TC, HC, TCSK, TT, VN
const BANS = ['Ban Thường trực', 'Ban Nhân sự', 'Ban Tài chính', 'Ban Hậu cần', 'Ban Tổ chức sự kiện', 'Ban Truyền thông', 'Ban Văn nghệ'];

function seed() {
  const now = Date.now(), D = 86400000, H = 3600000;
  const t0 = new Date().setHours(0, 0, 0, 0);
  const Y = new Date().getFullYear(), C = (p, n, y = Y) => `${p}-${y}-${String(n).padStart(3, '0')}`;
  const U = (id, name, email, role, ban, extra = {}) => Object.assign({
    id, name, email, pass: '123456', role, ban, status: 'active', phone: '09' + id.replace('u', '').padStart(8, '0'),
    hometown: 'Hà Nội', avatar: '', dob: '2003-05-12', joined: now - 300 * D, mustChange: false,
    banHistory: [], positions: [{ term: String(Y - 1), role: 'TNV', ban }, { term: String(Y), role, ban }]
  }, extra);

  const users = [
    U('u1', 'Quản trị hệ thống', 'admin@tnv.vn', 'SA', 'Ban Thường trực', { positions: [{ term: String(Y), role: 'SA', ban: 'Ban Thường trực' }] }),
    U('u2', 'Nguyễn Văn An', 'an@tnv.vn', 'CHT', 'Ban Thường trực', { hometown: 'Nam Định' }),
    U('u3', 'Trần Thị Bình', 'binh@tnv.vn', 'CHP', 'Ban Thường trực', { hometown: 'Thái Bình' }),
    U('u4', 'Lê Minh Châu', 'chau@tnv.vn', 'TBTC', 'Ban Tài chính', { hometown: 'Hải Phòng' }),
    U('u5', 'Phạm Thu Dung', 'dung@tnv.vn', 'TBNS', 'Ban Nhân sự', { hometown: 'Nghệ An' }),
    U('u6', 'Hoàng Gia Huy', 'huy@tnv.vn', 'TB', 'Ban Truyền thông'),
    U('u7', 'Võ Ngọc Lan', 'lan@tnv.vn', 'PB', 'Ban Truyền thông', { hometown: 'Huế' }),
    U('u8', 'Đặng Quốc Khánh', 'khanh@tnv.vn', 'TBHC', 'Ban Hậu cần', { hometown: 'Bắc Ninh' }),
    U('u9', 'Bùi Thanh Mai', 'mai@tnv.vn', 'PB', 'Ban Hậu cần'),
    U('u10', 'Ngô Đức Nam', 'nam@tnv.vn', 'TNV', 'Ban Truyền thông', { joined: now - 90 * D, positions: [{ term: String(Y), role: 'TNV', ban: 'Ban Truyền thông' }] }),
    U('u11', 'Đỗ Phương Oanh', 'oanh@tnv.vn', 'TNV', 'Ban Hậu cần', { banHistory: [{ at: now - 40 * D, from: 'Ban Truyền thông', to: 'Ban Hậu cần', by: 'u5' }] }),
    U('u12', 'Lý Hải Phong', 'phong@tnv.vn', 'TNV', 'Ban Hậu cần', { mustChange: true, pass: 'tam1234', joined: now - 2 * D, positions: [{ term: String(Y), role: 'TNV', ban: 'Ban Hậu cần' }] }),
    U('u13', 'Mai Anh Quân', 'quan@tnv.vn', 'TNV', 'Ban Truyền thông', { status: 'suspended' }),
    U('u14', 'Trịnh Bảo Sơn', 'son@tnv.vn', 'TNV', 'Ban Nhân sự', { personalEmail: 'son.trinh@gmail.com' }),
    U('u15', 'Trương Minh Tuấn', 'tuan@tnv.vn', 'TB', 'Ban Tổ chức sự kiện', { hometown: 'Hà Nam' }),
    U('u16', 'Phan Thu Hà', 'ha@tnv.vn', 'PB', 'Ban Tổ chức sự kiện', { hometown: 'Thanh Hóa' }),
    U('u17', 'Kiều Đức Long', 'long@tnv.vn', 'TNV', 'Ban Tổ chức sự kiện', { joined: now - 60 * D, positions: [{ term: String(Y), role: 'TNV', ban: 'Ban Tổ chức sự kiện' }] }),
    U('u18', 'Cao Ngọc Ánh', 'anh@tnv.vn', 'TB', 'Ban Văn nghệ', { hometown: 'Ninh Bình' }),
    U('u19', 'Lâm Gia Bảo', 'bao@tnv.vn', 'TNV', 'Ban Văn nghệ', { joined: now - 30 * D, positions: [{ term: String(Y), role: 'TNV', ban: 'Ban Văn nghệ' }] }),
    U('u20', 'Đinh Thảo Vy', 'vy@tnv.vn', 'TNV', 'Ban Tài chính', { hometown: 'Hà Nội' })
  ];

  // CTV thấp hơn Thành viên một bậc, không giữ chức vụ
  users.forEach(u => { if (u.role !== 'SA') u.level = ['u12', 'u17', 'u19'].includes(u.id) ? 'CTV' : 'TV'; });
  users.forEach((u, i) => u.code = 'TNV-' + String(i + 1).padStart(3, '0'));
  // Quyền cấp thêm / loại trừ cho từng người (TB/PB cấp trong ban mình; Admin cấp tự do)
  const overrides = [
    { id: 'ov1', uid: 'u14', perm: 'attendance.manual_checkin', type: 'add', ban: 'Ban Nhân sự', by: 'u5', at: now - 20 * D, active: true },
    { id: 'ov2', uid: 'u11', perm: 'order.approve', type: 'add', ban: 'Ban Hậu cần', by: 'u8', at: now - 15 * D, active: true },
    { id: 'ov3', uid: 'u10', perm: 'report_space.create', type: 'add', ban: 'Ban Truyền thông', by: 'u6', at: now - 30 * D, active: false, revokedBy: 'u6', revokedAt: now - 10 * D },
    { id: 'ov4', uid: 'u4', perm: 'campaign.create', type: 'add', ban: '', by: 'u1', at: now - 25 * D, active: true, note: 'Tạo chiến dịch gây quỹ' },
    { id: 'ov5', uid: 'u9', perm: 'report_space.create', type: 'remove', ban: '', by: 'u1', at: now - 12 * D, active: true, note: 'Tạm không tạo KGBC' }
  ];

  const products = [
    { id: 'p1', name: 'Áo đồng phục', type: 'le', price: 120000, warn: 10 },
    { id: 'p2', name: 'Mũ tình nguyện', type: 'le', price: 50000, warn: 10 },
    { id: 'p3', name: 'Huy hiệu', type: 'le', price: 20000, warn: 20 },
    { id: 'p4', name: 'Combo Áo + Mũ', type: 'combo', items: [{ pid: 'p1', qty: 1 }, { pid: 'p2', qty: 1 }], priceMode: 'auto', discount: 10, price: 153000, warn: 0 }
  ];
  const lots = [
    { id: 'l1', pid: 'p1', date: now - 30 * D, qty: 50, remaining: 32, cost: 80000 },
    { id: 'l2', pid: 'p2', date: now - 30 * D, qty: 4, remaining: 0, cost: 30000 },
    { id: 'l3', pid: 'p3', date: now - 20 * D, qty: 100, remaining: 71, cost: 8000 }
  ];
  const O = (id, n, seller, customer, address, items, extra) => Object.assign({ id, code: C('ORD', n), seller, customer, address, items, paid: false, status: 'cho_nhat', approval: 'cho_duyet', campaignId: '', at: now - D, term: String(Y), history: [] }, extra);
  const orders = [
    O('o1', 1, 'u10', 'Chị Hạnh', '12 Trần Phú, Hà Đông', [{ pid: 'p4', qty: 2, price: 153000, cost: 220000, alloc: [{ lot: 'l1', qty: 2 }, { lot: 'l2', qty: 2 }] }],
      { paid: true, status: 'da_giao', approval: 'da_duyet', approvedBy: 'u8', approvedAt: now - 5 * D, campaignId: 'c2', at: now - 5 * D,
        deliv: [{ act: 'dong_goi', uid: 'u8', at: now - 4.8 * D, note: '' }, { act: 'tnv_nhan', uid: 'u10', at: now - 4.6 * D, note: '' }, { act: 'xac_nhan', uid: 'u8', at: now - 4.5 * D, note: '' }, { act: 'giao_khach', uid: 'u10', at: now - 4 * D, note: '' }] }),
    O('o2', 2, 'u11', 'Anh Tuấn', 'KTX Mỹ Đình', [{ pid: 'p1', qty: 3, price: 120000, cost: 240000, alloc: [{ lot: 'l1', qty: 3 }] }],
      { status: 'cho_xn', approval: 'da_duyet', approvedBy: 'u8', approvedAt: now - 3 * D, campaignId: 'c2', at: now - 3 * D, handover: { side: 'hc', uid: 'u8', at: now - 5 * H },
        deliv: [{ act: 'dong_goi', uid: 'u8', at: now - 1 * D, note: '' }, { act: 'hc_giao', uid: 'u8', at: now - 5 * H, note: '' }] }),
    O('o3', 3, 'u10', 'Bạn Linh', 'Cầu Giấy', [{ pid: 'p3', qty: 5, price: 20000, cost: 40000, alloc: [{ lot: 'l3', qty: 5 }] }], { at: now - 1 * D }),
    O('o4', 4, 'u17', 'Cô Mận', 'Ngõ 165 Xuân Thủy', [{ pid: 'p2', qty: 1, price: 50000, cost: 30000, alloc: [{ lot: 'l2', qty: 1 }] }],
      { approval: 'tra_lai', returnNote: 'Địa chỉ thiếu số nhà, bạn sửa lại giúp.', returnedBy: 'u8', at: now - 0.5 * D })
  ];
  // Đơn đã giao xong, đã thu tiền (doanh số KPI đợt 1) + một đơn mới duyệt + đơn của buổi gây quỹ tập thể
  const DONE = (uid, at) => ({ paid: true, status: 'da_giao', approval: 'da_duyet', approvedBy: 'u8', approvedAt: at + H, campaignId: 'c2', at,
    deliv: [{ act: 'dong_goi', uid: 'u8', at: at + 5 * H, note: '' }, { act: 'tnv_nhan', uid, at: at + 8 * H, note: '' }, { act: 'xac_nhan', uid: 'u8', at: at + 9 * H, note: '' }, { act: 'giao_khach', uid, at: at + D, note: '' }] });
  const AO = q => ({ pid: 'p1', qty: q, price: 120000, cost: 80000 * q, alloc: [{ lot: 'l1', qty: q }] }), HH = q => ({ pid: 'p3', qty: q, price: 20000, cost: 8000 * q, alloc: [{ lot: 'l3', qty: q }] });
  orders.push(
    O('o5', 5, 'u14', 'Chị Thảo', '25 Dương Quảng Hàm', [AO(2)], DONE('u14', now - 8 * D)),
    O('o6', 6, 'u15', 'CLB Sách', 'ĐH Thương mại', [HH(10)], DONE('u15', now - 9 * D)),
    O('o7', 7, 'u20', 'Bạn Nhi', '144 Xuân Thủy', [AO(1), HH(2)], DONE('u20', now - 7 * D)),
    O('o8', 8, 'u17', 'Anh Dũng', 'Hồ Tùng Mậu', [HH(5)], { approval: 'da_duyet', approvedBy: 'u8', approvedAt: now - 1.5 * D, campaignId: 'c2', at: now - 2 * D }),
    O('o9', 9, 'u8', 'Buổi gây quỹ: Bán hàng phố đi bộ', 'Phố đi bộ Hồ Gươm', [AO(3), HH(8)], { sessionId: 'ss1', paid: true, status: 'da_giao', approval: 'da_duyet', campaignId: 'c2', at: t0 - 2 * D + 9 * H,
      wf: { docType: 'order', name: 'Buổi gây quỹ tập thể', version: 1, steps: [], cur: 0, round: 1, state: 'approved', log: [{ sys: 'gui', uid: 'u8', at: t0 - 2 * D + 18 * H, note: 'Ghi từ buổi gây quỹ tập thể' }] } }));
  // Phiếu bù: mất hàng (đã duyệt, chờ nộp tiền) và thiếu tiền (chờ duyệt)
  const comps = [
    { id: 'bu1', code: C('BU', 1), kind: 'hang', pid: 'p3', qty: 3, pot: '', amount: 0, method: '', payer: 'nguoi_tien', uid: 'u11', payPot: '', pay: 24000, cost: 24000, alloc: [{ lot: 'l3', qty: 3 }], reason: 'Kiểm kho cuối tuần thiếu 3 huy hiệu', by: 'u8', at: now - 2 * D, okBy: 'u4', okAt: now - 1.5 * D, status: 'cho_bu', term: String(Y) },
    { id: 'bu2', code: C('BU', 2), kind: 'tien', pid: '', qty: 0, pot: 'quy:tnv', amount: 50000, method: 'tien_mat', payer: 'tui', uid: '', payPot: 'quy:dau_ky', pay: 50000, reason: 'Đếm tiền mặt cuối buổi thu quỹ thiếu 50.000đ', by: 'u4', at: now - 6 * H, status: 'cho_duyet', term: String(Y) }
  ];
  // Tồn kho mỗi lô = số nhập − số đã giữ/xuất cho các đơn (để sổ kho khớp)
  lots.forEach(l => l.remaining = l.qty - orders.flatMap(o => o.items.flatMap(i => i.alloc || [])).concat(comps.flatMap(c => c.alloc || [])).filter(a => a.lot === l.id).reduce((s, a) => s + a.qty, 0));
  const debts = [
    { id: 'd1', uid: 'u11', orderId: 'o2', amount: 360000, payments: [{ id: 'dp1', amount: 200000, at: now - 2 * D, status: 'xac_nhan', confirmedBy: 'u4', confirmedAt: now - 2 * D }] },
    { id: 'd2', uid: 'u10', orderId: 'o3', amount: 100000, payments: [{ id: 'dp2', amount: 50000, at: now - 3 * H, status: 'cho' }] },
    { id: 'd3', uid: 'u17', orderId: 'o4', amount: 50000, payments: [] },
    { id: 'd4', uid: 'u17', orderId: 'o8', amount: 100000, payments: [] }
  ];

  const V = (id, code, type, amount, reason, ban, creator, status, extra) => Object.assign({ id, code, type, amount, reason, proof: '', ban, creator, flow: 'truoc', at: now - 2 * D, X: 500000, Y: 2000000, status, term: String(Y), source: type === 'thu' ? 'khac' : '', campaignId: '', eventId: '' }, extra);
  const vouchers = [
    V('v1', C('EXP', 1), 'chi', 350000, 'In băng rôn chiến dịch Mùa đông ấm', 'Ban Truyền thông', 'u10', 'da_duyet', { proof: 'https://drive.example/bangron.jpg', at: now - 6 * D, campaignId: 'c1' }),
    V('v2', C('EXP', 2), 'chi', 1200000, 'Thuê loa, micro cho đêm văn nghệ', 'Ban Hậu cần', 'u11', 'cho_duyet', { proof: 'https://drive.example/baogia-loa.pdf' }),
    V('v3', C('EXP', 3), 'chi', 4500000, 'Mua 30 thùng nước và đồ ăn cho ngày sửa đường', 'Ban Hậu cần', 'u9', 'cho_duyet', { proof: 'https://drive.example/dutoan.xlsx', at: now - 1 * D, campaignId: 'c1', eventId: 'e1' }),
    V('v4', C('EXP', 4), 'chi', 280000, 'Mua thuốc sơ cứu khẩn cấp', 'Ban Hậu cần', 'u11', 'cho_duyet', { flow: 'khancap', at: now - 1.5 * D, campaignId: 'c1', eventId: 'e1' }),
    V('v5', C('INC', 1), 'thu', 3000000, 'Nhà tài trợ ủng hộ Tháng 12 nhân ái', 'Ban Thường trực', 'u3', 'da_duyet', { proof: 'https://drive.example/saoke.png', at: now - 8 * D, source: 'tai_tro', campaignId: 'c2' }),
    V('v7', C('INC', 2), 'thu', 1500000, 'Thu bán vé đêm nhạc gây quỹ', 'Ban Tài chính', 'u4', 'da_duyet', { at: now - 7 * D, source: 'khac', campaignId: 'c2' }),
    V('v6', C('EXP', 1, Y - 1), 'chi', 900000, 'Tổng kết nhiệm kỳ ' + (Y - 1), 'Ban Thường trực', 'u3', 'da_duyet', { at: now - 200 * D, X: 300000, Y: 1500000, term: String(Y - 1) })
  ];
  // ----- Quy trình duyệt (Admin sửa ở trang Quy trình duyệt). Giấy tờ lưu bản chụp quy trình lúc gửi -----
  const st = (id, name, approver, extra = {}) => Object.assign({ id, name, approver, mode: 'any', onReject: 'end', allowDelegate: true, remindDays: 0, over: '' }, extra);
  const W = (id, name, docType, priority, steps, cond = {}) => ({ id, name, docType, priority, active: true, version: 1, cond: Object.assign({ min: 0, max: 0, bans: [], flow: '', campaign: '' }, cond), steps, createdBy: 'u1', updatedBy: 'u1', updatedAt: now - 30 * D });
  const LEAD = (x = {}) => st('s1', 'Trưởng/Phó ban duyệt', { kind: 'lead_of_doc' }, x);
  const TBTC = () => st('s2', 'TBTC kiểm tra', { kind: 'perm', perm: 'expense.review' }, { over: 'X' });
  const BTT = () => st('s3', 'Ban Thường trực bỏ phiếu', { kind: 'role', roles: ['CHT', 'CHP', 'TBTC'] }, { mode: 'vote', pct: 50, tiebreak: 'SA', over: 'Y' });
  const W1 = W('w1', 'Phiếu chi tiêu chuẩn', 'expense', 20, [LEAD(), TBTC(), BTT()]);
  const W2 = W('w2', 'Chi khẩn cấp nhỏ', 'expense', 10, [LEAD({ remindDays: 1 })], { max: 300000, flow: 'khancap' });
  const W3 = W('w3', 'Phiếu thu', 'income', 20, [LEAD(), TBTC()]);
  const W4 = W('w4', 'Đơn hàng', 'order', 20, [st('s1', 'Hậu cần duyệt', { kind: 'perm', perm: 'order.approve' }, { onReject: 'return' })]);
  const W5 = W('w5', 'Duyệt mượn đồ', 't1', 20, [LEAD({ onReject: 'return' }), st('s2', 'Hậu cần xác nhận còn đồ', { kind: 'lead_of_ban', ban: 'Ban Hậu cần' }, { onReject: 'back' })]);
  const W6 = W('w6', 'Duyệt xin vắng', 't2', 20, [st('s1', 'Ban Nhân sự duyệt', { kind: 'role', roles: ['TBNS'] }, { onReject: 'return' })]);
  const W7 = W('w7', 'Duyệt mua đồng phục', 't3', 20, [LEAD({ onReject: 'return' }), TBTC(), BTT()]);
  const workflows = [W1, W2, W3, W4, W5, W6, W7];
  const WS = (w, cur, round, state, log, at) => ({ docType: w.docType, wid: w.id, name: w.name, version: w.version, steps: JSON.parse(JSON.stringify(w.steps)), cur, round, state, log, enteredAt: at });
  const LG = (w, step, round, uid, act, at, extra = {}) => Object.assign({ step, stepName: w.steps[step].name, round, uid, nominal: uid, act, tie: false, at, note: '' }, extra);
  const SENT = (w, uid, at) => ({ sys: 'gui', uid, at, note: `Theo quy trình "${w.name}" (phiên bản 1)` });
  const vwf = {
    v1: WS(W1, 3, 2, 'approved', [SENT(W1, 'u10', now - 6 * D), LG(W1, 0, 1, 'u6', 'duyet', now - 6 * D + H)], now - 6 * D + H),
    v2: WS(W1, 1, 2, 'pending', [SENT(W1, 'u11', now - 2 * D), LG(W1, 0, 1, 'u8', 'duyet', now - 2 * D + H)], now - 2 * D + H),
    v3: WS(W1, 2, 3, 'pending', [SENT(W1, 'u9', now - D), LG(W1, 0, 1, 'u8', 'duyet', now - D + H), LG(W1, 1, 2, 'u4', 'duyet', now - D + 2 * H), LG(W1, 2, 3, 'u4', 'dong_y', now - D + 3 * H)], now - D + 2 * H),
    v4: WS(W2, 0, 1, 'pending', [SENT(W2, 'u11', now - 1.5 * D)], now - 1.5 * D),
    v5: WS(W3, 2, 3, 'approved', [SENT(W3, 'u3', now - 8 * D), LG(W3, 0, 1, 'u2', 'duyet', now - 8 * D + H), LG(W3, 1, 2, 'u2', 'duyet', now - 8 * D + 2 * H)], now - 8 * D),
    v7: WS(W3, 2, 3, 'approved', [SENT(W3, 'u4', now - 7 * D), LG(W3, 0, 1, 'u1', 'duyet', now - 7 * D + H, { note: 'Ban Tài chính không còn TB/PB khác: Super Admin duyệt' }), LG(W3, 1, 2, 'u2', 'duyet', now - 7 * D + 2 * H)], now - 7 * D),
    v6: WS(W1, 3, 1, 'approved', [SENT(W1, 'u3', now - 200 * D)], now - 200 * D)
  };
  vouchers.forEach(x => { x.wf = vwf[x.id]; });
  orders.forEach(o => {
    if (o.sessionId) return;
    const sent = SENT(W4, o.seller, o.at);
    if (o.approval === 'da_duyet') o.wf = WS(W4, 1, 2, 'approved', [sent, LG(W4, 0, 1, o.approvedBy, 'duyet', o.approvedAt)], o.approvedAt);
    else if (o.approval === 'tra_lai') o.wf = WS(W4, 0, 1, 'returned', [sent, LG(W4, 0, 1, o.returnedBy, 'tu_choi', o.at + H, { note: o.returnNote })], o.at);
    else o.wf = WS(W4, 0, 1, 'pending', [sent], o.at);
  });
  // ----- Loại đề xuất tự tạo và các đề xuất mẫu -----
  const F = (id, label, type, required = false, options = []) => ({ id, label, type, required, options });
  const docTypes = [
    { id: 't1', name: 'Đề xuất mượn đồ', prefix: 'MUON', desc: 'Mượn loa, bàn ghế, áo đồng phục… của chi hội.', active: true, creator: 'u1', at: now - 20 * D,
      fields: [F('f1', 'Đồ cần mượn', 'text', true), F('f2', 'Số lượng', 'number', true), F('f3', 'Ngày mượn', 'date', true), F('f4', 'Ngày trả', 'date', true), F('f5', 'Mục đích', 'para')] },
    { id: 't2', name: 'Xin vắng sự kiện', prefix: 'VANG', desc: 'Báo vắng khi đã đăng ký sự kiện.', active: true, creator: 'u1', at: now - 20 * D,
      fields: [F('f1', 'Sự kiện', 'text', true), F('f2', 'Lý do', 'para', true), F('f3', 'Đã nhờ người thay chưa?', 'yesno')] },
    { id: 't3', name: 'Đề xuất mua đồng phục', prefix: 'DP', desc: 'Đặt may áo đồng phục cho thành viên.', active: true, creator: 'u2', at: now - 10 * D,
      fields: [F('f1', 'Số lượng áo', 'number', true), F('f2', 'Tổng tiền dự kiến', 'money', true), F('f3', 'Cỡ áo cần', 'multi', false, ['S', 'M', 'L', 'XL']), F('f4', 'Link báo giá', 'text')] }
  ];
  const day = t => new Date(t - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const RQ = (id, code, typeId, title, answers, creator, ban, at, status, wf, extra = {}) => Object.assign({ id, code, typeId, title, answers, amount: 0, creator, ban, at, X: 500000, Y: 2000000, status, term: String(Y), wf }, extra);
  const requests = [
    RQ('rq1', C('MUON', 1), 't1', 'Mượn loa kéo cho buổi quay clip', { f1: 'Loa kéo', f2: '1', f3: day(t0 + 2 * D), f4: day(t0 + 3 * D), f5: 'Quay clip giới thiệu chiến dịch' }, 'u10', 'Ban Truyền thông', now - 5 * H, 'cho_duyet',
      WS(W5, 0, 1, 'pending', [SENT(W5, 'u10', now - 5 * H)], now - 5 * H)),
    RQ('rq2', C('VANG', 1), 't2', 'Xin vắng ngày hội trao quà', { f1: 'Ngày hội trao quà', f2: 'Trùng lịch thi cuối kỳ', f3: 'Có' }, 'u17', 'Ban Tổ chức sự kiện', now - 3 * D, 'da_duyet',
      WS(W6, 1, 2, 'approved', [SENT(W6, 'u17', now - 3 * D), LG(W6, 0, 1, 'u5', 'duyet', now - 3 * D + 2 * H)], now - 3 * D)),
    RQ('rq3', C('DP', 1), 't3', 'May 40 áo đồng phục khóa mới', { f1: '40', f2: 2500000, f3: ['M', 'L'], f4: 'https://drive.example/baogia-ao.pdf' }, 'u6', 'Ban Truyền thông', now - 2 * D, 'cho_duyet',
      WS(W7, 2, 3, 'pending', [SENT(W7, 'u6', now - 2 * D), LG(W7, 0, 1, 'u7', 'duyet', now - 2 * D + H), LG(W7, 1, 2, 'u4', 'duyet', now - D), LG(W7, 2, 3, 'u2', 'dong_y', now - 10 * H)], now - D), { amount: 2500000 }),
    RQ('rq4', C('MUON', 2), 't1', 'Mượn 10 bộ áo dài biểu diễn', { f1: 'Áo dài', f2: '10', f3: day(t0 + 5 * D), f4: '' }, 'u19', 'Ban Văn nghệ', now - D, 'tra_lai',
      WS(W5, 0, 1, 'returned', [SENT(W5, 'u19', now - D), LG(W5, 0, 1, 'u18', 'tu_choi', now - 20 * H, { note: 'Ghi rõ ngày trả giúp chị' })], now - D), { returnNote: 'Ghi rõ ngày trả giúp chị' })
  ];
  // ----- Quỹ thành viên theo quý: TNV báo đã đóng, Ban Tài chính kiểm tra rồi xác nhận -----
  const qEnd = q => new Date(Y, q * 3, 1).getTime() - 1, curQ = Math.floor(new Date().getMonth() / 3) + 1;
  const dues = []; let dn = 0;
  const DU = (uid, q, status, at, extra = {}) => dues.push(Object.assign({ id: 'du' + (++dn), code: C('QUY', dn), uid, quarter: `${Y}-Q${q}`, amount: (users.find(u => u.id === uid) || {}).level === 'CTV' ? 50000 : 100000, method: 'chuyen_khoan', note: '', proof: '', status, at, confirmedBy: status === 'cho' ? '' : 'u4', confirmedAt: status === 'cho' ? 0 : at + H }, extra));
  users.filter(u => u.role !== 'SA' && u.status === 'active').forEach(u => {
    for (let q = 1; q < curQ; q++) if (u.joined <= qEnd(q) && !(u.id === 'u12')) DU(u.id, q, 'xac_nhan', qEnd(q) - 20 * D);
  });
  // u2, u3 đăng ký cả Chi hội và Hội: đóng tổng hai mức
  ['u2', 'u3', 'u4', 'u5', 'u6', 'u8', 'u20'].forEach(id => DU(id, curQ, 'xac_nhan', now - 10 * D, ['u2', 'u3'].includes(id) ? { amount: 150000, parts: { ch: 100000, h: 50000 } } : {}));
  DU('u10', curQ, 'cho', now - 6 * H, { method: 'tien_mat', note: 'Đã nộp tiền mặt cho chị Châu ở buổi họp' });
  DU('u14', curQ, 'cho', now - 1 * D, { proof: 'https://drive.example/ck-son.png' });
  DU('u17', curQ, 'tu_choi', now - 2 * D, { confirmedBy: 'u4', rejectNote: 'Chưa thấy tiền về tài khoản, em kiểm tra lại giúp chị' });
  // ----- Đăng ký hoạt động quý: chỉ ai đăng ký mới phải đóng quỹ quý đó -----
  const QK = q => `${Y}-Q${q}`, qrounds = [], qregs = [];
  for (let q = 1; q <= curQ; q++) qrounds.push({ id: 'qd' + q, quarter: QK(q), TV: 100000, CTV: 50000, HTV: 50000, HCTV: 30000, deadline: q === curQ ? t0 + 6 * D - 1 : new Date(Y, q * 3 - 3, 21).getTime() - 1, note: q === curQ ? 'Đăng ký xong nhớ đóng quỹ quý nhé' : '', status: q === curQ ? 'open' : 'closed', creator: 'u5', at: q === curQ ? now - 12 * D : new Date(Y, q * 3 - 3, 5).getTime() });
  const QR = (uid, q, status, at, extra = {}) => { const l = users.find(u => u.id === uid).level; qregs.push(Object.assign({ id: 'qr' + (qregs.length + 1), uid, quarter: QK(q), status, at, late: false, by: uid }, status === 'dk' ? { amount: l === 'CTV' ? 50000 : 100000, level: l } : {}, extra)); };
  dues.filter(d => d.quarter !== QK(curQ)).forEach(d => QR(d.uid, Number(d.quarter.slice(-1)), 'dk', new Date(Y, Number(d.quarter.slice(-1)) * 3 - 3, 10).getTime()));
  users.filter(u => u.role !== 'SA' && u.status === 'active' && !['u12', 'u16', 'u19'].includes(u.id)).forEach(u => QR(u.id, curQ, 'dk', now - 11 * D, ['u2', 'u3', 'u11'].includes(u.id) ? { scope: 'both', amount: 150000, parts: { ch: 100000, h: 50000 } } : {}));
  QR('u19', curQ, 'dk', now - 8 * D, { scope: 'hoi', amount: 30000, parts: { ch: 0, h: 30000 } });
  QR('u16', curQ, 'nghi', now - 9 * D, { reason: 'Đi thực tập ở Đà Nẵng' });
  const duesConfirmed = dues.filter(d => d.status === 'xac_nhan').reduce((a, d) => a + (d.parts ? d.parts.ch : d.amount), 0);
  const hoiConfirmed = dues.filter(d => d.status === 'xac_nhan' && d.parts).reduce((a, d) => a + d.parts.h, 0);

  const E = (id, at, type, amount, method, desc, ref, status, extra = {}) => Object.assign({ id, at, type, amount, method, desc, ref, status, source: '', campaignId: '', eventId: '' }, extra);
  const ledger = {
    opening: { cash: 2000000, bank: 8000000 },
    entries: [
      E('e1', now - 8 * D, 'thu', 3000000, 'ngan_hang', C('INC', 1) + ' Nhà tài trợ', 'v5', 'xac_nhan', { source: 'tai_tro', campaignId: 'c2' }),
      E('e2', now - 7 * D, 'thu', 1500000, 'tien_mat', C('INC', 2) + ' Thu bán vé đêm nhạc', 'v7', 'xac_nhan', { source: 'khac', campaignId: 'c2' }),
      E('e3', now - 6 * D, 'chi', 350000, 'tien_mat', C('EXP', 1) + ' In băng rôn', 'v1', 'xac_nhan', { campaignId: 'c1' }),
      E('e4', now - 5 * D, 'thu', 306000, 'tien_mat', C('ORD', 1) + ' bán combo', 'o1', 'cho', { source: 'ban_hang', campaignId: 'c2' }),
      E('e5', now - 2 * D, 'thu', 200000, 'tien_mat', C('ORD', 2) + ' Đỗ Phương Oanh trả nợ lần 1', 'dp1', 'xac_nhan', { source: 'ban_hang', campaignId: 'c2' }),
      E('e6', now - 10 * D, 'thu', duesConfirmed, 'ngan_hang', 'Quỹ thành viên đã xác nhận từ đầu năm (tổng hợp)', '', 'xac_nhan', { source: 'tnv' }),
      E('e13', now - 10 * D, 'thu', hoiConfirmed, 'ngan_hang', 'Quỹ Hội thu hộ đã xác nhận (tổng hợp)', '', 'xac_nhan', { source: 'thu_ho', pot: 'hoi:thu' }),
      E('e7', now - 30 * D, 'chi', 4920000, 'ngan_hang', 'Nhập lô hàng đầu mùa: áo, mũ, huy hiệu', '', 'xac_nhan', { pot: 'quy:ban_hang' }),
      E('e8', now - 7.5 * D, 'thu', 240000, 'tien_mat', C('ORD', 5) + ' bán áo', 'o5', 'xac_nhan', { source: 'ban_hang', campaignId: 'c2' }),
      E('e9', now - 8.5 * D, 'thu', 200000, 'ngan_hang', C('ORD', 6) + ' bán huy hiệu', 'o6', 'xac_nhan', { source: 'ban_hang', campaignId: 'c2' }),
      E('e10', now - 6.5 * D, 'thu', 160000, 'tien_mat', C('ORD', 7) + ' bán áo, huy hiệu', 'o7', 'xac_nhan', { source: 'ban_hang', campaignId: 'c2' }),
      E('e11', now - 1.5 * D, 'thu', 520000, 'tien_mat', C('ORD', 9) + ' bán tại buổi gây quỹ: Bán hàng phố đi bộ', 'o9', 'xac_nhan', { source: 'ban_hang', campaignId: 'c2', eventId: 'e7', pot: 'ct:c2' }),
      E('e12', now - 1.5 * D, 'thu', 230000, 'tien_mat', C('GQ', 1) + ' tiền thu khác: Bán hàng phố đi bộ', 'ss:ss1', 'xac_nhan', { source: 'gay_quy', campaignId: 'c2', eventId: 'e7', pot: 'ct:c2' })
    ]
  };

  // ----- Chiến dịch (khung lớn) và sự kiện con -----
  const campaigns = [
    { id: 'c1', code: C('CMP', 1), name: 'Mùa đông ấm ' + Y + ' – Xã Yên Bài', start: t0 - 2 * D, end: t0 + 5 * D, fundGoal: 0, creator: 'u2', status: 'open', attachments: ['https://drive.example/ke-hoach-mda.pdf'], term: String(Y), log: [],
      description: `## Mục đích\nHỗ trợ bà con xã Yên Bài **sửa đường liên thôn**, tặng 200 suất quà và áo ấm cho các em nhỏ.\n\n## Các hoạt động\n- Ngày 1: sửa đường liên thôn\n- Ngày hội trao quà tại trường tiểu học\n\n## Lưu ý\n*Không tự ý tách đoàn.* Xem [kế hoạch tổng](https://drive.example/ke-hoach-mda.pdf).` },
    { id: 'c2', code: C('CMP', 2), name: 'Tháng 12 nhân ái', start: t0 - 14 * D, end: t0 + 16 * D, fundGoal: 10000000, creator: 'u3', status: 'open', attachments: [], term: String(Y), log: [],
      description: `## Mục tiêu\nGây quỹ **10.000.000đ** cho quỹ học bổng và tổ chức các hoạt động thiện nguyện trong tháng 12.\n\n## Nguồn thu\n- Bán áo, mũ, combo gây quỹ\n- Tài trợ từ mạnh thường quân\n- TNV đóng góp` },
    { id: 'c3', code: C('CMP', 1, Y - 1), name: 'Trung thu cho em ' + (Y - 1), start: now - 92 * D, end: now - 89 * D, fundGoal: 0, creator: 'u2', status: 'completed', completedAt: now - 88 * D, completedBy: 'u2', attachments: [], term: String(Y - 1), log: [], description: 'Mang Trung thu đến các em nhỏ tại Làng trẻ SOS.' },
    { id: 'c4', code: C('CMP', 3), name: 'Tết Đoàn viên ' + (Y + 1), start: t0 + 40 * D, end: t0 + 50 * D, fundGoal: 5000000, creator: 'u2', status: 'open', attachments: [], term: String(Y), log: [], description: 'Chiến dịch đang lên kế hoạch, **chưa có sự kiện con**. Sự kiện sẽ được thêm sau.' }
  ];
  const Q = (id, label, type, options = [], required = true) => ({ id, label, type, options, required });
  const Ev = (id, n, campaignId, name, extra) => Object.assign({ id, code: C('EVT', n), campaignId, name, description: '', location: '', lat: 21.0368, lng: 105.7826, maxParticipants: 0, questions: [], attachments: [], regs: [], att: [], status: 'open', creator: 'u2', term: String(Y), log: [] }, extra);
  const events = [
    Ev('e1', 1, 'c1', 'Ngày 1: Sửa đường liên thôn', { start: t0 + 7 * H, end: t0 + 20 * H, deadline: now - 1 * D, ciStart: t0, ciEnd: t0 + 23.9 * H, location: 'Nhà văn hóa xã Yên Bài, Ba Vì', lat: 21.0812, lng: 105.3721, maxParticipants: 30,
      description: `## Công việc\nĐổ bê tông **300 m** đường liên thôn cùng bà con.\n\n## Yêu cầu\n1. Có mặt tại điểm tập trung trước **6h30**\n2. Mang giày thể thao, găng tay, áo mưa\n\n## Quyền lợi\n- Giấy chứng nhận tình nguyện viên\n- Hỗ trợ ăn trưa, nước uống`,
      attachments: ['https://drive.example/danh-sach-do-dung.docx'],
      questions: [Q('q1', 'Bạn có xe máy không?', 'yesno'), Q('q2', 'Bạn dị ứng gì không?', 'text', [], false), Q('q3', 'Cỡ áo', 'choice', ['S', 'M', 'L', 'XL'])],
      regs: [{ uid: 'u10', at: now - 5 * D, late: false, answers: { q1: 'Có', q2: '', q3: 'M' } }, { uid: 'u11', at: now - 4 * D, late: false, answers: { q1: 'Không', q2: 'Hải sản', q3: 'S' } }, { uid: 'u9', at: now - 0.2 * D, late: true, answers: { q1: 'Có', q2: '', q3: 'L' } }],
      att: [{ uid: 'u11', inAt: now - 1 * H, inLat: 21.0815, inLng: 105.3718 }] }),
    Ev('e2', 2, 'c1', 'Ngày hội trao quà tại trường tiểu học', { start: t0 + 3 * D + 8 * H, end: t0 + 3 * D + 12 * H, deadline: t0 + 2 * D + 20 * H, ciStart: t0 + 3 * D + 7.5 * H, ciEnd: t0 + 3 * D + 9 * H, location: 'Trường tiểu học Yên Bài', lat: 21.0790, lng: 105.3700, maxParticipants: 20,
      description: 'Trao **200 suất quà** và áo ấm cho học sinh. Cần TNV hóa trang, dẫn trò chơi.', questions: [Q('q1', 'Bạn có thể tham gia văn nghệ không?', 'yesno')], regs: [{ uid: 'u10', at: now - 2 * D, late: false, answers: { q1: 'Có' } }] }),
    Ev('e3', 3, 'c2', 'Hiến máu nhân đạo', { start: now + 5 * D, end: now + 5 * D + 6 * H, deadline: now + 1.5 * D, ciStart: now + 5 * D - 0.5 * H, ciEnd: now + 5 * D + 6 * H, location: 'Hội trường A2', maxParticipants: 2, creator: 'u3',
      description: `## Yêu cầu\n- Từ 18 tuổi, cân nặng trên 45 kg\n- Ngủ đủ giấc, ăn nhẹ trước khi hiến\n\n*Số lượng TNV hỗ trợ có hạn, đăng ký sớm.*`,
      questions: [Q('q1', 'Bạn đã từng hiến máu chưa?', 'yesno'), Q('q2', 'Ca có thể hỗ trợ', 'multi', ['Sáng', 'Chiều'])],
      regs: [{ uid: 'u7', at: now - 1 * D, late: false, answers: { q1: 'Có', q2: ['Sáng'] } }, { uid: 'u6', at: now - 0.5 * D, late: false, answers: { q1: 'Không', q2: ['Sáng', 'Chiều'] } }] }),
    Ev('e4', 4, 'c2', 'Ngày hội bán hàng gây quỹ', { start: t0 + 10 * D + 8 * H, end: t0 + 10 * D + 17 * H, deadline: t0 + 8 * D, ciStart: t0 + 10 * D + 7.5 * H, ciEnd: t0 + 10 * D + 10 * H, location: 'Sân trường ĐH Sư phạm', lat: 21.0370, lng: 105.7830, creator: 'u3',
      fundraise: true, description: 'Bán áo, mũ, combo gây quỹ. Mỗi TNV đăng ký ca bán.', questions: [Q('q1', 'Ca bán', 'choice', ['Sáng', 'Chiều', 'Cả ngày'])] }),
    Ev('e5', 5, 'c2', 'Dọn rác hồ Nghĩa Đô', { start: t0 - 5 * D + 7 * H, end: t0 - 5 * D + 11 * H, deadline: t0 - 7 * D, ciStart: t0 - 5 * D + 6.5 * H, ciEnd: t0 - 5 * D + 8 * H, location: 'Công viên Nghĩa Đô', lat: 21.0450, lng: 105.7990, creator: 'u3',
      description: 'Sự kiện đã qua 5 ngày mà chưa ai bấm "Kết thúc": hệ thống sẽ tự chuyển sang **đã kết thúc**.',
      regs: [{ uid: 'u10', at: now - 9 * D, late: false, answers: {} }, { uid: 'u17', at: now - 8 * D, late: false, answers: {} }],
      att: [{ uid: 'u10', inAt: t0 - 5 * D + 6.9 * H, inLat: 21.0451, inLng: 105.7991, outAt: t0 - 5 * D + 11.1 * H, outLat: 21.0452, outLng: 105.7989 },
        { uid: 'u17', inAt: t0 - 5 * D + 7.6 * H, manual: true, by: 'u5', note: 'Điện thoại hết pin, TBNS điểm danh bù' }] }),
    Ev('e6', 1, 'c3', 'Đêm hội trăng rằm', { code: C('EVT', 1, Y - 1), start: now - 90 * D, end: now - 90 * D + 5 * H, deadline: now - 95 * D, ciStart: now - 90 * D, ciEnd: now - 90 * D + 5 * H, location: 'Làng trẻ SOS', lat: 21.02, lng: 105.8, status: 'completed', completedAt: now - 88 * D, completedBy: 'u2', term: String(Y - 1),
      regs: [{ uid: 'u10', at: now - 96 * D, late: false }, { uid: 'u11', at: now - 96 * D, late: false }], att: [{ uid: 'u10', inAt: now - 90 * D, inLat: 21.02, inLng: 105.8 }, { uid: 'u11', inAt: now - 90 * D, inLat: 21.02, inLng: 105.8 }] }),
    Ev('e7', 6, 'c2', 'Bán hàng phố đi bộ', { start: t0 - 2 * D + 9 * H, end: t0 - 2 * D + 17 * H, deadline: t0 - 3 * D, ciStart: t0 - 2 * D + 8.5 * H, ciEnd: t0 - 2 * D + 11 * H, location: 'Phố đi bộ Hồ Gươm', lat: 21.0287, lng: 105.8523, creator: 'u3', fundraise: true, status: 'completed', completedAt: t0 - 2 * D + 17.5 * H, completedBy: 'u3',
      description: 'Buổi gây quỹ tập thể: bán áo, huy hiệu và hát quyên góp. Tiền thu được chia đều, trừ vào KPI của người tham gia.',
      regs: ['u10', 'u11', 'u14', 'u17', 'u20'].map((uid, i) => ({ uid, at: now - (5 - i * 0.2) * D, late: false, answers: {} })),
      att: ['u10', 'u11', 'u14', 'u20'].map(uid => ({ uid, inAt: t0 - 2 * D + 9 * H, inLat: 21.0288, inLng: 105.8524, outAt: t0 - 2 * D + 17 * H, outLat: 21.0288, outLng: 105.8524 })) })
  ];
  // ----- KPI bán hàng theo đợt và buổi gây quỹ tập thể -----
  const sellers = ['u6', 'u7', 'u9', 'u10', 'u11', 'u14', 'u15', 'u17', 'u18', 'u20'], TG = (n, x = {}) => Object.assign(Object.fromEntries(sellers.map(id => [id, n])), x);
  const kpis = [
    { id: 'kp1', code: C('KPI', 1), campaignId: 'c2', name: 'Đợt 1', from: t0 - 13 * D, to: t0 - 4 * D - 1, base: 200000, uids: sellers, targets: TG(200000), creator: 'u4', at: now - 13 * D, term: String(Y) },
    { id: 'kp2', code: C('KPI', 2), campaignId: 'c2', name: 'Đợt 2', from: t0 - 4 * D, to: t0 + 14 * D - 1, base: 300000, uids: sellers, targets: TG(300000, { u10: 280000 }), creator: 'u4', at: now - 4 * D, term: String(Y) }
  ];
  const sessions = [
    { id: 'ss1', code: C('GQ', 1), eventId: 'e7', campaignId: 'c2', kpiId: 'kp2', name: 'Bán hàng phố đi bộ', type: 'truc_tiep', other: 230000, method: 'tien_mat', at: t0 - 2 * D + 9 * H, creator: 'u8', term: String(Y),
      people: ['u10', 'u11', 'u14', 'u17', 'u20'].map(uid => uid === 'u17' ? { uid, adj: 70000, note: 'Chỉ tham gia nửa buổi' } : { uid, adj: null }), log: [{ at: now - 1.4 * D, uid: 'u4', text: 'Kiều Đức Long (TNV-017): 70.000đ (Chỉ tham gia nửa buổi)' }] }
  ];
  // ----- Nhà tài trợ (tên và số liên hệ đều là mẫu) -----
  const SP = (id, n, name, type, contact, status, owner, teamId, note, log) => ({ id, code: C('NTT', n), name, type, contact, phone: '0900 000 00' + n, email: '', address: 'Hà Nội', status, teamId, owner, note, creator: 'u3', at: now - 15 * D, log: log.map(([d, uid, text]) => ({ at: now - d * D, uid, text })) });
  const sponsors = [
    SP('sp1', 1, 'Công ty Nắng Mai (mẫu)', 'doanh_nghiep', 'Chị Ngân, phòng truyền thông', 'da_tai_tro', 'u3', '', 'Muốn có logo trên băng rôn', [[15, 'u3', 'Thêm vào danh sách'], [8, 'u4', 'Đã nhận hiện kim 3.000.000đ']]),
    SP('sp2', 2, 'Nhà sách Bút Chì (mẫu)', 'doanh_nghiep', 'Anh Lâm', 'da_tai_tro', 'u15', 'tm1', '', [[12, 'u15', 'Đã gửi hồ sơ xin tài trợ'], [5, 'u8', 'Đã nhận hiện vật 1.200.000đ']]),
    SP('sp3', 3, 'Quán cà phê Góc Nhỏ (mẫu)', 'doanh_nghiep', 'Chị Vân, chủ quán', 'cam_ket', 'u10', 'tm1', 'Chuyển tiền sau ngày 25', [[6, 'u10', 'Gặp trực tiếp, đồng ý hỗ trợ'], [3, 'u10', 'Cam kết hiện kim 1.000.000đ']]),
    SP('sp4', 4, 'Anh Minh, cựu thành viên (mẫu)', 'ca_nhan', 'Anh Minh', 'cam_ket', 'u17', 'tm1', '', [[4, 'u17', 'Hỗ trợ 100 chai nước cho ngày hội']]),
    SP('sp5', 5, 'Hội sinh viên Hà Nam (mẫu)', 'to_chuc', '', 'tiem_nang', 'u20', 'tm1', 'Chưa có người liên hệ', [[2, 'u20', 'Thêm vào danh sách']])
  ];
  const GF = (id, n, sponsorId, teamId, kind, amount, desc, status, by, d, extra = {}) => Object.assign({ id, code: C('TT', n), sponsorId, teamId, kind, amount, desc, campaignId: 'c2', proof: '', date: now - d * D, status, by, at: now - d * D, term: String(Y) }, extra);
  const gifts = [
    GF('gf1', 1, 'sp1', '', 'hien_kim', 3000000, `Chuyển khoản, phiếu thu ${C('INC', 1)}`, 'da_nhan', 'u3', 8, { okBy: 'u4', okAt: now - 8 * D }),
    GF('gf2', 2, 'sp2', 'tm1', 'hien_vat', 1200000, '100 quyển vở, 100 bút', 'da_nhan', 'u15', 5, { okBy: 'u8', okAt: now - 5 * D }),
    GF('gf3', 3, 'sp3', 'tm1', 'hien_kim', 1000000, 'Tiền mặt, hẹn sau ngày 25', 'cam_ket', 'u10', 3),
    GF('gf4', 4, 'sp4', 'tm1', 'hien_vat', 500000, '100 chai nước', 'cho', 'u17', 1)
  ];
  const teams = [{ id: 'tm1', name: 'Tài trợ Tháng 12 nhân ái', campaignId: 'c2', goal: 5000000, deadline: t0 + 15 * D - 1, leader: 'u15', members: ['u15', 'u10', 'u17', 'u20'], note: 'Mỗi bạn liên hệ ít nhất 2 nơi. Ghi nhật ký sau mỗi lần gọi để không liên hệ trùng.', creator: 'u3', at: now - 14 * D, spaceId: 's3' }];
  // Phí tham gia do người tạo sự kiện đặt; TNV đóng rồi báo, Ban Tài chính xác nhận
  events[0].fee = 50000; events[1].fee = 30000;
  const fn0 = dn;
  const FEE = (uid, ev, status, at, extra = {}) => dues.push(Object.assign({ id: 'du' + (++dn), code: C('TG', dn - fn0), uid, kind: 'phi', quarter: '', eventId: ev.id, amount: ev.fee, method: 'chuyen_khoan', note: '', proof: '', status, at, confirmedBy: status === 'xac_nhan' ? 'u4' : '', confirmedAt: status === 'xac_nhan' ? at + H : 0 }, extra));
  FEE('u11', events[0], 'xac_nhan', now - 3 * D);
  FEE('u10', events[0], 'cho', now - 3 * H, { method: 'tien_mat', note: 'Nộp cùng quỹ quý cho chị Châu' });
  ledger.entries.unshift(E('e_fee1', now - 3 * D + H, 'thu', 50000, 'ngan_hang', `${C('TG', 1)} Tiền tham gia: ${events[0].name} – Đỗ Phương Oanh (TNV-011)`, 'du' + (dn - 1), 'xac_nhan', { source: 'tnv', campaignId: 'c1', eventId: 'e1' }));

  // TNV ngoài (không có tài khoản) đăng ký sự kiện, Ban Tài chính ghi nhận đã thu tiền tham gia
  events[0].regs.push({ uid: 'g:g1', at: now - 2 * D, late: false, answers: {}, guest: { name: 'Lê Thu Hà', phone: '0912 345 678', org: 'ĐH Sư phạm Hà Nội', note: 'Bạn của Oanh', by: 'u5' } });
  FEE('g:g1', events[0], 'xac_nhan', now - 2 * D, { method: 'tien_mat', note: 'Nộp tiền mặt khi đăng ký' });
  ledger.entries.unshift(E('e_fee2', now - 2 * D + H, 'thu', 50000, 'tien_mat', `${C('TG', 3)} Tiền tham gia: ${events[0].name} – Lê Thu Hà (TNV ngoài)`, 'du' + dn, 'xac_nhan', { source: 'tnv', campaignId: 'c1', eventId: 'e1', pot: 'tg:e1' }));
  ledger.entries.unshift(E('e_tg1', now - 1 * D, 'chi', 60000, 'tien_mat', 'Mua nước, bánh mì cho TNV ngày 1', '', 'xac_nhan', { campaignId: 'c1', eventId: 'e1', pot: 'tg:e1' }));
  // Chuyển / cấp tiền giữa các túi: luôn ghi rõ từ đâu sang đâu
  const transfers = [
    { id: 'tf1', code: C('CQ', 1), from: 'quy:dau_ky', to: 'ct:c1', amount: 1000000, note: 'Quỹ cấp kinh phí ban đầu cho Mùa đông ấm', uid: 'u4', at: now - 7 * D },
    { id: 'tf2', code: C('CQ', 2), from: 'quy:dau_ky', to: 'quy:ban_hang', amount: 5000000, note: 'Ứng vốn nhập hàng đầu mùa', uid: 'u4', at: now - 31 * D }
  ];
  // Khoản thu khác do Ban Tài chính tạo: giữ riêng hoặc cộng vào quỹ
  const collections = [
    { id: 'kt1', code: C('KTK', 1), name: 'Sinh nhật TNV tháng 12', amount: 20000, target: 'all', ban: '', uids: [], deadline: t0 + 10 * D, campaignId: '', toFund: false, note: 'Chuyển khoản theo mã QR, ghi đúng nội dung', qrMode: 'def', creator: 'u4', at: now - 4 * D, status: 'open', term: String(Y) },
    { id: 'kt2', code: C('KTK', 2), name: 'Góp quỹ Tết Ban Truyền thông', amount: 50000, target: 'ban', ban: 'Ban Truyền thông', uids: [], deadline: t0 + 20 * D, campaignId: '', toFund: true, note: 'Nộp tiền mặt cho Trưởng ban Truyền thông', qrMode: 'none', creator: 'u4', at: now - 3 * D, status: 'open', term: String(Y) }
  ];
  const KT = (uid, col, status, at, extra = {}) => dues.push(Object.assign({ id: 'du' + (++dn), code: C('KT', dn - kn0), uid, kind: 'kt', quarter: '', eventId: '', colId: col.id, amount: col.amount, method: 'chuyen_khoan', note: '', proof: '', status, at, confirmedBy: status === 'xac_nhan' ? 'u4' : '', confirmedAt: status === 'xac_nhan' ? at + H : 0 }, extra));
  const kn0 = dn;
  [['u11', 0], ['u2', 1]].forEach(([uid], i) => { KT(uid, collections[0], 'xac_nhan', now - (3 - i) * D); ledger.entries.unshift(E('e_kt' + i, now - (3 - i) * D + H, 'thu', 20000, 'ngan_hang', `${C('KT', i + 1)} Khoản thu: Sinh nhật TNV tháng 12 – ${uid === 'u11' ? 'Đỗ Phương Oanh (TNV-011)' : 'Nguyễn Văn An (TNV-002)'}`, 'du' + dn, 'xac_nhan', { source: 'tnv', pot: 'kt:kt1' })); });
  KT('u10', collections[0], 'cho', now - 5 * H, { note: 'Đã chuyển khoản tối qua' });
  KT('u6', collections[1], 'xac_nhan', now - 2 * D);
  ledger.entries.unshift(E('e_kt3', now - 2 * D + H, 'thu', 50000, 'ngan_hang', `${C('KT', 4)} Khoản thu: Góp quỹ Tết Ban Truyền thông – Hoàng Gia Huy (TNV-006)`, 'du' + dn, 'xac_nhan', { source: 'tnv', pot: 'quy:kt' }));

  const spaces = [
    { id: 's1', name: 'Báo cáo hằng ngày – Sửa đường Yên Bài', eventId: 'e1', campaignId: 'c1', kind: 'su_kien', creator: 'u8', members: ['u8', 'u9', 'u11', 'u12', 'u2', 'u1'], at: now - 6 * D },
    { id: 's2', name: 'Họp tuần Ban Truyền thông', eventId: '', campaignId: '', kind: 'hop', creator: 'u6', members: ['u6', 'u7', 'u10', 'u13'], at: now - 10 * D },
    { id: 's3', name: 'Đội tìm tài trợ: Tài trợ Tháng 12 nhân ái', eventId: '', campaignId: 'c2', kind: 'doi', creator: 'u3', members: ['u3', 'u2', 'u15', 'u10', 'u17', 'u20'], at: now - 14 * D }
  ];
  // ----- Phiếu nộp công việc (CV) / kế hoạch (KH) trong KGBC -----
  const TK = (id, code, spaceId, type, title, desc, deadline, uids, creator, d, files = []) => ({ id, code, spaceId, type, title, desc, deadline, uids, files, creator, at: now - d * D, status: 'open', term: String(Y) });
  const tasks = [
    TK('tk1', C('CV', 1), 's1', 'cv', 'Ảnh và danh sách đồ đã phát', 'Mỗi người nộp ảnh khu vực mình phụ trách và số lượng đồ đã phát.', t0 + D + 21 * H, ['u9', 'u11', 'u12'], 'u8', 2),
    TK('tk2', C('KH', 1), 's2', 'kh', 'Kế hoạch bài đăng tuần này', 'Nêu chủ đề, người viết, ngày đăng.', t0 - D + 21 * H, ['u7', 'u10'], 'u6', 5, [{ name: 'Mẫu kế hoạch', url: 'https://drive.example/mau-ke-hoach.docx' }]),
    TK('tk3', C('KH', 2), 's3', 'kh', 'Danh sách nơi dự kiến xin tài trợ', 'Tối thiểu 2 nơi mỗi bạn, ghi rõ người liên hệ.', t0 + 3 * D + 21 * H, ['u10', 'u17', 'u20'], 'u15', 3)
  ];
  const subs = [
    { id: 'sb1', taskId: 'tk1', uid: 'u9', note: 'Đã phát 30 thùng nước, 25 áo.', files: [{ name: 'Ảnh khu lều', url: 'https://drive.example/anh-khu-leu' }], at: now - 5 * H, status: 'cho', review: null },
    { id: 'sb2', taskId: 'tk2', uid: 'u7', note: '3 bài: thứ 3, thứ 5, chủ nhật.', files: [{ name: 'Kế hoạch bài đăng', url: 'https://docs.example/ke-hoach-bai-dang' }], at: now - 2 * D, status: 'dat', review: { by: 'u6', at: now - 1.8 * D, note: '' } },
    { id: 'sb3', taskId: 'tk3', uid: 'u20', note: 'Hội sinh viên Hà Nam.', files: [], at: now - 1 * D, status: 'sua', review: { by: 'u15', at: now - 0.8 * D, note: 'Thêm 1 nơi nữa và người liên hệ' } }
  ];
  const R = (id, n, spaceId, uid, day, at, title, done, next, extra = {}) => Object.assign({ id, code: C('RPT', n), spaceId, uid, day, at, title, share: '', done, next, help: '', tags: [], files: [], term: String(Y) }, extra);
  const reports = [
    R('r1', 1, 's1', 'u9', t0, t0 + 8 * H, 'Hậu cần ngày 1', 'Nhận 30 thùng nước, dựng 2 lều.', 'Chuẩn bị bữa trưa ngày mai.', { share: 'Mọi người đến đúng giờ, tinh thần tốt.', help: 'Cần thêm 1 xe chở đồ', tags: ['u8'], files: ['https://drive.example/anh-leu.jpg'] }),
    R('r2', 2, 's1', 'u11', t0, t0 + 9 * H, 'Điểm danh và phát áo', 'Phát 25 áo cho TNV.', 'Kiểm kê áo còn lại.'),
    R('r3', 3, 's1', 'u8', t0 - D, t0 + 6 * H, 'Tổng kết ngày chuẩn bị', 'Liên hệ xã, chốt nhà văn hóa.', 'Đón đoàn.', { share: 'Báo cáo bù cho hôm qua.' }),
    R('r4', 4, 's2', 'u10', t0, t0 + 10 * H, 'Bài đăng fanpage', 'Đăng 2 bài về chiến dịch.', 'Làm video recap.', { help: 'Cần ảnh chất lượng cao', tags: ['u7'] })
  ];

  const complaints = [
    { id: 'k1', code: C('CPL', 1), from: 'u10', anonymous: true, targetUid: 'u7', targetText: '', level: 'ban', ban: 'Ban Truyền thông', title: 'Phân công không đều', content: 'Tuần này em bị giao 5 bài trong khi bạn khác không có bài nào.', status: 'dang_trao_doi', addedBtt: false, at: now - 3 * D,
      messages: [{ uid: 'u6', text: 'Cảm ơn bạn đã phản ánh, ban sẽ xem lại lịch phân công tuần sau.', at: now - 2 * D }], term: String(Y) },
    { id: 'k2', code: C('CPL', 2), from: 'u11', anonymous: false, targetUid: '', targetText: 'Quy trình hoàn tiền mua khẩn cấp', level: 'btt', ban: 'Ban Hậu cần', title: 'Hoàn tiền chậm', content: 'Em ứng tiền mua thuốc đã 2 tuần chưa được hoàn.', status: 'moi', addedBtt: false, at: now - 1 * D, messages: [], term: String(Y) }
  ];

  const notifs = [
    { id: 'n1', uid: 'u4', text: `Phiếu ${C('EXP', 2)} (1.200.000đ) đang chờ bạn kiểm tra`, link: 'finance/v2', read: false, at: now - 2 * D },
    { id: 'n2', uid: 'u2', text: `Phiếu ${C('EXP', 3)} cần BTT bỏ phiếu`, link: 'finance/v3', read: false, at: now - 1 * D },
    { id: 'n3', uid: 'u3', text: `Phiếu ${C('EXP', 3)} cần BTT bỏ phiếu`, link: 'finance/v3', read: false, at: now - 1 * D },
    { id: 'n4', uid: 'u8', text: 'Bùi Thanh Mai đã tag bạn trong báo cáo "Hậu cần ngày 1"', link: 'kgbc/s1', read: false, at: t0 + 8 * H },
    { id: 'n5', uid: 'u10', text: `Khiếu nại ${C('CPL', 1)} có phản hồi mới`, link: 'complaints/k1', read: false, at: now - 2 * D },
    { id: 'n6', uid: 'u8', text: `Đơn ${C('ORD', 3)} của Ngô Đức Nam chờ duyệt`, link: 'shop/orders', read: false, at: now - 1 * D },
    { id: 'n7', uid: 'u17', text: `Đơn ${C('ORD', 4)} bị trả lại để sửa: Địa chỉ thiếu số nhà`, link: 'shop/orders', read: false, at: now - 0.5 * D },
    { id: 'n8', uid: 'u4', text: 'Ngô Đức Nam báo đã trả 50.000đ tiền hàng, cần xác nhận', link: 'shop/debts', read: false, at: now - 3 * H },
    { id: 'n9', uid: 'u12', text: `Mở đăng ký hoạt động Quý ${curQ}/${Y}: quỹ 50.000đ`, link: 'quarter', read: false, at: now - 2 * D },
    { id: 'n10', uid: 'u19', text: `Mở đăng ký hoạt động Quý ${curQ}/${Y}: quỹ 50.000đ`, link: 'quarter', read: false, at: now - 12 * D },
    { id: 'n11', uid: 'u10', text: 'Gây quỹ tập thể "Bán hàng phố đi bộ": bạn được trừ 170.000đ vào KPI Đợt 2', link: 'shop/s/ss1', read: false, at: now - 1.4 * D },
    { id: 'n12', uid: 'u2', text: `Phiếu bù ${C('BU', 2)} (50.000đ) chờ duyệt`, link: 'shop/bu', read: false, at: now - 6 * H },
    { id: 'n13', uid: 'u11', text: `Bạn cần bù 24.000đ theo phiếu ${C('BU', 1)}: Kiểm kho cuối tuần thiếu 3 huy hiệu`, link: 'shop/bu', read: false, at: now - 1.5 * D },
    { id: 'n14', uid: 'u3', text: `Tài trợ ${C('TT', 4)} từ "Anh Minh, cựu thành viên (mẫu)" (500.000đ) chờ xác nhận`, link: 'sponsors/gifts', read: false, at: now - 1 * D },
    { id: 'n15', uid: 'u20', text: 'Bài nộp "Danh sách nơi dự kiến xin tài trợ" cần sửa: Thêm 1 nơi nữa và người liên hệ', link: 'kgbc/s3/t/tk3', read: false, at: now - 0.8 * D }
  ];

  const delegations = [
    { id: 'g1', from: 'u2', to: 'u3', start: now - 1 * D, end: now + 3 * D, note: 'CHT đi công tác', by: 'u2' }
  ];

  const audit = [
    { id: 'a1', at: now - 30 * D, uid: 'u6', action: 'Cấp quyền trong ban', detail: 'Ngô Đức Nam: Tạo không gian báo cáo (KGBC)' },
    { id: 'a2', at: now - 20 * D, uid: 'u5', action: 'Cấp quyền trong ban', detail: 'Trịnh Bảo Sơn: Check-in bù thủ công cho TNV' },
    { id: 'a3', at: now - 15 * D, uid: 'u8', action: 'Cấp quyền trong ban', detail: 'Đỗ Phương Oanh: Duyệt, trả lại, sửa hộ đơn hàng' },
    { id: 'a4', at: now - 10 * D, uid: 'u6', action: 'Thu hồi quyền', detail: 'Ngô Đức Nam: Tạo không gian báo cáo (KGBC)' },
    { id: 'a5', at: now - 6 * D, uid: 'u6', action: 'Duyệt phiếu', detail: C('EXP', 1) + ' cấp 1' },
    { id: 'a6', at: now - 5 * D, uid: 'u5', action: 'Tạo tài khoản', detail: 'Lý Hải Phong (phong@tnv.vn)' },
    { id: 'a7', at: now - 4 * D, uid: 'u1', action: 'Khóa tài khoản', detail: 'Mai Anh Quân' },
    { id: 'a8', at: now - 2 * D, uid: 'u4', action: 'Duyệt phiếu', detail: C('EXP', 3) + ' TBTC kiểm tra' }
  ];

  // Ảnh QR mẫu cho demo (không phải mã thật): ô vuông ngẫu nhiên cố định + 3 góc định vị + chữ "QR MẪU"
  function demoQr() {
    let seed = 7; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280, N = 29, cells = [];
    const finder = (x, y) => `<rect x="${x}" y="${y}" width="7" height="7"/><rect x="${x + 1}" y="${y + 1}" width="5" height="5" fill="#fff"/><rect x="${x + 2}" y="${y + 2}" width="3" height="3"/>`;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { if ((x < 8 && y < 8) || (x > 20 && y < 8) || (x < 8 && y > 20)) continue; if (rnd() < 0.5) cells.push(`<rect x="${x}" y="${y}" width="1" height="1"/>`); }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-2 -2 33 33" width="330" height="330" shape-rendering="crispEdges"><rect x="-2" y="-2" width="33" height="33" fill="#fff"/><g fill="#111">${cells.join('')}${finder(0, 0)}${finder(22, 0)}${finder(0, 22)}</g><rect x="8.5" y="12" width="12" height="5" fill="#fff"/><text x="14.5" y="15.7" font-size="3.2" text-anchor="middle" font-family="Arial" font-weight="700" fill="#c62828">QR MẪU</text></svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  return {
    v: 11, term: String(Y), terms: [{ name: String(Y - 1), ended: true, endedAt: now - 120 * D }, { name: String(Y), ended: false }], hideOld: false,
    settings: { orgName: 'Cánh Cụt Cầu Giấy', logo: '' },
    config: { X: 500000, Y: 2000000, dues: 100000, duesCTV: 50000, duesH: 50000, duesHCTV: 30000, ranks: [{ name: 'Đồng', min: 500000 }, { name: 'Bạc', min: 2000000 }, { name: 'Vàng', min: 5000000 }, { name: 'Kim cương', min: 10000000 }], qr: demoQr(), bank: { name: 'MB Bank (tài khoản mẫu)', acc: '0000 1234 5678', holder: 'CHI HOI CANH CUT CAU GIAY' } }, rolePerms: JSON.parse(JSON.stringify(ROLE_DEFAULTS)), banPerms: JSON.parse(JSON.stringify(BAN_DEFAULTS)), modOff: {}, waves: [], transfers, collections, overrides,
    users, delegations, audit, errors: [], vouchers, ledger, reconciles: [],
    products, lots, orders, debts, campaigns, events, spaces, reports, complaints, notifs, mailbox: [],
    workflows, docTypes, requests, dues,
    qrounds, qregs, kpis, sessions, comps, sponsors, gifts, teams, tasks, subs
  };
}
