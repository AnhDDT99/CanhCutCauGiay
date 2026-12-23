// ===== Lõi: lưu trữ cục bộ, phân quyền, giao diện chung =====
// Đọc PROJECT.md trước khi sửa. Đổi cấu trúc dữ liệu thì tăng DB_VERSION (và v trong data.js).
const KEY = 'tnv_demo_v1', DB_VERSION = 11;
let DB, ME = null, ROUTE = 'dashboard', PARAM = '', UI = {};

const ROLES = { SA: 'Super Admin', CHT: 'Chi hội trưởng', CHP: 'Chi hội phó', TBTC: 'Trưởng ban Tài chính', TBNS: 'Trưởng ban Nhân sự', TBHC: 'Trưởng ban Hậu cần', TB: 'Trưởng ban', PB: 'Phó ban', TNV: 'Tình nguyện viên' };
const STATUS = { active: ['Đang hoạt động', 'ok'], suspended: ['Tạm khóa', 'warn'] };

// ---------- Danh mục quyền: khu vực × (xem / thao tác) ----------
const PERMS = [
  ['Truy cập module', 'view.members', 'xem', 'Mở module Nhân sự (danh sách thành viên, hồ sơ người khác)'],
  ['Truy cập module', 'view.finance', 'xem', 'Mở module Tài chính (đề xuất của mình, đóng quỹ, tiền tham gia, khoản thu)'],
  ['Truy cập module', 'view.shop', 'xem', 'Mở module Kho & bán hàng'],
  ['Truy cập module', 'view.campaigns', 'xem', 'Mở module Chiến dịch & sự kiện'],
  ['Truy cập module', 'view.sponsors', 'xem', 'Mở module Nhà tài trợ (TNV chỉ thấy nhà tài trợ mình hoặc đội mình phụ trách)'],
  ['Truy cập module', 'view.requests', 'xem', 'Mở module Đề xuất & xin phép'],
  ['Truy cập module', 'view.kgbc', 'xem', 'Mở module Báo cáo công việc'],
  ['Truy cập module', 'view.complaints', 'xem', 'Mở module Khiếu nại / phản ánh'],
  ['Nhân sự & tài khoản', 'user.create', 'tt', 'Tạo tài khoản'],
  ['Nhân sự & tài khoản', 'user.edit', 'tt', 'Sửa họ tên, ban, role, trạng thái; chuyển ban'],
  ['Nhân sự & tài khoản', 'user.reset', 'tt', 'Cấp lại mật khẩu tạm'],
  ['Nhân sự & tài khoản', 'user.suspend', 'tt', 'Khóa / mở tài khoản'],
  ['Nhân sự & tài khoản', 'user.delete', 'tt', 'Xóa thành viên'],
  ['Nhân sự & tài khoản', 'quarter.manage', 'tt', 'Mở / đóng đợt đăng ký hoạt động quý, ghi hộ, nhắc đăng ký'],
  ['Hệ thống', 'role.manage', 'tt', 'Cấu hình phân quyền, cài đặt hệ thống'],
  ['Hệ thống', 'audit.view', 'xem', 'Xem audit log'],
  ['Hệ thống', 'error.receive', 'xem', 'Nhận CC khi hệ thống báo lỗi'],
  ['Hệ thống', 'term.manage', 'tt', 'Kết thúc nhiệm kỳ, xuất / xóa dữ liệu cũ'],
  ['Hệ thống', 'workflow.manage', 'tt', 'Thiết kế quy trình duyệt, tạo loại đề xuất'],
  ['Tài chính', 'finance.view', 'xem', 'Xem tiền của khóa: quỹ, sổ quỹ, mọi phiếu thu/chi, báo cáo tài chính, tiền theo chiến dịch'],
  ['Tài chính', 'expense.review', 'tt', 'Kiểm tra phiếu chi (bước TBTC)'],
  ['Tài chính', 'fund.confirm', 'tt', 'Ghi và xác nhận giao dịch sổ quỹ'],
  ['Tài chính', 'fin.reconcile', 'tt', 'Đối soát cuối kỳ'],
  ['Tài chính', 'dues.confirm', 'tt', 'Xác nhận TNV đã đóng quỹ thành viên theo quý'],
  ['Tài chính', 'fin.config', 'tt', 'Cấu hình ngưỡng duyệt X, Y và mức quỹ thành viên'],
  ['Kho & bán hàng', 'order.view_all', 'xem', 'Xem mọi đơn hàng'],
  ['Kho & bán hàng', 'order.approve', 'tt', 'Duyệt, trả lại, sửa hộ đơn hàng'],
  ['Kho & bán hàng', 'inventory.manage', 'tt', 'Quản lý sản phẩm, nhập lô hàng'],
  ['Kho & bán hàng', 'debt.confirm', 'tt', 'Xác nhận TNV trả nợ'],
  ['Kho & bán hàng', 'shop.profit', 'xem', 'Xem báo cáo lãi bán hàng'],
  ['Kho & bán hàng', 'kpi.manage', 'tt', 'Giao KPI bán hàng, lập và chỉnh buổi gây quỹ tập thể'],
  ['Nhà tài trợ', 'sponsor.manage', 'tt', 'Quản lý mọi nhà tài trợ, lập đội tìm tài trợ, cấu hình hạng'],
  ['Chiến dịch & sự kiện', 'campaign.create', 'tt', 'Tạo / sửa chiến dịch và sự kiện con'],
  ['Chiến dịch & sự kiện', 'event.manage', 'tt', 'Sửa thông tin vận hành sự kiện (địa điểm, giờ tập trung, hạn đăng ký), kết thúc sự kiện'],
  ['Chiến dịch & sự kiện', 'campaign.registration.manage', 'xem', 'Xem danh sách đăng ký, câu trả lời, xuất CSV, dashboard form đăng ký'],
  ['Chiến dịch & sự kiện', 'attendance.manual_checkin', 'tt', 'Check-in bù thủ công cho TNV'],
  ['Báo cáo công việc', 'report_space.create', 'tt', 'Tạo không gian báo cáo (KGBC)'],
  ['Báo cáo công việc', 'report.edit_all', 'tt', 'Sửa báo cáo của người khác'],
  ['Khiếu nại', 'complaint.all', 'xem', 'Xem mọi khiếu nại ở mọi cấp'],
  ['Khiếu nại', 'complaint.trace', 'xem', 'Xem danh tính người gửi ẩn danh'],
  ['Truyền thông', 'post.publish', 'tt', 'Đăng bài truyền thông (chưa có module)']
].map(([area, code, kind, label]) => ({ area, code, kind, label }));
const PERM = Object.fromEntries(PERMS.map(p => [p.code, p]));
const ALL_PERMS = PERMS.map(p => p.code);
// Mẫu quyền mặc định theo role (Admin chỉnh được trong trang Phân quyền; lưu ở DB.rolePerms)
// Module mở cho mọi người theo mặc định; Nhân sự chỉ BTT, trưởng/phó ban mở được (Admin đổi được)
const VIEW_BASE = ['view.finance', 'view.shop', 'view.campaigns', 'view.sponsors', 'view.requests', 'view.kgbc', 'view.complaints'];
const VIEW_LEAD = VIEW_BASE.concat(['view.members']);
const ROLE_DEFAULTS = {
  SA: ALL_PERMS,
  CHT: ALL_PERMS,
  CHP: [...VIEW_LEAD, 'finance.view', 'order.view_all', 'campaign.create', 'event.manage', 'campaign.registration.manage', 'report_space.create', 'sponsor.manage'],
  TBTC: [...VIEW_LEAD, 'finance.view', 'expense.review', 'fund.confirm', 'dues.confirm', 'fin.reconcile', 'order.view_all', 'debt.confirm', 'shop.profit', 'report_space.create', 'quarter.manage', 'kpi.manage', 'sponsor.manage'],
  TBNS: [...VIEW_LEAD, 'user.create', 'user.edit', 'user.reset', 'user.delete', 'quarter.manage', 'event.manage', 'campaign.registration.manage', 'attendance.manual_checkin', 'report_space.create'],
  TBHC: [...VIEW_LEAD, 'order.view_all', 'order.approve', 'inventory.manage', 'kpi.manage', 'report_space.create'],
  TB: [...VIEW_LEAD, 'report_space.create'],
  PB: [...VIEW_LEAD, 'report_space.create'],
  TNV: [...VIEW_BASE]
};
// Quyền mặc định theo ban: mọi thành viên của ban đều có (Admin chỉnh được; lưu ở DB.banPerms)
const BAN_DEFAULTS = { 'Ban Tài chính': ['finance.view'] };
// Module: route → quyền mở module. Admin còn tắt hẳn được một module cho cả chi hội (DB.modOff)
const MODULES = { members: ['Nhân sự', 'view.members'], finance: ['Tài chính', 'view.finance'], shop: ['Kho & bán hàng', 'view.shop'], campaigns: ['Chiến dịch & sự kiện', 'view.campaigns'], sponsors: ['Nhà tài trợ', 'view.sponsors'], requests: ['Đề xuất & xin phép', 'view.requests'], kgbc: ['Báo cáo công việc', 'view.kgbc'], complaints: ['Khiếu nại / phản ánh', 'view.complaints'] };
const ROUTE_MODULE = { events: 'campaigns', regs: 'campaigns', dues: 'finance' };
// Whitelist: quyền TB/PB được cấp cho TNV trong ban mình
const BAN_GRANTS = {
  'Ban Nhân sự': ['campaign.registration.manage', 'attendance.manual_checkin'],
  'Ban Tài chính': ['expense.review', 'fund.confirm', 'debt.confirm', 'dues.confirm'],
  'Ban Hậu cần': ['order.approve', 'inventory.manage'],
  'Ban Tổ chức sự kiện': ['report_space.create', 'event.manage'],
  'Ban Truyền thông': ['report_space.create', 'post.publish'],
  'Ban Văn nghệ': ['report_space.create']
};
// Tiền tố mã tự sinh: XXX-năm-số thứ tự
const CODE = { order: 'ORD', expense: 'EXP', income: 'INC', campaign: 'CMP', event: 'EVT', report: 'RPT', complaint: 'CPL', dues: 'QUY', fee: 'TG', colPay: 'KT', collection: 'KTK', transfer: 'CQ', wave: 'WAV', kpi: 'KPI', session: 'GQ', comp: 'BU', buPay: 'TB', sponsor: 'NTT', gift: 'TT', task: 'CV', plan: 'KH' };
const SOURCES = { ban_hang: 'Bán hàng', gay_quy: 'Gây quỹ tập thể', tai_tro: 'Tài trợ', tnv: 'Thu từ TNV', thu_ho: 'Thu hộ quỹ Hội', khac: 'Thu khác' };

