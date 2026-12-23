// ===== Bán hàng gây quỹ: giá vốn trả về quỹ, lãi/lỗ chiến dịch, KPI, gây quỹ tập thể, bảng kho, phiếu bù =====

// ---------- Tiền bán hàng của chiến dịch ----------
// Quỹ chi hội · Bán hàng ứng tiền nhập hàng. Đơn gắn chiến dịch thì tiền thu vào túi của chiến dịch; tiền về tới đâu
// hệ thống tự chuyển phần giá vốn tương ứng trả lại quỹ bán hàng tới đó, chiến dịch giữ phần lãi.
const BH = 'quy:ban_hang';
const orderCost = o => o.items.reduce((s, i) => s + (i.cost || 0), 0);
const orderEntries = o => { const d = orderDebt(o), ids = d ? d.payments.map(p => p.id) : []; return DB.ledger.entries.filter(e => e.ref && (e.ref === o.id || ids.includes(e.ref))); };
const orderGot = o => orderEntries(o).filter(e => e.status === 'xac_nhan').reduce((s, e) => s + e.amount, 0);
const seesStock = (u = ME) => can('inventory.manage', u) || can('order.approve', u) || can('order.view_all', u);
function syncCogs() {
  let changed = false;
  DB.orders.forEach(o => {
    const total = orderTotal(o), cost = o.approval === 'tu_choi' ? 0 : orderCost(o), got = {}, done = {};
    orderEntries(o).filter(e => e.status === 'xac_nhan').forEach(e => { const p = potOfEntry(e); if (potGroup(p) === 'ct') got[p] = (got[p] || 0) + e.amount; });
    DB.transfers.filter(t => t.kind === 'gia_von' && t.orderId === o.id).forEach(t => { if (t.to === BH) done[t.from] = (done[t.from] || 0) + t.amount; else done[t.to] = (done[t.to] || 0) - t.amount; });
    [...new Set(Object.keys(got).concat(Object.keys(done)))].forEach(p => {
      const diff = (total > 0 ? Math.round(cost * Math.min(1, (got[p] || 0) / total)) : 0) - (done[p] || 0); if (!diff) return;
      DB.transfers.push({ id: nid('tf'), code: genCode(CODE.transfer, DB.transfers), kind: 'gia_von', auto: true, orderId: o.id, from: diff > 0 ? p : BH, to: diff > 0 ? BH : p, amount: Math.abs(diff), note: diff > 0 ? `Trả giá vốn đơn ${o.code}` : `Điều chỉnh lại giá vốn đơn ${o.code}`, uid: '', at: Date.now() });
      changed = true;
    });
  });
  if (changed) save();
}
// Đơn đổi chiến dịch: tiền đã thu đi theo đơn, giá vốn tự chuyển lại ở lần đồng bộ kế tiếp
function moveOrderCampaign(o, from) { orderEntries(o).forEach(e => { e.campaignId = o.campaignId; if (e.pot && e.pot === (from ? 'ct:' + from : BH)) e.pot = o.campaignId ? 'ct:' + o.campaignId : BH; }); }
// Đọc các dòng sản phẩm trong form đơn hàng / buổi gây quỹ; dòng để trống hoàn toàn thì bỏ qua
function readLines() {
  const m = {};
  for (let i = 0; i < ORDER_LINES; i++) {
    if (!document.getElementById('ol_r' + i)) continue;
    const pid = v('ol_p' + i), raw = v('ol_q' + i), q = Number(raw);
    if (!pid && !raw) continue;
    if (!pid) return { err: 'Có dòng đã nhập số lượng nhưng chưa chọn sản phẩm' };
    if (!(q > 0) || !Number.isInteger(q)) return { err: `Nhập số lượng cho "${pname(pid)}"` };
    m[pid] = (m[pid] || 0) + q;
  }
  return { items: Object.entries(m).map(([pid, qty]) => ({ pid, qty })) };
}

