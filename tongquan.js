// ===== Bảng điều khiển: thẻ thành viên, biểu đồ, cột bên phải =====
const compact = n => { const a = Math.abs(n), f = (x, u) => x.toLocaleString('vi-VN', { maximumFractionDigits: 1 }) + u; return a >= 1e9 ? f(n / 1e9, ' tỷ') : a >= 1e6 ? f(n / 1e6, ' tr') : a >= 1e3 ? f(n / 1e3, 'k') : String(Math.round(n)); };
const niceMax = v => { const p = 10 ** Math.floor(Math.log10(v)); return [1, 1.2, 1.6, 2, 2.4, 3, 4, 5, 6, 8, 10].find(k => k * p >= v) * p; };
// Số tuần vẽ trên biểu đồ: ẩn cột bên phải thì có chỗ nên vẽ thêm tuần
const panelOff = () => !!localStorage.getItem(KEY + '_nopanel');
const nWeeks = () => window.innerWidth <= 860 ? 6 : window.innerWidth > 1320 && panelOff() ? 12 : 8;
// Các tuần gần nhất, tuần cuối kết thúc hôm nay
function weeksBack(n) {
  const D = 86400000, end = dayStart(Date.now()) + D, dm = t => { const d = new Date(t); return `${d.getDate()}/${d.getMonth() + 1}`; };
  return Array.from({ length: n }, (_, i) => { const to = end - (n - 1 - i) * 7 * D; return { from: to - 7 * D, to, label: dm(to - D) }; });
}
// Đường cong một dãy: pts = [{label, val}]. Di chuột vào từng cột để xem số
function lineChart(pts, fmt = money) {
  const vals = pts.map(p => p.val), hi = Math.max(...vals), lo = Math.min(...vals), pad = (hi - lo) * 0.15 || Math.max(1, Math.abs(hi) * 0.1);
  const a = lo >= 0 ? Math.max(0, lo - pad) : lo - pad, b = hi + pad, W = 100 / pts.length, y = v => 10 + (b - v) / (b - a) * 120, x = i => W * (i + 0.5);
  const d = pts.map((p, i) => i ? `C${x(i) - W / 2} ${y(vals[i - 1])} ${x(i) - W / 2} ${y(p.val)} ${x(i)} ${y(p.val)}` : `M${x(0)} ${y(p.val)}`).join('');
  const ticks = [b, (a + b) / 2, a];
  return `<div class="lchart">${ticks.map(t => `<span class="y" style="top:${y(t)}px">${compact(t)}</span>`).join('')}
    <svg viewBox="0 0 100 140" preserveAspectRatio="none" aria-hidden="true">${ticks.map(t => `<path d="M0 ${y(t)}H100" stroke="var(--line)" stroke-dasharray="4 4" fill="none" vector-effect="non-scaling-stroke"/>`).join('')}
      <path d="${d}" fill="none" stroke="var(--c1)" stroke-width="3" stroke-linecap="round" vector-effect="non-scaling-stroke"/></svg><span class="ld" style="left:calc(52px + (100% - 52px) * ${x(pts.length - 1) / 100});top:${y(vals[pts.length - 1])}px"></span>
    <div class="hv">${pts.map(p => `<i title="${esc(p.label)}: ${fmt(p.val)}"></i>`).join('')}</div><div class="xs">${pts.map(p => `<span>${esc(p.label)}</span>`).join('')}</div></div>`;
}
function donut(part, total, big, small) {
  const r = 52, c = 2 * Math.PI * r, p = total > 0 ? Math.min(1, part / total) : 0;
  return `<div class="donut"><svg viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="60" r="${r}" fill="none" stroke="var(--track)" stroke-width="8"/>${p ? `<circle cx="60" cy="60" r="${r}" fill="none" class="dn" stroke="var(--c1)" stroke-width="8" stroke-linecap="round" stroke-dasharray="${c * p} ${c}"/>` : ''}</svg><div><b>${big}</b><span class="pill">${small}</span></div></div>`;
}
const okEntries = () => DB.ledger.entries.filter(e => e.status === 'xac_nhan');
const sumOf = (L, f) => L.reduce((s, x) => s + f(x), 0);
const mySales = () => DB.orders.filter(o => o.seller === ME.id && o.approval === 'da_duyet');

