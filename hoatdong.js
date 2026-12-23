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
  u.level = to; qReprice(u); (u.levelHistory = u.levelHistory || []).push({ at: Date.now(), from, to, by: ME.id, note: note || '' });
}
function promote(id) {
  const u = user(id); if (!can('user.edit')) return toast('Cần quyền sửa thành viên');
  modal('Xét lên Thành viên: ' + esc(u.name), `<p class="small">${esc(who(u))} đang là <b>Cộng tác viên</b> của ${esc(u.ban)}. Lên Thành viên thì được giao chức vụ, và đóng quỹ theo mức Thành viên cho các quý chưa tới mà chưa đóng (quý hiện tại giữ mức CTV).</p>
    <label>Lý do / nhận xét</label><input id="lv_n" placeholder="VD: tham gia đủ 3 chiến dịch, hoàn thành KPI">`,
    [{ label: 'Lên Thành viên', run() {
      setLevel(u, 'TV', v('lv_n')); audit('Xét lên Thành viên', who(u) + (v('lv_n') ? ': ' + v('lv_n') : ''));
      notify([u.id], 'Chúc mừng, bạn đã được xét lên Thành viên chính thức', 'profile'); toast('Đã cập nhật cấp bậc');
    } }]);
}

// ---------- Đăng ký hoạt động quý ----------
// DB.qrounds: mỗi quý một đợt {quarter, TV, CTV (quỹ Chi hội), HTV, HCTV (quỹ Hội), deadline, status}; mở được nhiều quý một lần, sửa được mức quỹ sau khi mở (chỉ tính lại người chưa đóng)
// DB.qregs: {uid, quarter, status 'dk' | 'nghi', scope 'ch' | 'hoi' | 'both', parts {ch, h}, amount = ch + h}. Chỉ người đã đăng ký mới phát sinh quỹ quý.
// Đăng ký "chỉ Hội" thì không tính là hoạt động ở Chi hội và không được giao KPI. Quỹ Hội là tiền thu hộ, vào túi hoi:thu.
const Q_SCOPE = { ch: 'Chỉ Chi hội', hoi: 'Chỉ Hội', both: 'Cả Chi hội và Hội' };
const Q_SHORT = { ch: 'Chi hội', hoi: 'Hội', both: 'Chi hội + Hội' };
const Q_REG = { dk: ['Hoạt động quý này', 'ok'], nghi: ['Không hoạt động quý này', ''], none: ['Chưa đăng ký', 'warn'] };
const roundOf = q => DB.qrounds.find(r => r.quarter === q);
const qRegOf = (uid, q) => DB.qregs.find(r => r.uid === uid && r.quarter === q);
const qState = (u, q) => { const r = qRegOf(u.id, q); return r ? r.status : 'none'; };
const qTag = (u, q) => { const s = qState(u, q), r = roundOf(q); return s === 'none' && r && r.status === 'closed' ? tag('Không đăng ký · không hoạt động') : s === 'dk' ? tag('Hoạt động · ' + Q_SHORT[qScope(u, q)], 'ok') : tag(...Q_REG[s]); };
const qScope = (u, q) => (qRegOf(u.id, q) || {}).scope || 'ch';
const qInHoi = (u, q = curQuarter()) => qState(u, q) === 'dk' && qScope(u, q) !== 'ch';
// Lọc theo trạng thái đăng ký, kể cả theo kiểu Chi hội / Hội / cả hai
const qMatch = (u, q, st) => st.startsWith('sc:') ? qState(u, q) === 'dk' && qScope(u, q) === st.slice(3) : qState(u, q) === st;
const qFilterOpts = val => opts([['dk', 'Đã đăng ký (mọi kiểu)'], ['sc:ch', 'Chỉ Chi hội'], ['sc:hoi', 'Chỉ Hội'], ['sc:both', 'Cả Chi hội và Hội'], ['nghi', Q_REG.nghi[0]], ['none', Q_REG.none[0]]], val);
const qActive = (u, q = curQuarter()) => u.status === 'active' && u.role !== 'SA' && (!roundOf(q) || (qState(u, q) === 'dk' && qScope(u, q) !== 'hoi'));
// Mức quỹ theo cấp bậc và kiểu đăng ký: {ch: quỹ Chi hội, h: quỹ Hội}
const qRates = (u, q, lv = levelOf(u)) => { const r = (q && roundOf(q)) || {}, C = DB.config, l = lv === 'CTV', d = (x, y) => x === undefined ? y || 0 : x; return l ? { ch: d(r.CTV, C.duesCTV), h: d(r.HCTV, C.duesHCTV) } : { ch: d(r.TV, C.dues), h: d(r.HTV, C.duesH) }; };
const qParts = (u, q, scope = 'ch', lv = levelOf(u)) => { const x = qRates(u, q, lv); return { ch: scope === 'hoi' ? 0 : x.ch, h: scope === 'ch' ? 0 : x.h }; };
const duesParts = (u, q) => { const r = qRegOf(u.id, q); return r && r.status === 'dk' ? r.parts || { ch: r.amount, h: 0 } : qParts(u, q); };
const duesAmt = (u, q) => { const p = duesParts(u, q); return p.ch + p.h; };
const partsText = p => p.ch && p.h ? `Chi hội ${money(p.ch)} + Hội ${money(p.h)}` : p.h ? 'quỹ Hội' : 'quỹ Chi hội';
const qDue = q => q <= curQuarter(); // đến quý nào mới tính nợ quý đó; quý sau đóng trước được
const qLocked = (uid, q) => ['cho', 'xac_nhan'].includes(duesState(uid, q));
const qReg = (u, q, scope, extra) => { const parts = qParts(u, q, scope); return Object.assign({ id: nid('qr'), uid: u.id, quarter: q, status: 'dk', at: Date.now(), scope, parts, amount: parts.ch + parts.h, level: levelOf(u), late: Date.now() > roundOf(q).deadline, by: ME.id }, extra); };
const dropRejected = (uid, q) => { DB.dues = DB.dues.filter(d => !(d.uid === uid && d.quarter === q && d.status === 'tu_choi')); };
// Người đã đăng ký quý q mà chưa đóng: tính lại theo mức quỹ hiện tại của đợt (giữ cấp bậc lúc đăng ký). Trả về những người đổi số tiền
const qUnpaidRegs = q => DB.qregs.filter(g => g.quarter === q && g.status === 'dk' && user(g.uid) && !qLocked(g.uid, q));
function qRepriceRound(q) {
  return qUnpaidRegs(q).filter(g => { const u = user(g.uid), p = qParts(u, q, g.scope || 'ch', g.level || levelOf(u)), a = p.ch + p.h, old = g.parts || { ch: g.amount, h: 0 }, diff = p.ch !== old.ch || p.h !== old.h; g.parts = p; g.amount = a; return diff; });
}
// Đổi cấp bậc: tính lại các quý chưa tới mà chưa đóng
function qReprice(u) { DB.qregs.filter(g => g.uid === u.id && g.status === 'dk' && !qDue(g.quarter) && !qLocked(u.id, g.quarter)).forEach(g => { g.parts = qParts(u, g.quarter, g.scope || 'ch'); g.amount = g.parts.ch + g.parts.h; g.level = levelOf(u); }); }
const nextQuarter = q => { const [y, n] = q.split('-Q').map(Number); return n === 4 ? `${y + 1}-Q1` : `${y}-Q${n + 1}`; };
const openRounds = () => DB.qrounds.filter(r => r.status === 'open').sort((a, b) => a.quarter < b.quarter ? -1 : 1);
const qRate0 = (r, k) => r[k] === undefined ? DB.config[{ TV: 'dues', CTV: 'duesCTV', HTV: 'duesH', HCTV: 'duesHCTV' }[k]] || 0 : r[k];
const canQuarter = () => can('quarter.manage');
const qMembers = q => DB.users.filter(u => u.status === 'active' && u.role !== 'SA' && u.joined <= qEnd(q));
UI.qh = { q: '', ban: '', level: '', st: '', s: '' };
Object.assign(ICONS, { gift: '<rect x="3.5" y="9" width="17" height="4" rx="1"/><path d="M5 13v7.5h14V13M12 9v11.5M12 9C9 9 7 7.8 7 6s3.8-2.6 5 3c1.2-5.6 5-4.8 5-3s-2 3-5 3z"/>', target: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>', cart: '<path d="M3 4h2.5l2 11h10l2-7.5H6.5"/><circle cx="9" cy="19" r="1.5"/><circle cx="16" cy="19" r="1.5"/>' });

VIEWS.quarter = {
  render() {
    const mine = ME.role === 'SA' ? '' : qMine();
    return `<h1>Đăng ký hoạt động quý</h1><p class="sub">Chọn quý bạn hoạt động và kiểu đăng ký: chỉ Chi hội, chỉ Hội hoặc cả hai (tiền quỹ bằng tổng hai mức). Có thể đăng ký nhiều quý một lần, đến quý nào mới tính quỹ quý đó. Không đăng ký thì không phải đóng quỹ, vẫn đăng nhập bình thường.</p>${mine}${canQuarter() ? qManage() : ''}`;
  }
};
function qMine() {
  const rs = openRounds(), cq = curQuarter(), L = rs.map(r => r.quarter); if (!L.includes(cq) && roundOf(cq)) L.unshift(cq);
  const card = q => {
    const r = roundOf(q), s = qState(ME, q), reg = qRegOf(ME.id, q), d = duesOf(ME.id, q), st = d ? d.status : 'none', open = r.status === 'open', late = Date.now() > r.deadline, x = qRates(ME, q), amt = duesAmt(ME, q), lock = qLocked(ME.id, q);
    return `<div class="card"><div class="row between"><h2 style="margin:0">${qLabel(q)}</h2>${qTag(ME, q)}</div>
      <p class="small">Mức quỹ ${levelOf(ME) === 'CTV' ? 'CTV' : 'Thành viên'}: Chi hội <b>${money(x.ch)}</b> · Hội <b>${money(x.h)}</b> · cả hai <b>${money(x.ch + x.h)}</b><br>Hạn đăng ký ${fd(r.deadline)}${late && open ? ' ' + tag('Đã quá hạn', 'warn') : ''}</p>${r.note ? `<p class="small muted">${esc(r.note)}</p>` : ''}
      ${s === 'dk' ? `<div class="small">Bạn đăng ký <b>${Q_SCOPE[qScope(ME, q)].replace(/^C/, 'c')}</b> lúc ${fdt(reg.at)}${reg.late ? ' ' + tag('Muộn', 'warn') : ''}</div>${amt ? `<div class="row" style="margin-top:10px">Quỹ quý <b>${money(amt)}</b> ${!qDue(q) && unpaid(st) ? tag('Chưa đến kỳ') : tag(...DUES_STATUS[st])}${unpaid(st) ? `<button class="btn sm ${qDue(q) ? 'pri' : ''}" onclick="payReport('quy','${q}')">${qDue(q) ? 'Tôi đã đóng' : 'Đóng trước'}</button>` : ''}</div>` : ''}` : ''}
      ${s === 'nghi' ? `<div class="small muted">Lý do: ${esc(reg.reason || '—')}</div>` : ''}
      ${open ? `<div class="row" style="margin-top:12px">${s !== 'dk' ? `<button class="btn pri" onclick="qRegister('${q}')">Đăng ký hoạt động</button>` : !lock ? `<button class="btn sm" onclick="qRegister('${q}')">Đổi kiểu đăng ký</button>` : ''}${s !== 'nghi' && !lock ? `<a class="small ${s === 'dk' ? 'linkbad' : ''}" onclick="qDecline('${q}')">${s === 'dk' ? 'Hủy đăng ký quý này' : 'Tôi không hoạt động quý này'}</a>` : ''}</div>`
        : s === 'none' ? '<p class="small muted">Đợt đăng ký đã đóng. Muốn hoạt động lại quý này thì nhờ Ban Nhân sự đăng ký hộ.</p>' : ''}</div>`;
  };
  const wait = rs.filter(r => qState(ME, r.quarter) === 'none');
  const past = quarters().filter(q => !L.includes(q)).reverse();
  return `${wait.length > 1 ? `<div class="note row between"><span>Đang mở đăng ký <b>${wait.length} quý</b> bạn chưa đăng ký.</span><button class="btn pri" onclick="qRegister('',true)">Đăng ký nhiều quý cùng lúc</button></div>` : ''}<div class="grid g2">${L.map(card).join('') || '<div class="card"><p class="muted">Chưa mở đợt đăng ký nào.</p></div>'}
    ${past.length ? `<div class="card"><h2>Các quý trước của bạn</h2><div class="tw"><table class="t small">${past.map(q => `<tr><td>${qLabel(q)}</td><td>${qTag(ME, q)}</td><td>${qState(ME, q) === 'dk' ? tag(...DUES_STATUS[duesState(ME.id, q)]) : ''}</td></tr>`).join('')}</table></div></div>` : ''}</div>`;
}
const financeUids = () => DB.users.filter(u => u.status === 'active' && can('dues.confirm', u)).map(u => u.id);
let QR_ROWS = [];
function qRegSum() {
  let t = 0, n = 0;
  QR_ROWS.forEach((q, i) => { const p = qParts(ME, q, v('qs_s' + i)), a = p.ch + p.h; document.getElementById('qs_a' + i).textContent = money(a); if (document.getElementById('qs_c' + i).checked) { t += a; n++; } });
  document.getElementById('qs_t').innerHTML = `${n} quý · tổng quỹ <b>${money(t)}</b>`;
}
// q: quý được tick sẵn; all: tick sẵn mọi quý chưa đăng ký
function qRegister(q, all) {
  const last = DB.qregs.filter(g => g.uid === ME.id && g.status === 'dk').sort((a, b) => a.quarter < b.quarter ? 1 : -1)[0];
  QR_ROWS = openRounds().map(r => r.quarter).filter(x => x === q || (!qLocked(ME.id, x) && qState(ME, x) !== 'dk'));
  if (!QR_ROWS.length || (q && (!roundOf(q) || roundOf(q).status !== 'open'))) return toast('Đợt đăng ký đã đóng');
  if (q && qLocked(ME.id, q)) return toast('Bạn đã báo đóng quỹ quý này nên không đổi kiểu đăng ký được');
  modal('Đăng ký hoạt động quý', `<p class="small">Cấp bậc của bạn: <b>${LEVELS[levelOf(ME)]}</b>. Tick quý bạn sẽ hoạt động và chọn kiểu đăng ký. Chọn cả hai thì quỹ bằng tổng quỹ Chi hội và quỹ Hội.</p>
    ${QR_ROWS.map((x, i) => { const r = roundOf(x), sc = qState(ME, x) === 'dk' ? qScope(ME, x) : last ? last.scope || 'ch' : 'ch'; return `<div class="qrow"><label class="chk"><input type="checkbox" id="qs_c${i}" ${x === q || (all && qState(ME, x) === 'none') ? 'checked' : ''} onchange="qRegSum()"> <b>${qLabel(x)}</b></label>
      <select id="qs_s${i}" onchange="qRegSum()">${opts(Object.entries(Q_SCOPE), sc)}</select><b id="qs_a${i}"></b><span class="small muted">hạn ${fd(r.deadline)}${Date.now() > r.deadline ? ' · quá hạn, sẽ gắn nhãn muộn' : ''}</span></div>`; }).join('')}
    <div class="note" id="qs_t"></div>
    <p class="small muted">Chỉ đăng ký ở Hội thì không được giao KPI của Chi hội. Quý chưa tới thì chưa phải đóng quỹ.</p>
    <label class="chk"><input type="radio" name="qr_pay" value="later" checked onchange="document.getElementById('qr_box').style.display='none'"> Đăng ký trước, đóng quỹ sau</label>
    <label class="chk"><input type="radio" name="qr_pay" value="now" onchange="document.getElementById('qr_box').style.display=''"> Tôi đã đóng luôn cho các quý đã tick</label>
    <div id="qr_box" style="display:none">${qrBlock(qrInfo('quy', ''), payContent('quy', q || QR_ROWS.join('+')))}<div class="grid g2"><div><label>Hình thức</label><select id="qr_m">${opts([['chuyen_khoan', 'Chuyển khoản'], ['tien_mat', 'Tiền mặt']])}</select></div><div><label>Link ảnh chuyển khoản (nếu có)</label><input id="qr_p" placeholder="https://..."></div></div></div>`,
    [{ label: 'Đăng ký', run() {
      const now = (document.querySelector('[name=qr_pay]:checked') || {}).value === 'now', method = v('qr_m'), proof = v('qr_p');
      const P = QR_ROWS.map((x, i) => [x, v('qs_s' + i), document.getElementById('qs_c' + i).checked]).filter(x => x[2]);
      if (!P.length) { toast('Tick ít nhất một quý'); return false; }
      let sum = 0, nowSum = 0;
      P.forEach(([x, scope]) => {
        dropRejected(ME.id, x); DB.qregs = DB.qregs.filter(g => !(g.uid === ME.id && g.quarter === x));
        const g = qReg(ME, x, scope); DB.qregs.push(g); sum += g.amount; if (qDue(x)) nowSum += g.amount;
        if (now && g.amount) DB.dues.push({ id: nid('du'), code: genCode(CODE.dues, DB.dues), uid: ME.id, kind: 'quy', quarter: x, eventId: '', colId: '', amount: g.amount, parts: g.parts, method, proof, note: 'Đóng khi đăng ký hoạt động quý', status: 'cho', at: Date.now() });
      });
      const txt = P.map(([x, s]) => `${qLabel(x)} (${Q_SHORT[s]})`).join(', ');
      audit('Đăng ký hoạt động quý', `${txt} · quỹ ${money(sum)}`);
      if (now && sum) notify(financeUids(), `${who(ME)} đăng ký ${txt} và báo đã đóng quỹ ${money(sum)}, cần kiểm tra`, 'finance/dues/confirm');
      toast(now && sum ? 'Đã đăng ký, chờ Ban Tài chính xác nhận quỹ' : nowSum ? `Đã đăng ký. Nhớ đóng quỹ quý này ${money(nowSum)}` : 'Đã đăng ký');
    } }]);
  qRegSum();
}
function qDecline(q) {
  if (qLocked(ME.id, q)) return toast('Bạn đã báo đóng quỹ quý này');
  modal('Không hoạt động ' + qLabel(q), '<p class="small">Quý này bạn không phải đóng quỹ và không được giao KPI. Đổi ý thì đăng ký lại khi đợt còn mở.</p><label>Lý do</label><input id="qn_r" placeholder="VD: bận thi, đi thực tập">',
    [{ label: 'Xác nhận', run() {
      if (!v('qn_r')) { toast('Nhập lý do'); return false; }
      DB.qregs = DB.qregs.filter(x => !(x.uid === ME.id && x.quarter === q));
      DB.qregs.push({ id: nid('qr'), uid: ME.id, quarter: q, status: 'nghi', at: Date.now(), reason: v('qn_r'), by: ME.id });
      dropRejected(ME.id, q); audit('Báo không hoạt động quý', `${qLabel(q)}: ${v('qn_r')}`);
    } }]);
}
// ----- Phần quản lý (Ban Nhân sự, Ban Tài chính, BTT) -----
// Các quý mở được: quý này và 4 quý tiếp theo, trừ quý đã có đợt
function qOpenable() { const L = [curQuarter()]; while (L.length < 5) L.push(nextQuarter(L[L.length - 1])); return L.filter(x => !roundOf(x)); }
function qManage() {
  const f = UI.qh, qs = DB.qrounds.map(r => r.quarter).sort().reverse(), q = qs.includes(f.q) ? f.q : qs.includes(curQuarter()) ? curQuarter() : qs[0], r = q && roundOf(q);
  const missing = qOpenable();
  const head = `<div class="row between" style="margin:22px 0 12px"><h2 style="margin:0">Quản lý đợt đăng ký</h2>${missing.length ? `<button class="btn pri" onclick="qRoundForm()">${icon('plus', 15)} Mở đợt đăng ký</button>` : ''}</div>`;
  if (!r) return head + '<p class="muted">Chưa có đợt nào.</p>';
  const all = qMembers(q), n = s => all.filter(u => qState(u, q) === s).length, pay = can('dues.confirm') || seesMoney();
  const L = all.filter(u => (!f.ban || u.ban === f.ban) && (!f.level || levelOf(u) === f.level) && (!f.st || qMatch(u, q, f.st)) && (!f.s || (u.name + ' ' + u.code).toLowerCase().includes(f.s.toLowerCase())));
  return head + `<div class="grid g4" style="margin-bottom:14px">${statTile('Đã đăng ký ' + qLabel(q), n('dk'), `trên ${all.length} người · ${['ch', 'hoi', 'both'].map(k => all.filter(u => qMatch(u, q, 'sc:' + k)).length + ' ' + { ch: 'chỉ Chi hội', hoi: 'chỉ Hội', both: 'cả hai' }[k]).join(', ')}`, '', 'ok')}${statTile('Không hoạt động', n('nghi'), 'đã báo nghỉ quý này')}${statTile('Chưa đăng ký', n('none'), r.status === 'open' ? 'hạn ' + fd(r.deadline) : 'đợt đã đóng, tính là không hoạt động', '', n('none') ? 'warn' : '')}
      ${statTile('Quỹ quý của Thành viên', `${money(qRate0(r, 'TV'))} + ${money(qRate0(r, 'HTV'))}`, `Chi hội + Hội · CTV ${money(qRate0(r, 'CTV'))} + ${money(qRate0(r, 'HCTV'))}`)}</div>
    <div class="filters"><select onchange="UI.qh.q=this.value;render()">${opts(qs.map(x => [x, qLabel(x) + (roundOf(x).status === 'open' ? ' (đang mở)' : '')]), q)}</select>
      <input placeholder="Tìm tên, mã TNV" value="${esc(f.s)}" onchange="UI.qh.s=this.value;render()"><select onchange="UI.qh.ban=this.value;render()"><option value="">Mọi ban</option>${opts(BANS, f.ban)}</select>
      ${levelSelect(f.level, 'UI.qh.level=this.value;render()')}<select onchange="UI.qh.st=this.value;render()"><option value="">Mọi trạng thái</option>${qFilterOpts(f.st)}</select><span style="flex:1"></span>
      <button class="btn sm" onclick="qRoundForm('${q}')">${icon('edit', 14)}Sửa đợt này</button>${r.status === 'open' ? `${n('none') ? `<button class="btn sm" onclick="qRemind('${q}')">Nhắc ${n('none')} người chưa đăng ký</button>` : ''}<button class="btn sm" onclick="qClose('${q}')">Đóng đợt</button>` : `<button class="btn sm" onclick="qClose('${q}',true)">Mở lại đợt</button>`}</div>
    <div class="tw"><table class="t"><tr><th>Người</th><th>Ban</th><th>Cấp bậc</th><th>Trạng thái</th>${pay ? '<th>Quỹ quý</th>' : ''}<th>Ghi hộ</th></tr>
    ${L.map(u => { const s = qState(u, q), g = qRegOf(u.id, q), ds = duesState(u.id, q); return `<tr><td>${esc(who(u))}</td><td class="small">${esc(u.ban)}</td><td>${levelTag(u)}</td><td>${qTag(u, q)}${g ? `<div class="small muted">${fdt(g.at)}${g.late ? ' · muộn' : ''}${g.reason ? ' · ' + esc(g.reason) : ''}${g.by !== u.id ? ' · ghi hộ bởi ' + esc(uname(g.by)) : ''}</div>` : ''}</td>
      ${pay ? `<td>${s === 'dk' && duesAmt(u, q) ? `${money(duesAmt(u, q))} ${!qDue(q) && unpaid(ds) ? tag('Chưa đến kỳ') : tag(...DUES_STATUS[ds])}<div class="small muted">${partsText(duesParts(u, q))}</div>` : '—'}</td>` : ''}<td><div class="row">${!['cho', 'xac_nhan'].includes(ds) ? `<button class="btn sm" onclick="qSetForm('${u.id}','${q}')">${s === 'dk' ? 'Đổi kiểu' : 'Hoạt động'}</button>` : ''}${s !== 'nghi' && !['cho', 'xac_nhan'].includes(ds) ? `<button class="btn sm" onclick="qSet('${u.id}','${q}','nghi')">Không hoạt động</button>` : ''}</div></td></tr>`; }).join('') || '<tr><td colspan="6" class="muted">Không có ai trong bộ lọc này</td></tr>'}</table></div>`;
}
// Mở một hoặc nhiều quý một lần (mức quỹ chung, hạn riêng từng quý); hoặc sửa hạn / ghi chú của một đợt
let QF_ROWS = [];
// Mức quỹ ít khi đổi nên thu gọn thành một dòng, bấm mới hiện 4 ô
function qRateOpen() { document.getElementById('qf_sum').style.display = 'none'; document.getElementById('qf_rates').style.display = ''; }
function qRoundForm(q) {
  if (!canQuarter()) return toast('Bạn không có quyền mở đợt đăng ký');
  const r = q && roundOf(q), rate = k => qRate0(r || {}, k), qStart = x => { const [y, n] = x.split('-Q').map(Number); return new Date(y, n * 3 - 3, 10).getTime(); }; QF_ROWS = r ? [q] : qOpenable();
  const inp = (id, label, val) => `<div><label>${label}</label><input id="${id}" type="number" min="0" step="10000" value="${val || 0}"></div>`;
  const dl = x => toDay(r ? r.deadline : Math.max(qStart(x), Date.now() + 10 * DAY));
  modal(r ? 'Sửa đợt ' + qLabel(q) : 'Mở đợt đăng ký hoạt động quý', `${r ? `<label>Hạn đăng ký</label><input id="qf_d0" type="date" value="${dl(q)}">` : `<div class="row between"><label style="margin:0">Mở những quý nào (chọn được nhiều quý)</label><a class="small" onclick="document.querySelectorAll('[id^=qf_c]').forEach(c=>c.checked=true)">Chọn tất cả</a></div>
      ${QF_ROWS.map((x, i) => `<div class="qrow"><label class="chk"><input type="checkbox" id="qf_c${i}" ${i ? '' : 'checked'}> <b>${qLabel(x)}</b></label><span class="small muted">hạn đăng ký</span><input id="qf_d${i}" type="date" value="${dl(x)}"></div>`).join('')}`}
    <div class="note row between small" id="qf_sum"><span>Mức quỹ mỗi quý · Thành viên: Chi hội <b>${money(rate('TV'))}</b>, Hội <b>${money(rate('HTV'))}</b> · CTV: Chi hội <b>${money(rate('CTV'))}</b>, Hội <b>${money(rate('HCTV'))}</b></span><a onclick="qRateOpen()">Đổi mức quỹ</a></div>
    <div id="qf_rates" style="display:none"><div class="grid g2">${inp('qf_tv', 'Quỹ Chi hội · Thành viên (đ)', rate('TV'))}${inp('qf_ctv', 'Quỹ Chi hội · CTV (đ)', rate('CTV'))}${inp('qf_htv', 'Quỹ Hội · Thành viên (đ)', rate('HTV'))}${inp('qf_hctv', 'Quỹ Hội · CTV (đ)', rate('HCTV'))}</div>
    <p class="small muted">${r ? `<b>${qUnpaidRegs(q).length} người</b> đã đăng ký mà chưa đóng được tính lại và nhận thông báo. ${DB.qregs.filter(g => g.quarter === q && g.status === 'dk' && qLocked(g.uid, q)).length} người đã đóng hoặc đang chờ xác nhận giữ nguyên số tiền cũ.` : 'Áp dụng cho mọi quý vừa chọn. Đăng ký cả Chi hội và Hội thì đóng tổng hai mức. Quỹ Hội không thu qua Chi hội thì để 0. Muốn đổi mức mặc định thì vào Tài chính → Cấu hình.'}</p></div>
    <label>Lời nhắn</label><input id="qf_n" value="${esc(r ? r.note : '')}" placeholder="VD: quý này có chiến dịch Tết, mong mọi người tham gia đủ">
${r ? '' : '<p class="small muted">Mỗi người chỉ nhận một thông báo cho tất cả các quý vừa mở.</p>'}`,
    [{ label: r ? 'Lưu' : 'Mở đợt và thông báo', run() {
      const P = QF_ROWS.map((x, i) => [x, v('qf_d' + i), r || document.getElementById('qf_c' + i).checked]).filter(x => x[2]);
      if (!P.length) { toast('Chọn ít nhất một quý'); return false; }
      if (P.some(x => !x[1])) { toast('Chọn hạn đăng ký cho từng quý'); return false; }
      const end = d => dayStart(new Date(d + 'T00:00')) + DAY - 1;
      const M = { TV: Number(v('qf_tv')), CTV: Number(v('qf_ctv')), HTV: Number(v('qf_htv')), HCTV: Number(v('qf_hctv')) };
      if (!(M.TV > 0 && M.CTV > 0)) { qRateOpen(); toast('Nhập mức quỹ Chi hội của Thành viên và CTV'); return false; }
      if (!(M.HTV >= 0 && M.HCTV >= 0)) { qRateOpen(); toast('Mức quỹ Hội không được âm'); return false; }
      if (r) {
        const oldD = r.deadline, deadline = end(P[0][1]), N = { TV: 'Chi hội TV', CTV: 'Chi hội CTV', HTV: 'Hội TV', HCTV: 'Hội CTV' };
        const chg = Object.keys(M).filter(k => M[k] !== qRate0(r, k)).map(k => `${N[k]} ${money(qRate0(r, k))}→${money(M[k])}`);
        Object.assign(r, M, { deadline, note: v('qf_n') });
        const L = chg.length ? qRepriceRound(q) : [];
        L.forEach(g => notify([g.uid], `Mức quỹ ${qLabel(q)} đã đổi, số tiền của bạn giờ là ${money(g.amount)}`, 'finance/dues/mine'));
        if (oldD !== deadline && r.status === 'open') notify(qMembers(q).filter(u => qState(u, q) === 'none').map(u => u.id), `Hạn đăng ký hoạt động ${qLabel(q)} đổi thành ${fd(deadline)}`, 'quarter');
        if (oldD !== deadline) chg.push(`hạn ${fd(oldD)}→${fd(deadline)}`);
        audit('Sửa đợt đăng ký quý', `${qLabel(q)}${chg.length ? ': ' + chg.join(', ') : ''}`); toast(`Đã lưu ${qLabel(q)}${L.length ? `, tính lại quỹ cho ${L.length} người chưa đóng` : ''}`); return;
      }
      P.forEach(([x, d]) => DB.qrounds.push(Object.assign({ id: nid('qd'), quarter: x, deadline: end(d), note: v('qf_n'), status: 'open', creator: ME.id, at: Date.now() }, M))); UI.qh.q = P[0][0];
      const txt = P.map(([x, d]) => `${qLabel(x)} (hạn ${fd(end(d))})`).join(', ');
      qMembers(P[P.length - 1][0]).forEach(u => { const c = levelOf(u) === 'CTV'; notify([u.id], `Mở đăng ký hoạt động ${txt}. Quỹ mỗi quý: Chi hội ${money(c ? M.CTV : M.TV)}, Hội ${money(c ? M.HCTV : M.HTV)}`, 'quarter'); });
      audit('Mở đợt đăng ký quý', `${txt} · Chi hội: Thành viên ${money(M.TV)}, CTV ${money(M.CTV)} · Hội: Thành viên ${money(M.HTV)}, CTV ${money(M.HCTV)}`); toast(`Đã mở ${P.length} quý và gửi thông báo`);
    } }]);
}
function qRemind(q) { const ids = qMembers(q).filter(u => qState(u, q) === 'none').map(u => u.id); notify(ids, `Nhắc đăng ký hoạt động ${qLabel(q)}, hạn ${fd(roundOf(q).deadline)}`, 'quarter'); audit('Nhắc đăng ký quý', `${ids.length} người, ${qLabel(q)}`); save(); toast(`Đã nhắc ${ids.length} người`); }
function qClose(q, reopen) {
  const r = roundOf(q), none = qMembers(q).filter(u => qState(u, q) === 'none');
  if (!reopen && !confirm(`Đóng đợt đăng ký ${qLabel(q)}? ${none.length} người chưa đăng ký sẽ tính là không hoạt động quý này.`)) return;
  r.status = reopen ? 'open' : 'closed'; if (!reopen) notify(none.map(u => u.id), `Đợt đăng ký ${qLabel(q)} đã đóng. Bạn chưa đăng ký nên được tính là không hoạt động quý này.`, 'quarter');
  audit(reopen ? 'Mở lại đợt đăng ký quý' : 'Đóng đợt đăng ký quý', qLabel(q)); save(); render();
}
function qSetForm(uid, q) {
  const u = user(uid), cur = qState(u, q) === 'dk' ? qScope(u, q) : 'ch';
  modal(`Đăng ký hộ ${qLabel(q)}: ${esc(u.name)}`, `<p class="small">Cấp bậc ${LEVELS[levelOf(u)]}. Chọn kiểu đăng ký:</p>${Object.entries(Q_SCOPE).map(([k, n]) => { const p = qParts(u, q, k); return `<label class="chk"><input type="radio" name="qs_sc" value="${k}" ${k === cur ? 'checked' : ''}> ${n} · <b>${money(p.ch + p.h)}</b></label>`; }).join('')}`,
    [{ label: 'Lưu', run() { qSet(uid, q, 'dk', document.querySelector('[name=qs_sc]:checked').value); } }]);
}
function qSet(uid, q, status, scope = 'ch') {
  const u = user(uid); if (qLocked(uid, q)) return toast('Người này đã báo đóng quỹ quý đó');
  DB.qregs = DB.qregs.filter(x => !(x.uid === uid && x.quarter === q));
  DB.qregs.push(status === 'dk' ? qReg(u, q, scope) : { id: nid('qr'), uid, quarter: q, status, at: Date.now(), by: ME.id, reason: 'Người quản lý ghi hộ' }); dropRejected(uid, q);
  notify([uid], `${who(ME)} ghi nhận bạn ${status === 'dk' ? 'đăng ký hoạt động' : 'không hoạt động'} ${qLabel(q)}${status === 'dk' ? ` (${Q_SHORT[scope]})` : ''}`, 'quarter'); audit('Ghi hộ đăng ký quý', `${who(u)}: ${status === 'dk' ? 'Hoạt động · ' + Q_SHORT[scope] : Q_REG[status][0]} (${qLabel(q)})`); save(); render();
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
  // Quý đăng ký trước nay đã tới: báo đến kỳ đóng quỹ
  const cq = curQuarter(), g = qRegOf(ME.id, cq); if (g && duesRequired(ME, cq) && unpaid(duesState(ME.id, cq)) && g.at < qEnd(cq) - 92 * DAY) once('qh:' + cq, `Đã đến ${qLabel(cq)}, nhớ đóng quỹ ${money(duesAmt(ME, cq))}`, 'finance/dues/mine');
}