// ---------- Thu, chi, lãi / lỗ của một chiến dịch ----------
// Tạm tính = mọi đơn đã duyệt, cam kết và giao dịch chờ xác nhận. Thực tế = chỉ tiền đã về / đã chi và được xác nhận.
function campPL(cid) {
  const pot = 'ct:' + cid, led = DB.ledger.entries.filter(e => potOfEntry(e) === pot), sum = (f, ok) => led.filter(e => (!ok || e.status === 'xac_nhan') && f(e)).reduce((s, e) => s + e.amount, 0);
  const orders = DB.orders.filter(o => o.campaignId === cid && o.approval === 'da_duyet'), src = (...k) => e => e.type === 'thu' && k.includes(e.source || 'khac');
  const net = kind => DB.transfers.filter(t => t.kind === kind).reduce((s, t) => s + (t.from === pot ? t.amount : t.to === pot ? -t.amount : 0), 0);
  const pledge = DB.gifts.filter(g => g.kind === 'hien_kim' && g.campaignId === cid && ['cam_ket', 'cho'].includes(g.status)).reduce((s, g) => s + g.amount, 0);
  const other = e => e.type === 'thu' && !['ban_hang', 'tai_tro', 'gay_quy'].includes(e.source || 'khac');
  const thu = [['Bán hàng', orders.reduce((s, o) => s + orderTotal(o), 0), sum(src('ban_hang'), true)], ['Tài trợ hiện kim', sum(src('tai_tro')) + pledge, sum(src('tai_tro'), true)],
    ['Gây quỹ tập thể (ngoài bán hàng)', sum(src('gay_quy')), sum(src('gay_quy'), true)], ['Thu khác', sum(other), sum(other, true)]];
  const chi = [['Giá vốn hàng bán (trả Quỹ bán hàng)', orders.reduce((s, o) => s + orderCost(o), 0), net('gia_von')], ['Chi hoạt động', sum(e => e.type === 'chi'), sum(e => e.type === 'chi', true)], ['Bù mất hàng, thiếu tiền', net('bu'), net('bu')]];
  const tot = (L, i) => L.reduce((s, r) => s + r[i], 0), manual = DB.transfers.filter(t => !['gia_von', 'bu'].includes(t.kind));
  return { thu, chi, T: [tot(thu, 1), tot(thu, 2)], C: [tot(chi, 1), tot(chi, 2)], lai: [tot(thu, 1) - tot(chi, 1), tot(thu, 2) - tot(chi, 2)],
    vao: manual.filter(t => t.to === pot).reduce((s, t) => s + t.amount, 0), ra: manual.filter(t => t.from === pot).reduce((s, t) => s + t.amount, 0),
    chuaTra: orders.reduce((s, o) => s + Math.max(0, orderTotal(o) - orderGot(o)), 0), short: orders.filter(o => orderShort(o).length).length, orders: orders.length,
    waitV: DB.vouchers.filter(x => x.type === 'chi' && x.campaignId === cid && x.status === 'cho_duyet').reduce((s, x) => s + x.amount, 0) };
}
function campFinance(cid) {
  const S = potStats(), ct = S['ct:' + cid] || Z();
  const tg = DB.events.filter(e => e.campaignId === cid && (e.fee > 0 || S['tg:' + e.id])).map(e => ({ e, s: S['tg:' + e.id] || Z(), n: feePayers(e.id) }));
  return { ct, tg, tgSum: sumStats(tg.map(x => x.s)), pl: campPL(cid) };
}
const laiHtml = n => `<b style="color:var(--${n < 0 ? 'bad' : 'ok'})">${n < 0 ? '−' : ''}${money(Math.abs(n))}</b>`;
function campFinanceHtml(c) {
  const f = campFinance(c.id), p = f.pl, bt = canTransfer(), row = r => r[1] || r[2] ? `<tr><td>${r[0]}</td><td class="r">${money(r[1])}</td><td class="r">${money(r[2])}</td></tr>` : '';
  const gay = p.T[1] - p.chi[0][2], goalPct = c.fundGoal ? Math.round(gay / c.fundGoal * 100) : 0;
  return `<table class="t small pl"><tr><th></th><th class="r">Tạm tính</th><th class="r">Thực tế</th></tr>
      <tr class="grp"><td colspan="3">Thu</td></tr>${p.thu.map(row).join('')}<tr><td><b>Tổng thu</b></td><td class="r"><b>${money(p.T[0])}</b></td><td class="r"><b>${money(p.T[1])}</b></td></tr>
      <tr class="grp"><td colspan="3">Chi</td></tr>${p.chi.map(row).join('')}<tr><td><b>Tổng chi</b></td><td class="r"><b>${money(p.C[0])}</b></td><td class="r"><b>${money(p.C[1])}</b></td></tr>
      <tr class="lai"><td><b>${p.lai[1] < 0 ? 'Lỗ' : 'Lãi'}</b></td><td class="r">${laiHtml(p.lai[0])}</td><td class="r">${laiHtml(p.lai[1])}</td></tr></table>
    <p class="small muted">Tạm tính gồm mọi đơn đã duyệt, tài trợ cam kết và giao dịch chờ xác nhận. Thực tế chỉ tính tiền đã xác nhận.${p.chuaTra ? ` Tiền hàng chưa về: <b>${money(p.chuaTra)}</b>.` : ''}${p.waitV ? ` Phiếu chi đang chờ duyệt: ${money(p.waitV)}.` : ''}${p.short ? ` ${p.short} đơn còn thiếu hàng nên giá vốn tạm tính chưa đủ.` : ''}</p>
    ${c.fundGoal ? `<p class="small">Mục tiêu gây quỹ <b>${money(c.fundGoal)}</b> · đạt <b>${goalPct}%</b> (thực thu trừ giá vốn: ${money(gay)})</p><div class="quota"><div style="width:${Math.max(0, Math.min(100, goalPct))}%;background:var(--pri)"></div></div>` : ''}
    <h3>Tiền đang giữ của chiến dịch</h3><table class="t small pl"><tr><td>Lãi / lỗ thực tế</td><td class="r">${laiHtml(p.lai[1])}</td></tr><tr><td>Được quỹ cấp / chuyển vào</td><td class="r">+${money(p.vao)}</td></tr><tr><td>Chuyển về quỹ / sang túi khác</td><td class="r">−${money(p.ra)}</td></tr><tr><td><b>Còn lại</b></td><td class="r">${laiHtml(f.ct.bal)}</td></tr></table>
    <div class="row" style="gap:6px;margin:10px 0">${bt ? `${f.ct.bal > 0 ? tfBtn('Chuyển dư về quỹ', 'ct:' + c.id, 'quy:du_ct', f.ct.bal, 'Quyết toán: chuyển dư kinh phí ' + c.name + ' về quỹ') : ''}${tfBtn(f.ct.bal < 0 ? 'Lấy quỹ bù thiếu' : 'Cấp thêm kinh phí', '', 'ct:' + c.id, f.ct.bal < 0 ? -f.ct.bal : '', 'Cấp kinh phí cho ' + c.name)}` : ''}<a class="btn sm" href="#finance/pot/ct:${c.id}">Xem từng khoản</a></div>
    <h3>Tiền tham gia của TNV <span class="small muted">(tách riêng, không tính vào lãi / lỗ)</span></h3>
    ${f.tg.length ? `<div class="tw"><table class="t small"><tr><th>Sự kiện</th><th>Thu</th><th>Chi</th><th>Chuyển ±</th><th>Còn</th></tr>${f.tg.map(x => `<tr><td><a href="#events/${x.e.id}">${esc(x.e.name)}</a><div class="muted">${x.n.all} người đã đóng${x.n.guest ? ` · ${x.n.guest} TNV ngoài` : ''}</div>
      ${bt && x.s.bal > 0 ? `<div class="row" style="gap:6px;margin-top:4px">${tfBtn('Sung quỹ', 'tg:' + x.e.id, 'quy:du_tg', x.s.bal, 'Sung quỹ phần dư tiền tham gia ' + x.e.name)}${tfBtn('Bù sang kinh phí CT', 'tg:' + x.e.id, 'ct:' + c.id, x.s.bal, 'Bù kinh phí chương trình từ tiền tham gia ' + x.e.name)}</div>` : ''}
      ${bt && x.s.bal < 0 ? `<div style="margin-top:4px">${tfBtn('Bù thiếu', '', 'tg:' + x.e.id, -x.s.bal, 'Bù thiếu tiền tham gia ' + x.e.name)}</div>` : ''}</td>
      <td>${money(x.s.thu)}</td><td>${money(x.s.chi)}</td><td>${money(x.s.vao - x.s.ra)}</td><td><b>${money(x.s.bal)}</b></td></tr>`).join('')}</table></div>` : '<p class="small muted">Chưa có sự kiện thu tiền tham gia.</p>'}
    <p class="small muted">Chỉ người được xem tiền thấy mục này.</p>`;
}
UI.rep = { ban: '', mode: 'camp' };
function finReport() {
  const mode = UI.rep.mode, ban = UI.rep.ban;
  const head = `<div class="filters"><select onchange="UI.rep.mode=this.value;render()">${opts([['camp', 'Lãi / lỗ theo chiến dịch (cả khóa)'], ['ban', 'Chi theo ban']], mode)}</select>
    ${mode === 'ban' ? `<select onchange="UI.rep.ban=this.value;render()"><option value="">Mọi ban</option>${opts(BANS, ban)}</select>` : ''}</div>`;
  if (mode === 'camp') {
    const rows = DB.campaigns.filter(c => c.term === DB.term).map(c => [c, campFinance(c.id)]), S = potStats(), sm = fn => rows.reduce((s, [, f]) => s + fn(f), 0);
    const cells = g => `<td>${money(g(f => f.pl.T[1]))}</td><td>${money(g(f => f.pl.C[1]))}</td><td>${laiHtml(g(f => f.pl.lai[1]))}</td><td>${laiHtml(g(f => f.pl.lai[0]))}</td><td>${money(g(f => f.pl.chuaTra))}</td><td>${money(g(f => f.pl.vao))}</td><td>${money(g(f => f.pl.ra))}</td><td><b>${money(g(f => f.ct.bal))}</b></td><td>${money(g(f => f.tgSum.bal))}</td>`;
    return head + `<p class="small muted">Thu, chi và lãi / lỗ thực tế chỉ tính tiền đã xác nhận. Tiền quỹ cấp cho chiến dịch không tính là thu. Tiền tham gia của TNV tách riêng, không tính vào lãi / lỗ.</p>
      <div class="tw"><table class="t"><tr><th>Chiến dịch</th><th>Thu thực tế</th><th>Chi thực tế</th><th>Lãi / lỗ thực tế</th><th>Lãi / lỗ tạm tính</th><th>Tiền hàng chưa về</th><th>Quỹ cấp vào</th><th>Chuyển đi</th><th>Còn giữ</th><th>Tiền tham gia TNV còn</th></tr>
      ${rows.map(([c, f]) => `<tr><td style="min-width:180px"><a href="#campaigns/${c.id}">${esc(c.name)}</a><div class="small muted">${c.code}</div></td>${cells(fn => fn(f))}</tr>`).join('')}
      <tr class="grp"><td>Cả khóa ${esc(DB.term)}</td>${cells(sm)}</tr></table></div>
      <div class="grid g3" style="margin-top:14px">${statTile('Quỹ chi hội', money(fundTotal(S)), `quỹ TNV đóng ${money(potBal('quy:tnv', S))}`, "location.hash='#finance/pots'")}${statTile('Chiến dịch đang giữ', money(sm(f => f.ct.bal)))}${statTile('Tiền tham gia TNV còn', money(sm(f => f.tgSum.bal)))}</div>`;
  }
  const ok = DB.vouchers.filter(x => x.term === DB.term && vApproved(x) && (!ban || x.ban === ban));
  const byBan = BANS.map(b => [b, ok.filter(x => x.ban === b && x.type === 'chi').reduce((s, x) => s + x.amount, 0)]).filter(r => r[1] > 0 || !ban);
  return head + `<div class="card"><h2>Chi đã duyệt theo ban · khóa ${esc(DB.term)}</h2>${hbars(byBan.map(r => [r[0], r[1], money(r[1])]))}</div>`;
}