function memberCard() {
  const lv = levelOf(ME);
  return `<div class="paycard">${cardArt()}<div class="pt"><span class="cc"><i></i><i></i></span><span>${esc(orgName())}</span></div>
    <div class="no">${esc(ME.code || 'QUẢN TRỊ')}</div>
    <div class="pb"><span>Nhiệm kỳ</span><span>Họ tên</span><b>${esc(DB.term)}</b><b>${esc(ME.name)}</b></div>
    <div style="margin-top:10px;font-size:13.5px">${ROLES[ME.role]}${lv === 'CTV' ? ' · CTV' : ''} · ${esc(ME.ban)}</div></div>`;
}
function upcomingEvents() {
  return DB.events.filter(e => e.status === 'open' && e.end > Date.now()).sort((a, b) => a.start - b.start).slice(0, 3)
    .map(e => `<a class="act" href="#events/${e.id}"><span class="ib">${icon('calendar', 21)}</span><span class="tx"><span>${esc(e.name)}</span><small>${fdt(e.start)}${e.regs.some(r => r.uid === ME.id) ? ' · đã đăng ký' : ''}</small></span></a>`).join('') || '<p class="muted">Chưa có sự kiện nào sắp tới</p>';
}
const balancePts = n => { const E = okEntries(), op = DB.ledger.opening.cash + DB.ledger.opening.bank; return weeksBack(n).map(w => ({ label: w.label, val: op + sumOf(E.filter(e => e.at < w.to), e => e.type === 'thu' ? e.amount : -e.amount) })); };
// Hàng đầu: thẻ thành viên + biểu đồ (người xem được tiền) hoặc sự kiện sắp tới
function dashTop() {
  let right;
  if (seesMoney()) {
    const n = nWeeks();
    right = `<div class="row between"><h2>Tiền đang giữ</h2><span class="small muted">${n} tuần gần đây</span></div>${lineChart(balancePts(n))}`;
  } else right = `<h2>Sự kiện sắp tới</h2>${modOk('campaigns') ? upcomingEvents() : '<p class="muted">Bạn chưa được mở module sự kiện</p>'}`;
  return `<div class="dash1">${memberCard()}<div class="card">${right}</div></div>`;
}
// Hàng thứ hai: biểu đồ cột + vòng tròn. Không có số liệu thì bỏ hẳn, không vẽ biểu đồ rỗng
function dashCharts() {
  const now = Date.now(), W = weeksBack(nWeeks()), out = [];
  if (seesMoney()) {
    const E = okEntries(), S = [{ name: 'Thu', cls: 's1' }, { name: 'Chi', cls: 's2' }], G = W.map(w => ({ label: w.label, vals: ['thu', 'chi'].map(t => sumOf(E.filter(e => e.type === t && e.at >= w.from && e.at < w.to), e => e.amount)) }));
    out.push(`<div class="card"><h2>Thu và chi theo tuần</h2>${vchart(G, S)}${vtable(G, S)}</div>`);
    const q = curQuarter(), need = DB.users.filter(u => duesRequired(u, q)), paid = need.filter(u => duesState(u.id, q) === 'xac_nhan').length;
    if (need.length) out.push(`<div class="card"><h2>Đóng quỹ ${qLabel(q)}</h2>${donut(paid, need.length, `${paid}/${need.length}`, Math.round(paid / need.length * 100) + '%')}<div class="legend"><span><i class="s1"></i>Đã đóng</span><span><i class="s0"></i>Chưa đóng</span></div><p class="muted" style="text-align:center;margin:0">Còn ${need.length - paid} người chưa đóng xong. <a href="#finance/owed">Xem danh sách</a></p></div>`);
  } else if (modOk('shop')) {
    const L = mySales(), G = W.map(w => ({ label: w.label, vals: [sumOf(L.filter(o => o.at >= w.from && o.at < w.to), orderTotal)] })), S = [{ name: 'Doanh số', cls: 's1' }];
    if (G.some(g => g.vals[0] > 0)) out.push(`<div class="card"><h2>Doanh số của bạn theo tuần</h2>${vchart(G, S)}${vtable(G, S)}</div>`);
    const k = DB.kpis.find(x => x.uids.includes(ME.id) && x.from <= now && now <= x.to), r = k && kpiRow(k, ME.id);
    if (r && r.need > 0) out.push(`<div class="card"><h2>KPI bán hàng</h2>${donut(r.sold, r.need, compact(r.sold), Math.round(r.sold / r.need * 100) + '%')}<div class="legend"><span><i class="s1"></i>Đã bán</span><span><i class="s0"></i>Còn thiếu</span></div><p class="muted" style="text-align:center;margin:0">Mục tiêu ${money(r.need)} · <a href="#shop/k/${k.id}">${esc(k.name)}</a></p></div>`);
  }
  return out.length ? `<div class="grid dash2 ${out.length > 1 ? 'cgrid' : ''}">${out.join('')}</div>` : '';
}
// Cột bên phải (màn hình rộng), ẩn hiện được
function dashPanel() {
  const row = (io, name, sub, amt) => `<div class="act"><span class="ib ${io}">${icon(io === 'in' ? 'arrin' : 'arrout', 21)}</span><span class="tx"><span title="${esc(name)}">${esc(name)}</span><small>${sub}</small></span><span class="am">${amt}</span></div>`;
  // Chia theo ngày: Hôm nay / Hôm qua / ngày tháng
  const byDay = (L, at, fn) => { let last = ''; const t0 = dayStart(Date.now()); return L.map(x => { const d = dayStart(at(x)), l = d === t0 ? 'Hôm nay' : d === dayStart(t0 - 3600000) ? 'Hôm qua' : fd(d), h = l !== last ? `<div class="dayh">${l}</div>` : ''; last = l; return h + fn(x); }); };
  let sum, title, list, art = '';
  if (seesMoney()) {
    const b = ledgerBalance();
    sum = ['Tổng tiền đang giữ', money(b.cash + b.bank), `Tiền mặt ${money(b.cash)}<br>Ngân hàng ${money(b.bank)}`];
    art = spark(balancePts(6)); title = 'Giao dịch gần đây';
    list = okEntries().sort((a, c) => c.at - a.at).slice(0, 6); list = byDay(list, e => e.at, e => row(e.type === 'thu' ? 'in' : 'out', e.desc.replace(/^[A-Z]+-\S+\s+/, ''), e.type === 'thu' ? 'Thu' : 'Chi', (e.type === 'thu' ? '+' : '−') + money(e.amount)));
  } else {
    const un = ME.role === 'SA' ? 0 : sumOf(myUnpaid(), x => x.amount), debt = sumOf(DB.debts.filter(d => d.uid === ME.id), debtLeft);
    sum = ['Bạn cần nộp', money(un + debt), `Quỹ, phí ${money(un)}<br>Tiền hàng ${money(debt)}`];
    title = 'Khoản bạn đã nộp';
    list = DB.dues.filter(d => d.uid === ME.id && d.status === 'xac_nhan').sort((a, c) => c.at - a.at).slice(0, 5); list = byDay(list, d => d.at, d => row('in', payLabel(d), 'Đã xác nhận', money(d.amount)));
  }
  return `<aside class="rpanel"><div class="in"><div class="row between">${ava(ME)}<div class="row" style="gap:4px"><a class="iconbtn themebtn" onclick="toggleTheme()" title="Đổi giao diện sáng / tối">${themeIcons()}</a><a class="iconbtn" href="#settings" title="Cài đặt">${icon('settings', 21)}</a><a class="iconbtn line" onclick="togglePanel()" title="Ẩn cột này">${icon('x', 19)}</a></div></div>
    <div class="big">${esc(ME.name)}</div><div class="muted">${ROLES[ME.role]}</div>
    <div class="sum">${art}<div class="muted">${sum[0]}</div><div class="v">${sum[1]}</div><div class="small muted">${sum[2]}</div></div>
    <h2>${title}</h2>${list.join('') || '<p class="muted">Chưa có</p>'}</div></aside>`;
}
function togglePanel() {
  const off = document.querySelector('.shell').classList.toggle('nopanel'); localStorage.setItem(KEY + '_nopanel', off ? '1' : '');
  // Vẽ lại hai hàng biểu đồ với số tuần mới
  const a = document.querySelector('.dash1>.card'), b = document.querySelector('.dash2'), box = document.createElement('div');
  box.innerHTML = dashTop(); if (a) a.replaceWith(box.querySelector('.dash1>.card'));
  box.innerHTML = dashCharts(); if (b) b.replaceWith(box.firstElementChild);
}
// Đường nhỏ + % thay đổi trong ô tổng tiền
function spark(P) {
  const v = P.map(p => p.val), hi = Math.max(...v), lo = Math.min(...v), y = x => 40 - (x - lo) / (hi - lo || 1) * 32, W = 130 / (v.length - 1);
  const d = v.map((x, i) => i ? `C${W * (i - .5)} ${y(v[i - 1])} ${W * (i - .5)} ${y(x)} ${W * i} ${y(x)}` : `M0 ${y(x)}`).join(''), pct = v[0] > 0 ? Math.round((v[v.length - 1] - v[0]) / v[0] * 100) : 0;
  return `<div class="spark"><svg viewBox="-4 0 142 48" width="142" height="48" aria-hidden="true"><path d="${d}" pathLength="1" fill="none" stroke="var(--${pct < 0 ? 'red' : 'sky'})" stroke-width="3" stroke-linecap="round"/><circle cx="130" cy="${y(v[v.length - 1])}" r="4.5" fill="var(--${pct < 0 ? 'red' : 'sky'})"/></svg><span class="${pct < 0 ? 'dn0' : ''}" title="So với ${v.length - 1} tuần trước">${pct > 0 ? '+' : ''}${pct}%</span></div>`;
}

