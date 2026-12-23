// ===== Bảng điều khiển, hồ sơ, nhân sự, phân quyền, audit, nhiệm kỳ, cài đặt =====

// ---------- Bảng điều khiển ----------
VIEWS.dashboard = {
  render() {
    const todo = [], now = Date.now();
    const vs = DB.vouchers.filter(x => voucherActions(x).length);
    if (vs.length) todo.push(`<li><a href="#finance">${vs.length} phiếu thu/chi</a> đang chờ bạn xử lý</li>`);
    const os = DB.orders.filter(o => wfActions(o).length); if (os.length) todo.push(`<li><a href="#shop/orders">${os.length} đơn hàng</a> chờ bạn duyệt</li>`);
    const rq = DB.requests.filter(r => wfActions(r).length); if (rq.length) todo.push(`<li><a href="#requests/todo">${rq.length} đề xuất</a> chờ bạn duyệt</li>`);
    DB.requests.filter(r => r.creator === ME.id && r.status === 'tra_lai').forEach(r => todo.push(`<li>Đề xuất <a href="#requests/${r.id}">${r.code}</a> bị trả lại để sửa</li>`));
    DB.vouchers.filter(x => x.creator === ME.id && ['tra_lai', 'cho_minh_chung'].includes(x.status)).forEach(x => todo.push(`<li>Phiếu <a href="#finance/${x.id}">${x.code}</a> ${x.status === 'tra_lai' ? 'bị trả lại để sửa' : 'cần nộp minh chứng'}</li>`));
    if (can('dues.confirm')) { const n = DB.dues.filter(d => d.status === 'cho').length; if (n) todo.push(`<li><a href="#finance/dues/confirm">${n} khoản quỹ / phí</a> chờ xác nhận đã nhận tiền</li>`); }
    if (ME.role !== 'SA' && modOk('finance')) { const l = myUnpaid(); if (l.length) todo.push(`<li>Bạn chưa đóng <b>${money(l.reduce((s, x) => s + x.amount, 0))}</b> (${l.map(x => esc(x.label)).join(', ')}). <a href="#finance/dues">Đóng quỹ & phí</a></li>`); }
    if (can('inventory.manage')) { const m = Object.entries(shortages()); if (m.length) todo.push(`<li><b>Cần nhập thêm hàng</b>: ${m.map(([pid, r]) => `${r.qty} ${esc(pname(pid))}`).join(', ')} cho đơn đặt khi hết hàng. <a href="#shop/lots">Nhập lô</a></li>`); }
    if (canWave()) { const n = waveEligible().length; if (n) todo.push(`<li><a href="#shop/waves">${n} đơn đã duyệt</a> chờ gom đợt nhặt hàng</li>`); }
    if (modOk('shop')) {
      const mine = DB.orders.filter(o => o.seller === ME.id && o.approval === 'da_duyet'), ol = (L, t) => L.length && todo.push(`<li>${L.map(o => `<a href="#shop/o/${o.id}">${o.code}</a>`).join(', ')} ${t}</li>`);
      ol(mine.filter(o => o.status === 'cho_lay'), 'đã đóng gói xong, mời bạn đến kho lấy hàng');
      ol(DB.orders.filter(o => canAnswer(o)), 'cần bạn xác nhận bàn giao');
      ol(mine.filter(o => o.status === 'da_nhan'), 'bạn đang giữ hàng, giao khách xong thì bấm "Đã giao cho khách"');
      if (canWave()) { ol(DB.orders.filter(o => o.status === 'tranh_chap' && isHcSide(o)), 'chưa thống nhất khi bàn giao, cần Hậu cần kiểm tra và mở lại');
        const np = DB.orders.filter(o => canPack(o) && waveOf(o)).length; if (np) todo.push(`<li>${np} đơn trong đợt nhặt chưa đóng gói xong. <a href="#shop/waves">Mở đợt nhặt hàng</a></li>`); }
    }
    if (ME.role !== 'SA') { const W = openRounds().filter(r => qState(ME, r.quarter) === 'none'); if (W.length) todo.unshift(`<li><b>Đăng ký hoạt động ${W.map(r => qLabel(r.quarter)).join(', ')}</b>, hạn gần nhất ${fd(Math.min(...W.map(r => r.deadline)))}. <a href="#quarter">Đăng ký</a></li>`); }
    if (modOk('kgbc')) myTasks().forEach(t => todo.push(`<li>${TASK_TYPES[t.type]} cần nộp: <a href="#kgbc/${t.spaceId}/t/${t.id}">${esc(t.title)}</a>, hạn ${fdt(t.deadline)}${now > t.deadline ? ' (đã quá hạn)' : ''}</li>`));
    if (modOk('shop')) {
      DB.kpis.filter(k => k.uids.includes(ME.id) && k.from <= now && now <= k.to).forEach(k => { const r = kpiRow(k, ME.id); if (!r.ok) todo.push(`<li>KPI <a href="#shop/k/${k.id}">${esc(k.name)}</a> còn thiếu <b>${money(r.need - r.sold)}</b>, hạn ${fd(k.to)}</li>`); });
      const nb = DB.comps.filter(c => c.status === 'cho_duyet' && canBuOk(c)).length; if (nb) todo.push(`<li><a href="#shop/bu">${nb} phiếu bù</a> chờ bạn duyệt</li>`);
      const nh = can('inventory.manage') ? DB.comps.filter(c => c.status === 'cho_hang').length : 0; if (nh) todo.push(`<li><a href="#shop/bu">${nh} phiếu bù</a> chờ nhận hàng bù</li>`);
    }
    if (modOk('sponsors')) { const ng = DB.gifts.filter(g => g.status === 'cho' && canGiftOk(g)).length; if (ng) todo.push(`<li><a href="#sponsors/gifts">${ng} khoản tài trợ</a> chờ xác nhận đã nhận</li>`); }
    const back = DB.orders.filter(o => o.seller === ME.id && o.approval === 'tra_lai');
    back.forEach(o => todo.push(`<li>Đơn <a href="#shop/orders">${o.code}</a> bị trả lại để sửa</li>`));
    if (can('debt.confirm')) { const n = DB.debts.reduce((s, d) => s + d.payments.filter(p => p.status === 'cho').length, 0); if (n) todo.push(`<li><a href="#shop/debts">${n} lần trả nợ</a> chờ xác nhận</li>`); }
    const myDebt = DB.debts.filter(d => d.uid === ME.id).reduce((s, d) => s + debtLeft(d), 0);
    if (myDebt) todo.push(`<li>Bạn còn nợ <b>${money(myDebt)}</b> tiền hàng. <a href="#shop/debt/${ME.id}">Xem chi tiết công nợ</a></li>`);
    const cps = DB.complaints.filter(k => complaintVisible(k) && ['moi', 'dang_trao_doi'].includes(k.status) && k.from !== ME.id).length;
    if (cps && (isLeader() || isAdmin())) todo.push(`<li><a href="#complaints">${cps} khiếu nại</a> đang mở</li>`);
    if (modOk('campaigns')) DB.events.filter(e => regOpen(e) && !e.regs.some(r => r.uid === ME.id)).sort((a, b) => a.start - b.start).slice(0, 3)
      .forEach(e => todo.push(`<li>Sự kiện <a href="#events/${e.id}">${esc(e.name)}</a> nhận đăng ký${e.deadline > now ? ' đến ' + fdt(e.deadline) : ' (đã quá hạn, sẽ gắn cờ muộn)'}</li>`));
    DB.events.filter(e => e.regs.some(r => r.uid === ME.id)).forEach(e => {
      const a = attOf(e, ME.id);
      if (!a && checkinOpen(e)) todo.push(`<li><b>Đang trong giờ check-in</b>: <a href="#events/${e.id}">${esc(e.name)}</a></li>`);
      else if (a && !a.outAt && checkoutOpen(e, a)) todo.push(`<li>Nhớ <b>check-out</b> khi rời <a href="#events/${e.id}">${esc(e.name)}</a></li>`);
    });
    const t0 = dayStart(now);
    DB.spaces.filter(s => s.members.includes(ME.id)).forEach(s => { if (!DB.reports.some(r => r.spaceId === s.id && r.uid === ME.id && r.day === t0)) todo.push(`<li>Chưa nộp báo cáo hôm nay trong <a href="#kgbc/${s.id}">${esc(s.name)}</a></li>`); });

    const bal = ledgerBalance();
    if (!modOk('kgbc')) for (let i = todo.length - 1; i >= 0; i--) if (todo[i].includes('#kgbc/')) todo.splice(i, 1);
    const stats = [
      seesHeadcount() ? ['users', 'Hoạt động ' + qLabel(curQuarter()), qMembers(curQuarter()).filter(u => qActive(u)).length, `trên ${colMembers().length} tài khoản · ${colMembers().filter(u => levelOf(u) === 'CTV').length} CTV`]
        : ['calendar', 'Đăng ký ' + qLabel(curQuarter()), qState(ME, curQuarter()) === 'dk' ? Q_SHORT[qScope(ME, curQuarter())] : qState(ME, curQuarter()) === 'nghi' ? 'Không hoạt động' : 'Chưa đăng ký', LEVELS[levelOf(ME)] || ''],
      seesMoney() ? ['wallet', 'Quỹ chi hội', money(fundTotal()), `Tổng tiền đang giữ ${money(bal.cash + bal.bank)}`]
        : ['wallet', 'Khoản bạn cần nộp', money(myDebt + (ME.role === 'SA' ? 0 : myUnpaid().reduce((s, x) => s + x.amount, 0))), `Nợ tiền hàng ${money(myDebt)} · quỹ / phí ${money(ME.role === 'SA' ? 0 : myUnpaid().reduce((s, x) => s + x.amount, 0))}`],
      ['flag', 'Chiến dịch đang mở', DB.campaigns.filter(c => c.status === 'open').length, `${DB.events.filter(e => e.status === 'open' && e.end > now).length} sự kiện sắp/đang diễn ra`],
      ['file', 'Phiếu đang chờ duyệt', DB.vouchers.filter(x => x.status === 'cho_duyet' && voucherVisible(x)).length, 'trong phạm vi bạn được xem']
    ];
    return `<h1>Xin chào, ${esc(ME.name)}</h1><p class="sub">${ROLES[ME.role]} · ${esc(ME.ban)}${todo.length ? ` · <a onclick="document.getElementById('todo').scrollIntoView({behavior:'smooth',block:'center'})">${todo.length} việc cần làm</a>` : ''}</p>${dashTop()}${dashCharts()}
      <div class="grid g4" style="margin-bottom:20px">${stats.map(s => `<div class="stat"><div><div class="k">${s[1]}</div><div class="v">${s[2]}</div><div class="s">${s[3]}</div></div><span class="chip">${icon(s[0], 20)}</span></div>`).join('')}</div>
      <div class="grid g2">
        <div class="card" id="todo"><h2>Việc cần làm của bạn</h2>${todo.length ? `<ul class="todo">${todo.join('')}</ul>` : '<p class="muted">Không có việc tồn đọng</p>'}</div>
        <div class="card"><h2>Thông báo mới</h2>${DB.notifs.filter(n => n.uid === ME.id).slice(0, 6).map(n => `<div class="nrow"><a onclick="openNotif('${n.id}')">${n.read ? '' : '<span class="dot"></span>'}${esc(n.text)}</a><div class="small muted">${fdt(n.at)}</div></div>`).join('') || '<p class="muted">Chưa có thông báo</p>'}</div>
      </div>`;
  }
};