// ---------- KPI bán hàng theo đợt ----------
// DB.kpis: {campaignId, name, from, to, base, uids, targets{uid: số tiền}}. Doanh số tính đơn đã duyệt của chiến dịch trong khoảng ngày.
// Buổi gây quỹ tập thể trừ thẳng vào chỉ tiêu của người có mặt.
const canKpi = () => can('kpi.manage');
const kpiSeeAll = () => canKpi() || can('order.view_all');
const kpiOf = id => DB.kpis.find(k => k.id === id);
const kpiVisible = k => kpiSeeAll() || k.uids.includes(ME.id) || (isLeader() && k.uids.some(id => (user(id) || {}).ban === ME.ban));
function sesShares(s) {
  const total = sesTotal(s), fixed = s.people.filter(p => p.adj !== null && p.adj !== undefined), free = s.people.filter(p => !fixed.includes(p));
  const rest = Math.max(0, total - fixed.reduce((a, p) => a + p.adj, 0)), base = free.length ? Math.floor(rest / free.length) : 0, odd = free.length ? rest - base * free.length : 0, R = {};
  fixed.forEach(p => R[p.uid] = p.adj); free.forEach((p, i) => R[p.uid] = base + (i < odd ? 1 : 0)); return R;
}
const kpiCut = (k, uid) => DB.sessions.filter(s => s.kpiId === k.id).reduce((a, s) => a + (sesShares(s)[uid] || 0), 0);
function kpiRow(k, uid) {
  const os = DB.orders.filter(o => !o.sessionId && o.seller === uid && o.campaignId === k.campaignId && o.approval === 'da_duyet' && o.at >= k.from && o.at <= k.to);
  const base = k.targets[uid] || 0, cut = kpiCut(k, uid), need = Math.max(0, base - cut), sold = os.reduce((s, o) => s + orderTotal(o), 0);
  return { uid, base, cut, need, sold, got: os.reduce((s, o) => s + orderGot(o), 0), n: os.length, ok: sold >= need };
}
const kpiRows = k => k.uids.filter(id => user(id)).map(id => kpiRow(k, id));
const kpiState = k => Date.now() < k.from ? tag('Sắp tới') : Date.now() > k.to ? tag('Đã hết đợt') : tag('Đang chạy', 'ok');
const pctBar = (a, b) => `<div class="quota" style="min-width:90px"><div style="width:${b > 0 ? Math.min(100, a / b * 100) : 100}%;background:var(--${a >= b ? 'ok' : 'pri'})"></div></div>`;
// Chia lại theo kết quả đợt trước, tính trong từng ban và giữ nguyên tổng của ban: ai vượt nhiều thì nhẹ hơn, ai thiếu thì nặng hơn
function kpiSplit(uids, base, prev, pct) {
  const T = {}; uids.forEach(id => T[id] = base); if (!prev) return T;
  BANS.forEach(b => {
    const ids = uids.filter(id => user(id).ban === b); if (ids.length < 2) return;
    const ex = ids.map(id => { if (!prev.uids.includes(id)) return null; const r = kpiRow(prev, id); return r.sold - r.need; }), known = ex.filter(x => x !== null); if (!known.length) return;
    const avg = known.reduce((s, x) => s + x, 0) / known.length;
    ids.forEach((id, i) => T[id] = Math.max(0, Math.round((base - ((ex[i] === null ? avg : ex[i]) - avg) * pct / 100) / 1000) * 1000));
    let diff = base * ids.length - ids.reduce((s, id) => s + T[id], 0);
    ids.slice().sort((x, y) => T[y] - T[x]).forEach(id => { if (!diff) return; const d = Math.max(-T[id], diff); T[id] += d; diff -= d; });
  });
  return T;
}
function kpiForm(id, cid) {
  if (!canKpi()) return toast('Bạn không có quyền giao KPI');
  const k = id ? kpiOf(id) : null, pool = colMembers().filter(u => qActive(u) || (k && k.uids.includes(u.id)));
  modal(k ? 'Sửa ' + esc(k.name) : 'Giao KPI bán hàng', `<div class="grid g2"><div><label>Chiến dịch</label><select id="kf_c" ${k ? 'disabled' : ''}>${opts(campOpts(), k ? k.campaignId : cid || '')}</select></div><div><label>Tên đợt</label><input id="kf_n" value="${esc(k ? k.name : 'Đợt ' + (DB.kpis.filter(x => !cid || x.campaignId === cid).length + 1))}"></div>
    <div><label>Từ ngày</label><input id="kf_f" type="date" value="${toDay(k ? k.from : Date.now())}"></div><div><label>Đến ngày</label><input id="kf_t" type="date" value="${toDay(k ? k.to : Date.now() + 14 * DAY)}"></div>
    <div><label>Chỉ tiêu mỗi người (đ)</label><input id="kf_b" type="number" min="0" step="10000" value="${k ? k.base : 200000}"></div>
    <div><label>Điều chỉnh theo kết quả đợt trước</label><select id="kf_p" onchange="document.getElementById('kf_pw').style.display=this.value?'':'none'"><option value="">Không, chia đều</option>${opts(DB.kpis.filter(x => x.id !== id).map(x => [x.id, `${x.name} · ${campName(x.campaignId)}`]))}</select></div></div>
    <div id="kf_pw" style="display:none"><label>Mức điều chỉnh (% phần vượt / thiếu so với trung bình của ban)</label><input id="kf_pc" type="number" min="0" max="100" value="10" style="max-width:140px"><p class="small muted">Tổng của ban vẫn bằng chỉ tiêu × số người; chỉ chia lại giữa các bạn trong ban.</p></div>
    ${k ? chk('kf_re', false, 'Đặt lại chỉ tiêu cho mọi người (bỏ các chỉnh sửa riêng)') : ''}
    <label>Ai nhận KPI <span class="muted">(chỉ gồm người đăng ký hoạt động ở Chi hội quý này)</span></label>${colPicker(k ? k.uids : [], [], [], pool)}`,
    [{ label: k ? 'Lưu' : 'Giao KPI và thông báo', run() {
      const uids = koSel(), base = Number(v('kf_b')), from = dayStart(new Date(v('kf_f') + 'T00:00')), to = dayStart(new Date(v('kf_t') + 'T00:00')) + DAY - 1;
      if (!v('kf_n') || !(base > 0)) { toast('Cần tên đợt và chỉ tiêu'); return false; } if (!(to > from)) { toast('Ngày kết thúc phải sau ngày bắt đầu'); return false; } if (!uids.length) { toast('Chọn ít nhất một người'); return false; }
      if (!k && !v('kf_c')) { toast('Chọn chiến dịch'); return false; }
      const T = kpiSplit(uids, base, v('kf_p') ? kpiOf(v('kf_p')) : null, Number(v('kf_pc')) || 0);
      const say = (x, id) => notify([id], `KPI ${x.name} (${campName(x.campaignId)}): ${money(x.targets[id])}, từ ${fd(x.from)} đến ${fd(x.to)}`, 'shop/k/' + x.id);
      if (k) {
        const old = k.targets, targets = {}; uids.forEach(id => targets[id] = v('kf_re') || !(id in old) ? T[id] : old[id]);
        Object.assign(k, { name: v('kf_n'), from, to, base, uids, targets }); uids.filter(id => old[id] !== targets[id]).forEach(id => say(k, id)); audit('Sửa KPI', `${k.code} ${k.name}`); return;
      }
      const n = { id: nid('kp'), code: genCode(CODE.kpi, DB.kpis), campaignId: v('kf_c'), name: v('kf_n'), from, to, base, uids, targets: T, creator: ME.id, at: Date.now(), term: DB.term };
      DB.kpis.push(n); uids.forEach(id => say(n, id)); audit('Giao KPI', `${n.code} ${n.name} · ${campName(n.campaignId)} · ${uids.length} người`); location.hash = '#shop/k/' + n.id;
    } }], true); koCount();
}
function kpiEdit(kid, uid) {
  const k = kpiOf(kid);
  modal('Chỉnh chỉ tiêu: ' + esc(uname(uid)), `<label>Chỉ tiêu ${esc(k.name)} (đ, 0 = miễn)</label><input id="ke_t" type="number" min="0" step="1000" value="${k.targets[uid] || 0}"><label>Lý do</label><input id="ke_n" placeholder="VD: đợt 1 vượt nhiều">`,
    [{ label: 'Lưu', run() { const t = Number(v('ke_t')); if (!(t >= 0) || v('ke_t') === '') { toast('Nhập chỉ tiêu'); return false; } const old = k.targets[uid] || 0; k.targets[uid] = t; audit('Chỉnh KPI', `${k.name} ${uname(uid)}: ${money(old)} → ${money(t)}${v('ke_n') ? ' · ' + v('ke_n') : ''}`); notify([uid], `Chỉ tiêu ${k.name} của bạn đổi từ ${money(old)} thành ${money(t)}${v('ke_n') ? ': ' + v('ke_n') : ''}`, 'shop/k/' + kid); } }]);
}
function kpiDelete(id) { const k = kpiOf(id); if (DB.sessions.some(s => s.kpiId === id)) return toast('Đợt này đang có buổi gây quỹ tập thể gắn vào, gỡ ra trước'); confirmDelete('đợt KPI "' + esc(k.name) + '"', () => { DB.kpis = DB.kpis.filter(x => x.id !== id); audit('Xóa KPI', k.name); location.hash = '#shop/kpi'; }); }
function kpiMineHtml(k) {
  const r = kpiRow(k, ME.id);
  return `<div class="card"><div class="row between"><h2 style="margin:0"><a href="#shop/k/${k.id}">${esc(k.name)}</a></h2>${kpiState(k)}</div><div class="small muted">${esc(campName(k.campaignId))} · ${fd(k.from)} đến ${fd(k.to)}</div>
    <div class="big-num">${money(r.sold)} <span class="muted">/ ${money(r.need)}</span></div>${pctBar(r.sold, r.need)}
    <p class="small" style="margin-bottom:0">${r.ok ? tag('Đã đạt', 'ok') : `Còn thiếu <b>${money(r.need - r.sold)}</b>`} · đã nộp tiền ${money(r.got)}${r.cut ? `<br>Chỉ tiêu gốc ${money(r.base)}, đã trừ ${money(r.cut)} nhờ gây quỹ tập thể` : ''}</p></div>`;
}
function shopKpi() {
  const L = DB.kpis.filter(k => termVisible(k) && kpiVisible(k)).sort((a, b) => b.from - a.from), mine = L.filter(k => k.uids.includes(ME.id)), many = kpiSeeAll() || isLeader(), ss = DB.sessions.filter(sesVisible).sort((a, b) => b.at - a.at);
  return `<div class="row between" style="margin-bottom:12px"><p class="small muted" style="margin:0;max-width:640px">Doanh số tính trên đơn đã duyệt thuộc chiến dịch, tạo trong đợt. Tham gia buổi gây quỹ tập thể thì được trừ vào chỉ tiêu.</p>${canKpi() ? `<div class="row"><button class="btn" onclick="sessionForm()">${icon('plus', 15)} Buổi gây quỹ tập thể</button><button class="btn pri" onclick="kpiForm()">${icon('plus', 15)} Giao KPI</button></div>` : ''}</div>
    ${mine.length ? `<h2>KPI của tôi</h2><div class="grid g3">${mine.map(kpiMineHtml).join('')}</div>` : many ? '' : '<div class="card"><p class="muted">Bạn chưa được giao KPI nào.</p></div>'}
    ${many ? `<h2>Các đợt KPI</h2><div class="tw"><table class="t"><tr><th>Đợt</th><th>Chiến dịch</th><th>Thời gian</th><th>Số người</th><th>Đã bán / chỉ tiêu</th><th>Đạt</th></tr>${L.map(k => { const R = kpiRows(k).filter(r => kpiSeeAll() || user(r.uid).ban === ME.ban), a = R.reduce((s, r) => s + r.sold, 0), b = R.reduce((s, r) => s + r.need, 0); return `<tr><td><a href="#shop/k/${k.id}"><b>${esc(k.name)}</b></a> ${kpiState(k)}</td><td>${esc(campName(k.campaignId))}</td><td>${fd(k.from)} đến ${fd(k.to)}</td><td>${R.length}</td><td>${money(a)} / ${money(b)}${pctBar(a, b)}</td><td>${R.filter(r => r.ok).length}/${R.length}</td></tr>`; }).join('') || '<tr><td colspan="6" class="muted">Chưa có đợt nào</td></tr>'}</table></div>` : ''}
    <h2 style="margin-top:20px">Buổi gây quỹ tập thể</h2><div class="tw"><table class="t"><tr><th>Buổi</th><th>Ngày</th><th>Số tiền</th><th>Người tham gia</th><th>Trừ vào</th><th>Phần của bạn</th></tr>${ss.map(s => { const sh = sesShares(s)[ME.id]; return `<tr><td><a href="#shop/s/${s.id}"><b>${esc(s.name)}</b></a><div class="small muted">${s.code} · ${SES_TYPES[s.type]}</div></td><td>${fd(s.at)}</td><td><b>${money(sesTotal(s))}</b></td><td>${s.people.length}</td><td>${s.kpiId ? esc(kpiOf(s.kpiId).name) : '—'}</td><td>${sh ? '−' + money(sh) : '—'}</td></tr>`; }).join('') || '<tr><td colspan="6" class="muted">Chưa có buổi nào</td></tr>'}</table></div>`;
}
UI.kp = { ban: '', level: '', st: '' };
function kpiDetail(k) {
  const all = kpiSeeAll(), f = UI.kp, R0 = kpiRows(k).filter(r => all || r.uid === ME.id || (isLeader() && user(r.uid).ban === ME.ban));
  const R = R0.filter(r => (!f.ban || user(r.uid).ban === f.ban) && (!f.level || levelOf(user(r.uid)) === f.level) && (!f.st || (f.st === 'ok') === r.ok));
  const sum = (L, x) => L.reduce((s, r) => s + r[x], 0), many = all || isLeader(), ses = DB.sessions.filter(s => s.kpiId === k.id && sesVisible(s));
  return `<a class="back" href="#shop/kpi">KPI</a><div class="row between" style="margin-top:8px"><div><h1>${esc(k.name)} ${kpiState(k)}</h1><p class="sub">${esc(campName(k.campaignId))} · ${fd(k.from)} đến ${fd(k.to)} · mức chung ${money(k.base)}/người</p></div>${canKpi() ? `<div class="row"><button class="btn" onclick="kpiRemind('${k.id}')">Nhắc người chưa đạt</button><button class="btn" onclick="kpiForm('${k.id}')">${icon('edit', 14)} Sửa / thêm người</button><button class="btn bad" onclick="kpiDelete('${k.id}')">Xóa</button></div>` : ''}</div>
    ${k.uids.includes(ME.id) ? kpiMineHtml(k) : ''}
    ${many ? `<div class="grid g4" style="margin-bottom:14px">${statTile('Đã bán', money(sum(R0, 'sold')), `trên chỉ tiêu ${money(sum(R0, 'need'))}`)}${statTile('Tiền đã về', money(sum(R0, 'got')), 'đã xác nhận', '', 'ok')}${statTile('Đã đạt', `${R0.filter(r => r.ok).length}/${R0.length}`, 'người')}${statTile('Trừ nhờ gây quỹ tập thể', money(sum(R0, 'cut')), ses.length + ' buổi')}</div>
    <div class="card"><h2>Theo ban</h2><div class="tw"><table class="t"><tr><th>Ban</th><th>Số người</th><th>Chỉ tiêu</th><th>Đã bán</th><th>Tiến độ</th></tr>${BANS.map(b => [b, R0.filter(r => user(r.uid).ban === b)]).filter(x => x[1].length).map(([b, L]) => `<tr><td>${esc(b)}</td><td>${L.length}</td><td>${money(sum(L, 'need'))}</td><td>${money(sum(L, 'sold'))}</td><td>${pctBar(sum(L, 'sold'), sum(L, 'need'))}</td></tr>`).join('')}</table></div></div>
    <div class="filters">${all ? `<select onchange="UI.kp.ban=this.value;render()"><option value="">Mọi ban</option>${opts(BANS, f.ban)}</select>` : ''}${levelSelect(f.level, 'UI.kp.level=this.value;render()')}<select onchange="UI.kp.st=this.value;render()">${opts([['', 'Đạt và chưa đạt'], ['ok', 'Đã đạt'], ['no', 'Chưa đạt']], f.st)}</select></div>
    <div class="tw"><table class="t"><tr><th>Người bán</th><th>Cấp bậc</th><th>Chỉ tiêu gốc</th><th>Trừ gây quỹ tập thể</th><th>Còn phải đạt</th><th>Đã bán</th><th>Tiền đã về</th><th>Kết quả</th>${canKpi() ? '<th></th>' : ''}</tr>
    ${R.sort((a, b) => a.sold / (a.need || 1) - b.sold / (b.need || 1)).map(r => `<tr><td>${esc(uname(r.uid))}<div class="small muted">${esc(user(r.uid).ban)}</div></td><td>${levelTag(user(r.uid))}</td><td>${money(r.base)}</td><td>${r.cut ? '−' + money(r.cut) : '—'}</td><td><b>${money(r.need)}</b></td><td>${money(r.sold)}<div class="small muted">${r.n} đơn</div></td><td>${money(r.got)}</td><td>${r.ok ? tag('Đạt', 'ok') : tag('Thiếu ' + money(r.need - r.sold), 'warn')}${pctBar(r.sold, r.need)}</td>${canKpi() ? `<td><button class="btn sm" onclick="kpiEdit('${k.id}','${r.uid}')">Chỉnh</button></td>` : ''}</tr>`).join('') || '<tr><td colspan="9" class="muted">Không có ai trong bộ lọc này</td></tr>'}</table></div>` : ''}`;
}
function kpiRemind(id) { const k = kpiOf(id), L = kpiRows(k).filter(r => !r.ok); L.forEach(r => notify([r.uid], `Nhắc KPI ${k.name}: bạn còn thiếu ${money(r.need - r.sold)}, hạn ${fd(k.to)}`, 'shop/k/' + id)); audit('Nhắc KPI', `${k.name}: ${L.length} người`); save(); toast(`Đã nhắc ${L.length} người`); }
function kpiCampCard(c) {
  if (!modOk('shop')) return '';
  const L = DB.kpis.filter(k => k.campaignId === c.id && kpiVisible(k)).sort((a, b) => a.from - b.from); if (!L.length && !canKpi()) return '';
  return `<div class="card"><div class="row between"><h2 style="margin:0">KPI bán hàng</h2>${canKpi() && c.status === 'open' ? `<button class="btn sm" onclick="kpiForm('','${c.id}')">${icon('plus', 14)} Giao KPI</button>` : ''}</div>
    ${L.map(k => { const all = kpiSeeAll(), R = all ? kpiRows(k) : [], r = all ? { sold: R.reduce((s, x) => s + x.sold, 0), need: R.reduce((s, x) => s + x.need, 0) } : k.uids.includes(ME.id) ? kpiRow(k, ME.id) : null; return `<div class="small" style="margin-top:12px"><div class="row between"><a href="#shop/k/${k.id}"><b>${esc(k.name)}</b></a>${kpiState(k)}</div>${r ? `<div>${all ? '' : 'Của bạn: '}${money(r.sold)} / ${money(r.need)}</div>${pctBar(r.sold, r.need)}` : ''}</div>`; }).join('') || '<p class="small muted">Chưa giao KPI.</p>'}</div>`;
}