// ---------- hàng tổng quan đầu mỗi mục (chỉ tính những gì người xem được phép thấy) ----------
// nums = [nhãn, giá trị, lệnh khi bấm?]; bars = [nhãn, giá trị, link?]; ring = [phần, tổng, nhãn phần, nhãn còn lại]
function secDash(nums, barTitle, bars, ringTitle, ring) {
  const B = bars.filter(b => b[1] > 0), cols = [
    `<div class="card nums">${nums.map(n => `<div class="${n[2] ? 'go' : ''}" ${n[2] ? `onclick="${n[2]}" title="Bấm để xem danh sách"` : ''}><b>${n[1]}</b><span>${n[0]}</span></div>`).join('')}</div>`,
    B.length ? `<div class="card"><h2>${barTitle}</h2>${hbars(B.map(b => [b[0], b[1], b[3] || String(b[1]), b[2]]))}</div>` : '',
    ring && ring[1] > 0 ? `<div class="card"><h2>${ringTitle}</h2>${donut(ring[0], ring[1], Math.round(ring[0] / ring[1] * 100) + '%', ring[4] || `${ring[0]}/${ring[1]}`)}<div class="legend"><span><i class="s1"></i>${ring[2]}</span><span><i class="s0"></i>${ring[3]}</span></div></div>` : ''].filter(Boolean);
  return `<div class="sdash n${cols.length}">${cols.join('')}</div>`;
}
const topBars = (L, n = 6) => L.sort((a, b) => b[1] - a[1]).slice(0, n);
function membersDash() {
  const U = DB.users.filter(u => u.role !== 'SA'), A = U.filter(u => u.status === 'active'), q = curQuarter(), dk = A.filter(u => qState(u, q) === 'dk').length, set = o => `Object.assign(UI.mem,${JSON.stringify(Object.assign({ ban: '', role: '', status: '', q: '', level: '', act: '' }, o)).replace(/"/g, "'")});render()`;
  return secDash([['Đang hoạt động', A.length, set({ status: 'active' })], ['Thành viên', A.filter(u => levelOf(u) !== 'CTV').length, set({ level: 'TV' })], ['Cộng tác viên', A.filter(u => levelOf(u) === 'CTV').length, set({ level: 'CTV' })], ['Tạm khóa', U.length - A.length, set({ status: 'suspended' })]],
    'Số người theo ban', topBars(BANS.map(b => [b.replace('Ban ', ''), A.filter(u => u.ban === b).length]), 7), 'Đăng ký ' + qLabel(q), [dk, A.length, 'Đã đăng ký', 'Chưa hoặc nghỉ']);
}
function campDash() {
  const now = Date.now(), ids = DB.campaigns.filter(termVisible).map(c => c.id), E = DB.events.filter(e => ids.includes(e.campaignId)), live = E.filter(e => e.status === 'open' && e.end > now), past = E.filter(e => e.end <= now);
  return secDash([['Chiến dịch đang mở', DB.campaigns.filter(c => ids.includes(c.id) && c.status === 'open').length], ['Sự kiện sắp / đang diễn ra', live.length], ['Lượt đăng ký', sumOf(E, e => e.regs.length)], ['Bạn đã tham gia', E.filter(e => attOf(e, ME.id)).length]],
    'Đăng ký theo sự kiện', topBars(E.map(e => [e.name, e.regs.length, '#events/' + e.id, e.maxParticipants ? `${e.regs.length}/${e.maxParticipants}` : String(e.regs.length)]), 5), 'Có mặt ở sự kiện đã xong', [sumOf(past, e => e.regs.filter(r => attOf(e, r.uid)).length), sumOf(past, e => e.regs.length), 'Có mặt', 'Vắng']);
}
function sponsorDash(vis) {
  const c = sumOf(vis, s => spSum(s, 'hien_kim')), k = sumOf(vis, s => spSum(s, 'khac')), n = st => vis.filter(s => s.status === st).length;
  return vis.length ? secDash([['Nhà tài trợ', vis.length], ['Đã tài trợ', n('da_tai_tro')], ['Đã cam kết', n('cam_ket')], ['Đang tìm hiểu', n('tiem_nang') + n('lien_he')]],
    'Đóng góp nhiều nhất', topBars(vis.map(s => [s.name, spSum(s), '#sponsors/' + s.id, compact(spSum(s))]), 5), 'Hiện kim và hiện vật', [c, c + k, 'Hiện kim', 'Hiện vật', compact(c + k)]) : '';
}
function requestDash(todo, mine, all) {
  const n = s => all.filter(r => r.status === s).length, done = n('da_duyet') + n('tu_choi'), by = {}; all.forEach(r => { by[rType(r).name] = (by[rType(r).name] || 0) + 1; });
  return all.length ? secDash([['Cần tôi duyệt', todo.length, "location.hash='#requests/todo'"], ['Đang chờ duyệt', n('cho_duyet')], ['Trả lại để sửa', n('tra_lai')], ['Của tôi', mine.length, "location.hash='#requests/mine'"]],
    'Theo loại đề xuất', topBars(Object.entries(by), 5), 'Đã có kết quả', [done, all.length, 'Đã xong', 'Còn chờ']) : '';
}
function kgbcDash() {
  const S = DB.spaces.filter(canSeeSpace), ids = S.map(s => s.id), R = DB.reports.filter(r => ids.includes(r.spaceId)), T = DB.tasks.filter(t => ids.includes(t.spaceId)), need = sumOf(T, t => t.uids.length), got = sumOf(T, t => t.uids.filter(u => !['none', 'sua'].includes(subState(t, u))).length);
  return S.length ? secDash([['KGBC xem được', S.length], ['Báo cáo 7 ngày qua', R.filter(r => r.at > Date.now() - 7 * 86400000).length], ['Phiếu đang mở', T.filter(t => t.status === 'open').length], ['Phiếu bạn cần nộp', myTasks().length]],
    'Báo cáo theo KGBC', topBars(S.map(s => [s.name, R.filter(r => r.spaceId === s.id).length, '#kgbc/' + s.id]), 5), 'Nộp phiếu công việc', [got, need, 'Đã nộp', 'Chưa nộp']) : '';
}
function complaintDash(L) {
  const n = s => L.filter(k => k.status === s).length, done = n('da_xac_nhan') + n('tu_choi');
  return L.length ? secDash([['Tất cả bạn xem được', L.length], ['Mới tiếp nhận', n('moi')], ['Đang trao đổi', n('dang_trao_doi')], ['Đã xử lý', done]],
    'Theo cấp xử lý', topBars(Object.entries(L.reduce((o, k) => { const b = k.level === 'ban' ? k.ban.replace('Ban ', '') : 'Vượt cấp: BTT'; o[b] = (o[b] || 0) + 1; return o; }, {})), 5), 'Tiến độ xử lý', [done, L.length, 'Đã xong', 'Đang mở']) : '';
}