// ---------- Hồ sơ cá nhân ----------
VIEWS.profile = {
  render() {
    const u = ME, my = [...perms(u)];
    return `<h1>Thông tin cá nhân</h1><p class="sub">Bạn tự sửa được SĐT, quê quán, ảnh đại diện, ngày sinh. Họ tên, Ban, Role, Trạng thái chỉ Admin/TBNS sửa.</p>
    <div class="grid g2">
      <div><div class="card"><div class="row" style="margin-bottom:8px">${ava(u)}<div><b>${esc(u.name)}</b> ${tag(u.code || '', 'pri')}<div class="small muted">${esc(u.email)}${u.personalEmail ? ' · ' + esc(u.personalEmail) : ''}</div></div></div>
        <div class="grid g2">
          <div><label>Họ tên ${icon('lock', 13)}</label><input value="${esc(u.name)}" disabled></div>
          <div><label>Ban ${icon('lock', 13)}</label><input value="${esc(u.ban)}" disabled></div>
          <div><label>Role ${icon('lock', 13)}</label><input value="${ROLES[u.role]}${levelOf(u) ? ' · ' + LEVELS[levelOf(u)] : ''}" disabled></div>
          <div><label>Trạng thái ${icon('lock', 13)}</label><input value="${STATUS[u.status][0]}" disabled></div>
          <div><label>Số điện thoại</label><input id="pf_phone" value="${esc(u.phone)}"></div>
          <div><label>Ngày sinh</label><input id="pf_dob" type="date" value="${esc(u.dob)}"></div>
          <div><label>Quê quán</label><input id="pf_home" value="${esc(u.hometown)}"></div>
          <div><label>Ảnh đại diện (URL)</label><input id="pf_ava" value="${esc(u.avatar)}" placeholder="https://..."></div>
        </div>
        <div class="row end" style="margin-top:12px"><button class="btn pri" onclick="saveProfile()">Lưu thay đổi</button></div></div>
        <div class="card"><h2>Quyền của bạn (${my.length})</h2><div class="row list">${my.map(p => tag(PERM[p] ? PERM[p].label : p, 'pri')).join('') || '<span class="muted small">Quyền cơ bản của TNV: tạo đơn, đề xuất chi, đăng ký sự kiện, báo cáo, khiếu nại.</span>'}</div>
          ${activeOverrides(u).length ? `<p class="small muted" style="margin-top:8px">Trong đó: ${activeOverrides(u).map(o => `${o.type === 'add' ? 'được cấp thêm' : 'bị loại trừ'} "${esc(PERM[o.perm].label)}" bởi ${esc(uname(o.by))}`).join('; ')}</p>` : ''}</div></div>
      <div>
        <div class="card"><h2>Đổi mật khẩu</h2>
          <label>Mật khẩu hiện tại</label><input id="pw_old" type="password"><label>Mật khẩu mới</label><input id="pw_new" type="password"><label>Nhập lại</label><input id="pw_new2" type="password">
          <div class="row end" style="margin-top:12px"><button class="btn pri" onclick="changePass()">Đổi mật khẩu</button></div></div>
        <div class="card"><h2>Lịch sử tham gia</h2>${historyHtml(u)}</div>
      </div></div>`;
  }
};
function historyHtml(u) {
  const evs = DB.events.filter(e => e.att.some(a => a.uid === u.id));
  const camps = [...new Set(evs.map(e => e.campaignId))].map(id => DB.campaigns.find(c => c.id === id)).filter(Boolean);
  return `<p class="small">Ngày tham gia: <b>${fd(u.joined)}</b> · Đã tham gia <b>${camps.length}</b> chiến dịch, <b>${evs.length}</b> sự kiện (có điểm danh)</p>
    ${evs.length ? `<p class="small muted">${evs.map(e => esc(e.name)).join(' · ')}</p>` : ''}
    <table class="t small"><tr><th>Nhiệm kỳ</th><th>Chức vụ</th><th>Ban</th></tr>${(u.positions || []).map(p => `<tr><td>${esc(p.term)}</td><td>${ROLES[p.role]}</td><td>${esc(p.ban)}</td></tr>`).join('')}</table>
    ${u.banHistory && u.banHistory.length ? `<h3>Lịch sử chuyển ban</h3>${u.banHistory.map(h => `<div class="small">${fd(h.at)}: ${esc(h.from)} → <b>${esc(h.to)}</b> (bởi ${esc(uname(h.by))})</div>`).join('')}` : ''}
    ${(u.levelHistory || []).length ? `<h3>Lịch sử cấp bậc</h3>${u.levelHistory.map(h => `<div class="small">${fd(h.at)}: ${LEVELS[h.from] || '—'} → <b>${LEVELS[h.to]}</b> (bởi ${esc(uname(h.by))})${h.note ? ' · ' + esc(h.note) : ''}</div>`).join('')}` : ''}`;
}
function saveProfile() {
  Object.assign(ME, { phone: v('pf_phone'), dob: v('pf_dob'), hometown: v('pf_home'), avatar: v('pf_ava') });
  audit('Sửa hồ sơ cá nhân', who(ME)); save(); toast('Đã lưu hồ sơ'); render();
}
function changePass() {
  if (v('pw_old') !== ME.pass) return toast('Mật khẩu hiện tại không đúng');
  if (v('pw_new').length < 6 || v('pw_new') !== v('pw_new2')) return toast('Mật khẩu mới chưa hợp lệ hoặc không khớp');
  ME.pass = v('pw_new'); audit('Đổi mật khẩu', who(ME)); save(); toast('Đã đổi mật khẩu'); render();
}