// ---------- Buổi gây quỹ tập thể ----------
// Hàng bán tại buổi ghi thành một đơn riêng (o.sessionId) để trừ kho và tính giá vốn; tiền khác thu tại buổi ghi thu riêng.
const SES_TYPES = { truc_tiep: 'Bán trực tiếp', livestream: 'Livestream' };
const sesOf = id => DB.sessions.find(s => s.id === id);
const sesOrder = s => DB.orders.find(o => o.sessionId === s.id);
const sesTotal = s => (sesOrder(s) ? orderTotal(sesOrder(s)) : 0) + (s.other || 0);
const sesVisible = s => canKpi() || s.people.some(p => p.uid === ME.id);
const sesEntries = s => { const o = sesOrder(s); return DB.ledger.entries.filter(e => e.ref === 'ss:' + s.id || (o && e.ref === o.id)); };
const sesLocked = s => sesEntries(s).some(e => e.status === 'xac_nhan');
const eventPeople = e => e.regs.filter(r => !r.guest && user(r.uid) && user(r.uid).role !== 'SA').map(r => r.uid);
const sellerKey = o => o.sessionId ? '#ss' : o.seller;
function sessionForm(sid, eid) {
  if (!canKpi()) return toast('Cần quyền lập buổi gây quỹ tập thể (Ban Tài chính, Ban Hậu cần)');
  const s = sid ? sesOf(sid) : null, o = s && sesOrder(s), lock = s && sesLocked(s), evs = DB.events.filter(e => e.term === DB.term && (e.fundraise || (s && e.id === s.eventId)));
  if (!evs.length) return toast('Chưa có sự kiện nào được đánh dấu là sự kiện gây quỹ tập thể');
  const lines = o ? o.items : [{}]; ORDER_LINES = lines.length; ORDER_EDIT = o;
  modal(s ? 'Sửa ' + esc(s.name) : 'Lập buổi gây quỹ tập thể', `<div class="grid g2"><div><label>Sự kiện (lấy danh sách người đăng ký)</label><select id="ss_e" onchange="ssKpis()" ${s ? 'disabled' : ''}>${opts(evs.map(e => [e.id, `${e.name} (${fd(e.start)})`]), s ? s.eventId : eid)}</select></div><div><label>Trừ vào đợt KPI</label><select id="ss_k"></select></div>
    <div><label>Tên buổi</label><input id="ss_n" value="${esc(s ? s.name : '')}" placeholder="Để trống thì lấy tên sự kiện"></div><div><label>Hình thức</label><select id="ss_t">${opts(Object.entries(SES_TYPES), s ? s.type : 'truc_tiep')}</select></div></div>
    ${lock ? '<div class="note small">Tiền của buổi này đã được xác nhận vào sổ quỹ nên không sửa hàng và số tiền được nữa. Vẫn sửa được người tham gia và mức trừ KPI.</div>' : `<label>Hàng bán tại buổi (trừ vào kho)</label><div id="of_lines">${lines.map((l, i) => orderLine(i, l, o)).join('')}</div><a onclick="addOrderLine()">${icon('plus', 14)} Thêm sản phẩm</a>
    <div class="grid g2" style="margin-top:6px"><div><label>Tiền khác thu tại buổi (đ)</label><input id="ss_o" type="number" min="0" step="1000" oninput="orderSum()" value="${s ? s.other || '' : ''}" placeholder="VD: hát rong, quyên góp"></div><div><label>Hình thức nhận tiền</label><select id="ss_m">${opts([['tien_mat', 'Tiền mặt'], ['ngan_hang', 'Chuyển khoản']], s ? s.method : 'tien_mat')}</select></div></div>
    <div class="ototal"><span>Tổng tiền của buổi<small id="of_cnt"></small></span><b id="of_total"></b></div>`}
    ${s ? '' : '<p class="small muted">Lập xong, tiền chờ Ban Tài chính xác nhận trong sổ quỹ. Tổng tiền chia đều cho mọi người đã đăng ký; mở trang của buổi để bỏ người không đến hoặc chỉnh riêng từng người.</p>'}`,
    [{ label: s ? 'Lưu' : 'Lập buổi', run() {
      const e = evt(s ? s.eventId : v('ss_e')), kpiId = v('ss_k'), name = v('ss_n') || e.name, type = v('ss_t');
      const before = s ? sesShares(s) : {};
      if (lock) { Object.assign(s, { kpiId, name, type }); sesNotify(s, before); audit('Sửa buổi gây quỹ', s.name); return; }
      const rl = readLines(), other = Number(v('ss_o')) || 0; if (rl.err) { toast(rl.err); return false; }
      if (!rl.items.length && !(other > 0)) { toast('Nhập hàng đã bán hoặc số tiền thu được'); return false; }
      if (other < 0) { toast('Số tiền không hợp lệ'); return false; }
      if (o) restoreStock(o);
      const need = sumLines(rl.items.flatMap(i => explode(i.pid, i.qty))), miss = need.find(l => stockOf(product(l.pid)) < l.qty);
      if (miss) { const left = stockOf(product(miss.pid)); if (o) o.items.forEach(i => Object.assign(i, consume(i.pid, i.qty))); toast(`Kho chỉ còn ${left} ${pname(miss.pid)}, kiểm tra lại số đã bán`); return false; }
      const fixed = s ? s.people.reduce((a, p) => a + (p.adj || 0), 0) : 0, total = rl.items.reduce((a, i) => a + ((o && (o.items.find(x => x.pid === i.pid) || {}).price) || product(i.pid).price) * i.qty, 0) + other;
      if (fixed > total) { if (o) o.items.forEach(i => Object.assign(i, consume(i.pid, i.qty))); toast('Tổng tiền mới nhỏ hơn phần đã chỉnh riêng cho từng người'); return false; }
      const x = s || { id: nid('ss'), code: genCode(CODE.session, DB.sessions), eventId: e.id, campaignId: e.campaignId, at: Math.min(e.start, Date.now()), people: eventPeople(e).map(uid => ({ uid, adj: null })), creator: ME.id, term: DB.term, log: [] };
      Object.assign(x, { kpiId, name, type, other, method: v('ss_m') });
      DB.ledger.entries = DB.ledger.entries.filter(y => !(y.status === 'cho' && (y.ref === 'ss:' + x.id || (o && y.ref === o.id))));
      const items = rl.items.map(i => { const old = o && o.items.find(y => y.pid === i.pid), r = consume(i.pid, i.qty); return { pid: i.pid, qty: i.qty, price: old ? old.price : product(i.pid).price, cost: r.cost, alloc: r.alloc, short: [] }; });
      const led = (ref, amount, source, desc) => DB.ledger.entries.unshift({ id: nid('e'), at: Date.now(), type: 'thu', amount, method: x.method, desc, ref, status: 'cho', source, campaignId: x.campaignId, eventId: x.eventId, pot: 'ct:' + x.campaignId });
      if (items.length) {
        let ord = o; if (ord) Object.assign(ord, { items, customer: 'Buổi gây quỹ: ' + name });
        else { ord = { id: nid('o'), code: genCode(CODE.order, DB.orders), sessionId: x.id, seller: ME.id, customer: 'Buổi gây quỹ: ' + name, address: e.location || '', items, paid: true, status: 'da_giao', approval: 'da_duyet', campaignId: x.campaignId, at: x.at, term: DB.term, history: [], wf: { docType: 'order', name: 'Buổi gây quỹ tập thể', version: 1, steps: [], cur: 0, round: 1, state: 'approved', log: [{ sys: 'gui', uid: ME.id, at: Date.now(), note: 'Ghi từ buổi gây quỹ tập thể' }] } }; DB.orders.unshift(ord); }
        led(ord.id, orderTotal(ord), 'ban_hang', `${ord.code} bán tại buổi gây quỹ: ${name}`);
      } else if (o) DB.orders = DB.orders.filter(y => y !== o);
      if (other) led('ss:' + x.id, other, 'gay_quy', `${x.code} tiền thu khác: ${name}`);
      if (!s) { DB.sessions.push(x); location.hash = '#shop/s/' + x.id; notify(DB.users.filter(u => can('fund.confirm', u)).map(u => u.id), `${x.code} ${name}: ${money(sesTotal(x))} chờ xác nhận trong sổ quỹ`, 'finance/ledger'); }
      sesNotify(x, before); audit(s ? 'Sửa buổi gây quỹ' : 'Lập buổi gây quỹ', `${x.code} ${name} · ${money(sesTotal(x))} · ${x.people.length} người`);
    } }], true); ssKpis(s ? s.kpiId : undefined);
  orderSum();
}
function ssKpis(sel) {
  const e = evt(v('ss_e')), el = document.getElementById('ss_k'); if (!e || !el) return; const L = DB.kpis.filter(k => k.campaignId === e.campaignId);
  const now = L.find(k => e.start >= k.from && e.start <= k.to); el.innerHTML = '<option value="">(không trừ KPI)</option>' + opts(L.map(k => [k.id, `${k.name} (${fd(k.from)} đến ${fd(k.to)})`]), sel === undefined ? (now || {}).id : sel);
}
// Chỉ báo cho người có mức trừ thay đổi
function sesNotify(s, before) {
  const now = sesShares(s), k = s.kpiId && kpiOf(s.kpiId); if (!k) return;
  s.people.filter(p => before[p.uid] !== now[p.uid]).forEach(p => notify([p.uid], `Gây quỹ tập thể "${s.name}": bạn được trừ ${money(now[p.uid])} vào KPI ${k.name}`, 'shop/s/' + s.id));
}
function sessionDetail(s) {
  const o = sesOrder(s), sh = sesShares(s), e = evt(s.eventId), k = s.kpiId && kpiOf(s.kpiId), mng = canKpi(), P = mng ? s.people : s.people.filter(p => p.uid === ME.id), attOk = e && e.att.length, late = e ? eventPeople(e).filter(id => !s.people.some(p => p.uid === id)) : [];
  const absent = attOk ? s.people.filter(p => !attOf(e, p.uid)) : [];
  return `<a class="back" href="#shop/kpi">KPI và gây quỹ tập thể</a><div class="row between" style="margin-top:8px"><div><h1>${esc(s.name)}</h1><p class="sub">${s.code} · ${SES_TYPES[s.type]} · ${fd(s.at)} · ${e ? `<a href="#events/${e.id}">${esc(e.name)}</a>` : ''}</p></div>${mng ? `<div class="row"><button class="btn" onclick="sessionForm('${s.id}')">${icon('edit', 14)} Sửa</button>${sesLocked(s) ? '' : `<button class="btn bad" onclick="sesDelete('${s.id}')">Xóa</button>`}</div>` : ''}</div>
    <div class="grid g3" style="margin-bottom:14px">${statTile('Tổng thu', money(sesTotal(s)), sesEntries(s).every(x => x.status === 'xac_nhan') ? 'đã xác nhận vào sổ quỹ' : 'chờ xác nhận sổ quỹ')}${statTile('Người tham gia', s.people.length, 'chia đều, trừ người đã chỉnh riêng')}${statTile('Trừ vào', k ? esc(k.name) : 'Chưa gắn KPI', k ? esc(campName(k.campaignId)) : '')}</div>
    ${o && mng ? `<div class="card"><h2>Hàng đã bán</h2><table class="t small">${o.items.map(i => `<tr><td>${esc(pname(i.pid))}</td><td>${i.qty} × ${money(i.price)}</td><td class="r"><b>${money(i.qty * i.price)}</b></td></tr>`).join('')}${s.other ? `<tr><td colspan="2">Tiền khác thu tại buổi</td><td class="r"><b>${money(s.other)}</b></td></tr>` : ''}</table></div>` : ''}
    ${mng ? `<div class="row between" style="margin-bottom:10px"><h2 style="margin:0">Người tham gia và mức trừ KPI</h2><div class="row">${late.length ? `<button class="btn sm" onclick="sesPeople('${s.id}','sync')">Thêm ${late.length} người trong danh sách đăng ký</button>` : ''}${absent.length && absent.length < s.people.length ? `<button class="btn sm" onclick="sesPeople('${s.id}','absent')">Bỏ ${absent.length} người chưa check-in</button>` : ''}<button class="btn sm pri" onclick="sesAdd('${s.id}')">${icon('plus', 14)} Thêm người</button></div></div>` : '<h2>Phần của bạn</h2>'}
    <div class="tw"><table class="t"><tr><th>Người</th><th>Điểm danh</th><th>Mức trừ KPI</th><th>Cách tính</th>${mng ? '<th></th>' : ''}</tr>${P.map(p => `<tr><td>${esc(uname(p.uid))}<div class="small muted">${esc((user(p.uid) || {}).ban || '')}</div></td><td>${e && attOf(e, p.uid) ? tag('Có mặt', 'ok') : tag('Chưa check-in', 'warn')}</td><td><b>${money(sh[p.uid])}</b>${k && !k.uids.includes(p.uid) ? '<div class="small muted">không có KPI đợt này</div>' : ''}</td><td class="small">${p.adj === null || p.adj === undefined ? 'Chia đều' : 'Chỉnh riêng' + (p.note ? ': ' + esc(p.note) : '')}</td>
      ${mng ? `<td><div class="row"><button class="btn sm" onclick="sesAdj('${s.id}','${p.uid}')">Chỉnh</button><button class="btn sm bad" onclick="sesRemove('${s.id}','${p.uid}')">Bỏ ra</button></div></td>` : ''}</tr>`).join('') || '<tr><td colspan="5" class="muted">Chưa có ai</td></tr>'}</table></div>
    ${mng && s.log.length ? `<details style="margin-top:12px"><summary class="small">Lịch sử chỉnh sửa (${s.log.length})</summary>${s.log.slice().reverse().map(l => `<div class="small" style="margin-top:6px">${fdt(l.at)} · ${esc(uname(l.uid))}: ${esc(l.text)}</div>`).join('')}</details>` : ''}`;
}
function sesChange(s, text, fn) { const b = sesShares(s); fn(); s.log.push({ at: Date.now(), uid: ME.id, text }); audit('Sửa người gây quỹ tập thể', `${s.name}: ${text}`); sesNotify(s, b); }
function sesRemove(id, uid) {
  const s = sesOf(id); modal('Bỏ khỏi buổi gây quỹ', `<p>Bỏ <b>${esc(uname(uid))}</b> khỏi "${esc(s.name)}"? Phần của bạn này được chia lại cho những người còn lại.</p><label>Lý do</label><input id="sr_n" value="Không đến">`,
    [{ label: 'Bỏ ra', cls: 'bad', run() { sesChange(s, `bỏ ${uname(uid)}: ${v('sr_n')}`, () => s.people = s.people.filter(p => p.uid !== uid)); notify([uid], `Bạn không còn trong danh sách gây quỹ tập thể "${s.name}": ${v('sr_n')}`, 'shop/kpi'); } }]);
}
function sesPeople(id, how) {
  const s = sesOf(id), e = evt(s.eventId);
  if (how === 'sync') { const L = eventPeople(e).filter(x => !s.people.some(p => p.uid === x)); sesChange(s, `thêm ${L.length} người từ danh sách đăng ký`, () => L.forEach(uid => s.people.push({ uid, adj: null }))); }
  else { const L = s.people.filter(p => !attOf(e, p.uid)); if (!confirm(`Bỏ ${L.length} người chưa check-in: ${L.map(p => uname(p.uid)).join(', ')}?`)) return; sesChange(s, `bỏ ${L.length} người chưa check-in`, () => s.people = s.people.filter(p => attOf(e, p.uid))); notify(L.map(p => p.uid), `Bạn không còn trong danh sách gây quỹ tập thể "${s.name}" vì chưa check-in`, 'shop/kpi'); }
  save(); render();
}
function sesAdd(id) {
  const s = sesOf(id), L = colMembers().filter(u => !s.people.some(p => p.uid === u.id)); if (!L.length) return toast('Mọi người đã có trong danh sách');
  modal('Thêm người tham gia', `<select id="sa_u">${opts(L.map(u => [u.id, `${who(u)} · ${u.ban}`]))}</select>`, [{ label: 'Thêm', run() { const u = v('sa_u'); sesChange(s, 'thêm ' + uname(u), () => s.people.push({ uid: u, adj: null })); } }]);
}
function sesAdj(id, uid) {
  const s = sesOf(id), p = s.people.find(x => x.uid === uid), max = sesTotal(s) - s.people.filter(x => x !== p).reduce((a, x) => a + (x.adj || 0), 0);
  modal('Mức trừ KPI: ' + esc(uname(uid)), `<label>Số tiền trừ (đ)</label><input id="sj_a" type="number" min="0" step="500" value="${p.adj ?? ''}" placeholder="Để trống = chia đều (${money(sesShares(s)[uid])})"><p class="small muted">Tối đa ${money(max)}. Phần còn lại tự chia đều cho những người không chỉnh riêng.</p><label>Lý do</label><input id="sj_n" value="${esc(p.note || '')}" placeholder="VD: chỉ tham gia nửa buổi">`,
    [{ label: 'Lưu', run() { const raw = v('sj_a'), a = Number(raw); if (raw !== '' && !(a >= 0 && a <= max)) { toast('Số tiền phải từ 0 đến ' + money(max)); return false; } sesChange(s, `${uname(uid)}: ${raw === '' ? 'chia đều' : money(a)}${v('sj_n') ? ' (' + v('sj_n') + ')' : ''}`, () => { p.adj = raw === '' ? null : a; p.note = raw === '' ? '' : v('sj_n'); }); } }]);
}
function sesDelete(id) {
  const s = sesOf(id); if (sesLocked(s)) return toast('Tiền đã xác nhận vào sổ quỹ, không xóa được');
  confirmDelete('buổi "' + esc(s.name) + '" (hàng trả lại kho, bỏ phần trừ KPI)', () => { const o = sesOrder(s), ids = sesEntries(s).map(e => e.id); if (o) { restoreStock(o); DB.orders = DB.orders.filter(x => x !== o); } DB.ledger.entries = DB.ledger.entries.filter(e => !ids.includes(e.id)); DB.sessions = DB.sessions.filter(x => x !== s); notify(s.people.map(p => p.uid), `Buổi gây quỹ "${s.name}" đã bị xóa, phần trừ KPI không còn`, 'shop/kpi'); audit('Xóa buổi gây quỹ', s.name); location.hash = '#shop/kpi'; });
}
function eventSessionCard(e) {
  if (!e.fundraise || !modOk('shop')) return ''; const L = DB.sessions.filter(s => s.eventId === e.id && sesVisible(s));
  return `<div class="card"><h2>Gây quỹ tập thể</h2><p class="small muted">Tiền thu được chia đều và trừ vào KPI của người tham gia.</p>${L.map(s => `<div class="small" style="margin:8px 0"><a href="#shop/s/${s.id}"><b>${esc(s.name)}</b></a>${canKpi() ? ` · ${money(sesTotal(s))} · ${s.people.length} người` : ` · bạn được trừ <b>${money(sesShares(s)[ME.id])}</b>`}</div>`).join('')}${canKpi() ? `<button class="btn sm" onclick="sessionForm('','${e.id}')">${icon('plus', 14)} Lập buổi gây quỹ</button>` : ''}</div>`;
}