// ---------- hình minh họa, họa tiết và hiệu ứng ----------
// Vòng cung và bàn tay lấy ý từ logo, vẽ mờ trên thẻ thành viên
const cardArt = () => `<svg class="cart" viewBox="0 0 360 220" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><g fill="none" stroke="#fff" stroke-opacity=".13"><circle cx="318" cy="150" r="58" stroke-width="16"/><circle cx="318" cy="150" r="96" stroke-width="10"/><circle cx="318" cy="150" r="132" stroke-width="5"/></g><path d="M196 230c6-46 40-62 74-76 26-10 46-8 60 6-30 4-46 14-56 34 36-8 66-22 92-54v96z" fill="#27a9e1" fill-opacity=".38"/></svg>`;
// Tập hồ sơ, tủ tài liệu, lá: vẽ tay bằng SVG
function docsArt() {
  const cab = (x, y, n) => `<g transform="translate(${x} ${y})"><path d="M0 9 17 0l17 9-17 9z" fill="#f1f9fe"/><path d="M0 9l17 9v${n * 21}L0 ${9 + n * 21}z" fill="#d5ebf7"/><path d="M34 9 17 18v${n * 21}l17-9z" fill="#b9ddf1"/>${Array.from({ length: n }, (_, i) => `<path d="M21 ${23 + i * 21}l9-5v9l-9 5z" fill="#dcf0fa"/><path d="M24 ${26 + i * 21}l3-1.6" stroke="#1772a3" stroke-width="1.6" stroke-linecap="round"/>`).join('')}</g>`;
  const ln = (x, y, w, c = '#a9d6ee') => `<path d="M${x} ${y}h${w}" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`;
  return `<svg class="docs" viewBox="0 0 210 132" aria-hidden="true"><ellipse cx="105" cy="118" rx="88" ry="10" fill="var(--track)" opacity=".6"/>${cab(4, 44, 3)}${cab(170, 56, 2)}
    <path d="M46 40l30-10v80l-30 10z" fill="#8fc8e6"/><path d="M53 36l30-10v82l-30 10z" fill="#1772a3"/><path d="M60 38l30-9v80l-30 9z" fill="#5fb4dc"/>
    <g class="s1a"><g transform="rotate(-9 110 50)"><rect x="82" y="8" width="56" height="78" rx="5" fill="#fff" stroke="#cfe6f4"/><path d="M91 20h14M98 20v15" stroke="#1772a3" stroke-width="4" stroke-linecap="round"/>${ln(112, 21, 17)}${ln(112, 30, 13)}${ln(91, 46, 38)}${ln(91, 55, 38)}${ln(91, 64, 26)}</g></g>
    <g class="s2a"><g transform="rotate(8 138 84)"><rect x="108" y="44" width="58" height="76" rx="5" fill="#fff" stroke="#c3e0f0"/><rect x="116" y="53" width="19" height="19" rx="4" fill="#27a9e1"/><path d="M120 66l4-5 3 3 4-6" stroke="#fff" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>${ln(141, 56, 16)}${ln(141, 65, 12, '#f13e39')}${ln(117, 82, 40)}${ln(117, 91, 40)}${ln(117, 100, 40)}${ln(117, 109, 24)}</g></g>
    <path d="M42 122c-9-5-14-14-13-25 11 3 17 11 15 25z" fill="#1772a3"/><path d="M43 122c0-9 5-15 13-18 1 9-3 16-13 18z" fill="#27a9e1"/><path d="M172 124c-1-12 5-20 16-24 3 12-3 22-16 24z" fill="#1772a3"/><path d="M171 124c-8-2-12-7-12-15 8 1 13 7 12 15z" fill="#27a9e1"/></svg>`;
}
// Vòng tròn lan ở chỗ bấm
document.addEventListener('pointerdown', e => {
  if (!e.target.closest('a,button,.stat.click,.me,.paycard')) return;
  const r = document.createElement('span'); r.className = 'tap'; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px';
  document.body.appendChild(r); setTimeout(() => r.remove(), 500);
});
VIEWS.dashboard.panel = dashPanel;
Object.assign(ICONS, { arrin: '<path d="M7 7l10 10M17 8.5V17H8.5"/>', arrout: '<path d="M7 17 17 7M8.5 7H17v8.5"/>', layout: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><path d="M14.5 4.5v15"/>' });
