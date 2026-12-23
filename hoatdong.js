// ===== Cấp bậc CTV / Thành viên · Đăng ký hoạt động quý kèm quỹ · Phiếu nộp công việc, kế hoạch trong KGBC =====

// ---------- Cấp bậc ----------
// Cộng tác viên (CTV) đăng ký sự kiện, bán hàng, có KPI nhưng không giữ chức vụ. Thành viên cao hơn CTV một bậc.
// Người giữ chức vụ luôn là Thành viên; Super Admin không tính cấp bậc.
const LEVELS = { TV: 'Thành viên', CTV: 'Cộng tác viên (CTV)' };
const levelOf = u => !u || u.role === 'SA' ? '' : u.role !== 'TNV' ? 'TV' : u.level || 'CTV';
const levelTag = u => { const l = levelOf(u); return l ? tag(l === 'TV' ? 'Thành viên' : 'CTV', l === 'TV' ? 'pri' : '') : ''; };
const levelSelect = (val, set) => `<select onchange="${set}"><option value="">CTV và Thành viên</option>${opts(Object.entries(LEVELS), val)}</select>`;
// Ai được biết quy mô nhân sự: người mở được module Nhân sự
const seesHeadcount = (u = ME) => can('view.members', u) && modOn('members');
function setLevel(u, to, note) {
  const from = levelOf(u); if (from === to) return;
  u.level = to; (u.levelHistory = u.levelHistory || []).push({ at: Date.now(), from, to, by: ME.id, note: note || '' });
}
function promote(id) {
  const u = user(id); if (!can('user.edit')) return toast('Cần quyền sửa thành viên');
  modal('Xét lên Thành viên: ' + esc(u.name), `<p class="small">${esc(who(u))} đang là <b>Cộng tác viên</b> của ${esc(u.ban)}. Lên Thành viên thì được giao chức vụ, và từ lần đăng ký quý sau đóng quỹ theo mức Thành viên (${money(DB.config.dues)} thay vì ${money(DB.config.duesCTV)}).</p>
    <label>Lý do / nhận xét</label><input id="lv_n" placeholder="VD: tham gia đủ 3 chiến dịch, hoàn thành KPI">`,
    [{ label: 'Lên Thành viên', run() {
      setLevel(u, 'TV', v('lv_n')); audit('Xét lên Thành viên', who(u) + (v('lv_n') ? ': ' + v('lv_n') : ''));
      notify([u.id], 'Chúc mừng, bạn đã được xét lên Thành viên chính thức', 'profile'); toast('Đã cập nhật cấp bậc');
    } }]);
}