// ---------- Bảng kho theo sản phẩm ----------
const lotLost = id => DB.comps.flatMap(c => c.alloc || []).filter(a => a.lot === id).reduce((s, a) => s + a.qty, 0);
function stockRow(p) {
  const lots = DB.lots.filter(l => l.pid === p.id), ids = new Set(lots.map(l => l.id)), live = DB.orders.filter(o => o.approval !== 'tu_choi');
  const want = L => sumLines(L.flatMap(o => o.items.flatMap(i => explode(i.pid, i.qty)))).filter(x => x.pid === p.id).reduce((s, x) => s + x.qty, 0), held = L => L.flatMap(o => o.items.flatMap(i => i.alloc || [])).filter(a => ids.has(a.lot)).reduce((s, a) => s + a.qty, 0);
  const ship = live.filter(o => ['cho_xn', 'tranh_chap', 'da_nhan'].includes(o.status)), done = live.filter(o => o.status === 'da_giao'), wait = live.filter(o => ['cho_nhat', 'cho_lay'].includes(o.status));
  const nhap = lots.reduce((s, l) => s + l.qty, 0), lost = lots.reduce((s, l) => s + lotLost(l.id), 0), left = stockOf(p);
  return { p, nhap, cost: lots.reduce((s, l) => s + l.qty * l.cost, 0), dat: want(live), wait: want(wait), ship: want(ship), done: want(done), lost, inKho: nhap - lost - held(ship) - held(done), left, need: (shortages()[p.id] || { qty: 0 }).qty, ok: nhap - lost - held(live) === left };
}
function shopKho() {
  const R = DB.products.filter(p => p.type === 'le').map(stockRow), C = [['nhap', 'Đã nhập'], ['dat', 'Khách đặt'], ['wait', 'Chưa giao'], ['ship', 'Đang giao'], ['done', 'Đã giao'], ['lost', 'Mất, hỏng'], ['inKho', 'Đang trong kho'], ['left', 'Còn bán được'], ['need', 'Cần nhập thêm']], sum = k => R.reduce((s, r) => s + r[k], 0);
  const ap = DB.orders.filter(o => o.approval === 'da_duyet' && termVisible(o)), sale = ap.reduce((s, o) => s + orderTotal(o), 0), got = ap.reduce((s, o) => s + orderGot(o), 0), lai = sale - ap.reduce((s, o) => s + orderCost(o), 0);
  return `${can('shop.profit') ? `<div class="grid g4" style="margin-bottom:14px">${statTile('Tổng tiền nhập hàng', money(sum('cost')), DB.lots.length + ' lô')}${statTile('Doanh số đơn đã duyệt', money(sale), ap.length + ' đơn')}${statTile('Tiền đã về', money(got), `chưa về ${money(sale - got)}`, '', 'ok')}${statTile('Lãi tạm tính', money(lai), 'doanh số trừ giá vốn')}</div>` : ''}
    <div class="tw"><table class="t num"><tr><th>Sản phẩm</th>${C.map(c => `<th>${c[1]}</th>`).join('')}</tr>${R.map(r => `<tr><td><b>${esc(r.p.name)}</b>${r.p.active === false ? ' ' + tag('Ngừng bán') : ''}${r.ok ? '' : ' ' + tag('Lệch sổ', 'bad')}</td>${C.map(([k]) => `<td>${k === 'need' && r.need ? tag(r.need, 'bad') : k === 'left' ? `<b style="color:var(--${r.left <= r.p.warn ? 'bad' : 'text'})">${r.left}</b>` : r[k] || '—'}</td>`).join('')}</tr>`).join('')}
      <tr class="grp"><td>Tổng</td>${C.map(([k]) => `<td>${sum(k)}</td>`).join('')}</tr></table></div>
    <p class="small muted">Combo đã tách thành từng món. "Chưa giao" là đơn còn ở kho, kể cả đơn chờ duyệt. "Đang trong kho" gồm cả hàng đã có người đặt; "Còn bán được" là phần chưa ai đặt. Hàng thiếu cho đơn đặt trước nằm ở "Cần nhập thêm".</p>${can('inventory.manage') ? `<button class="btn" onclick="lotForm()">${icon('plus', 15)} Nhập lô hàng</button>` : ''}`;
}