// ---------- Nhân sự ----------
UI.mem = { ban: '', role: '', status: '', q: '', level: '', act: '' };
VIEWS.members = {
  render() {
    const f = UI.mem;
    const list = DB.users.filter(u => (!f.ban || u.ban === f.ban) && (!f.role || u.role === f.role) && (!f.status || u.status === f.status) && (!f.level || levelOf(u) === f.level) && (!f.act || (f.act === 'none' ? u.role !== 'SA' && u.status === 'active' && qState(u, curQuarter()) === 'none' : qMatch(u, curQuarter(), f.act)))
      && (!f.q || (u.name + u.email + (u.code || '')).toLowerCase().includes(f.q.toLowerCase())));
    const acts = u => {
      const a = [`<button class="btn sm" onclick="memberDetail('${u.id}')">Chi tiết</button>`];
      if (u.id === ME.id || u.role === 'SA' && ME.role !== 'SA') return a.join(' ');
      if (can('user.edit') && levelOf(u) === 'CTV') a.push(`<button class="btn sm pri" onclick="promote('${u.id}')">Xét lên Thành viên</button>`);
      if (can('user.edit')) a.push(`<button class="btn sm" onclick="memberForm('${u.id}')">Sửa</button>`, `<button class="btn sm" onclick="transferBan('${u.id}')">Chuyển ban</button>`);
      if (can('user.reset')) a.push(`<button class="btn sm" onclick="resetPass('${u.id}')">Cấp MK tạm</button>`);
      if (can('user.suspend')) a.push(`<button class="btn sm" onclick="toggleSuspend('${u.id}')">${u.status === 'active' ? 'Khóa' : 'Mở khóa'}</button>`);
      if (can('user.delete')) a.push(`<button class="btn sm bad" onclick="deleteMember('${u.id}')">Xóa</button>`);
      return a.join(' ');
    };
    const ovTag = u => {
      const ov = activeOverrides(u), a = ov.filter(o => o.type === 'add').length, r = ov.length - a;
      return ov.length ? ' ' + tag([a && '+' + a, r && '−' + r].filter(Boolean).join(' ') + ' quyền', 'pri') : '';
    };
    return `<div class="row between"><div><h1>Nhân sự</h1><p class="sub">${list.length} / ${DB.users.length} thành viên</p></div>
      ${can('user.create') ? `<button class="btn pri" onclick="memberForm()">${icon('plus', 15)} Tạo tài khoản</button>` : ''}</div>${membersDash()}
      <div class="filters"><input placeholder="Tìm tên, email, mã TNV" value="${esc(f.q)}" onchange="UI.mem.q=this.value;render()">
        <select onchange="UI.mem.ban=this.value;render()"><option value="">Tất cả ban</option>${opts(BANS, f.ban)}</select>
        <select onchange="UI.mem.role=this.value;render()"><option value="">Tất cả role</option>${opts(Object.entries(ROLES), f.role)}</select>
        <select onchange="UI.mem.status=this.value;render()"><option value="">Mọi trạng thái</option>${opts([['active', 'Đang hoạt động'], ['suspended', 'Tạm khóa']], f.status)}</select>
        ${levelSelect(f.level, 'UI.mem.level=this.value;render()')}<select onchange="UI.mem.act=this.value;render()"><option value="">Đăng ký ${qLabel(curQuarter())}: tất cả</option>${qFilterOpts(f.act)}</select></div>
      <div class="tw mobile-cards"><table class="t"><tr><th>Thành viên</th><th>Mã TNV</th><th>Email</th><th>Ban</th><th>Role</th><th>Trạng thái</th><th>Thao tác</th></tr>
        ${list.map(u => `<tr><td><div class="row">${ava(u)}<span>${esc(u.name)}${u.mustChange ? '<br>' + tag('Chưa đổi MK tạm', 'warn') : ''}</span></div></td><td style="white-space:nowrap"><b>${esc(u.code || '')}</b></td><td class="small">${esc(u.email)}</td><td>${esc(u.ban)}</td><td>${ROLES[u.role]}${ovTag(u)}<div style="margin-top:4px">${levelTag(u)}</div></td>
        <td>${tag(...STATUS[u.status])}${u.role !== 'SA' && u.status === 'active' ? `<div style="margin-top:4px">${qTag(u, curQuarter())}</div>` : ''}</td><td><div class="row">${acts(u)}</div></td></tr>`).join('')}</table></div>
      <div class="cards">${list.map(u => `<div class="mcard"><div class="row">${ava(u)}<div><b>${esc(u.name)}</b> <span class="small">${esc(u.code || '')}</span><div class="small muted">${ROLES[u.role]} · ${esc(u.ban)}</div>${levelTag(u)}</div><span style="flex:1"></span>${tag(...STATUS[u.status])}</div>
        <div class="small muted" style="margin:6px 0">${esc(u.email)} · ${esc(u.phone)}</div><div class="row">${acts(u)}</div></div>`).join('')}</div>`;
  }
};
function roleOptions() { return Object.entries(ROLES).filter(([k]) => k !== 'SA' || ME.role === 'SA'); }
function memberForm(id) {
  const u = id ? user(id) : { name: '', email: '', personalEmail: '', ban: BANS[1], role: 'TNV', status: 'active', level: 'CTV' };
  const temp = genPass();
  modal(id ? 'Sửa thành viên' : 'Tạo tài khoản mới', `
    <div class="grid g2"><div><label>Họ tên</label><input id="mf_name" value="${esc(u.name)}"></div>
    <div><label>Email nội bộ</label><input id="mf_email" value="${esc(u.email)}" placeholder="ten@tnv.vn"></div>
    <div><label>Email cá nhân (tùy chọn)</label><input id="mf_pe" value="${esc(u.personalEmail || '')}"></div>
    <div><label>Ban chính</label><select id="mf_ban">${opts(BANS, u.ban)}</select></div>
    <div><label>Role hệ thống</label><select id="mf_role">${opts(roleOptions(), u.role)}</select></div>
    <div><label>Trạng thái</label><select id="mf_status">${opts([['active', 'Đang hoạt động'], ['suspended', 'Tạm khóa']], u.status)}</select></div>
    <div><label>Cấp bậc</label><select id="mf_level">${opts(Object.entries(LEVELS), levelOf(u) || 'TV')}</select></div></div>
    ${id ? '<p class="small muted">Quyền được TB/PB cấp trong ban cũ sẽ hết hiệu lực khi chuyển sang ban khác.</p>' : `<div class="note">Mật khẩu tạm: <b>${temp}</b>. Hệ thống bắt buộc đổi mật khẩu ở lần đăng nhập đầu tiên. Trong bản demo mật khẩu hiện cho Admin đọc; bản thật có thể gửi qua email.</div>`}`,
    [{ label: id ? 'Lưu' : 'Tạo tài khoản', run() {
      const d = { name: v('mf_name'), email: v('mf_email').toLowerCase(), personalEmail: v('mf_pe').toLowerCase(), ban: v('mf_ban'), role: v('mf_role'), status: v('mf_status') };
      if (!d.name || !(d.email || d.personalEmail)) { toast('Cần họ tên và ít nhất một email'); return false; }
      if (DB.users.some(x => x.id !== id && d.email && x.email === d.email)) { toast('Email đã tồn tại'); return false; }
      const lv = v('mf_level'); if (lv === 'CTV' && !['TNV', 'SA'].includes(d.role)) { toast('CTV không giữ chức vụ. Xét lên Thành viên trước, hoặc để role Tình nguyện viên'); return false; }
      if (id) {
        if (u.ban !== d.ban) u.banHistory.push({ at: Date.now(), from: u.ban, to: d.ban, by: ME.id });
        if (u.role !== d.role) u.positions.push({ term: DB.term, role: d.role, ban: d.ban });
        if (d.role !== 'SA') { setLevel(u, lv, 'Sửa hồ sơ'); u.level = lv; } Object.assign(u, d); audit('Sửa thành viên', who(u));
      } else {
        DB.users.push(Object.assign(d, { id: nid('u'), code: nextMemberCode(), level: lv, pass: temp, mustChange: true, phone: '', hometown: '', avatar: '', dob: '', joined: Date.now(), banHistory: [], positions: [{ term: DB.term, role: d.role, ban: d.ban }] }));
        audit('Tạo tài khoản', `${d.name} (${d.code || nextMemberCode()}, ${d.email || d.personalEmail})`); toast('Đã tạo tài khoản');
      }
    } }]);
}
function memberDetail(id) {
  const u = user(id);
  modal('Hồ sơ: ' + esc(u.name), `<div class="row" style="margin-bottom:8px">${ava(u)}<div><b>${esc(u.name)}</b><div class="small muted">${ROLES[u.role]} · ${esc(u.ban)} · ${STATUS[u.status][0]}</div>${levelTag(u)}</div></div>
    <p class="small">${icon('mail', 14)} ${esc(u.email)} ${u.personalEmail ? '· ' + esc(u.personalEmail) : ''}<br>${icon('phone', 14)} ${esc(u.phone || '—')} · ${icon('home', 14)} ${esc(u.hometown || '—')} · ${icon('calendar', 14)} ${esc(u.dob || '—')}</p>${historyHtml(u)}`);
}
function transferBan(id) {
  const u = user(id);
  modal('Chuyển ban: ' + esc(u.name), `<p class="small">Ban hiện tại: <b>${esc(u.ban)}</b></p><label>Chuyển sang</label><select id="tb_ban">${opts(BANS.filter(b => b !== u.ban))}</select><p class="small muted">Lịch sử chuyển ban được lưu lại. Quyền do TB/PB ban cũ cấp sẽ hết hiệu lực.</p>`,
    [{ label: 'Chuyển', run() { const to = v('tb_ban'); u.banHistory.push({ at: Date.now(), from: u.ban, to, by: ME.id }); audit('Chuyển ban', `${who(u)}: ${u.ban} → ${to}`); u.ban = to; toast('Đã chuyển ban'); } }]);
}
function resetPass(id) {
  const u = user(id), p = genPass();
  modal('Cấp lại mật khẩu tạm', `<p>Cấp mật khẩu tạm mới cho <b>${esc(u.name)}</b>?</p><div class="note">Mật khẩu tạm: <b>${p}</b><br>Hệ thống gửi tới ${esc(u.email || u.personalEmail)} và hiện ở đây để Admin đọc cho thành viên. Thành viên phải đổi mật khẩu khi đăng nhập.</div>`,
    [{ label: 'Xác nhận cấp', run() { u.pass = p; u.mustChange = true; audit('Cấp lại mật khẩu tạm', who(u)); toast('Đã cấp mật khẩu tạm'); } }]);
}
function toggleSuspend(id) {
  const u = user(id); u.status = u.status === 'active' ? 'suspended' : 'active';
  audit(u.status === 'active' ? 'Mở khóa tài khoản' : 'Khóa tài khoản', who(u)); save(); toast('Đã cập nhật'); render();
}
function deleteMember(id) {
  const u = user(id);
  const debt = DB.debts.filter(d => d.uid === id).reduce((s, d) => s + debtLeft(d), 0);
  modal('Xác nhận xóa', `<p>Bạn có chắc muốn xóa hẳn tài khoản <b>${esc(u.name)}</b> (dừng hoạt động)? Thao tác không hoàn tác được.</p>
    ${debt ? `<div class="note bad">${icon('alert', 15)} Thành viên còn nợ <b>${money(debt)}</b>. Vẫn xóa được; khoản nợ được giữ lại dạng "nợ treo" để tiếp tục theo dõi. Admin sẽ nhận cảnh báo.</div>` : ''}`,
    [{ label: debt ? 'Vẫn xóa' : 'Xóa', cls: 'bad', run() {
      DB.users = DB.users.filter(x => x.id !== id);
      DB.debts.filter(d => d.uid === id).forEach(d => { d.orphanName = u.name; });
      audit('Xóa thành viên', who(u) + (debt ? ` (còn nợ ${money(debt)})` : ''));
      if (debt) notify(DB.users.filter(x => isAdmin(x)).map(x => x.id), `Đã xóa ${u.name} khi còn nợ ${money(debt)} (nợ treo)`, 'shop/debts');
      toast('Đã xóa');
    } }]);
}