// ---------- lưu trữ ----------
function save() { try { localStorage.setItem(KEY, JSON.stringify(DB)); } catch (e) { reportError('Lưu dữ liệu', e.message); } }
function load() {
  try { DB = JSON.parse(localStorage.getItem(KEY)); } catch (e) { DB = null; }
  if (!DB || DB.v !== DB_VERSION) { DB = seed(); save(); }
  const sid = sessionStorage.getItem(KEY + '_me');
  ME = sid ? user(sid) || null : null;
}
function resetDemo() {
  if (!confirm('Bạn có chắc muốn xóa mọi thay đổi và nạp lại dữ liệu mẫu?')) return;
  const logo = DB.settings && DB.settings.logo;
  DB = seed(); if (logo) DB.settings.logo = logo; save(); toast('Đã nạp lại dữ liệu mẫu'); render();
}

// ---------- tiện ích ----------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => Math.round(Number(n || 0)).toLocaleString('vi-VN') + 'đ';
const fdt = t => t ? new Date(t).toLocaleString('vi-VN', { hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
const fd = t => t ? new Date(t).toLocaleDateString('vi-VN') : '';
const nid = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
const v = id => { const e = document.getElementById(id); return e ? (e.type === 'checkbox' ? e.checked : e.value.trim()) : ''; };
const user = id => DB.users.find(u => u.id === id);
// Mọi chỗ ghi người thực hiện (duyệt, tạo, sửa, xóa, xác nhận…) đều hiện tên kèm mã TNV
const who = u => u ? `${u.name} (${u.code || '—'})` : '(đã xóa)';
// TNV ngoài (uid "g:…") không có tài khoản: lấy tên từ danh sách đăng ký sự kiện
const isGuest = id => String(id || '').startsWith('g:');
const guestOf = id => { for (const e of DB.events) { const r = e.regs.find(x => x.uid === id); if (r && r.guest) return r.guest; } return null; };
const uname = id => isGuest(id) ? `${(guestOf(id) || {}).name || '?'} (TNV ngoài)` : who(user(id));
const nextMemberCode = () => 'TNV-' + String(Math.max(0, ...DB.users.map(u => parseInt((u.code || '').slice(4)) || 0)) + 1).padStart(3, '0');
const initials = n => n.split(' ').slice(-2).map(x => x[0]).join('').toUpperCase();
const ava = u => u && u.avatar ? `<span class="ava"><img src="${esc(u.avatar)}" alt=""></span>` : `<span class="ava">${esc(initials(u ? u.name : '?'))}</span>`;
const tag = (text, cls = '') => `<span class="tag ${cls}">${esc(text)}</span>`;
const opts = (list, sel) => list.map(o => { const [val, lab] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(val)}" ${String(val) === String(sel) ? 'selected' : ''}>${esc(lab)}</option>`; }).join('');
const toDT = t => { const d = new Date(t - new Date().getTimezoneOffset() * 60000); return d.toISOString().slice(0, 16); };
const fromDT = s => s ? new Date(s).getTime() : 0;
const toDay = t => { const d = new Date(t - new Date().getTimezoneOffset() * 60000); return d.toISOString().slice(0, 10); };
const dayStart = t => new Date(t).setHours(0, 0, 0, 0);
const chk = (id, checked, label, extra = '') => `<label class="chk"><input type="checkbox" id="${id}" ${checked ? 'checked' : ''} ${extra}> ${label}</label>`;
// Mã tự sinh theo năm tạo: ORD-2026-001
function genCode(prefix, list, at = Date.now()) {
  const y = new Date(at).getFullYear(), head = `${prefix}-${y}-`;
  const n = list.filter(x => x.code && x.code.startsWith(head)).map(x => parseInt(x.code.slice(head.length)) || 0);
  return head + String((n.length ? Math.max(...n) : 0) + 1).padStart(3, '0');
}
function download(name, text, type) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function genPass() { return 'Tam' + Math.random().toString(36).slice(2, 7) + Math.floor(Math.random() * 90 + 10); }
const orgName = () => (DB.settings && DB.settings.orgName) || 'Cánh Cụt Cầu Giấy';
// Logo: ảnh tải lên ở trang Cài đặt, nếu không có thì thử file logo.png trong thư mục, cuối cùng là chữ viết tắt
function logoHtml(cls = '') {
  if (DB.settings && DB.settings.logo) return `<span class="logo img ${cls}"><img src="${esc(DB.settings.logo)}" alt=""></span>`;
  return `<span class="logo ${cls}">${window.NO_LOGO_FILE ? '' : '<img src="logo.png" alt="" onerror="window.NO_LOGO_FILE=1;this.remove()">'}${esc(initials(orgName()).slice(0, 2))}</span>`;
}

// ---------- phân quyền ----------
// Quyền cuối cùng = mẫu quyền của role + quyền mặc định của ban + quyền cấp thêm − quyền bị loại trừ
function activeOverrides(u) { return DB.overrides.filter(o => o.uid === u.id && o.active && (!o.ban || o.ban === u.ban)); }
function perms(u = ME) {
  if (!u) return new Set();
  if (u.role === 'SA') return new Set(ALL_PERMS);
  const s = new Set((DB.rolePerms[u.role] || []).concat((DB.banPerms || {})[u.ban] || [])), ov = activeOverrides(u);
  ov.filter(o => o.type === 'add').forEach(o => s.add(o.perm));
  ov.filter(o => o.type === 'remove').forEach(o => s.delete(o.perm));
  return s;
}
function can(p, u = ME) { return !!u && perms(u).has(p); }
const seesMoney = (u = ME) => can('finance.view', u) && modOn('finance');
const modOn = key => !(DB.modOff || {})[key];
function modOk(route, u = ME) { const k = ROUTE_MODULE[route] || route, m = MODULES[k]; return !m || (modOn(k) && can(m[1], u)); }
const isAdmin = (u = ME) => ['SA', 'CHT'].includes(u.role);
const BTT_ROLES = ['CHT', 'CHP', 'TBTC'];
const isBTT = (u = ME) => BTT_ROLES.includes(u.role);
const LEAD_ROLES = ['TB', 'PB', 'TBTC', 'TBNS', 'TBHC'];
const isLeader = (u = ME) => LEAD_ROLES.concat(['CHT', 'CHP']).includes(u.role);
function leadsBan(u, ban) {
  if (u.role === 'SA') return true;
  if (ban === 'Ban Thường trực') return ['CHT', 'CHP'].includes(u.role);
  return u.ban === ban && LEAD_ROLES.includes(u.role);
}
// Ủy quyền đang hiệu lực mà người dùng hiện tại được nhận
function activeDelegationsTo(uid = ME.id) {
  const now = Date.now();
  return DB.delegations.filter(g => g.to === uid && g.start <= now && now <= g.end && user(g.from) && user(g.from).status === 'active');
}

// ---------- nhật ký, thông báo, lỗi ----------
// Lưu luôn tên + mã người thực hiện để log vẫn đúng khi tài khoản bị xóa/đổi tên sau này
function audit(action, detail) { DB.audit.unshift({ id: nid('a'), at: Date.now(), uid: ME ? ME.id : null, who: ME ? who(ME) : '', action, detail }); }
function notify(uids, text, link) {
  [...new Set(uids)].filter(id => id && !isGuest(id) && (!ME || id !== ME.id)).forEach(id => DB.notifs.unshift({ id: nid('n'), uid: id, text, link, read: false, at: Date.now() }));
}
// Lỗi mạng / API: báo người dùng + CC lên CHT, Super Admin (người có quyền error.receive)
function reportError(where, msg) {
  try {
    const e = { id: nid('x'), at: Date.now(), uid: ME ? ME.id : null, where, msg: String(msg) };
    DB.errors.unshift(e);
    DB.users.filter(u => u.status === 'active' && can('error.receive', u)).forEach(u => DB.notifs.unshift({ id: nid('n'), uid: u.id, text: `Lỗi hệ thống (${where}) ở tài khoản ${ME ? ME.name : 'chưa đăng nhập'}: ${msg}`, link: 'audit/errors', read: false, at: Date.now() }));
    localStorage.setItem(KEY, JSON.stringify(DB));
  } catch (x) { /* bỏ qua */ }
  toast('Có lỗi xảy ra: ' + msg + '. Đã báo cho Chi hội trưởng.');
}
function simulateError() { reportError('Kết nối máy chủ', 'Mất kết nối mạng khi lưu dữ liệu (mô phỏng)'); render(); }
// ---------- icon nét (SVG tự vẽ, không dùng emoji) ----------
const ICONS = {
  home: '<path d="M3.5 10.5 12 3.5l8.5 7"/><path d="M5.5 9v11.5h5v-6h3v6h5V9"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c0-4 3.4-6.3 7.5-6.3s7.5 2.3 7.5 6.3"/>',
  users: '<circle cx="9" cy="8.5" r="3.5"/><path d="M2.5 20c0-3.6 2.9-5.6 6.5-5.6s6.5 2 6.5 5.6"/><path d="M15.5 5.2a3.5 3.5 0 0 1 0 6.6M17.8 14.6c2.1.6 3.7 2.4 3.7 5.4"/>',
  shield: '<path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.2 7.5 9.5 4.3-1.3 7.5-4.9 7.5-9.5V6z"/><path d="m9 12 2.2 2.2 4.3-4.3"/>',
  log: '<path d="M6.5 3h8l4 4v14h-12z"/><path d="M14.5 3v4h4M9.5 11.5h6M9.5 15.5h6"/>',
  archive: '<rect x="3" y="4" width="18" height="5" rx="1"/><path d="M5 9v11h14V9M10 13h4"/>',
  wallet: '<rect x="3" y="6" width="18" height="14" rx="2"/><path d="M3 10h18M15.5 15h2.5"/><path d="M6 6V5a1 1 0 0 1 1.2-1l9.8 2"/>',
  box: '<path d="M3.5 7.5 12 3.2l8.5 4.3v9L12 20.8l-8.5-4.3z"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v8.8"/>',
  flag: '<path d="M5.5 21V4M5.5 4.5h11l-2.2 4 2.2 4h-11"/>',
  file: '<rect x="4.5" y="3" width="15" height="18" rx="2"/><path d="M8.5 8h7M8.5 12h7M8.5 16h4"/>',
  message: '<path d="M4 5h16v11H9.5L4 20z"/><path d="M8 9.5h8M8 12.5h5"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.8h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.8-2.4 2.2-2.4 3.8M12 17.3v.1"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
  menu: '<path d="M4 6.5h16M4 12h16M4 17.5h16"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  logout: '<path d="M10 4H5.5v16H10M14.5 8l4 4-4 4M18.5 12H9.5"/>',
  pin: '<path d="M12 21s-6.5-6.2-6.5-11a6.5 6.5 0 0 1 13 0c0 4.8-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.2 2"/>',
  calendar: '<rect x="3.5" y="5" width="17" height="15.5" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  clip: '<path d="M20 11.5 12.2 19.3a5 5 0 0 1-7.1-7.1l8.4-8.4a3.3 3.3 0 0 1 4.7 4.7l-8.4 8.4a1.7 1.7 0 0 1-2.4-2.4L15 6.9"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>',
  alert: '<path d="M12 3.5 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17.2v.1"/>',
  phone: '<path d="M6.5 3.5h3l1.5 4.5-2 1.5a11 11 0 0 0 6 6l1.5-2 4.5 1.5v3a2 2 0 0 1-2 2A16 16 0 0 1 4.5 5.5a2 2 0 0 1 2-2z"/>',
  mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3.5 6.5 8.5 6.5 8.5-6.5"/>',
  buoy: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/><path d="m5.6 5.6 3.9 3.9M14.5 14.5l3.9 3.9M18.4 5.6l-3.9 3.9M9.5 14.5l-3.9 3.9"/>',
  chevron: '<path d="m9 6 6 6-6 6"/>'
};
const icon = (name, size = 18) => `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name] || ''}</svg>`;
Object.assign(ICONS, {
  settings: '<path d="M10.2 5.3L10.4 2.7L13.6 2.7L13.8 5.3L15.4 6.0L17.4 4.3L19.7 6.6L18.0 8.5L18.7 10.2L21.3 10.4L21.3 13.6L18.7 13.8L18.0 15.4L19.7 17.4L17.4 19.7L15.4 18.0L13.8 18.7L13.6 21.3L10.4 21.3L10.2 18.7L8.5 18.0L6.6 19.7L4.3 17.4L6.0 15.5L5.3 13.8L2.7 13.6L2.7 10.4L5.3 10.2L6.0 8.5L4.3 6.6L6.6 4.3L8.5 6.0z"/><circle cx="12" cy="12" r="2.9"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/>',
  moon: '<path d="M20 14.2A8.4 8.4 0 0 1 9.8 4a8.4 8.4 0 1 0 10.2 10.2z"/>',
  upload: '<path d="M12 15.5V4M7.5 8.5 12 4l4.5 4.5M4.5 15v4.5h15V15"/>',
  trash: '<path d="M4.5 7h15M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"/>',
  login: '<path d="M14 4h4.5v16H14M9.5 8l4 4-4 4M13.5 12H4"/>',
  out: '<path d="M10 4H5.5v16H10M14.5 8l4 4-4 4M18.5 12H9.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 8.5-8.5M16 7l2.5 2.5M14 9l2 2"/>'
});

// ---------- toast, modal ----------
function toast(msg) {
  const d = document.createElement('div'); d.textContent = msg;
  document.getElementById('toast').appendChild(d); setTimeout(() => d.remove(), 3000);
}
let MODAL_ACTIONS = [];
function modal(title, body, actions = [], wide = false) {
  MODAL_ACTIONS = actions;
  document.getElementById('modal').innerHTML = `<div class="bg" onclick="if(event.target===this)closeModal()"><div class="box ${wide ? 'wide' : ''}">
    <div class="mh"><span>${title}</span><a class="iconbtn" onclick="closeModal()" title="Đóng">${icon('x')}</a></div><div class="mb">${body}</div>
    <div class="mf"><button class="btn" onclick="closeModal()">Đóng</button>${actions.map((a, i) => `<button class="btn ${a.cls || 'pri'}" onclick="runModal(${i})">${a.label}</button>`).join('')}</div></div></div>`;
  labelTables(document.getElementById('modal'));
  const f = window.innerWidth > 860 && document.querySelector('#modal input:not([type=checkbox]):not([type=radio]),#modal textarea,#modal select'); if (f) f.focus();
}
function runModal(i) {
  let r;
  try { r = MODAL_ACTIONS[i].run(); } catch (e) { reportError('Thao tác', e.message); return; }
  if (r !== false) { closeModal(); save(); render(); }
}
function closeModal() { document.getElementById('modal').innerHTML = ''; }
// Hộp xác nhận bắt buộc trước mọi thao tác xóa
function confirmDelete(what, fn) {
  modal('Xác nhận xóa', `<p>Bạn có chắc muốn xóa ${what}?</p><p class="small muted">Thao tác này không hoàn tác được.</p>`, [{ label: 'Xóa', cls: 'bad', run: fn }]);
}

// ---------- đăng nhập ----------
function renderLogin(mode = 'login', extra = '') {
  const demo = DB.users.filter(u => u.status === 'active').map(u => `<a onclick="fillLogin('${u.email}','${esc(u.pass)}')" title="${ROLES[u.role]} · ${esc(u.ban)}">${esc(u.name.split(' ').slice(-1)[0])} · ${u.role}</a>`).join('');
  let box;
  if (mode === 'login') box = `<h1>Đăng nhập</h1><p class="sub">Hệ thống quản lý ${esc(orgName())} (bản demo chạy trên máy)</p>
    <label>Email</label><input id="lg_email" placeholder="email@tnv.vn" onkeydown="if(event.key==='Enter')doLogin()">
    <label>Mật khẩu</label><input id="lg_pass" type="password" onkeydown="if(event.key==='Enter')doLogin()">
    <div id="lg_err" class="small" style="color:var(--bad);margin-top:6px">${extra}</div>
    <div class="row between" style="margin-top:12px"><a onclick="renderLogin('forgot')">Quên mật khẩu?</a><button class="btn pri" onclick="doLogin()">Đăng nhập</button></div>
    <div class="demo-acc"><b>Tài khoản mẫu</b> (bấm để điền sẵn; mật khẩu mặc định 123456):<br>${demo}</div>`;
  else if (mode === 'forgot') box = `<h1>Quên mật khẩu</h1><p class="sub">Nhập email, hệ thống gửi link khôi phục. Trong bản demo, thư được đưa vào "Hộp thư mô phỏng" ngay bên dưới.</p>
    <label>Email</label><input id="fg_email"><div class="row between" style="margin-top:12px"><a class="btn" onclick="renderLogin()">Quay lại</a><button class="btn pri" onclick="doForgot()">Gửi link khôi phục</button></div>
    <div class="note small" style="margin-top:12px">Không nhận được thư hoặc không có email? Liên hệ Trưởng ban Nhân sự hoặc Admin để được cấp mật khẩu tạm mới.</div>${mailboxHtml()}`;
  else if (mode === 'reset') box = `<h1>Đặt lại mật khẩu</h1><p class="sub">${esc(user(extra).email)}</p>
    <label>Mật khẩu mới (tối thiểu 6 ký tự)</label><input id="rs_p1" type="password"><label>Nhập lại</label><input id="rs_p2" type="password">
    <div class="row end" style="margin-top:12px"><button class="btn pri" onclick="doReset('${extra}')">Lưu mật khẩu</button></div>`;
  document.getElementById('app').innerHTML = `<div class="login"><div class="intro"><div class="brand">${logoHtml('lg')} ${esc(orgName())}</div>
    ${docsArt()}<h2>Quản lý chi hội tình nguyện</h2><p>Nhân sự, thu chi, kho và bán hàng, chiến dịch và sự kiện, báo cáo công việc, phản ánh trong một nơi.</p></div>
    <div class="formside"><div class="box">${box}</div></div></div>`;
}
function mailboxHtml() {
  if (!DB.mailbox.length) return '';
  return `<h3>Hộp thư mô phỏng</h3>` + DB.mailbox.slice(0, 3).map(m => `<div class="mcard small"><b>Tới:</b> ${esc(m.to)}<br>${esc(m.text)}<br><a onclick="renderLogin('reset','${m.uid}')">Mở link khôi phục</a></div>`).join('');
}
function fillLogin(e, p) { document.getElementById('lg_email').value = e; document.getElementById('lg_pass').value = p; }
function doLogin() {
  const email = v('lg_email').toLowerCase(), pass = v('lg_pass');
  const u = DB.users.find(x => (x.email || '').toLowerCase() === email || (x.personalEmail || '').toLowerCase() === email);
  if (!u || u.pass !== pass) return renderLogin('login', 'Sai email hoặc mật khẩu.');
  if (u.status !== 'active') return renderLogin('login', 'Tài khoản đang bị tạm khóa. Liên hệ Admin.');
  ME = u; sessionStorage.setItem(KEY + '_me', u.id);
  audit('Đăng nhập', u.email); eventReminders(); wfReminders(); extraReminders(); save(); location.hash = '#dashboard'; render();
}
function doForgot() {
  const email = v('fg_email').toLowerCase();
  const u = DB.users.find(x => (x.email || '').toLowerCase() === email || (x.personalEmail || '').toLowerCase() === email);
  if (u) DB.mailbox.unshift({ to: email, uid: u.id, at: Date.now(), text: 'Bạn vừa yêu cầu đặt lại mật khẩu. Link có hiệu lực 30 phút.' });
  save(); toast('Nếu email tồn tại, link khôi phục đã được gửi.'); renderLogin('forgot');
}
function doReset(id) {
  const p1 = v('rs_p1'), p2 = v('rs_p2');
  if (p1.length < 6 || p1 !== p2) return toast('Mật khẩu chưa hợp lệ hoặc không khớp');
  const u = user(id); u.pass = p1; u.mustChange = false; DB.mailbox = DB.mailbox.filter(m => m.uid !== id);
  DB.audit.unshift({ id: nid('a'), at: Date.now(), uid: id, action: 'Đặt lại mật khẩu', detail: 'Qua link email' });
  save(); toast('Đã đặt lại mật khẩu, mời đăng nhập'); renderLogin();
}
function renderForceChange() {
  document.getElementById('app').innerHTML = `<div class="login single"><div class="formside"><div class="box"><h1>Đổi mật khẩu lần đầu</h1>
    <p class="sub">Xin chào ${esc(ME.name)}. Tài khoản đang dùng mật khẩu tạm, bạn cần đổi mật khẩu trước khi sử dụng.</p>
    <label>Mật khẩu mới (tối thiểu 6 ký tự)</label><input id="fc_p1" type="password"><label>Nhập lại</label><input id="fc_p2" type="password">
    <div class="row between" style="margin-top:12px"><a onclick="logout()">Đăng xuất</a><button class="btn pri" onclick="doForceChange()">Đổi mật khẩu</button></div></div></div></div>`;
}
function doForceChange() {
  const p1 = v('fc_p1'), p2 = v('fc_p2');
  if (p1.length < 6 || p1 !== p2) return toast('Mật khẩu chưa hợp lệ hoặc không khớp');
  ME.pass = p1; ME.mustChange = false; audit('Đổi mật khẩu', 'Lần đăng nhập đầu'); save(); render();
}
function logout() { ME = null; sessionStorage.removeItem(KEY + '_me'); location.hash = ''; render(); }
function switchUser(id) {
  const u = user(id); if (!u) return;
  ME = u; sessionStorage.setItem(KEY + '_me', id); eventReminders(); wfReminders(); extraReminders(); save(); render();
}

// ---------- khung giao diện ----------
const MENU = [
  ['grp', 'Tổng quan'], ['dashboard', 'home', 'Bảng điều khiển'], ['profile', 'user', 'Thông tin cá nhân'], ['quarter', 'calendar', 'Đăng ký hoạt động quý'],
  ['grp', 'Tổ chức'], ['members', 'users', 'Nhân sự'], ['permissions', 'shield', 'Phân quyền & ủy quyền', () => can('role.manage') || isLeader()],
  ['workflows', 'flow', 'Quy trình duyệt', () => can('workflow.manage')],
  ['audit', 'log', 'Audit log', () => can('audit.view') || can('error.receive')], ['terms', 'archive', 'Nhiệm kỳ', () => can('term.manage')],
  ['grp', 'Nghiệp vụ'], ['finance', 'wallet', 'Tài chính'], ['shop', 'box', 'Kho & bán hàng'], ['campaigns', 'flag', 'Chiến dịch & sự kiện'], ['sponsors', 'gift', 'Nhà tài trợ'],
  ['regs', 'users', 'Quản lý form đăng ký', () => canRegsDash()], ['requests', 'form', 'Đề xuất & xin phép'],
  ['kgbc', 'file', 'Báo cáo công việc'], ['complaints', 'message', 'Khiếu nại / phản ánh'],
  ['grp', 'Tiện ích'], ['notifications', 'bell', 'Thông báo'], ['help', 'help', 'Hướng dẫn sử dụng'], ['settings', 'settings', 'Cài đặt']
];
const PAGE_TITLES = { dashboard: 'Bảng điều khiển', profile: 'Thông tin cá nhân', members: 'Nhân sự', permissions: 'Phân quyền & ủy quyền', audit: 'Audit log', terms: 'Nhiệm kỳ', finance: 'Tài chính', shop: 'Kho & bán hàng', campaigns: 'Chiến dịch', events: 'Sự kiện', kgbc: 'Báo cáo công việc', complaints: 'Khiếu nại / phản ánh', notifications: 'Thông báo', help: 'Hướng dẫn', search: 'Tìm kiếm', settings: 'Cài đặt' , workflows: 'Quy trình duyệt', requests: 'Đề xuất & xin phép', regs: 'Quản lý form đăng ký', dues: 'Đóng quỹ thành viên', quarter: 'Đăng ký hoạt động quý', sponsors: 'Nhà tài trợ' };
// Giao diện sáng / tối: nhớ theo từng máy, áp dụng trước khi vẽ trang (xem index.html)
const themeIcons = () => `<span class="moon">${icon('moon', 20)}</span><span class="sun">${icon('sun', 20)}</span>`;
function toggleTheme() {
  const d = document.documentElement, dark = d.dataset.theme !== 'dark';
  if (dark) d.dataset.theme = 'dark'; else delete d.dataset.theme;
  localStorage.setItem(KEY + '_theme', dark ? 'dark' : '');
}
function toggleSide() {
  if (window.innerWidth <= 1100) document.getElementById('side').classList.toggle('open');
  else { document.querySelector('.shell').classList.toggle('mini'); localStorage.setItem(KEY + '_mini', document.querySelector('.shell').classList.contains('mini') ? '1' : ''); }
}
const VIEWS = {};

function render() {
  if (!ME) return renderLogin();
  if (ME.mustChange) return renderForceChange();
  const h = location.hash.slice(1) || 'dashboard', i = h.indexOf('/');
  const r = i < 0 ? h : h.slice(0, i);
  ROUTE = VIEWS[r] ? r : 'dashboard'; PARAM = i < 0 ? '' : h.slice(i + 1);
  autoComplete(); syncCogs();
  const view = VIEWS[ROUTE];
  let body;
  try { body = modOk(ROUTE) ? view.render() : `<div class="card" style="max-width:560px"><h2>${icon('shield', 18)} Module đang bị khóa</h2><p class="small">${modOn(ROUTE_MODULE[ROUTE] || ROUTE) ? 'Bạn chưa được mở module này. Liên hệ BTT hoặc trưởng ban nếu cần.' : 'Module này đang tắt cho cả chi hội.'}</p></div>`; } catch (e) { console.error(e); body = '<p>Không hiển thị được trang này.</p>'; reportError('Hiển thị trang ' + ROUTE, e.message); }
  const unread = DB.notifs.filter(n => n.uid === ME.id && !n.read).length;
  const on = m => ROUTE === m || (m === 'campaigns' && ROUTE === 'events');
  // Nhóm menu nào không còn mục nào người dùng mở được thì ẩn luôn tiêu đề nhóm
  const nav = MENU.reduce((acc, m) => { if (m[0] === 'grp') acc.push([m[1], []]); else if (modOk(m[0]) && (!m[3] || m[3]())) acc[acc.length - 1][1].push(`<a href="#${m[0]}" class="${on(m[0]) ? 'on' : ''}" title="${m[2]}">${icon(m[1])}<span class="lb">${m[2]}</span></a>`); return acc; }, [])
    .filter(g => g[1].length).map(g => `<div class="grp">${g[0]}</div>${g[1].join('')}`).join('');
  const dele = activeDelegationsTo();
  const mini = localStorage.getItem(KEY + '_mini') ? 'mini' : '';
  document.getElementById('app').innerHTML = `<div class="shell ${mini} ${localStorage.getItem(KEY + '_nopanel') ? 'nopanel' : ''} ${view.panel ? 'has-panel' : ''}">
    <aside class="side" id="side"><div class="brand">${logoHtml()}<span class="lb">${esc(orgName())}<small>Nhiệm kỳ ${esc(DB.term)}</small></span></div><nav>${nav}</nav>
      <button class="btn sm themebtn" onclick="toggleTheme()">${themeIcons()} Đổi sáng / tối</button>
      <div class="demo-box">${docsArt()}<b>Xem dưới vai trò</b><select onchange="switchUser(this.value)" title="Dữ liệu chỉ lưu trong trình duyệt của máy này">${DB.users.filter(u => u.status === 'active').map(u => `<option value="${u.id}" ${u.id === ME.id ? 'selected' : ''}>${esc(u.name)} (${u.role} · ${esc(u.ban.replace('Ban ', ''))})</option>`).join('')}</select>
        <button class="btn sm" onclick="resetDemo()">Nạp lại dữ liệu mẫu</button></div></aside>
    <div class="main">
      <header class="top">
        <a class="iconbtn" onclick="toggleSide()" title="Thu gọn menu">${icon('menu', 20)}</a>
        <div class="search">${icon('search', 17)}<input id="gsearch" placeholder="${window.innerWidth > 1100 ? 'Tìm theo mã (ORD-, EXP-, EVT-…) hoặc tên' : 'Tìm kiếm'}" value="${esc(ROUTE === 'search' ? decodeURIComponent(PARAM) : '')}" onkeydown="if(event.key==='Enter')location.hash='#search/'+encodeURIComponent(this.value)"></div>
        <div class="sp"></div>
        ${view.panel ? `<button class="btn ptoggle" onclick="togglePanel()" title="Ẩn hoặc hiện cột bên phải">${icon('layout', 19)} Đổi khung nhìn</button>` : ''}
        <a class="iconbtn themebtn" onclick="toggleTheme()" title="Đổi giao diện sáng / tối">${themeIcons()}</a>
        <div style="position:relative"><a class="iconbtn bell" onclick="toggleBell(event)" title="Thông báo">${icon('bell', 20)}${unread ? `<span class="cnt">${unread}</span>` : ''}</a><div id="bellbox"></div></div>
        <div class="me" onclick="location.hash='#profile'">${ava(ME)}<div class="nm">${esc(ME.name)}<small>${ROLES[ME.role]}</small></div></div>
        <a class="iconbtn" onclick="logout()" title="Đăng xuất">${icon('logout', 19)}</a>
      </header>
      <main class="content" id="content">${dele.length ? `<div class="note warn">Đang được ủy quyền thay: ${dele.map(g => esc(uname(g.from))).join(', ')}</div>` : ''}${body}</main>
    </div>${view.panel ? view.panel() : ''}<div class="sideveil" onclick="toggleSide()"></div>${bottomNav()}</div>`;
  if (view.after) view.after();
  labelTables(document.getElementById('content'));
  // Điện thoại: nhiều hơn 3 tab thì thay thanh tab bằng một ô chọn để luôn nằm trọn màn hình
  document.querySelectorAll('#content .tabs').forEach(t => {
    const A = [...t.querySelectorAll('a')]; if (A.length < 4) return;
    t.classList.add('many');
    const s = document.createElement('select'); s.className = 'tabsel'; s.title = 'Chọn mục';
    s.innerHTML = A.map((a, i) => `<option value="${i}" ${a.classList.contains('on') ? 'selected' : ''}>${esc(a.textContent.trim())}</option>`).join('');
    s.onchange = () => A[s.value].click(); t.after(s);
  });
  const nv = document.querySelector('.side nav'), cur = nv.querySelector('a.on'); cy = cur ? cur.offsetTop - nv.offsetTop : 0; nv.scrollTop = cur && (cy < NAV_Y || cy + cur.offsetHeight > NAV_Y + nv.clientHeight) ? cy - 60 : NAV_Y; nv.onscroll = () => { NAV_Y = nv.scrollTop; };
  if (LAST_HASH !== location.hash) { LAST_HASH = location.hash; window.scrollTo(0, 0); }
}
let LAST_HASH = '', NAV_Y = 0; // NAV_Y: giữ vị trí cuộn của menu khi vẽ lại trang
// Trên điện thoại mỗi dòng bảng hiện thành một thẻ: chép tên cột vào từng ô để CSS hiện nhãn (bảng ma trận quyền: mỗi quyền một thẻ, ô tích xếp lưới)
function labelTables(root) {
  if (!root) return;
  root.querySelectorAll('table.t:not(.pl)').forEach(t => {
    const head = [...t.rows].find(r => r.cells.length && [...r.cells].every(c => c.tagName === 'TH')); if (!head) return;
    const names = []; [...head.cells].forEach(c => { for (let i = 0; i < c.colSpan; i++) names.push(c.textContent.trim()); });
    if (!t.classList.contains('matrix')) t.classList.add('stack'); head.classList.add('hd');
    [...t.rows].filter(r => r !== head).forEach(r => { let i = 0; [...r.cells].forEach(c => { if (c.colSpan === 1 && names[i]) c.dataset.l = names[i]; else c.classList.add('nolb'); if (c.textContent.trim().length > 34 && !c.querySelector('button,.btn,input,select')) c.classList.add('long'); i += c.colSpan; }); });
  });
  fitTables(root);
}
// Máy tính: bảng rộng hơn khung thì thu gọn (dense), vẫn không vừa thì hiện dạng thẻ (ascards), để không nút nào bị khuất
function fitTables(root) {
  root.querySelectorAll('.tw>table.t').forEach(t => {
    const w = t.parentElement; t.classList.remove('dense', 'ascards');
    const over = () => w.clientWidth && w.scrollWidth > w.clientWidth + 1;
    if (window.innerWidth <= 860 || !over()) return;
    t.classList.add('dense'); if (over() && t.classList.contains('stack')) t.classList.add('ascards');
  });
}
let FIT_T; window.addEventListener('resize', () => { clearTimeout(FIT_T); FIT_T = setTimeout(() => ['content', 'modal'].forEach(i => { const e = document.getElementById(i); if (e) fitTables(e); }), 150); });
// Thanh dưới cho điện thoại: các mục hay dùng, còn lại mở menu đầy đủ
function bottomNav() {
  const L = [['dashboard', 'home', 'Trang chủ'], ['campaigns', 'flag', 'Sự kiện'], ['shop', 'box', 'Bán hàng'], ['finance', 'wallet', 'Tài chính'], ['kgbc', 'file', 'Báo cáo']].filter(m => modOk(m[0])).slice(0, 4);
  return `<nav class="bnav">${L.map(m => `<a href="#${m[0]}" class="${ROUTE === m[0] || (m[0] === 'campaigns' && ROUTE === 'events') ? 'on' : ''}">${icon(m[1], 21)}<span>${m[2]}</span></a>`).join('')}<a onclick="toggleSide()">${icon('menu', 21)}<span>Menu</span></a></nav>`;
}
function toggleBell(e) {
  e.stopPropagation();
  const box = document.getElementById('bellbox');
  if (box.innerHTML) { box.innerHTML = ''; return; }
  const list = DB.notifs.filter(n => n.uid === ME.id).slice(0, 12);
  box.innerHTML = `<div class="dropdown"><div class="it row between" style="cursor:default"><b>Thông báo</b><a onclick="markAllRead()">Đánh dấu đã đọc</a></div>
    ${list.length ? list.map(n => `<div class="it ${n.read ? '' : 'unread'}" onclick="openNotif('${n.id}')">${esc(n.text)}<small>${fdt(n.at)}</small></div>`).join('') : '<div class="it muted">Chưa có thông báo</div>'}
    <div class="it" style="text-align:center" onclick="location.hash='#notifications'">Xem tất cả</div></div>`;
}
document.addEventListener('click', () => { const b = document.getElementById('bellbox'); if (b) b.innerHTML = ''; });
function openNotif(id) { const n = DB.notifs.find(x => x.id === id); n.read = true; save(); location.hash = '#' + n.link; render(); }
function markAllRead() { DB.notifs.filter(n => n.uid === ME.id).forEach(n => n.read = true); save(); render(); }

function termVisible(x) { return !DB.hideOld || !x.term || x.term === DB.term; }

function init() { load(); window.addEventListener('hashchange', render); render(); }