// ---------- Phiếu bù: mất hàng, thiếu tiền ----------
// Duyệt xong: mất hàng thì trừ kho; thiếu tiền thì ghi giảm túi tiền bị thiếu. Sau đó người chịu trách nhiệm bù tiền / bù hàng, hoặc lấy một túi tiền ra bù.
const BU_KIND = { hang: 'Mất, hỏng hàng', tien: 'Thiếu tiền' };
const BU_PAY = { nguoi_tien: 'Người làm mất bù bằng tiền', nguoi_hang: 'Người làm mất bù bằng hàng', tui: 'Lấy quỹ hoặc túi tiền khác bù' };
const BU_ST = { cho_duyet: ['Chờ Ban Tài chính duyệt', 'warn'], cho_bu: ['Chờ nộp tiền bù', 'warn'], cho_hang: ['Chờ nhận hàng bù', 'warn'], xong: ['Đã bù xong', 'ok'], tu_choi: ['Từ chối', 'bad'] };
const compOf = id => DB.comps.find(c => c.id === id);
const canBuNew = () => can('inventory.manage') || can('fund.confirm');
const canBuOk = c => can('fund.confirm') && (c.by !== ME.id || ME.role === 'SA');
const buVisible = c => canBuNew() || seesMoney() || c.uid === ME.id;
const buPot = c => c.kind === 'hang' ? BH : c.pot;
const buDue = id => latest(DB.dues.filter(d => d.compId === id));
const buWhat = c => c.kind === 'hang' ? `${c.qty} ${pname(c.pid)}` : money(c.amount);
function shopBu() {
  const L = DB.comps.filter(buVisible).sort((a, b) => b.at - a.at);
  return `<div class="row between" style="margin-bottom:12px"><p class="small muted" style="margin:0;max-width:680px">Dùng khi kho mất, hỏng hàng hoặc tiền thực tế thiếu so với sổ. TNV đã nhận hàng rồi làm mất thì tiền hàng vẫn nằm trong công nợ của đơn, không cần lập phiếu bù.</p>${canBuNew() ? `<button class="btn pri" onclick="buForm()">${icon('plus', 15)} Lập phiếu bù</button>` : ''}</div>
    <div class="tw"><table class="t"><tr><th>Phiếu</th><th>Nội dung</th><th>Lý do</th><th>Cách bù</th><th>Số tiền bù</th><th>Trạng thái</th><th></th></tr>${L.map(c => { const d = buDue(c.id); return `<tr><td style="white-space:nowrap"><b>${c.code}</b><div class="small muted">${fd(c.at)}</div></td><td>${tag(BU_KIND[c.kind])}<div>${esc(buWhat(c))}</div>${c.kind === 'tien' && seesMoney() ? `<div class="small muted">${esc(potName(c.pot))}</div>` : ''}</td><td class="small">${esc(c.reason)}<div class="muted">Lập bởi ${esc(uname(c.by))}</div></td>
      <td class="small">${BU_PAY[c.payer]}<div class="muted">${c.payer === 'tui' ? esc(potName(c.payPot)) : esc(uname(c.uid))}</div></td><td>${c.payer === 'nguoi_hang' ? '—' : `<b>${c.pay ? money(c.pay) : 'theo giá vốn'}</b>`}</td><td>${tag(...BU_ST[c.status])}${c.note ? `<div class="small" style="color:var(--bad)">${esc(c.note)}</div>` : ''}${d && d.status === 'cho' ? '<div class="small muted">Đã báo nộp, chờ xác nhận</div>' : ''}</td>
      <td><div class="row">${c.status === 'cho_duyet' && canBuOk(c) ? `<button class="btn sm ok" onclick="buApprove('${c.id}')">Duyệt</button><button class="btn sm" onclick="buReject('${c.id}')">Từ chối</button>` : ''}${c.status === 'cho_bu' && c.uid === ME.id && (!d || unpaid(d.status)) ? `<button class="btn sm pri" onclick="payReport('bu','${c.id}')">Tôi đã nộp</button>` : ''}${c.status === 'cho_bu' && can('dues.confirm') && (!d || unpaid(d.status)) ? `<button class="btn sm" onclick="recordPaid('bu','${c.id}','${c.uid}')">Ghi nhận đã thu</button>` : ''}${c.status === 'cho_hang' && can('inventory.manage') ? `<button class="btn sm ok" onclick="buGoods('${c.id}')">Đã nhận hàng bù</button>` : ''}</div></td></tr>`; }).join('') || '<tr><td colspan="7" class="muted">Không có phiếu bù nào</td></tr>'}</table></div>`;
}
function buForm() {
  if (!canBuNew()) return toast('Phiếu bù do Ban Hậu cần hoặc Ban Tài chính lập'); const money0 = can('fund.confirm');
  modal('Lập phiếu bù', `<div class="grid g2"><div><label>Loại</label><select id="bu_k" onchange="buSync()">${opts(Object.entries(BU_KIND).filter(([k]) => k === 'hang' || money0))}</select></div><div><label>Ai bù</label><select id="bu_p" onchange="buSync()">${opts(Object.entries(BU_PAY))}</select></div></div>
    <div class="grid g2" id="bu_h"><div><label>Sản phẩm</label><select id="bu_s"><option value="">— chọn sản phẩm —</option>${opts(DB.products.filter(p => p.type === 'le').map(p => [p.id, `${p.name} (kho còn ${stockOf(p)})`]))}</select></div><div><label>Số lượng mất, hỏng</label><input id="bu_q" type="number" min="1"></div></div>
    <div class="grid g2" id="bu_t"><div><label>Túi tiền bị thiếu</label><select id="bu_pot">${potOpts('', '— chọn túi tiền —')}</select></div><div><label>Số tiền thiếu (đ)</label><input id="bu_a" type="number" min="1000" step="1000"></div><div><label>Thiếu ở đâu</label><select id="bu_m">${opts([['tien_mat', 'Tiền mặt'], ['ngan_hang', 'Ngân hàng']])}</select></div></div>
    <div id="bu_uw"><label>Người chịu trách nhiệm bù</label><select id="bu_u"><option value="">— chọn người —</option>${opts(colMembers().map(u => [u.id, who(u)]))}</select></div>
    <div id="bu_pw"><label>Lấy từ túi tiền nào để bù</label><select id="bu_pp">${potOpts('', '— chọn túi tiền —')}</select></div>
    <div id="bu_aw"><label>Số tiền người đó phải bù (đ)</label><input id="bu_x" type="number" min="0" step="1000" placeholder="Để trống = đúng giá vốn / đúng số tiền thiếu"></div>
    <label>Lý do, tình huống</label><textarea id="bu_r" placeholder="VD: kiểm kho cuối tuần thiếu 2 áo"></textarea>`,
    [{ label: 'Gửi Ban Tài chính duyệt', run() {
      const kind = v('bu_k'), payer = v('bu_p'), qty = Number(v('bu_q')), amount = Number(v('bu_a'));
      if (kind === 'hang' && (!v('bu_s') || !(qty > 0) || !Number.isInteger(qty))) { toast('Chọn sản phẩm và số lượng'); return false; }
      if (kind === 'hang' && qty > stockOf(product(v('bu_s')))) { toast('Số lượng mất nhiều hơn số còn bán được trong kho. Kiểm tra lại, hoặc gỡ bớt đơn đang giữ hàng trước.'); return false; }
      if (kind === 'tien' && (!v('bu_pot') || !(amount > 0))) { toast('Chọn túi tiền bị thiếu và số tiền'); return false; }
      if (kind === 'tien' && payer === 'nguoi_hang') { toast('Thiếu tiền thì bù bằng tiền'); return false; }
      if (payer === 'tui' ? !v('bu_pp') : !v('bu_u')) { toast(payer === 'tui' ? 'Chọn túi tiền dùng để bù' : 'Chọn người chịu trách nhiệm'); return false; }
      if (!v('bu_r')) { toast('Nhập lý do'); return false; }
      const c = { id: nid('bu'), code: genCode(CODE.comp, DB.comps), kind, pid: kind === 'hang' ? v('bu_s') : '', qty: kind === 'hang' ? qty : 0, pot: kind === 'tien' ? v('bu_pot') : '', amount: kind === 'tien' ? amount : 0, method: v('bu_m'), payer, uid: payer === 'tui' ? '' : v('bu_u'), payPot: payer === 'tui' ? v('bu_pp') : '', pay: payer === 'nguoi_tien' ? Number(v('bu_x')) || (kind === 'tien' ? amount : 0) : kind === 'tien' ? amount : 0, reason: v('bu_r'), by: ME.id, at: Date.now(), status: 'cho_duyet', term: DB.term };
      DB.comps.push(c); notify(DB.users.filter(u => u.status === 'active' && can('fund.confirm', u)).map(u => u.id), `Phiếu bù ${c.code} (${buWhat(c)}) chờ duyệt`, 'shop/bu'); if (c.uid) notify([c.uid], `Có phiếu bù ${c.code} liên quan đến bạn: ${c.reason}`, 'shop/bu'); audit('Lập phiếu bù', `${c.code} ${BU_KIND[kind]}: ${buWhat(c)}`); toast('Đã gửi ' + c.code);
    } }], true); buSync();
}
function buSync() { const k = v('bu_k'), p = v('bu_p'), sh = (id, on) => document.getElementById(id).style.display = on ? '' : 'none'; sh('bu_h', k === 'hang'); sh('bu_t', k === 'tien'); sh('bu_uw', p !== 'tui'); sh('bu_pw', p === 'tui'); sh('bu_aw', p === 'nguoi_tien'); }
function buMove(c, from, to, amount) { if (from === to || !(amount > 0)) return; DB.transfers.push({ id: nid('tf'), code: genCode(CODE.transfer, DB.transfers), kind: 'bu', compId: c.id, from, to, amount, note: `${c.code} bù ${c.kind === 'hang' ? 'mất hàng' : 'thiếu tiền'}: ${c.reason}`, uid: ME.id, at: Date.now() }); }
function buApprove(id) {
  const c = compOf(id); if (!canBuOk(c) || c.status !== 'cho_duyet') return toast('Bạn không duyệt được phiếu này');
  if (c.kind === 'hang') {
    if (stockOf(product(c.pid)) < c.qty) return toast(`Kho chỉ còn ${stockOf(product(c.pid))} ${pname(c.pid)}, không đủ để ghi mất ${c.qty}`);
    const r = consume(c.pid, c.qty);
    if (c.payer === 'tui' && c.payPot !== BH && potBal(c.payPot) < r.cost) { r.alloc.forEach(a => DB.lots.find(l => l.id === a.lot).remaining += a.qty); return toast(`Túi tiền dùng để bù chỉ còn ${money(potBal(c.payPot))}, cần ${money(r.cost)}`); }
    c.cost = r.cost; c.alloc = r.alloc; if (!c.pay) c.pay = r.cost;
  } else {
    if (c.payer === 'tui' && c.payPot !== c.pot && potBal(c.payPot) < c.amount) return toast(`Túi tiền dùng để bù chỉ còn ${money(potBal(c.payPot))}`);
    DB.ledger.entries.unshift({ id: nid('e'), at: Date.now(), type: 'chi', amount: c.amount, method: c.method, desc: `${c.code} ghi giảm tiền thiếu: ${c.reason}`, ref: c.id, status: 'xac_nhan', source: '', campaignId: potGroup(c.pot) === 'ct' ? c.pot.slice(3) : '', eventId: '', pot: c.pot });
  }
  if (c.payer === 'tui') { buMove(c, c.payPot, buPot(c), c.pay); c.status = 'xong'; } else c.status = c.payer === 'nguoi_tien' ? 'cho_bu' : 'cho_hang';
  c.okBy = ME.id; c.okAt = Date.now(); notify([c.by], `Phiếu bù ${c.code} đã được duyệt`, 'shop/bu');
  if (c.uid) notify([c.uid], c.payer === 'nguoi_tien' ? `Bạn cần bù ${money(c.pay)} theo phiếu ${c.code}: ${c.reason}` : `Bạn cần bù ${buWhat(c)} theo phiếu ${c.code}: ${c.reason}`, 'shop/bu');
  audit('Duyệt phiếu bù', `${c.code} ${buWhat(c)}`); save(); render();
}
function buReject(id) { const c = compOf(id); modal('Từ chối ' + c.code, '<label>Lý do</label><textarea id="br_n"></textarea>', [{ label: 'Từ chối', cls: 'bad', run() { if (!v('br_n')) { toast('Nhập lý do'); return false; } c.status = 'tu_choi'; c.note = v('br_n'); notify([c.by, c.uid], `Phiếu bù ${c.code} bị từ chối: ${c.note}`, 'shop/bu'); audit('Từ chối phiếu bù', c.code); } }]); }
function buGoods(id) {
  const c = compOf(id); if (!confirm(`Xác nhận đã nhận đủ ${buWhat(c)} bù từ ${uname(c.uid)}?`)) return;
  DB.lots.push({ id: nid('l'), pid: c.pid, date: Date.now(), qty: c.qty, remaining: c.qty, cost: Math.round(c.cost / c.qty), note: 'Hàng bù theo ' + c.code }); fillShortages(c.pid);
  c.status = 'xong'; notify([c.uid, c.by], `Đã nhận hàng bù theo phiếu ${c.code}`, 'shop/bu'); audit('Nhận hàng bù', c.code); save(); render();
}