// ---------- Đăng ký hoạt động quý ----------
// DB.qrounds: mỗi quý một đợt đăng ký {quarter, TV, CTV (mức quỹ chốt khi mở đợt), deadline, status}
// DB.qregs: {uid, quarter, status 'dk' | 'nghi', amount}. Chỉ người đã đăng ký mới phát sinh quỹ quý và được giao KPI.
const Q_REG = { dk: ['Hoạt động quý này', 'ok'], nghi: ['Không hoạt động quý này', ''], none: ['Chưa đăng ký', 'warn'] };
const roundOf = q => DB.qrounds.find(r => r.quarter === q);
const qRegOf = (uid, q) => DB.qregs.find(r => r.uid === uid && r.quarter === q);
const qState = (u, q) => { const r = qRegOf(u.id, q); return r ? r.status : 'none'; };
const qTag = (u, q) => { const s = qState(u, q), r = roundOf(q); return s === 'none' && r && r.status === 'closed' ? tag('Không đăng ký · không hoạt động') : tag(...Q_REG[s]); };
const qActive = (u, q = curQuarter()) => u.status === 'active' && u.role !== 'SA' && (!roundOf(q) || qState(u, q) === 'dk');
const duesRate = (u, q) => { const r = q && roundOf(q), l = levelOf(u) === 'CTV'; return r ? (l ? r.CTV : r.TV) : l ? DB.config.duesCTV : DB.config.dues; };
const duesAmt = (u, q) => { const r = qRegOf(u.id, q); return r && r.amount ? r.amount : duesRate(u, q); };
const nextQuarter = q => { const [y, n] = q.split('-Q').map(Number); return n === 4 ? `${y + 1}-Q1` : `${y}-Q${n + 1}`; };
const openRounds = () => DB.qrounds.filter(r => r.status === 'open').sort((a, b) => a.quarter < b.quarter ? -1 : 1);
const canQuarter = () => can('quarter.manage');
const qMembers = q => DB.users.filter(u => u.status === 'active' && u.role !== 'SA' && u.joined <= qEnd(q));
UI.qh = { q: '', ban: '', level: '', st: '', s: '' };
Object.assign(ICONS, { gift: '<rect x="3.5" y="9" width="17" height="4" rx="1"/><path d="M5 13v7.5h14V13M12 9v11.5M12 9C9 9 7 7.8 7 6s3.8-2.6 5 3c1.2-5.6 5-4.8 5-3s-2 3-5 3z"/>', target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>', cart: '<path d="M3 4h2.5l2 11h10l2-7.5H6.5"/><circle cx="9" cy="19" r="1.5"/><circle cx="16" cy="19" r="1.5"/>' });

VIEWS.quarter = {
  render() {
    const mine = ME.role === 'SA' ? '' : qMine();
    return `<h1>Đăng ký hoạt động quý</h1><p class="sub">Mỗi quý chi hội mở một đợt đăng ký. Đăng ký hoạt động thì đóng quỹ quý và nhận KPI; không đăng ký thì quý đó không phải đóng quỹ, vẫn đăng nhập và xem hệ thống bình thường.</p>${mine}${canQuarter() ? qManage() : ''}`;
  }
};
function qMine() {
  const rs = openRounds(), cq = curQuarter(), L = rs.map(r => r.quarter); if (!L.includes(cq) && roundOf(cq)) L.unshift(cq);
  const card = q => {
    const r = roundOf(q), s = qState(ME, q), reg = qRegOf(ME.id, q), d = duesOf(ME.id, q), open = r.status === 'open', late = Date.now() > r.deadline;
    return `<div class="card"><div class="row between"><h2 style="margin:0">${qLabel(q)}</h2>${qTag(ME, q)}</div>
      <p class="small">Mức quỹ của bạn (${levelOf(ME) === 'CTV' ? 'CTV' : 'Thành viên'}): <b>${money(duesAmt(ME, q))}</b> · hạn đăng ký ${fd(r.deadline)}${late && open ? ' ' + tag('Đã quá hạn', 'warn') : ''}</p>${r.note ? `<p class="small muted">${esc(r.note)}</p>` : ''}
      ${s === 'dk' ? `<div class="small">Đăng ký lúc ${fdt(reg.at)}${reg.late ? ' ' + tag('Muộn', 'warn') : ''}</div><div class="row" style="margin-top:10px">Quỹ quý: ${tag(...DUES_STATUS[d ? d.status : 'none'])}${unpaid(d ? d.status : 'none') ? `<button class="btn sm pri" onclick="payReport('quy','${q}')">Tôi đã đóng</button>` : ''}</div>` : ''}
      ${s === 'nghi' ? `<div class="small muted">Lý do: ${esc(reg.reason || '—')}</div>` : ''}
      ${open ? `<div class="row" style="margin-top:12px">${s !== 'dk' ? `<button class="btn pri" onclick="qRegister('${q}')">Đăng ký hoạt động</button>` : ''}${s !== 'nghi' && !(d && ['cho', 'xac_nhan'].includes(d.status)) ? `<a class="small ${s === 'dk' ? 'linkbad' : ''}" onclick="qDecline('${q}')">${s === 'dk' ? 'Hủy đăng ký quý này' : 'Tôi không hoạt động quý này'}</a>` : ''}</div>`
        : s === 'none' ? '<p class="small muted">Đợt đăng ký đã đóng. Muốn hoạt động lại quý này thì nhờ Ban Nhân sự đăng ký hộ.</p>' : ''}</div>`;
  };
  const past = quarters().filter(q => !L.includes(q)).reverse();
  return `<div class="grid g2">${L.map(card).join('') || '<div class="card"><p class="muted">Chưa mở đợt đăng ký nào.</p></div>'}
    ${past.length ? `<div class="card"><h2>Các quý trước của bạn</h2><table class="t small">${past.map(q => `<tr><td>${qLabel(q)}</td><td>${qTag(ME, q)}</td><td>${qState(ME, q) === 'dk' ? tag(...DUES_STATUS[duesState(ME.id, q)]) : ''}</td></tr>`).join('')}</table></div>` : ''}</div>`;
}
const financeUids = () => DB.users.filter(u => u.status === 'active' && can('dues.confirm', u)).map(u => u.id);
function qRegister(q) {
  const r = roundOf(q); if (!r || r.status !== 'open') return toast('Đợt đăng ký đã đóng');
  const amt = duesRate(ME, q), late = Date.now() > r.deadline;
  modal('Đăng ký hoạt động ' + qLabel(q), `${late ? '<div class="note warn small">Đã quá hạn, đăng ký sẽ bị gắn nhãn muộn.</div>' : ''}
    <p class="small">Bạn đăng ký hoạt động với cấp bậc <b>${LEVELS[levelOf(ME)]}</b>, quỹ quý <b>${money(amt)}</b>.</p>
    <label class="chk"><input type="radio" name="qr_pay" value="later" checked onchange="document.getElementById('qr_box').style.display='none'"> Đăng ký trước, đóng quỹ sau</label>
    <label class="chk"><input type="radio" name="qr_pay" value="now" onchange="document.getElementById('qr_box').style.display=''"> Tôi đã đóng quỹ luôn</label>
    <div id="qr_box" style="display:none">${qrBlock(qrInfo('quy', q), payContent('quy', q))}<div class="grid g2"><div><label>Hình thức</label><select id="qr_m">${opts([['chuyen_khoan', 'Chuyển khoản'], ['tien_mat', 'Tiền mặt']])}</select></div><div><label>Link ảnh chuyển khoản (nếu có)</label><input id="qr_p" placeholder="https://..."></div></div></div>`,
    [{ label: 'Đăng ký', run() {
      const now = (document.querySelector('[name=qr_pay]:checked') || {}).value === 'now', method = v('qr_m'), proof = v('qr_p');
      DB.qregs = DB.qregs.filter(x => !(x.uid === ME.id && x.quarter === q));
      DB.qregs.push({ id: nid('qr'), uid: ME.id, quarter: q, status: 'dk', at: Date.now(), late, amount: amt, level: levelOf(ME), by: ME.id });
      audit('Đăng ký hoạt động quý', `${qLabel(q)}${late ? ' (muộn)' : ''} · quỹ ${money(amt)}`);
      if (now && unpaid(duesState(ME.id, q))) {
        const d = { id: nid('du'), code: genCode(CODE.dues, DB.dues), uid: ME.id, kind: 'quy', quarter: q, eventId: '', colId: '', amount: amt, method, proof, note: 'Đóng khi đăng ký hoạt động quý', status: 'cho', at: Date.now() };
        DB.dues.push(d); notify(financeUids(), `${who(ME)} đăng ký ${qLabel(q)} và báo đã đóng quỹ, cần kiểm tra`, 'finance/dues/confirm');
      }
      toast(now ? 'Đã đăng ký, chờ Ban Tài chính xác nhận quỹ' : 'Đã đăng ký. Nhớ đóng quỹ quý ' + money(amt));
    } }]);
}
function qDecline(q) {
  modal('Không hoạt động ' + qLabel(q), '<p class="small">Quý này bạn không phải đóng quỹ và không được giao KPI. Đổi ý thì đăng ký lại khi đợt còn mở.</p><label>Lý do</label><input id="qn_r" placeholder="VD: bận thi, đi thực tập">',
    [{ label: 'Xác nhận', run() {
      if (!v('qn_r')) { toast('Nhập lý do'); return false; }
      DB.qregs = DB.qregs.filter(x => !(x.uid === ME.id && x.quarter === q));
      DB.qregs.push({ id: nid('qr'), uid: ME.id, quarter: q, status: 'nghi', at: Date.now(), reason: v('qn_r'), by: ME.id });
      DB.dues = DB.dues.filter(d => !(d.uid === ME.id && d.quarter === q && d.status === 'tu_choi')); audit('Báo không hoạt động quý', `${qLabel(q)}: ${v('qn_r')}`);
    } }]);
}
// ----- Phần quản lý (Ban Nhân sự, Ban Tài chính, BTT) -----
function qManage() {
  const f = UI.qh, qs = DB.qrounds.map(r => r.quarter).sort().reverse(), q = qs.includes(f.q) ? f.q : qs.includes(curQuarter()) ? curQuarter() : qs[0], r = q && roundOf(q);
  const missing = [curQuarter(), nextQuarter(curQuarter())].filter(x => !roundOf(x));
  const head = `<div class="row between" style="margin:22px 0 12px"><h2 style="margin:0">Quản lý đợt đăng ký</h2>${missing.length ? `<button class="btn pri" onclick="qRoundForm()">${icon('plus', 15)} Mở đợt đăng ký</button>` : ''}</div>`;
  if (!r) return head + '<p class="muted">Chưa có đợt nào.</p>';
  const all = qMembers(q), n = s => all.filter(u => qState(u, q) === s).length, pay = can('dues.confirm') || seesMoney();
  const L = all.filter(u => (!f.ban || u.ban === f.ban) && (!f.level || levelOf(u) === f.level) && (!f.st || qState(u, q) === f.st) && (!f.s || (u.name + ' ' + u.code).toLowerCase().includes(f.s.toLowerCase())));
  return head + `<div class="grid g4" style="margin-bottom:14px">${statTile('Đã đăng ký ' + qLabel(q), n('dk'), `trên ${all.length} người`, '', 'ok')}${statTile('Không hoạt động', n('nghi'), 'đã báo nghỉ quý này')}${statTile('Chưa đăng ký', n('none'), r.status === 'open' ? 'hạn ' + fd(r.deadline) : 'đợt đã đóng, tính là không hoạt động', '', n('none') ? 'warn' : '')}
      ${statTile('Mức quỹ quý', money(r.TV), `Thành viên · CTV ${money(r.CTV)}`)}</div>
    <div class="filters"><select onchange="UI.qh.q=this.value;render()">${opts(qs.map(x => [x, qLabel(x) + (roundOf(x).status === 'open' ? ' (đang mở)' : '')]), q)}</select>
      <input placeholder="Tìm tên, mã TNV" value="${esc(f.s)}" onchange="UI.qh.s=this.value;render()"><select onchange="UI.qh.ban=this.value;render()"><option value="">Mọi ban</option>${opts(BANS, f.ban)}</select>
      ${levelSelect(f.level, 'UI.qh.level=this.value;render()')}<select onchange="UI.qh.st=this.value;render()"><option value="">Mọi trạng thái</option>${opts(Object.entries(Q_REG).map(([k, x]) => [k, x[0]]), f.st)}</select><span style="flex:1"></span>
      ${r.status === 'open' ? `${n('none') ? `<button class="btn sm" onclick="qRemind('${q}')">Nhắc ${n('none')} người chưa đăng ký</button>` : ''}<button class="btn sm" onclick="qRoundForm('${q}')">Sửa hạn / ghi chú</button><button class="btn sm" onclick="qClose('${q}')">Đóng đợt</button>` : `<button class="btn sm" onclick="qClose('${q}',true)">Mở lại đợt</button>`}</div>
    <div class="tw"><table class="t"><tr><th>Người</th><th>Ban</th><th>Cấp bậc</th><th>Trạng thái</th>${pay ? '<th>Quỹ quý</th>' : ''}<th>Ghi hộ</th></tr>
    ${L.map(u => { const s = qState(u, q), g = qRegOf(u.id, q), ds = duesState(u.id, q); return `<tr><td>${esc(who(u))}</td><td class="small">${esc(u.ban)}</td><td>${levelTag(u)}</td><td>${qTag(u, q)}${g ? `<div class="small muted">${fdt(g.at)}${g.late ? ' · muộn' : ''}${g.reason ? ' · ' + esc(g.reason) : ''}${g.by !== u.id ? ' · ghi hộ bởi ' + esc(uname(g.by)) : ''}</div>` : ''}</td>
      ${pay ? `<td>${s === 'dk' ? `${money(duesAmt(u, q))} ${tag(...DUES_STATUS[ds])}` : '—'}</td>` : ''}<td><div class="row">${s !== 'dk' ? `<button class="btn sm" onclick="qSet('${u.id}','${q}','dk')">Hoạt động</button>` : ''}${s !== 'nghi' && !['cho', 'xac_nhan'].includes(ds) ? `<button class="btn sm" onclick="qSet('${u.id}','${q}','nghi')">Không hoạt động</button>` : ''}</div></td></tr>`; }).join('') || '<tr><td colspan="6" class="muted">Không có ai trong bộ lọc này</td></tr>'}</table></div>`;
}
function qRoundForm(q) {
  if (!canQuarter()) return toast('Bạn không có quyền mở đợt đăng ký');
  const r = q && roundOf(q), can0 = [curQuarter(), nextQuarter(curQuarter())].filter(x => !roundOf(x));
  modal(r ? 'Sửa đợt ' + qLabel(q) : 'Mở đợt đăng ký hoạt động quý', `<div class="grid g2"><div><label>Quý</label><select id="qf_q" ${r ? 'disabled' : ''}>${opts((r ? [q] : can0).map(x => [x, qLabel(x)]))}</select></div><div><label>Hạn đăng ký</label><input id="qf_d" type="date" value="${toDay(r ? r.deadline : Date.now() + 10 * DAY)}"></div>
    <div><label>Quỹ quý của Thành viên (đ)</label><input id="qf_tv" type="number" min="0" step="10000" value="${r ? r.TV : DB.config.dues}" ${r ? 'disabled' : ''}></div><div><label>Quỹ quý của CTV (đ)</label><input id="qf_ctv" type="number" min="0" step="10000" value="${r ? r.CTV : DB.config.duesCTV}" ${r ? 'disabled' : ''}></div></div>
    <label>Lời nhắn</label><input id="qf_n" value="${esc(r ? r.note : '')}" placeholder="VD: quý này có chiến dịch Tết, mong mọi người tham gia đủ">
    <p class="small muted">${r ? 'Mức quỹ đã chốt khi mở đợt nên không đổi được.' : 'Mức quỹ được chốt cho cả đợt. Mở xong, hệ thống gửi thông báo cho mọi thành viên và CTV đang có tài khoản hoạt động.'}</p>`,
    [{ label: r ? 'Lưu' : 'Mở đợt và thông báo', run() {
      if (!v('qf_d')) { toast('Chọn hạn đăng ký'); return false; }
      const deadline = dayStart(new Date(v('qf_d') + 'T00:00')) + DAY - 1;
      if (r) { const old = r.deadline; r.deadline = deadline; r.note = v('qf_n'); if (old !== deadline) notify(qMembers(q).filter(u => qState(u, q) === 'none').map(u => u.id), `Hạn đăng ký hoạt động ${qLabel(q)} đổi thành ${fd(deadline)}`, 'quarter'); audit('Sửa đợt đăng ký quý', qLabel(q)); return; }
      const TV = Number(v('qf_tv')), CTV = Number(v('qf_ctv')), nq = v('qf_q'); if (!(TV > 0 && CTV > 0)) { toast('Nhập mức quỹ của Thành viên và CTV'); return false; }
      DB.qrounds.push({ id: nid('qd'), quarter: nq, TV, CTV, deadline, note: v('qf_n'), status: 'open', creator: ME.id, at: Date.now() }); UI.qh.q = nq;
      qMembers(nq).forEach(u => notify([u.id], `Mở đăng ký hoạt động ${qLabel(nq)}: quỹ ${money(levelOf(u) === 'CTV' ? CTV : TV)}, hạn ${fd(deadline)}`, 'quarter'));
      audit('Mở đợt đăng ký quý', `${qLabel(nq)} · Thành viên ${money(TV)}, CTV ${money(CTV)}, hạn ${fd(deadline)}`); toast('Đã mở đợt và gửi thông báo');
    } }]);
}
function qRemind(q) { const ids = qMembers(q).filter(u => qState(u, q) === 'none').map(u => u.id); notify(ids, `Nhắc đăng ký hoạt động ${qLabel(q)}, hạn ${fd(roundOf(q).deadline)}`, 'quarter'); audit('Nhắc đăng ký quý', `${ids.length} người, ${qLabel(q)}`); save(); toast(`Đã nhắc ${ids.length} người`); }
function qClose(q, reopen) {
  const r = roundOf(q), none = qMembers(q).filter(u => qState(u, q) === 'none');
  if (!reopen && !confirm(`Đóng đợt đăng ký ${qLabel(q)}? ${none.length} người chưa đăng ký sẽ tính là không hoạt động quý này.`)) return;
  r.status = reopen ? 'open' : 'closed'; if (!reopen) notify(none.map(u => u.id), `Đợt đăng ký ${qLabel(q)} đã đóng. Bạn chưa đăng ký nên được tính là không hoạt động quý này.`, 'quarter');
  audit(reopen ? 'Mở lại đợt đăng ký quý' : 'Đóng đợt đăng ký quý', qLabel(q)); save(); render();
}
function qSet(uid, q, status) {
  const u = user(uid);
  DB.qregs = DB.qregs.filter(x => !(x.uid === uid && x.quarter === q));
  DB.qregs.push(Object.assign({ id: nid('qr'), uid, quarter: q, status, at: Date.now(), by: ME.id }, status === 'dk' ? { amount: duesRate(u, q), level: levelOf(u), late: Date.now() > roundOf(q).deadline } : { reason: 'Người quản lý ghi hộ' }));
  if (status === 'nghi') DB.dues = DB.dues.filter(d => !(d.uid === uid && d.quarter === q && d.status === 'tu_choi'));
  notify([uid], `${who(ME)} ghi nhận bạn ${status === 'dk' ? 'đăng ký hoạt động' : 'không hoạt động'} ${qLabel(q)}`, 'quarter'); audit('Ghi hộ đăng ký quý', `${who(u)}: ${Q_REG[status][0]} (${qLabel(q)})`); save(); render();
}

// ---------- Phiếu nộp công việc / kế hoạch (trong KGBC) ----------
// DB.tasks: phiếu do người phụ trách tạo (loại, hạn, ai phải nộp). DB.subs: bài nộp của từng người, gồm link và file nhỏ.
const TASK_TYPES = { cv: 'Công việc', kh: 'Kế hoạch' };
const SUB_ST = { none: ['Chưa nộp', 'bad'], cho: ['Đã nộp, chờ xem', 'warn'], dat: ['Đạt', 'ok'], sua: ['Cần sửa', 'bad'] };
const FILE_MAX = 500 * 1024;
const spaceTasks = s => DB.tasks.filter(t => t.spaceId === s.id).sort((a, b) => b.at - a.at);
const subOf = (t, uid) => DB.subs.find(x => x.taskId === t.id && x.uid === uid);
const subState = (t, uid) => { const x = subOf(t, uid); return x ? x.status : 'none'; };
const taskNeeds = (t, uid) => t.status === 'open' && t.uids.includes(uid) && ['none', 'sua'].includes(subState(t, uid));
const canTask = s => canEditSpace(s) || (s.members.includes(ME.id) && (isLeader() || can('report_space.create')));
const canReview = t => { const s = DB.spaces.find(x => x.id === t.spaceId); return t.creator === ME.id || (s && canTask(s)); };
const subLate = (t, x) => x.at > t.deadline;
const isUrl = u => /^https?:\/\/\S+$/i.test(u);
const fileLink = f => typeof f === 'string' ? (isUrl(f) ? `<a href="${esc(f)}" target="_blank" rel="noopener">${esc(f)}</a>` : esc(f))
  : f.data ? `<a href="${esc(f.data)}" download="${esc(f.name)}">${icon('clip', 13)} ${esc(f.name)}</a> <span class="muted">(${Math.max(1, Math.round((f.size || 0) / 1024))} KB)</span>` : `<a href="${esc(f.url)}" target="_blank" rel="noopener">${esc(f.name || f.url)}</a>`;
const fileList = L => (L || []).map(f => `<div class="fl">${fileLink(f)}</div>`).join('');
// Mỗi dòng: "tên | https://..." hoặc chỉ link
function parseLinks(text) {
  const out = [], bad = [];
  text.split('\n').map(x => x.trim()).filter(Boolean).forEach(l => { const i = l.lastIndexOf('|'), url = (i < 0 ? l : l.slice(i + 1)).trim(), name = i < 0 ? '' : l.slice(0, i).trim(); isUrl(url) ? out.push({ name, url }) : bad.push(l); });
  return { out, bad };
}
const linksText = L => (L || []).filter(f => f.url).map(f => f.name ? `${f.name} | ${f.url}` : f.url).join('\n');
let UP = [];
function upRender() { const el = document.getElementById('up_list'); if (el) el.innerHTML = UP.map((f, i) => `<div class="fl">${icon('clip', 13)} ${esc(f.name)} <span class="muted small">(${Math.max(1, Math.round(f.size / 1024))} KB)</span> <a class="small linkbad" onclick="UP.splice(${i},1);upRender()">Bỏ</a></div>`).join(''); }
function upAdd(inp) {
  [...inp.files].forEach(f => {
    if (f.size > FILE_MAX) return toast(`"${f.name}" quá 500 KB. Tải lên Drive rồi dán link nhé.`);
    if (UP.length >= 5) return toast('Tối đa 5 file mỗi lần nộp');
    const r = new FileReader(); r.onload = () => { UP.push({ name: f.name, size: f.size, data: r.result }); upRender(); }; r.readAsDataURL(f);
  }); inp.value = '';
}
const filesField = L => { UP = (L || []).filter(f => f.data).slice(); return `<label>Link (mỗi dòng một link, có thể ghi "tên | link")</label><textarea id="up_links" placeholder="Kế hoạch truyền thông | https://docs.google.com/...">${esc(linksText(L))}</textarea>
  <label>File (tối đa 500 KB mỗi file, lưu trên máy này)</label><input type="file" multiple onchange="upAdd(this)"><div id="up_list" style="margin-top:6px"></div>`; };

function spaceTabs(s, sub) {
  const n = spaceTasks(s).filter(t => taskNeeds(t, ME.id)).length;
  return `<div class="tabs">${[['', 'Báo cáo ngày'], ['tasks', `Phiếu nộp công việc, kế hoạch${n ? ` (${n})` : ''}`], ['files', 'Tổng hợp link & file']].map(([k, t]) => `<a href="#kgbc/${s.id}${k ? '/' + k : ''}" class="${sub === k || (k === 'tasks' && sub === 't') ? 'on' : ''}">${t}</a>`).join('')}</div>`;
}
const taskDue = t => t.status !== 'open' ? tag('Đã đóng') : Date.now() > t.deadline ? tag('Quá hạn', 'bad') : t.deadline - Date.now() < 2 * DAY ? tag('Sắp hết hạn', 'warn') : tag('Đang nhận', 'pri');
function spaceTasksHtml(s) {
  const L = spaceTasks(s);
  return `<div class="row between" style="margin-bottom:12px"><p class="small muted" style="margin:0;max-width:640px">Người phụ trách tạo phiếu, chọn ai phải nộp và hạn nộp. Thành viên nộp link hoặc file; người phụ trách xem rồi đánh dấu đạt hoặc yêu cầu sửa.</p>${canTask(s) ? `<button class="btn pri" onclick="taskForm('${s.id}')">${icon('plus', 15)} Tạo phiếu nộp</button>` : ''}</div>
    <div class="tw"><table class="t"><tr><th>Phiếu</th><th>Loại</th><th>Hạn nộp</th><th>Đã nộp</th><th>Của bạn</th><th></th></tr>
    ${L.map(t => { const done = t.uids.filter(id => subOf(t, id)).length; return `<tr><td><a href="#kgbc/${s.id}/t/${t.id}"><b>${esc(t.title)}</b></a><div class="small muted">${t.code} · ${esc(uname(t.creator))}</div></td><td>${tag(TASK_TYPES[t.type], t.type === 'kh' ? 'pri' : '')}</td><td>${fdt(t.deadline)}<div>${taskDue(t)}</div></td>
      <td>${done}/${t.uids.length}</td><td>${t.uids.includes(ME.id) ? tag(...SUB_ST[subState(t, ME.id)]) : '—'}</td><td>${taskNeeds(t, ME.id) ? `<button class="btn sm pri" onclick="subForm('${t.id}')">${subOf(t, ME.id) ? 'Nộp lại' : 'Nộp'}</button>` : `<a class="btn sm" href="#kgbc/${s.id}/t/${t.id}">Xem</a>`}</td></tr>`; }).join('') || '<tr><td colspan="6" class="muted">Chưa có phiếu nào</td></tr>'}</table></div>`;
}
function taskForm(sid, tid) {
  const s = DB.spaces.find(x => x.id === sid), t = tid ? DB.tasks.find(x => x.id === tid) : null; if (!canTask(s)) return toast('Bạn không tạo được phiếu trong KGBC này');
  const mem = s.members.filter(id => user(id) && user(id).status === 'active'), sel = t ? t.uids : mem.filter(id => id !== ME.id && !['SA', 'CHT', 'CHP'].includes(user(id).role));
  modal(t ? 'Sửa phiếu ' + t.code : 'Tạo phiếu nộp', `<div class="grid g2"><div><label>Loại</label><select id="tk_t" ${t ? 'disabled' : ''}>${opts(Object.entries(TASK_TYPES), t ? t.type : 'cv')}</select></div><div><label>Hạn nộp</label><input id="tk_d" type="datetime-local" value="${toDT(t ? t.deadline : dayStart(Date.now()) + 3 * DAY + 22 * HOUR)}"></div></div>
    <label>Tiêu đề</label><input id="tk_n" value="${esc(t ? t.title : '')}" placeholder="VD: Kế hoạch truyền thông tuần 2"><label>Yêu cầu</label><textarea id="tk_x">${esc(t ? t.desc : '')}</textarea>
    <label>Ai phải nộp <a class="small" onclick="document.querySelectorAll('.tkm').forEach(c=>c.checked=true)" style="margin-left:8px">Chọn hết</a> <a class="small" onclick="document.querySelectorAll('.tkm').forEach(c=>c.checked=false)" style="margin-left:8px">Bỏ hết</a></label>
    <div class="pick">${mem.map(id => `<label class="chk"><input type="checkbox" class="tkm" value="${id}" ${sel.includes(id) ? 'checked' : ''}> <span>${esc(uname(id))} <span class="muted">${esc(user(id).ban)}</span></span></label>`).join('')}</div>${filesField(t && t.files)}`,
    [{ label: t ? 'Lưu' : 'Tạo và thông báo', run() {
      const uids = [...document.querySelectorAll('.tkm:checked')].map(c => c.value), dl = fromDT(v('tk_d')), lk = parseLinks(v('up_links'));
      if (!v('tk_n') || !dl) { toast('Cần tiêu đề và hạn nộp'); return false; }
      if (!uids.length) { toast('Chọn ít nhất một người phải nộp'); return false; }
      if (lk.bad.length) { toast('Link chưa đúng: ' + lk.bad[0]); return false; }
      const d = { title: v('tk_n'), desc: v('tk_x'), deadline: dl, uids, files: lk.out.concat(UP) };
      const msg = x => `Phiếu ${TASK_TYPES[x.type].toLowerCase()} "${x.title}" cần bạn nộp trước ${fdt(x.deadline)}`;
      if (t) { const add = uids.filter(x => !t.uids.includes(x)), moved = t.deadline !== dl; Object.assign(t, d); notify(add, msg(t), `kgbc/${sid}/t/${t.id}`); if (moved) notify(uids.filter(x => !add.includes(x) && taskNeeds(t, x)), `Phiếu "${t.title}" đổi hạn nộp: ${fdt(dl)}`, `kgbc/${sid}/t/${t.id}`); audit('Sửa phiếu nộp', `${t.code} ${t.title}`); return; }
      const type = v('tk_t'), n = Object.assign({ id: nid('tk'), code: genCode(type === 'kh' ? CODE.plan : CODE.task, DB.tasks), spaceId: sid, type, creator: ME.id, at: Date.now(), status: 'open', term: DB.term }, d);
      DB.tasks.push(n); notify(uids, msg(n), `kgbc/${sid}/t/${n.id}`); audit('Tạo phiếu nộp', `${n.code} ${n.title} · ${uids.length} người`); toast(`Đã tạo ${n.code}, báo ${uids.length} người`);
    } }], true); upRender();
}
function taskDetail(s, t) {
  const mine = t.uids.includes(ME.id), rv = canReview(t), miss = t.uids.filter(id => !subOf(t, id));
  const row = id => { const x = subOf(t, id); return `<tr><td>${esc(uname(id))}<div class="small muted">${esc((user(id) || {}).ban || '')}</div></td><td>${tag(...SUB_ST[x ? x.status : 'none'])}${x && subLate(t, x) ? ' ' + tag('Nộp muộn', 'warn') : ''}</td><td class="small">${x ? fdt(x.at) : '—'}</td><td class="small">${x ? `${x.note ? `<div>${esc(x.note)}</div>` : ''}${fileList(x.files)}` : '—'}${x && x.review ? `<div class="muted">Nhận xét của ${esc(uname(x.review.by))}: ${esc(x.review.note || 'Đạt')}</div>` : ''}</td>
    ${rv ? `<td>${x && id !== ME.id ? `<div class="row">${x.status !== 'dat' ? `<button class="btn sm ok" onclick="subReview('${x.id}',true)">Đạt</button>` : ''}<button class="btn sm" onclick="subReview('${x.id}',false)">Yêu cầu sửa</button></div>` : ''}</td>` : ''}</tr>`; };
  return `<a href="#kgbc/${s.id}/tasks">← Các phiếu nộp</a><div class="card" style="margin-top:10px"><div class="row between"><div><h2 style="margin:0">${esc(t.title)}</h2><div class="small muted">${t.code} · ${TASK_TYPES[t.type]} · tạo bởi ${esc(uname(t.creator))} ${fdt(t.at)}</div></div>${taskDue(t)}</div>
      <p class="small">Hạn nộp: <b>${fdt(t.deadline)}</b> · đã nộp ${t.uids.length - miss.length}/${t.uids.length}</p>${t.desc ? `<p style="white-space:pre-wrap">${esc(t.desc)}</p>` : ''}${fileList(t.files)}
      <div class="row" style="margin-top:12px">${mine && t.status === 'open' && subState(t, ME.id) !== 'dat' ? `<button class="btn pri" onclick="subForm('${t.id}')">${subOf(t, ME.id) ? 'Sửa bài nộp' : 'Nộp bài'}</button>` : ''}
      ${rv ? `${t.status === 'open' && miss.length ? `<button class="btn" onclick="taskRemind('${t.id}')">Nhắc ${miss.length} người chưa nộp</button>` : ''}<button class="btn" onclick="taskForm('${s.id}','${t.id}')">Sửa phiếu</button><button class="btn" onclick="taskToggle('${t.id}')">${t.status === 'open' ? 'Đóng phiếu' : 'Mở lại'}</button><button class="btn bad" onclick="taskDelete('${t.id}')">Xóa</button>` : ''}</div></div>
    <div class="tw"><table class="t"><tr><th>Người nộp</th><th>Trạng thái</th><th>Nộp lúc</th><th>Nội dung, link, file</th>${rv ? '<th>Xem xét</th>' : ''}</tr>${t.uids.map(row).join('')}</table></div>`;
}
function subForm(tid) {
  const t = DB.tasks.find(x => x.id === tid), old = subOf(t, ME.id); if (t.status !== 'open') return toast('Phiếu đã đóng');
  modal('Nộp: ' + esc(t.title), `<p class="small muted">Hạn nộp ${fdt(t.deadline)}.${Date.now() > t.deadline ? ' Đã quá hạn, bài nộp sẽ bị gắn nhãn muộn.' : ''}</p>${old && old.status === 'sua' ? `<div class="note warn small">Cần sửa: ${esc(old.review.note)}</div>` : ''}
    <label>${t.type === 'kh' ? 'Tóm tắt kế hoạch' : 'Kết quả công việc'}</label><textarea id="sb_n">${esc(old ? old.note : '')}</textarea>${filesField(old && old.files)}`,
    [{ label: 'Nộp', run() {
      const lk = parseLinks(v('up_links')); if (lk.bad.length) { toast('Link chưa đúng: ' + lk.bad[0]); return false; }
      const files = lk.out.concat(UP); if (!v('sb_n') && !files.length) { toast('Nhập nội dung hoặc đính kèm link, file'); return false; }
      const d = { note: v('sb_n'), files, at: Date.now(), status: 'cho', review: null };
      old ? Object.assign(old, d) : DB.subs.push(Object.assign({ id: nid('sb'), taskId: t.id, uid: ME.id }, d));
      notify([t.creator], `${who(ME)} đã nộp "${t.title}"${d.at > t.deadline ? ' (muộn)' : ''}`, `kgbc/${t.spaceId}/t/${t.id}`); audit('Nộp phiếu công việc', `${t.code} ${t.title}`); toast('Đã nộp');
    } }], true); upRender();
}
function subReview(id, ok) {
  const x = DB.subs.find(y => y.id === id), t = DB.tasks.find(y => y.id === x.taskId);
  const done = note => { x.status = ok ? 'dat' : 'sua'; x.review = { by: ME.id, at: Date.now(), note }; notify([x.uid], ok ? `Bài nộp "${t.title}" của bạn đã đạt` : `Bài nộp "${t.title}" cần sửa: ${note}`, `kgbc/${t.spaceId}/t/${t.id}`); audit('Xem bài nộp', `${t.code} ${uname(x.uid)}: ${SUB_ST[x.status][0]}`); };
  if (ok) { done(''); save(); return render(); }
  modal('Yêu cầu sửa', '<label>Cần sửa gì</label><textarea id="sv_n"></textarea>', [{ label: 'Gửi', run() { if (!v('sv_n')) { toast('Nhập nội dung cần sửa'); return false; } done(v('sv_n')); } }]);
}
function taskRemind(id) { const t = DB.tasks.find(x => x.id === id), ids = t.uids.filter(u => !subOf(t, u)); notify(ids, `Nhắc nộp "${t.title}", hạn ${fdt(t.deadline)}`, `kgbc/${t.spaceId}/t/${t.id}`); audit('Nhắc nộp phiếu', `${t.code}: ${ids.length} người`); save(); toast(`Đã nhắc ${ids.length} người`); }
function taskToggle(id) { const t = DB.tasks.find(x => x.id === id); t.status = t.status === 'open' ? 'closed' : 'open'; audit(t.status === 'open' ? 'Mở lại phiếu nộp' : 'Đóng phiếu nộp', t.code); save(); render(); }
function taskDelete(id) { const t = DB.tasks.find(x => x.id === id); confirmDelete(`phiếu "${esc(t.title)}" và các bài đã nộp`, () => { DB.tasks = DB.tasks.filter(x => x.id !== id); DB.subs = DB.subs.filter(x => x.taskId !== id); audit('Xóa phiếu nộp', `${t.code} ${t.title}`); location.hash = `#kgbc/${t.spaceId}/tasks`; }); }
// Gom mọi link, file của KGBC: phiếu giao, bài nộp, báo cáo ngày
function spaceFiles(s) {
  const R = []; const add = (at, uid, kind, title, link, files) => (files || []).forEach(f => R.push({ at, uid, kind, title, link, f }));
  spaceTasks(s).forEach(t => { const l = `#kgbc/${s.id}/t/${t.id}`; add(t.at, t.creator, 'Tài liệu giao việc', t.title, l, t.files); DB.subs.filter(x => x.taskId === t.id).forEach(x => add(x.at, x.uid, TASK_TYPES[t.type], t.title, l, x.files)); });
  DB.reports.filter(r => r.spaceId === s.id).forEach(r => add(r.day, r.uid, 'Báo cáo ngày', r.title, '#kgbc/' + s.id, r.files));
  return R.sort((a, b) => b.at - a.at);
}
UI.sf = { kind: '', uid: '', from: '', to: '' };
const spaceFilesFiltered = s => { const f = UI.sf; return spaceFiles(s).filter(r => (!f.kind || r.kind === f.kind) && (!f.uid || r.uid === f.uid) && (!f.from || r.at >= dayStart(new Date(f.from + 'T00:00'))) && (!f.to || r.at < dayStart(new Date(f.to + 'T00:00')) + DAY)); };
function spaceFilesHtml(s) {
  const f = UI.sf, all = spaceFiles(s), L = spaceFilesFiltered(s);
  return `<div class="filters"><select onchange="UI.sf.kind=this.value;render()"><option value="">Mọi loại</option>${opts([...new Set(all.map(r => r.kind))], f.kind)}</select><select onchange="UI.sf.uid=this.value;render()"><option value="">Mọi người</option>${opts([...new Set(all.map(r => r.uid))].map(id => [id, uname(id)]), f.uid)}</select>
      <span class="small">Từ</span><input type="date" value="${f.from}" onchange="UI.sf.from=this.value;render()"><span class="small">đến</span><input type="date" value="${f.to}" onchange="UI.sf.to=this.value;render()"><span style="flex:1"></span>${L.length ? `<button class="btn sm" onclick="spaceFilesCSV('${s.id}')">Xuất CSV</button>` : ''}</div>
    <div class="tw"><table class="t"><tr><th>Ngày</th><th>Người</th><th>Loại</th><th>Thuộc</th><th>Link / file</th></tr>${L.map(r => `<tr><td style="white-space:nowrap">${fd(r.at)}</td><td>${esc(uname(r.uid))}</td><td>${tag(r.kind)}</td><td><a href="${r.link}">${esc(r.title)}</a></td><td class="fl">${fileLink(r.f)}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Chưa có link hay file nào</td></tr>'}</table></div>`;
}
function spaceFilesCSV(sid) {
  const s = DB.spaces.find(x => x.id === sid), q = x => `"${String(x ?? '').replace(/"/g, '""')}"`, L = spaceFilesFiltered(s);
  download('link-file-kgbc.csv', '\ufeff' + [['Ngày', 'Người', 'Loại', 'Thuộc', 'Tên', 'Link']].concat(L.map(r => [fd(r.at), uname(r.uid), r.kind, r.title, r.f.name || '', typeof r.f === 'string' ? r.f : r.f.url || '(file lưu trong hệ thống)'])).map(r => r.map(q).join(',')).join('\n'), 'text/csv');
}
const myTasks = () => DB.tasks.filter(t => taskNeeds(t, ME.id) && DB.spaces.some(s => s.id === t.spaceId && canSeeSpace(s))).sort((a, b) => a.deadline - b.deadline);
function myTasksHtml() {
  const L = myTasks(); if (!L.length) return '';
  return `<h3>Phiếu bạn cần nộp</h3><div class="grid g2">${L.map(t => `<div class="card" style="margin:0"><div class="row between"><a href="#kgbc/${t.spaceId}/t/${t.id}"><b>${esc(t.title)}</b></a>${taskDue(t)}</div><div class="small muted" style="margin:6px 0">${TASK_TYPES[t.type]} · hạn ${fdt(t.deadline)}${subState(t, ME.id) === 'sua' ? ' · cần sửa lại' : ''}</div><button class="btn sm pri" onclick="subForm('${t.id}')">Nộp</button></div>`).join('')}</div>`;
}
// Nhắc khi đăng nhập: phiếu sắp / đã quá hạn, đợt đăng ký quý sắp đóng (mỗi việc nhắc một lần cho mỗi mốc)
function extraReminders() {
  const now = Date.now(), once = (key, text, link) => { if (!DB.notifs.some(n => n.uid === ME.id && n.key === key)) DB.notifs.unshift({ id: nid('n'), uid: ME.id, key, text, link, read: false, at: now }); };
  if (modOk('kgbc')) myTasks().forEach(t => { const l = `kgbc/${t.spaceId}/t/${t.id}`; if (now > t.deadline) once(`tk:${t.id}:qua:${t.deadline}`, `Phiếu "${t.title}" đã quá hạn nộp`, l); else if (t.deadline - now < DAY) once(`tk:${t.id}:gan:${t.deadline}`, `Phiếu "${t.title}" sắp hết hạn: ${fdt(t.deadline)}`, l); });
  if (ME.role !== 'SA') openRounds().filter(r => qState(ME, r.quarter) === 'none' && r.deadline > now && r.deadline - now < 3 * DAY).forEach(r => once(`qd:${r.id}:${r.deadline}`, `Sắp hết hạn đăng ký hoạt động ${qLabel(r.quarter)} (${fd(r.deadline)})`, 'quarter'));
}