// ---------- Phân quyền, cấp quyền trong ban, ủy quyền ----------
const grantableBans = () => Object.keys(BAN_GRANTS).filter(b => can('role.manage') || (LEAD_ROLES.includes(ME.role) && ME.ban === b));
VIEWS.permissions = {
  render() {
    const tabs = [['matrix', 'Ma trận quyền theo role'], can('role.manage') && ['bans', 'Quyền mặc định theo ban'], can('role.manage') && ['users', 'Quyền từng người'], grantableBans().length && ['ban', 'Cấp quyền trong ban'], ['history', 'Lịch sử cấp / thu hồi'], ['delegation', 'Ủy quyền']].filter(Boolean);
    const tab = tabs.some(t => t[0] === PARAM) ? PARAM : tabs[0][0];
    const body = { matrix: permMatrix, bans: permBans, users: permUsers, ban: permBan, history: permHistory, delegation: permDelegation }[tab]();
    return `<h1>Phân quyền & ủy quyền</h1><p class="sub">Quyền cuối cùng = quyền mặc định của role + quyền mặc định của ban + quyền được cấp thêm − quyền bị loại trừ. Nhóm "Truy cập module" quyết định ai mở được module nào (ví dụ khóa Nhân sự với TNV). Mỗi quyền là loại <b>Xem</b> hoặc <b>Thao tác</b> trong một khu vực.</p>
      <div class="tabs">${tabs.map(t => `<a href="#permissions/${t[0]}" class="${tab === t[0] ? 'on' : ''}">${t[1]}</a>`).join('')}</div>${body}`;
  }
};
const KIND = k => k === 'xem' ? tag('Xem', 'pri') : tag('Thao tác', 'warn');
const areas = () => [...new Set(PERMS.map(p => p.area))];
function permMatrix() {
  const edit = can('role.manage'), rs = Object.keys(ROLES).filter(r => r !== 'SA');
  return `<div class="row between" style="margin-bottom:10px"><p class="small muted" style="margin:0">${edit ? 'Tích / bỏ tích để đổi quyền mặc định của cả role. Super Admin luôn có toàn quyền.' : 'Chỉ Admin chỉnh được bảng này.'}</p>
    ${edit ? '<button class="btn sm" onclick="resetRolePerms()">Khôi phục mặc định</button>' : ''}</div>
    <div class="tw"><table class="t small matrix"><tr><th>Quyền</th><th>Loại</th>${rs.map(r => `<th title="${ROLES[r]}">${r}</th>`).join('')}</tr>
    ${areas().map(a => `<tr class="grp"><td colspan="${rs.length + 2}">${esc(a)}</td></tr>` + PERMS.filter(p => p.area === a).map(p => `<tr><td>${esc(p.label)}<div class="muted code">${p.code}</div></td><td>${KIND(p.kind)}</td>
      ${rs.map(r => { const on = DB.rolePerms[r].includes(p.code); return `<td class="c">${edit ? `<input type="checkbox" ${on ? 'checked' : ''} onchange="toggleRolePerm('${r}','${p.code}',this.checked)">` : on ? icon('check', 15) : ''}</td>`; }).join('')}</tr>`).join('')).join('')}</table></div>
    <p class="small muted">Ngoài bảng: ai cũng tạo được đơn hàng, đề xuất thu/chi, đăng ký sự kiện, viết báo cáo trong KGBC mình thuộc về, gửi khiếu nại. Duyệt cấp 1 phiếu do TB/PB của ban liên quan. Bỏ phiếu BTT gồm CHT, CHP, TBTC.</p>`;
}
// Quyền mọi thành viên của một ban đều có (ví dụ cả Ban Tài chính xem được tiền)
function permBans() {
  return `<p class="small muted">Tích để mọi thành viên của ban có quyền đó, bất kể role. Mặc định: cả Ban Tài chính có quyền "Xem tiền của khóa". Muốn loại trừ riêng một người thì vào tab "Quyền từng người".</p>
    <div class="tw"><table class="t small matrix"><tr><th>Quyền</th>${BANS.map(b => `<th title="${esc(b)}">${esc(b.replace('Ban ', ''))}</th>`).join('')}</tr>
    ${areas().map(a => `<tr class="grp"><td colspan="${BANS.length + 1}">${esc(a)}</td></tr>` + PERMS.filter(p => p.area === a).map(p => `<tr><td>${esc(p.label)}<div class="muted code">${p.code}</div></td>
      ${BANS.map(b => `<td class="c"><input type="checkbox" ${(DB.banPerms[b] || []).includes(p.code) ? 'checked' : ''} onchange="toggleBanPerm('${esc(b)}','${p.code}',this.checked)"></td>`).join('')}</tr>`).join('')).join('')}</table></div>`;
}
function toggleBanPerm(b, p, on) {
  const s = new Set(DB.banPerms[b] || []); on ? s.add(p) : s.delete(p); DB.banPerms[b] = [...s];
  audit('Đổi quyền mặc định của ban', `${b}: ${on ? 'thêm' : 'bỏ'} "${PERM[p].label}"`); save(); toast('Đã lưu');
}
function toggleRolePerm(r, p, on) {
  const s = new Set(DB.rolePerms[r]); on ? s.add(p) : s.delete(p); DB.rolePerms[r] = [...s];
  audit('Đổi quyền mặc định của role', `${r}: ${on ? 'thêm' : 'bỏ'} "${PERM[p].label}"`); save(); toast('Đã lưu');
}
function resetRolePerms() {
  if (!confirm('Khôi phục ma trận quyền về mặc định?')) return;
  DB.rolePerms = JSON.parse(JSON.stringify(ROLE_DEFAULTS)); audit('Khôi phục ma trận quyền', 'Về mặc định'); save(); render();
}
function permUsers() {
  return `<div class="tw"><table class="t"><tr><th>Thành viên</th><th>Ban</th><th>Role</th><th>Cấp thêm / loại trừ đang hiệu lực</th><th></th></tr>
    ${DB.users.map(u => { const ov = activeOverrides(u); return `<tr><td>${esc(u.name)}</td><td class="small">${esc(u.ban)}</td>
      <td><select style="width:auto" ${u.role === 'SA' && ME.role !== 'SA' ? 'disabled' : ''} onchange="setRole('${u.id}',this.value)">${opts(roleOptions().concat(u.role === 'SA' && ME.role !== 'SA' ? [['SA', 'Super Admin']] : []), u.role)}</select></td>
      <td class="small">${ov.map(o => tag((o.type === 'add' ? '+ ' : '− ') + PERM[o.perm].label, o.type === 'add' ? 'ok' : 'bad')).join(' ') || '<span class="muted">Theo role</span>'}</td>
      <td>${u.role === 'SA' ? '' : `<button class="btn sm" onclick="userPerms('${u.id}')">${icon('key', 14)} Tùy chỉnh quyền</button>`}</td></tr>`; }).join('')}</table></div>`;
}
function setRole(id, role) {
  const u = user(id); const old = u.role; u.role = role; u.positions.push({ term: DB.term, role, ban: u.ban });
  audit('Đổi role', `${who(u)}: ${old} → ${role}`); save(); toast('Đã đổi role'); render();
}
function userPerms(id) {
  const u = user(id), base = new Set(DB.rolePerms[u.role] || []), ov = activeOverrides(u);
  const cur = p => (ov.find(o => o.perm === p) || {}).type || 'role';
  modal('Tùy chỉnh quyền: ' + esc(u.name), `<p class="small muted">Role ${u.role} · ${esc(u.ban)}. Chọn "Theo role" để giữ mặc định, "Cấp thêm" hoặc "Loại trừ" để thay đổi riêng cho người này.</p>
    <div class="tw"><table class="t small"><tr><th>Quyền</th><th>Loại</th><th>Theo role</th><th>Thiết lập riêng</th><th>Kết quả</th></tr>
    ${areas().map(a => `<tr class="grp"><td colspan="5">${esc(a)}</td></tr>` + PERMS.filter(p => p.area === a).map(p => `<tr><td>${esc(p.label)}</td><td>${KIND(p.kind)}</td><td>${base.has(p.code) ? 'Có' : '<span class="muted">Không</span>'}</td>
      <td><select style="width:auto" id="up_${p.code.replace(/\./g, '_')}">${opts([['role', 'Theo role'], ['add', 'Cấp thêm'], ['remove', 'Loại trừ']], cur(p.code))}</select></td><td>${can(p.code, u) ? tag('Có', 'ok') : tag('Không')}</td></tr>`).join('')).join('')}</table></div>`,
    [{ label: 'Lưu', run() {
      let n = 0;
      PERMS.forEach(p => {
        const want = v('up_' + p.code.replace(/\./g, '_')), act = ov.filter(o => o.perm === p.code);
        if (want === cur(p.code)) return;
        act.forEach(o => revokeOverride(o));
        if (want !== 'role') DB.overrides.unshift({ id: nid('ov'), uid: u.id, perm: p.code, type: want, ban: '', by: ME.id, at: Date.now(), active: true });
        audit(want === 'role' ? 'Thu hồi thiết lập quyền riêng' : want === 'add' ? 'Cấp thêm quyền' : 'Loại trừ quyền', `${who(u)}: ${p.label}`); n++;
      });
      if (n) notify([u.id], `Quyền của bạn vừa được cập nhật (${n} thay đổi)`, 'profile');
      toast(n ? `Đã lưu ${n} thay đổi` : 'Không có thay đổi');
    } }], true);
}
function revokeOverride(o) { o.active = false; o.revokedBy = ME.id; o.revokedAt = Date.now(); }
UI.pb = { ban: '' };
function permBan() {
  const bans = grantableBans(), ban = bans.includes(UI.pb.ban) ? UI.pb.ban : bans[0], wl = BAN_GRANTS[ban];
  const tnvs = DB.users.filter(u => u.ban === ban && u.role === 'TNV' && u.status === 'active');
  const has = (u, p) => DB.overrides.some(o => o.uid === u.id && o.perm === p && o.type === 'add' && o.active && o.ban === ban);
  return `<div class="row between" style="margin-bottom:10px"><p class="small muted" style="margin:0">TB/PB cấp quyền cho TNV <b>trong ban mình</b>, chỉ trong danh sách cho phép của ban. Quyền dùng để thực hiện thật, hiệu lực đến khi thu hồi. Mọi lần cấp / thu hồi đều ghi log.</p>
    ${bans.length > 1 ? `<select style="width:auto" onchange="UI.pb.ban=this.value;render()">${opts(bans, ban)}</select>` : ''}</div>
    <div class="card"><h2>${esc(ban)}</h2><p class="small">Quyền được phép cấp: ${wl.map(p => tag(PERM[p].label, 'pri')).join(' ')}</p>
    ${tnvs.length ? `<div class="tw"><table class="t"><tr><th>TNV</th>${wl.map(p => `<th>${esc(PERM[p].label)}</th>`).join('')}</tr>
      ${tnvs.map(u => `<tr><td>${esc(u.name)}</td>${wl.map(p => `<td class="c"><label class="switch"><input type="checkbox" ${has(u, p) ? 'checked' : ''} onchange="banGrant('${u.id}','${p}','${ban}',this.checked)"><span></span></label></td>`).join('')}</tr>`).join('')}</table></div>`
      : '<p class="muted">Ban chưa có TNV nào đang hoạt động.</p>'}</div>`;
}
function banGrant(uid, p, ban, on) {
  const u = user(uid);
  if (!(can('role.manage') || (leadsBan(ME, ban) && LEAD_ROLES.includes(ME.role)))) return toast('Bạn không có quyền cấp trong ban này');
  if (u.ban !== ban || u.role !== 'TNV' || !BAN_GRANTS[ban].includes(p)) return toast('Chỉ cấp được quyền trong danh sách cho phép, cho TNV cùng ban');
  if (on) { DB.overrides.unshift({ id: nid('ov'), uid, perm: p, type: 'add', ban, by: ME.id, at: Date.now(), active: true }); audit('Cấp quyền trong ban', `${who(u)}: ${PERM[p].label}`); notify([uid], `${who(ME)} đã cấp cho bạn quyền "${PERM[p].label}"`, 'profile'); }
  else { DB.overrides.filter(o => o.uid === uid && o.perm === p && o.type === 'add' && o.active && o.ban === ban).forEach(revokeOverride); audit('Thu hồi quyền', `${who(u)}: ${PERM[p].label}`); notify([uid], `${who(ME)} đã thu hồi quyền "${PERM[p].label}"`, 'profile'); }
  save(); toast(on ? 'Đã cấp quyền' : 'Đã thu hồi'); render();
}
function permHistory() {
  const list = DB.overrides.filter(o => can('role.manage') || (o.ban && grantableBans().includes(o.ban)) || o.uid === ME.id || o.by === ME.id).sort((a, b) => Math.max(b.at, b.revokedAt || 0) - Math.max(a.at, a.revokedAt || 0));
  return `<div class="tw"><table class="t"><tr><th>Người nhận</th><th>Quyền</th><th>Kiểu</th><th>Phạm vi</th><th>Người cấp</th><th>Thời điểm cấp</th><th>Trạng thái</th></tr>
    ${list.map(o => `<tr><td>${esc(uname(o.uid))}</td><td>${esc(PERM[o.perm].label)}${o.note ? `<div class="small muted">${esc(o.note)}</div>` : ''}</td><td>${o.type === 'add' ? tag('Cấp thêm', 'ok') : tag('Loại trừ', 'bad')}</td>
      <td class="small">${o.ban ? esc(o.ban) : 'Admin cấp (toàn hệ thống)'}</td><td>${esc(uname(o.by))}</td><td class="small">${fdt(o.at)}</td>
      <td>${o.active ? (user(o.uid) && o.ban && user(o.uid).ban !== o.ban ? tag('Mất hiệu lực (đã chuyển ban)', 'warn') : tag('Đang hiệu lực', 'ok') + (canRevoke(o) ? ` <a class="small" onclick="revokeFromHistory('${o.id}')">Thu hồi</a>` : ''))
        : tag('Đã thu hồi') + `<div class="small muted">${esc(uname(o.revokedBy))} · ${fdt(o.revokedAt)}</div>`}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">Chưa có</td></tr>'}</table></div>`;
}
const canRevoke = o => can('role.manage') || (o.ban && leadsBan(ME, o.ban) && LEAD_ROLES.includes(ME.role));
function revokeFromHistory(id) { const o = DB.overrides.find(x => x.id === id); revokeOverride(o); audit('Thu hồi quyền', `${uname(o.uid)}: ${PERM[o.perm].label}`); notify([o.uid], `Quyền "${PERM[o.perm].label}" của bạn đã bị thu hồi`, 'profile'); save(); render(); }
function permDelegation() {
  const now = Date.now();
  return `<div class="row between"><p class="sub" style="margin:0">CHT ủy quyền cho CHP, TB cho PB cùng ban duyệt thay trong một khoảng thời gian. Mọi thao tác duyệt thay ghi rõ người duyệt thực tế và danh nghĩa.</p>
      ${isLeader() || isAdmin() ? `<button class="btn pri" onclick="delegationForm()">${icon('plus', 15)} Tạo ủy quyền</button>` : ''}</div>
      <div class="tw" style="margin-top:12px"><table class="t"><tr><th>Người ủy quyền</th><th>Người nhận</th><th>Từ</th><th>Đến</th><th>Ghi chú</th><th>Trạng thái</th><th></th></tr>
      ${DB.delegations.map(g => `<tr><td>${esc(uname(g.from))} <span class="small muted">${user(g.from) ? user(g.from).role : ''}</span></td><td>${esc(uname(g.to))} <span class="small muted">${user(g.to) ? user(g.to).role : ''}</span></td>
      <td>${fdt(g.start)}</td><td>${fdt(g.end)}</td><td>${esc(g.note)}</td><td>${g.end < now ? tag('Hết hạn') : g.start > now ? tag('Chưa bắt đầu', 'warn') : tag('Đang hiệu lực', 'ok')}</td>
      <td>${(g.from === ME.id || isAdmin()) && g.end >= now ? `<button class="btn sm bad" onclick="endDelegation('${g.id}')">Thu hồi</button>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">Chưa có ủy quyền</td></tr>'}</table></div>`;
}
function delegationForm() {
  const now = Date.now();
  const froms = isAdmin() ? DB.users.filter(u => ['CHT'].concat(LEAD_ROLES).filter(r => r !== 'PB').includes(u.role)) : [ME];
  modal('Tạo ủy quyền', `<label>Người ủy quyền</label><select id="dg_from" onchange="document.getElementById('dg_to').innerHTML=delegTos(this.value)">${opts(froms.map(u => [u.id, u.name + ' (' + u.role + ')']), ME.id)}</select>
    <label>Người được ủy quyền (CHT → CHP, TB → PB cùng ban)</label><select id="dg_to">${delegTos(froms.some(u => u.id === ME.id) ? ME.id : froms[0].id)}</select>
    <div class="grid g2"><div><label>Từ</label><input id="dg_s" type="datetime-local" value="${toDT(now)}"></div><div><label>Đến</label><input id="dg_e" type="datetime-local" value="${toDT(now + 3 * 86400000)}"></div></div>
    <label>Ghi chú</label><input id="dg_note" placeholder="VD: đi công tác">`,
    [{ label: 'Tạo', run() {
      if (!v('dg_to')) { toast('Không có người phù hợp để nhận ủy quyền'); return false; }
      const g = { id: nid('g'), from: v('dg_from'), to: v('dg_to'), start: fromDT(v('dg_s')), end: fromDT(v('dg_e')), note: v('dg_note'), by: ME.id };
      if (g.end <= g.start) { toast('Thời gian kết thúc phải sau thời gian bắt đầu'); return false; }
      DB.delegations.unshift(g); audit('Tạo ủy quyền', `${uname(g.from)} → ${uname(g.to)} (${fdt(g.start)} - ${fdt(g.end)})`);
      notify([g.to], `${uname(g.from)} đã ủy quyền cho bạn duyệt thay đến ${fdt(g.end)}`, 'permissions/delegation');
    } }]);
}
function delegTos(fromId) {
  const f = user(fromId);
  const list = DB.users.filter(u => u.status === 'active' && u.id !== f.id && (f.role === 'CHT' ? u.role === 'CHP' : u.ban === f.ban && u.role === 'PB'));
  return opts(list.map(u => [u.id, u.name + ' (' + u.role + ')'])) || '<option value="">(không có)</option>';
}
function endDelegation(id) { const g = DB.delegations.find(x => x.id === id); g.end = Date.now() - 1; audit('Thu hồi ủy quyền', `${uname(g.from)} → ${uname(g.to)}`); save(); render(); }

// ---------- Audit log và nhật ký lỗi ----------
UI.aud = { uid: '', from: '', to: '', q: '' };
VIEWS.audit = {
  render() {
    const tabs = [can('audit.view') && ['log', 'Audit log'], can('error.receive') && ['errors', `Lỗi hệ thống (${DB.errors.length})`]].filter(Boolean);
    if (!tabs.length) return '<p>Bạn không có quyền xem trang này.</p>';
    const tab = tabs.some(t => t[0] === PARAM) ? PARAM : tabs[0][0];
    let body;
    if (tab === 'errors') body = `<p class="small muted">Khi người dùng gặp lỗi mạng hoặc lỗi máy chủ, hệ thống báo cho họ và CC thông báo cho người có quyền "Nhận CC khi hệ thống báo lỗi" (mặc định CHT, Super Admin).</p><button class="btn sm" style="margin-bottom:14px" onclick="simulateError()">Giả lập lỗi mạng</button>
      <div class="tw"><table class="t"><tr><th>Thời gian</th><th>Người gặp lỗi</th><th>Ở đâu</th><th>Lỗi</th></tr>${DB.errors.map(e => `<tr><td class="small">${fdt(e.at)}</td><td>${esc(uname(e.uid))}</td><td>${esc(e.where)}</td><td class="small">${esc(e.msg)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Chưa có lỗi nào. Bấm "Giả lập lỗi mạng" ở trên để thử.</td></tr>'}</table></div>`;
    else {
      const f = UI.aud, from = f.from ? new Date(f.from).getTime() : 0, to = f.to ? new Date(f.to).getTime() + 86400000 : Infinity;
      const list = DB.audit.filter(a => (!f.uid || a.uid === f.uid) && a.at >= from && a.at < to && (!f.q || (a.action + a.detail).toLowerCase().includes(f.q.toLowerCase())));
      body = `<div class="filters"><select onchange="UI.aud.uid=this.value;render()"><option value="">Mọi người dùng</option>${opts(DB.users.map(u => [u.id, who(u)]), f.uid)}</select>
        <label style="margin:0">Từ</label><input type="date" value="${f.from}" onchange="UI.aud.from=this.value;render()"><label style="margin:0">đến</label><input type="date" value="${f.to}" onchange="UI.aud.to=this.value;render()">
        <input placeholder="Hành động, chi tiết…" value="${esc(f.q)}" onchange="UI.aud.q=this.value;render()"></div>
      <div class="tw"><table class="t"><tr><th>Thời gian</th><th>Người thực hiện</th><th>Hành động</th><th>Chi tiết</th></tr>
      ${list.slice(0, 300).map(a => `<tr><td class="small">${fdt(a.at)}</td><td>${a.uid ? esc(a.who || uname(a.uid)) : tag('Hệ thống')}</td><td>${esc(a.action)}</td><td class="small">${esc(a.detail)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Không có bản ghi</td></tr>'}</table></div>`;
    }
    return `<h1>Audit log</h1><p class="sub">Lịch sử ai đã làm gì: duyệt, cấp/thu hồi quyền, sửa, xóa…</p>
      <div class="tabs">${tabs.map(t => `<a href="#audit/${t[0]}" class="${tab === t[0] ? 'on' : ''}">${t[1]}</a>`).join('')}</div>${body}`;
  }
};

// ---------- Nhiệm kỳ ----------
const TERM_KEYS = ['vouchers', 'orders', 'campaigns', 'events', 'reports', 'complaints', 'requests'];
VIEWS.terms = {
  render() {
    if (!can('term.manage')) return '<p>Bạn không có quyền xem trang này.</p>';
    const old = TERM_KEYS.reduce((s, k) => s + DB[k].filter(x => x.term && x.term !== DB.term).length, 0);
    return `<h1>Quản lý nhiệm kỳ</h1><p class="sub">Nhiệm kỳ hiện tại: <b>${esc(DB.term)}</b></p>
      <div class="grid g2"><div class="card"><h2>Kết thúc nhiệm kỳ</h2>
        <p class="small">Bước 1: xuất toàn bộ dữ liệu ra file để lưu trữ. Bước 2: kết thúc nhiệm kỳ, dữ liệu cũ được đánh dấu thuộc nhiệm kỳ trước.</p>
        <div class="row"><button class="btn" onclick="exportAll('json')">Xuất JSON</button><button class="btn" onclick="exportAll('csv')">Xuất CSV (mở bằng Excel)</button></div>
        <div class="row" style="margin-top:12px"><button class="btn bad" onclick="endTerm()">Kết thúc nhiệm kỳ ${esc(DB.term)}</button></div></div>
      <div class="card"><h2>Dữ liệu nhiệm kỳ trước</h2><p class="small">Có <b>${old}</b> bản ghi thuộc các nhiệm kỳ trước.</p>
        <label class="chk"><input type="checkbox" ${DB.hideOld ? 'checked' : ''} onchange="DB.hideOld=this.checked;audit('Ẩn/hiện dữ liệu cũ',String(this.checked));save();render()"> Ẩn dữ liệu nhiệm kỳ trước khỏi các màn hình</label>
        <div class="row" style="margin-top:12px"><button class="btn bad" ${old ? '' : 'disabled'} onclick="purgeOld()">Xóa bớt dữ liệu cũ (sau khi đã xuất file)</button></div></div></div>
      <div class="card"><h2>Các nhiệm kỳ</h2><table class="t"><tr><th>Nhiệm kỳ</th><th>Trạng thái</th></tr>${DB.terms.map(t => `<tr><td>${esc(t.name)}</td><td>${t.ended ? tag('Đã kết thúc ' + fd(t.endedAt)) : tag('Hiện tại', 'ok')}</td></tr>`).join('')}</table></div>`;
  }
};
function exportAll(kind) {
  const stamp = new Date().toISOString().slice(0, 10);
  const data = { exportedAt: new Date().toISOString(), term: DB.term, users: DB.users.map(({ pass, ...u }) => u), rolePerms: DB.rolePerms, overrides: DB.overrides, vouchers: DB.vouchers, ledger: DB.ledger, products: DB.products, lots: DB.lots, orders: DB.orders, debts: DB.debts, campaigns: DB.campaigns, events: DB.events, spaces: DB.spaces, reports: DB.reports, complaints: DB.complaints, audit: DB.audit };
  if (kind === 'json') download(`nhiem-ky-${DB.term}-${stamp}.json`, JSON.stringify(data, null, 2), 'application/json');
  else {
    const csv = (rows, cols) => [cols.join(',')].concat(rows.map(r => cols.map(c => `"${String(typeof r[c] === 'object' ? JSON.stringify(r[c]) : r[c] ?? '').replace(/"/g, '""')}"`).join(','))).join('\n');
    const parts = [['THANH_VIEN', csv(data.users, ['name', 'email', 'ban', 'role', 'status', 'phone'])], ['PHIEU_THU_CHI', csv(DB.vouchers, ['code', 'type', 'amount', 'reason', 'ban', 'status', 'source', 'campaignId', 'term'])],
      ['SO_QUY', csv(DB.ledger.entries, ['at', 'type', 'amount', 'method', 'desc', 'source', 'status'])], ['DON_HANG', csv(DB.orders, ['code', 'customer', 'address', 'paid', 'approval', 'status', 'term'])],
      ['CHIEN_DICH', csv(DB.campaigns, ['code', 'name', 'start', 'end', 'status', 'term'])], ['SU_KIEN', csv(DB.events, ['code', 'campaignId', 'name', 'location', 'start', 'end', 'status', 'term'])]];
    download(`nhiem-ky-${DB.term}-${stamp}.csv`, '\uFEFF' + parts.map(p => '# ' + p[0] + '\n' + p[1]).join('\n\n'), 'text/csv');
  }
  audit('Xuất dữ liệu nhiệm kỳ', kind.toUpperCase()); save(); toast('Đã tạo file trên máy');
}
function endTerm() {
  modal('Kết thúc nhiệm kỳ ' + esc(DB.term), `<p>Bạn đã xuất file lưu trữ chưa? Sau khi kết thúc, dữ liệu hiện tại được đánh dấu thuộc nhiệm kỳ ${esc(DB.term)}.</p><label>Tên nhiệm kỳ mới</label><input id="nt_name" value="${Number(DB.term) + 1 || DB.term + '+'}">`,
    [{ label: 'Kết thúc và mở nhiệm kỳ mới', cls: 'bad', run() {
      const name = v('nt_name'); if (!name || DB.terms.some(t => t.name === name)) { toast('Tên nhiệm kỳ không hợp lệ'); return false; }
      const cur = DB.terms.find(t => t.name === DB.term); cur.ended = true; cur.endedAt = Date.now();
      DB.terms.push({ name, ended: false }); audit('Kết thúc nhiệm kỳ', `${DB.term} → ${name}`); DB.term = name; toast('Đã mở nhiệm kỳ ' + name);
    } }]);
}
function purgeOld() {
  modal('Xác nhận xóa', '<p>Bạn có chắc muốn xóa vĩnh viễn phiếu, đơn hàng, chiến dịch, sự kiện, báo cáo, khiếu nại thuộc các nhiệm kỳ trước? Hãy chắc chắn đã xuất file.</p>',
    [{ label: 'Xóa', cls: 'bad', run() { let n = 0; TERM_KEYS.forEach(k => { const b = DB[k].length; DB[k] = DB[k].filter(x => !x.term || x.term === DB.term); n += b - DB[k].length; }); audit('Xóa dữ liệu cũ', n + ' bản ghi'); toast('Đã xóa ' + n + ' bản ghi'); } }]);
}

// ---------- Cài đặt: tên tổ chức, logo ----------
VIEWS.settings = {
  render() {
    const s = DB.settings, mini = !!localStorage.getItem(KEY + '_mini');
    const personal = `<div class="card" style="max-width:640px"><h2>Cá nhân</h2>${chk('st_mini', mini, 'Thu gọn menu bên trái (chỉ hiện biểu tượng)', 'onchange="toggleSide()"')}
      <p class="small muted" style="margin-top:8px">Đổi mật khẩu, số điện thoại, ảnh đại diện ở <a href="#profile">Thông tin cá nhân</a>.</p></div>`;
    if (!can('role.manage')) return `<h1>Cài đặt</h1><p class="sub">Tùy chỉnh của riêng bạn trên máy này.</p>${personal}`;
    const rs = Object.keys(ROLES).filter(r => r !== 'SA');
    return `<h1>Cài đặt</h1><p class="sub">Module, tên tổ chức và logo.</p>
      <div class="card"><h2>Module: bật / tắt và ai được mở</h2><p class="small muted">Tắt module thì ẩn với tất cả mọi người (dữ liệu vẫn giữ). Tích theo role để quyết định role nào thấy module trên menu; cấp riêng cho từng người hoặc cả ban ở trang <a href="#permissions/users">Phân quyền</a>. Super Admin luôn mở được.</p>
        <div class="tw"><table class="t small matrix"><tr><th>Module</th><th>Bật</th>${rs.map(r => `<th title="${ROLES[r]}">${r}</th>`).join('')}<th>Theo ban / cá nhân</th></tr>
        ${Object.entries(MODULES).map(([k, [name, p]]) => `<tr><td><b>${esc(name)}</b><div class="muted code">${p}</div></td><td class="c"><input type="checkbox" ${modOn(k) ? 'checked' : ''} onchange="toggleModule('${k}',this.checked)"></td>
          ${rs.map(r => `<td class="c"><input type="checkbox" ${DB.rolePerms[r].includes(p) ? 'checked' : ''} ${modOn(k) ? '' : 'disabled'} onchange="toggleRolePerm('${r}','${p}',this.checked)"></td>`).join('')}
          <td class="small">${[BANS.filter(b => (DB.banPerms[b] || []).includes(p)).map(b => b.replace('Ban ', 'Ban ')).join(', '), DB.overrides.filter(o => o.active && o.perm === p).map(o => (o.type === 'add' ? '+' : '−') + uname(o.uid)).join(', ')].filter(Boolean).join(' · ') || '<span class="muted">—</span>'}</td></tr>`).join('')}</table></div></div>
      ${personal}
      <div class="grid g2"><div class="card"><h2>Logo</h2>
        <div class="row" style="gap:16px;margin-bottom:12px">${logoHtml('xl')}<div class="small muted">${s.logo ? 'Đang dùng ảnh đã tải lên.' : 'Chưa tải ảnh lên: đang dùng file <code>logo.png</code> trong thư mục demo nếu có, nếu không thì hiện chữ viết tắt.'}</div></div>
        <label>Chọn ảnh từ máy (PNG, JPG, SVG)</label><input type="file" id="st_logo" accept="image/*" onchange="uploadLogo(this)">
        <p class="small muted">Ảnh được thu nhỏ còn tối đa 256 px và chỉ lưu trong trình duyệt của máy này, không gửi đi đâu.</p>
        ${s.logo ? '<button class="btn bad sm" onclick="removeLogo()">Gỡ logo</button>' : ''}
        <div class="note small">Cách khác: chép file ảnh vào thư mục <code>D:\\CDCNTT\\demo_tnv</code> và đặt tên <code>logo.png</code>, logo sẽ tự hiện.</div></div>
      <div class="card"><h2>Tên tổ chức</h2><label>Tên hiển thị</label><input id="st_name" value="${esc(s.orgName)}">
        <div class="row end" style="margin-top:12px"><button class="btn pri" onclick="saveOrgName()">Lưu</button></div></div></div>`;
  }
};
function uploadLogo(inp) {
  const f = inp.files && inp.files[0]; if (!f) return;
  if (!f.type.startsWith('image/')) return toast('Hãy chọn file ảnh');
  const r = new FileReader();
  r.onload = () => {
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, 256 / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      DB.settings.logo = c.toDataURL('image/png'); audit('Đổi logo', f.name); save(); toast('Đã cập nhật logo'); render();
    };
    img.onerror = () => toast('Không đọc được ảnh');
    img.src = r.result;
  };
  r.readAsDataURL(f);
}
function toggleModule(k, on) {
  DB.modOff = DB.modOff || {}; if (on) delete DB.modOff[k]; else DB.modOff[k] = true;
  audit(on ? 'Bật module' : 'Tắt module', MODULES[k][0]); save(); render();
}
function removeLogo() { DB.settings.logo = ''; audit('Gỡ logo', ''); save(); render(); }
function saveOrgName() { const n = v('st_name'); if (!n) return toast('Nhập tên'); DB.settings.orgName = n; audit('Đổi tên tổ chức', n); save(); toast('Đã lưu'); render(); }
