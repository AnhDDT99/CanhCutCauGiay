// ===== Quy trình duyệt tùy chỉnh + loại đề xuất tự tạo =====
// Mỗi giấy tờ (phiếu thu/chi, đơn hàng, đề xuất) lưu bản chụp quy trình lúc gửi trong doc.wf,
// nên sửa quy trình chỉ áp dụng cho giấy tờ gửi sau (không hồi tố).
const BUILTIN_TYPES = { expense: 'Phiếu chi', income: 'Phiếu thu', order: 'Đơn hàng' };
const APPROVER_KINDS = { lead_of_doc: 'Trưởng/Phó ban của ban liên quan', lead_of_ban: 'Trưởng/Phó một ban cố định', role: 'Theo vai trò', perm: 'Người có một quyền', users: 'Chọn đích danh' };
const WF_MODES = { any: 'Một người duyệt là đủ', all: 'Tất cả phải duyệt', vote: 'Bỏ phiếu theo tỷ lệ' };
const WF_REJECT = { end: 'Kết thúc, từ chối luôn', return: 'Trả về người gửi sửa rồi gửi lại', back: 'Quay lại bước trước' };
const REJ_LABEL = { end: 'Từ chối', return: 'Trả lại để sửa', back: 'Trả về bước trước' };
const WF_ACT = { duyet: ['Duyệt', 'ok'], tu_choi: ['Từ chối', 'bad'], dong_y: ['Đồng ý', 'ok'], phan_doi: ['Phản đối', 'bad'] };
const FIELD_TYPES = { text: 'Trả lời ngắn', para: 'Đoạn văn', number: 'Số', money: 'Số tiền (đ)', date: 'Ngày', yesno: 'Có / Không', choice: 'Chọn một', multi: 'Chọn nhiều' };
const R_STATUS = { cho_duyet: ['Chờ duyệt', 'warn'], da_duyet: ['Đã duyệt', 'ok'], tu_choi: ['Từ chối', 'bad'], tra_lai: ['Trả lại để sửa', 'bad'], huy: ['Đã hủy', ''] };
Object.assign(ICONS, {
  flow: '<rect x="3" y="4" width="7" height="5" rx="1"/><rect x="14" y="15" width="7" height="5" rx="1"/><path d="M6.5 9v4.5h11V15"/>',
  form: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 8h6M9 12h6M9 16h3"/>'
});
const wfOverOpts = () => [['', 'Luôn chạy'], ['X', `Khi số tiền > ngưỡng X (${money(DB.config.X)})`], ['Y', `Khi số tiền > ngưỡng Y (${money(DB.config.Y)})`], ['num', 'Khi số tiền > số tự nhập']];
const docTypeName = t => BUILTIN_TYPES[t] || (DB.docTypes.find(x => x.id === t) || {}).name || t;
const wfCat = t => BUILTIN_TYPES[t] ? t : 'request';
const wfDocs = cat => cat === 'order' ? DB.orders : cat === 'request' ? DB.requests : DB.vouchers;
const clone = x => JSON.parse(JSON.stringify(x));
const DEFAULT_WF = docType => ({ id: '_mac_dinh', name: 'Mặc định (không khớp quy trình nào)', version: 1, docType,
  steps: [{ id: 'sd', name: 'Super Admin duyệt', approver: { kind: 'role', roles: ['SA'] }, mode: 'any', onReject: 'end', allowDelegate: true }] });

// ---------- Bộ máy ----------
// Dữ kiện dùng để xét điều kiện quy trình và tìm người duyệt
function wfFacts(d) {
  if (d.wf && d.wf.docType === 'order') return { amount: orderTotal(d), ban: (user(d.seller) || {}).ban || '', creator: d.seller, flow: '', campaignId: d.campaignId || '', X: DB.config.X, Y: DB.config.Y };
  return { amount: Number(d.amount) || 0, ban: d.ban || '', creator: d.creator, flow: d.flow || '', campaignId: d.campaignId || '', X: d.X || DB.config.X, Y: d.Y || DB.config.Y };
}
function wfMatch(w, f) {
  const c = w.cond || {};
  return (!c.min || f.amount >= c.min) && (!c.max || f.amount <= c.max) && (!(c.bans || []).length || c.bans.includes(f.ban))
    && (!c.flow || c.flow === f.flow) && (!c.campaign || (c.campaign === 'yes') === !!f.campaignId);
}
// Nhiều quy trình cùng khớp thì lấy quy trình có thứ tự ưu tiên nhỏ nhất
const pickWorkflow = (t, f) => DB.workflows.filter(w => w.docType === t && w.active).sort((a, b) => (a.priority || 0) - (b.priority || 0)).find(w => wfMatch(w, f)) || DEFAULT_WF(t);
const overOf = (s, f) => s.over === 'X' ? f.X : s.over === 'Y' ? f.Y : s.over === 'num' ? Number(s.overN) || 0 : null;
const stepApplies = (s, f) => { const o = overOf(s, f); return o === null || f.amount > o; };
// Người tạo không bao giờ tự duyệt giấy tờ của mình
function resolveApprovers(s, f) {
  const a = s.approver || {}, pool = DB.users.filter(u => u.status === 'active' && u.id !== f.creator);
  const pick = {
    lead_of_doc: () => pool.filter(u => u.role !== 'SA' && leadsBan(u, f.ban)),
    lead_of_ban: () => pool.filter(u => u.role !== 'SA' && leadsBan(u, a.ban)),
    role: () => pool.filter(u => (a.roles || []).includes(u.role)),
    perm: () => pool.filter(u => u.role !== 'SA' && can(a.perm, u)),
    users: () => pool.filter(u => (a.users || []).includes(u.id))
  }[a.kind];
  return pick ? pick() : [];
}
// Bước không tìm ra ai duyệt thì chuyển Super Admin để giấy tờ không bị kẹt
function stepApprovers(s, f) {
  const L = resolveApprovers(s, f);
  return L.length ? { list: L, fallback: false } : { list: DB.users.filter(u => u.status === 'active' && u.role === 'SA' && u.id !== f.creator), fallback: true };
}
const wfStep = d => d.wf && d.wf.state === 'pending' ? d.wf.steps[d.wf.cur] : null;
const wfApprovers = d => stepApprovers(d.wf.steps[d.wf.cur], wfFacts(d)).list;
const wfHooks = d => WF_HOOKS[wfCat(d.wf.docType)];
function nextStep(d, from) { const f = wfFacts(d), S = d.wf.steps; for (let i = from + 1; i < S.length; i++) if (stepApplies(S[i], f)) return i; return S.length; }
function prevStep(d, from) { const f = wfFacts(d), S = d.wf.steps; for (let i = from - 1; i >= 0; i--) if (stepApplies(S[i], f)) return i; return -1; }

function wfStart(d, docType) {
  const old = d.wf;
  d.wf = { docType, log: old ? old.log : [], round: old ? old.round : 0 };
  const w = pickWorkflow(docType, wfFacts(d));
  Object.assign(d.wf, { wid: w.id, name: w.name, version: w.version, steps: clone(w.steps), state: 'pending', cur: -1 });
  d.wf.log.push({ sys: old ? 'gui_lai' : 'gui', uid: ME.id, at: Date.now(), note: `Theo quy trình "${w.name}" (phiên bản ${w.version})` });
  wfEnter(d, nextStep(d, -1));
}
function wfEnter(d, i) {
  const wf = d.wf, H = wfHooks(d);
  wf.cur = i; wf.round++; wf.enteredAt = Date.now();
  if (i >= wf.steps.length) { wf.state = 'approved'; H.onState(d, 'approved'); return; }
  wf.state = 'pending'; H.onState(d, 'pending');
  const ids = wfApprovers(d).map(u => u.id), now = Date.now();
  const dels = wf.steps[i].allowDelegate === false ? [] : DB.delegations.filter(g => ids.includes(g.from) && g.start <= now && now <= g.end).map(g => g.to);
  notify(ids.concat(dels), `${H.label(d)} cần bạn duyệt: ${wf.steps[i].name}`, H.link(d));
}
const wfActed = (d, id) => d.wf.log.some(l => !l.sys && !l.tie && l.round === d.wf.round && l.nominal === id);
function wfTally(d) {
  const s = d.wf.steps[d.wf.cur], ap = wfApprovers(d), L = d.wf.log.filter(l => !l.sys && !l.tie && l.round === d.wf.round);
  const yes = ap.filter(a => L.some(l => l.nominal === a.id && l.act === 'dong_y')).length, no = ap.filter(a => L.some(l => l.nominal === a.id && l.act === 'phan_doi')).length;
  const total = ap.length, pct = Number(s.pct) || 50, pass = yes * 100 > pct * total, fail = no * 100 > (100 - pct) * total;
  return { yes, no, total, pct, pass, fail, tie: !pass && !fail && yes + no === total };
}
const isTieBreaker = (s, u) => (s.tiebreak || 'SA') === 'SA' ? u.role === 'SA' : s.tiebreak === u.id;
// Các thao tác người dùng u làm được ở bước hiện tại: tự duyệt, duyệt thay (ủy quyền), phá hòa
function wfActions(d, u = ME) {
  if (!d.wf || d.wf.state !== 'pending' || !u) return [];
  const s = wfStep(d), ap = wfApprovers(d), out = [], creator = wfFacts(d).creator;
  if (ap.some(a => a.id === u.id) && !wfActed(d, u.id)) out.push({ kind: 'self', nominal: u.id });
  if (s.allowDelegate !== false && u.id !== creator) activeDelegationsTo(u.id).forEach(g => {
    if (ap.some(a => a.id === g.from) && !wfActed(d, g.from) && !out.some(o => o.nominal === g.from)) out.push({ kind: 'deleg', nominal: g.from });
  });
  if (s.mode === 'vote' && isTieBreaker(s, u) && u.id !== creator && wfTally(d).tie) out.push({ kind: 'tie', nominal: u.id });
  return out;
}
function wfAct(d, a, res, note = '') {
  const wf = d.wf, s = wfStep(d), H = wfHooks(d), vote = s.mode === 'vote' || a.kind === 'tie';
  const act = vote ? (res === 'ok' ? 'dong_y' : 'phan_doi') : (res === 'ok' ? 'duyet' : 'tu_choi');
  wf.log.push({ step: wf.cur, stepName: s.name, round: wf.round, uid: ME.id, nominal: a.nominal, act, tie: a.kind === 'tie', at: Date.now(), note });
  audit(vote ? 'Bỏ phiếu duyệt' : 'Duyệt', `${H.label(d)} · ${s.name}: ${WF_ACT[act][0]}${a.kind === 'tie' ? ' (phá hòa)' : ''}${a.nominal !== ME.id ? ' (thay ' + uname(a.nominal) + ')' : ''}`);
  if (a.kind === 'tie') return res === 'ok' ? wfEnter(d, nextStep(d, wf.cur)) : wfReject(d, note);
  if (s.mode === 'vote') {
    const t = wfTally(d);
    if (t.pass) wfEnter(d, nextStep(d, wf.cur));
    else if (t.fail) wfReject(d, note);
    else if (t.tie) notify(DB.users.filter(u => u.status === 'active' && isTieBreaker(s, u)).map(u => u.id), `${H.label(d)} hòa phiếu ở bước "${s.name}", cần bạn phá hòa`, H.link(d));
    return;
  }
  if (res !== 'ok') return wfReject(d, note);
  if (s.mode === 'all' && !wfApprovers(d).every(x => wf.log.some(l => !l.sys && l.round === wf.round && l.nominal === x.id && l.act === 'duyet'))) return;
  wfEnter(d, nextStep(d, wf.cur));
}
function wfReject(d, note) {
  const wf = d.wf, how = wf.steps[wf.cur].onReject || 'end';
  if (how === 'back') {
    const p = prevStep(d, wf.cur);
    if (p >= 0) { wf.log.push({ sys: 'quay_lai', uid: ME.id, at: Date.now(), note: `Quay lại bước "${wf.steps[p].name}"${note ? ': ' + note : ''}` }); return wfEnter(d, p); }
  }
  wf.state = how === 'end' ? 'rejected' : 'returned';
  wfHooks(d).onState(d, wf.state, note);
}
// Nhắc người duyệt khi giấy tờ chờ quá số ngày cấu hình ở bước (mỗi lượt nhắc 1 lần)
function wfReminders() {
  const now = Date.now();
  ['expense', 'order', 'request'].forEach(cat => wfDocs(cat).forEach(d => {
    const s = wfStep(d);
    if (!s || !(s.remindDays > 0) || now - d.wf.enteredAt < s.remindDays * 86400000 || !wfActions(d).length) return;
    const H = wfHooks(d), key = d.id + ':' + d.wf.round;
    if (!DB.notifs.some(n => n.uid === ME.id && n.key === key))
      DB.notifs.unshift({ id: nid('n'), uid: ME.id, key, text: `Nhắc: ${H.label(d)} đã chờ bạn duyệt hơn ${s.remindDays} ngày (bước "${s.name}")`, link: H.link(d), read: false, at: now });
  }));
}
const WF_HOOKS = {
  expense: { label: x => `Phiếu ${x.code} (${money(x.amount)})`, link: x => 'finance/' + x.id, onState: (x, s, n) => voucherState(x, s, n) },
  income: { label: x => `Phiếu ${x.code} (${money(x.amount)})`, link: x => 'finance/' + x.id, onState: (x, s, n) => voucherState(x, s, n) },
  order: { label: o => `Đơn ${o.code} (${money(orderTotal(o))})`, link: o => 'shop/o/' + o.id, onState: (o, s, n) => orderState(o, s, n),
    warn: o => orderShort(o).length && seesStock() ? `Đơn đang thiếu ${shortText(orderShort(o))}. Vẫn duyệt được; kho đã được báo cần nhập thêm, đủ hàng mới nhặt hàng được.` : '' },
  request: { label: r => `Đề xuất ${r.code}`, link: r => 'requests/' + r.id, onState: (r, s, n) => requestState(r, s, n) }
};

// ---------- Hiển thị dùng chung ----------
function approverText(s) {
  const a = s.approver || {};
  const who = { lead_of_doc: 'TB/PB của ban liên quan', lead_of_ban: 'TB/PB ' + (a.ban || '?'), role: (a.roles || []).map(r => ROLES[r] || r).join(', ') || '(chưa chọn vai trò)',
    perm: 'người có quyền "' + ((PERM[a.perm] || {}).label || '?') + '"', users: (a.users || []).map(uname).join(', ') || '(chưa chọn người)' }[a.kind] || '?';
  const mode = s.mode === 'all' ? ' · tất cả phải duyệt' : s.mode === 'vote' ? ` · bỏ phiếu, đạt khi đồng ý > ${s.pct || 50}%` : '';
  const over = s.over === 'X' ? ' · chỉ khi số tiền > X' : s.over === 'Y' ? ' · chỉ khi số tiền > Y' : s.over === 'num' ? ' · chỉ khi số tiền > ' + money(s.overN) : '';
  return who + mode + over;
}
function wfCondText(w) {
  const c = w.cond || {}, p = [];
  if (c.min) p.push('từ ' + money(c.min)); if (c.max) p.push('đến ' + money(c.max));
  if ((c.bans || []).length) p.push(c.bans.join(', '));
  if (c.flow) p.push(c.flow === 'khancap' ? 'mua khẩn cấp' : 'đề xuất trước');
  if (c.campaign) p.push(c.campaign === 'yes' ? 'có gắn chiến dịch' : 'không gắn chiến dịch');
  return p.join(' · ') || 'Mọi trường hợp';
}
const wfStatusTag = (d, map, status) => d.wf && d.wf.state === 'pending' ? tag('Chờ: ' + d.wf.steps[d.wf.cur].name, 'warn') : tag(...map[status]);
function wfFlowHtml(d) {
  const wf = d.wf; if (!wf) return '';
  const f = wfFacts(d), pill = (t, c) => `<span class="st ${c}">${esc(t)}</span>`;
  const end = { approved: ['Hoàn tất', 'done'], pending: ['Hoàn tất', ''], rejected: ['Từ chối', 'rej'], returned: ['Trả lại để sửa', 'rej'], cancelled: ['Đã hủy', 'rej'] }[wf.state];
  const items = [pill('Gửi', 'done')].concat(wf.steps.map((s, i) => !stepApplies(s, f) ? pill(s.name, 'skip')
    : wf.state === 'approved' || i < wf.cur ? pill(s.name, 'done') : i === wf.cur ? pill(s.name, wf.state === 'pending' ? 'cur' : 'rej') : pill(s.name, '')), [pill(...end)]);
  return `<div class="flow">${items.join('<span class="ar">→</span>')}</div><p class="small muted" style="margin:-8px 0 14px">Quy trình "${esc(wf.name)}" · phiên bản ${wf.version}. Bước gạch ngang không áp dụng cho giấy tờ này.</p>`;
}
function wfPanelHtml(d, cat) {
  const wf = d.wf;
  if (!wf) return '<p class="muted small">Không có quy trình.</p>';
  if (wf.state !== 'pending') return `<p class="small">${{ approved: 'Đã duyệt xong.', rejected: 'Đã bị từ chối.', returned: 'Đã trả về người gửi để sửa.', cancelled: 'Người gửi đã hủy.' }[wf.state]}</p>`;
  const s = wfStep(d), sa = stepApprovers(s, wfFacts(d)), ac = wfActions(d), L = wf.log.filter(l => !l.sys && !l.tie && l.round === wf.round);
  const st = u => { const l = L.find(x => x.nominal === u.id); return l ? tag(WF_ACT[l.act][0] + (l.uid !== u.id ? ' (thay bởi ' + uname(l.uid) + ')' : ''), WF_ACT[l.act][1]) : tag('Chưa'); };
  const t = s.mode === 'vote' ? wfTally(d) : null;
  return `<p class="small">Bước hiện tại: <b>${esc(s.name)}</b><br><span class="muted">${esc(approverText(s))}</span></p>
    ${WF_HOOKS[cat] && WF_HOOKS[cat].warn && WF_HOOKS[cat].warn(d) ? `<div class="note warn small">${esc(WF_HOOKS[cat].warn(d))}</div>` : ''}
    ${sa.fallback ? '<div class="note warn small">Không có ai phù hợp với cấu hình bước này, nên chuyển Super Admin duyệt.</div>' : ''}
    <div class="small">${sa.list.map(u => `<div style="margin:4px 0">${esc(u.name)} <span class="muted">(${u.role} · ${esc(u.ban)})</span> ${st(u)}</div>`).join('')}</div>
    ${t ? `<p class="small">Phiếu: <b>${t.yes}</b> đồng ý · <b>${t.no}</b> phản đối / ${t.total} người. Đạt khi đồng ý > ${t.pct}%.${t.tie ? ' <b>Đang hòa</b>, chờ người phá hòa.' : ''}</p>` : ''}
    ${ac.length ? `<label>Ghi chú${s.onReject !== 'end' ? ' (bắt buộc khi trả lại)' : ''}</label><input id="wf_note" placeholder="Không bắt buộc khi duyệt">
      <div class="row" style="margin-top:10px">${ac.map((a, i) => { const vote = s.mode === 'vote' || a.kind === 'tie', who = a.kind === 'deleg' ? ' thay ' + esc(uname(a.nominal)) : a.kind === 'tie' ? ' (phá hòa)' : '';
        return `<button class="btn ok" onclick="wfDo('${cat}','${d.id}',${i},'ok')">${icon('check', 15)}${vote ? 'Đồng ý' : 'Duyệt'}${who}</button><button class="btn bad" onclick="wfDo('${cat}','${d.id}',${i},'no')">${icon('x', 15)}${vote ? 'Phản đối' : REJ_LABEL[s.onReject || 'end']}${who}</button>`; }).join('')}</div>`
      : '<p class="muted small">Bạn không có thao tác ở bước này.</p>'}`;
}
function wfDo(cat, id, i, res) {
  const d = wfDocs(cat).find(x => x.id === id), a = d && wfActions(d)[i];
  if (!a) return toast('Bạn không còn thao tác ở bước này');
  const s = wfStep(d), note = v('wf_note');
  if (res !== 'ok' && s.mode !== 'vote' && a.kind !== 'tie' && (s.onReject || 'end') !== 'end' && !note) return toast('Nhập ghi chú: cần sửa gì');
  wfAct(d, a, res, note); save(); toast('Đã ghi nhận'); render();
}
function wfLogHtml(d) {
  if (!d.wf) return '';
  const SYS = { gui: 'Gửi', gui_lai: 'Gửi lại sau khi sửa', quay_lai: 'Quay lại bước trước', huy: 'Hủy', tra_lai_sau_duyet: 'Trả lại sau khi đã duyệt' };
  const rows = d.wf.log.map(l => l.sys
    ? `<tr><td colspan="2">${tag(SYS[l.sys] || l.sys, 'pri')}</td><td>${esc(uname(l.uid))}</td><td class="muted">—</td><td class="small">${fdt(l.at)}</td><td class="small">${esc(l.note || '')}</td></tr>`
    : `<tr><td>${esc(l.stepName)}</td><td>${tag(WF_ACT[l.act][0] + (l.tie ? ' (phá hòa)' : ''), WF_ACT[l.act][1])}</td><td>${esc(uname(l.uid))}</td><td>${l.nominal !== l.uid ? esc(uname(l.nominal)) + ' ' + tag('ủy quyền', 'warn') : '<span class="muted">—</span>'}</td><td class="small">${fdt(l.at)}</td><td class="small">${esc(l.note || '')}</td></tr>`).join('');
  return `<div class="card"><h2>Lịch sử duyệt</h2><div class="tw"><table class="t small"><tr><th>Bước</th><th>Kết quả</th><th>Người thao tác</th><th>Duyệt thay cho</th><th>Lúc</th><th>Ghi chú</th></tr>${rows}</table></div></div>`;
}

// ---------- Trang thiết kế quy trình ----------
VIEWS.workflows = {
  render() {
    if (!can('workflow.manage')) return '<p>Bạn không có quyền cấu hình quy trình duyệt.</p>';
    const tabs = [['list', 'Quy trình duyệt'], ['types', 'Loại đề xuất tự tạo'], ['test', 'Thử quy trình']];
    const tab = tabs.some(t => t[0] === PARAM) ? PARAM : 'list';
    return `<h1>Quy trình duyệt</h1><p class="sub">Tự thiết kế các bước duyệt cho từng loại giấy tờ, và tự tạo loại đề xuất mới (form + quy trình) mà không cần sửa code.</p>
      <div class="tabs">${tabs.map(t => `<a href="#workflows/${t[0]}" class="${tab === t[0] ? 'on' : ''}">${t[1]}</a>`).join('')}</div>${{ list: wfList, types: wfTypes, test: wfTest }[tab]()}`;
  }
};
function wfList() {
  const types = Object.keys(BUILTIN_TYPES).concat(DB.docTypes.map(t => t.id));
  return `<div class="row between" style="margin-bottom:12px"><p class="small muted" style="margin:0">Một loại giấy tờ có thể có nhiều quy trình theo điều kiện (số tiền, ban, mua khẩn cấp…). Nhiều quy trình cùng khớp thì dùng quy trình có thứ tự nhỏ nhất.</p>
    <button class="btn pri" onclick="wfEdit()">${icon('plus', 15)} Tạo quy trình</button></div>` + types.map(t => {
    const ws = DB.workflows.filter(w => w.docType === t).sort((a, b) => a.priority - b.priority);
    const hasAll = ws.some(w => w.active && wfCondText(w) === 'Mọi trường hợp');
    return `<div class="card"><div class="row between"><h2 style="margin:0">${esc(docTypeName(t))}</h2><div class="row">${BUILTIN_TYPES[t] ? tag('Có sẵn') : tag('Tự tạo', 'pri')}<button class="btn sm" onclick="wfEdit(null,'${t}')">${icon('plus', 14)} Thêm quy trình</button></div></div>
      ${hasAll ? '' : '<div class="note warn small">Chưa có quy trình đang bật áp dụng cho mọi trường hợp: giấy tờ không khớp điều kiện nào sẽ do Super Admin duyệt.</div>'}
      <div class="tw" style="margin-top:10px"><table class="t"><tr><th>Thứ tự</th><th>Tên quy trình</th><th>Áp dụng khi</th><th>Các bước</th><th>Bật</th><th></th></tr>
      ${ws.map(w => `<tr><td>${w.priority}</td><td><b>${esc(w.name)}</b><div class="small muted">Phiên bản ${w.version} · sửa bởi ${esc(uname(w.updatedBy))} ${fd(w.updatedAt)}</div></td><td class="small">${esc(wfCondText(w))}</td>
        <td class="small">${w.steps.map((s, i) => `<div>${i + 1}. <b>${esc(s.name)}</b>: ${esc(approverText(s))}</div>`).join('')}</td>
        <td><label class="switch"><input type="checkbox" ${w.active ? 'checked' : ''} onchange="toggleWf('${w.id}',this.checked)"><span></span></label></td>
        <td><div class="row"><button class="btn sm" onclick="wfEdit('${w.id}')">${icon('edit', 14)} Sửa</button><button class="btn sm" onclick="dupWf('${w.id}')">Nhân bản</button><button class="btn sm bad" onclick="delWf('${w.id}')">${icon('trash', 14)}</button></div></td></tr>`).join('')
        || '<tr><td colspan="6" class="muted">Chưa có quy trình</td></tr>'}</table></div></div>`;
  }).join('');
}
function toggleWf(id, on) { const w = DB.workflows.find(x => x.id === id); w.active = on; audit(on ? 'Bật quy trình duyệt' : 'Tắt quy trình duyệt', w.name); save(); render(); }
function dupWf(id) {
  const w = DB.workflows.find(x => x.id === id), n = Object.assign(clone(w), { id: nid('w'), name: w.name + ' (bản sao)', active: false, version: 1, updatedBy: ME.id, updatedAt: Date.now() });
  DB.workflows.push(n); audit('Nhân bản quy trình duyệt', n.name); save(); toast('Đã tạo bản sao (đang tắt)'); render();
}
function delWf(id) {
  const w = DB.workflows.find(x => x.id === id);
  confirmDelete('quy trình "' + esc(w.name) + '" (giấy tờ đang chờ duyệt vẫn đi theo bản đã chụp)', () => { DB.workflows = DB.workflows.filter(x => x.id !== id); audit('Xóa quy trình duyệt', w.name); });
}
let WFE = null;
const newStep = (x = {}) => Object.assign({ id: nid('s'), name: '', approver: { kind: 'lead_of_doc' }, mode: 'any', onReject: 'end', allowDelegate: true, remindDays: 0, over: '' }, x);
const WF_TPL = {
  lead: () => newStep({ name: 'Trưởng/Phó ban duyệt' }),
  tbtc: () => newStep({ name: 'TBTC kiểm tra', approver: { kind: 'perm', perm: 'expense.review' }, over: 'X' }),
  btt: () => newStep({ name: 'Ban Thường trực bỏ phiếu', approver: { kind: 'role', roles: ['CHT', 'CHP', 'TBTC'] }, mode: 'vote', pct: 50, tiebreak: 'SA', over: 'Y' })
};
function wfEdit(id, dt) {
  const w = id ? DB.workflows.find(x => x.id === id) : null;
  WFE = w ? clone(w) : { name: '', docType: dt || 'expense', priority: 10, active: true, cond: {}, steps: [WF_TPL.lead()] };
  WFE.cond = Object.assign({ min: 0, max: 0, bans: [], flow: '', campaign: '' }, WFE.cond);
  const types = Object.entries(BUILTIN_TYPES).concat(DB.docTypes.map(t => [t.id, t.name + ' (tự tạo)']));
  modal(w ? 'Sửa quy trình: ' + esc(w.name) : 'Tạo quy trình duyệt', `${w ? `<div class="note small">Lưu xong thành phiên bản ${w.version + 1}. Giấy tờ đang chờ duyệt vẫn đi theo phiên bản cũ.</div>` : ''}
    <div class="grid g3"><div><label>Tên quy trình</label><input value="${esc(WFE.name)}" oninput="WFE.name=this.value;wfePrev()"></div>
      <div><label>Áp dụng cho</label><select onchange="WFE.docType=this.value;wfePrev()">${opts(types, WFE.docType)}</select></div>
      <div><label>Thứ tự ưu tiên (số nhỏ xét trước)</label><input type="number" value="${WFE.priority}" oninput="WFE.priority=Number(this.value)||0"></div></div>
    <h3>Điều kiện áp dụng <span class="small muted">(để trống là mọi trường hợp)</span></h3>
    <div class="grid g4"><div><label>Số tiền từ (đ)</label><input type="number" min="0" step="1000" value="${WFE.cond.min || ''}" oninput="WFE.cond.min=Number(this.value)||0;wfePrev()"></div>
      <div><label>Đến (đ)</label><input type="number" min="0" step="1000" value="${WFE.cond.max || ''}" oninput="WFE.cond.max=Number(this.value)||0;wfePrev()"></div>
      <div><label>Hình thức mua (phiếu chi)</label><select onchange="WFE.cond.flow=this.value;wfePrev()">${opts([['', 'Bất kỳ'], ['truoc', 'Đề xuất trước'], ['khancap', 'Mua khẩn cấp']], WFE.cond.flow)}</select></div>
      <div><label>Gắn chiến dịch</label><select onchange="WFE.cond.campaign=this.value;wfePrev()">${opts([['', 'Bất kỳ'], ['yes', 'Có gắn'], ['no', 'Không gắn']], WFE.cond.campaign)}</select></div></div>
    <label>Chỉ áp dụng cho ban (không chọn là mọi ban)</label><div class="row">${BANS.map(b => `<label class="chk"><input type="checkbox" ${WFE.cond.bans.includes(b) ? 'checked' : ''} onchange="wfeBan('${b}',this.checked)">${esc(b)}</label>`).join('')}</div>
    <h3>Các bước duyệt</h3><div id="wfe_steps"></div>
    <div class="row" style="margin-top:8px"><button class="btn sm" onclick="WFE.steps.push(newStep());wfeRender()">${icon('plus', 14)} Thêm bước</button><span class="small muted">Thêm nhanh:</span>
      <button class="btn sm" onclick="WFE.steps.push(WF_TPL.lead());wfeRender()">TB/PB ban duyệt</button><button class="btn sm" onclick="WFE.steps.push(WF_TPL.tbtc());wfeRender()">TBTC kiểm tra</button><button class="btn sm" onclick="WFE.steps.push(WF_TPL.btt());wfeRender()">BTT bỏ phiếu</button></div>
    <h3>Xem trước</h3><div id="wfe_prev"></div>
    ${chk('wfe_active', WFE.active, 'Bật quy trình này')}`,
    [{ label: w ? 'Lưu phiên bản mới' : 'Tạo quy trình', run() {
      const p = wfeProblems(); if (p.length) { toast(p[0]); return false; }
      WFE.active = v('wfe_active');
      if (w) { Object.assign(w, clone(WFE), { version: w.version + 1, updatedBy: ME.id, updatedAt: Date.now() }); audit('Sửa quy trình duyệt', `${w.name} → phiên bản ${w.version}`); }
      else { const n = Object.assign(clone(WFE), { id: nid('w'), version: 1, createdBy: ME.id, updatedBy: ME.id, updatedAt: Date.now() }); DB.workflows.push(n); audit('Tạo quy trình duyệt', `${n.name} (${docTypeName(n.docType)})`); }
      toast('Đã lưu quy trình');
    } }], true);
  wfeRender();
}
function wfeBan(b, on) { const a = WFE.cond.bans, i = a.indexOf(b); if (on && i < 0) a.push(b); if (!on && i >= 0) a.splice(i, 1); wfePrev(); }
function wfeSet(i, k, val, re) { const s = WFE.steps[i]; if (k.startsWith('a.')) s.approver[k.slice(2)] = val; else s[k] = val; re ? wfeRender() : wfePrev(); }
function wfeToggle(i, k, item, on) { const a = WFE.steps[i].approver; a[k] = a[k] || []; const j = a[k].indexOf(item); if (on && j < 0) a[k].push(item); if (!on && j >= 0) a[k].splice(j, 1); wfePrev(); }
function wfeMove(i, d) { const S = WFE.steps, j = i + d; if (j < 0 || j >= S.length) return; [S[i], S[j]] = [S[j], S[i]]; wfeRender(); }
function wfeStepHtml(s, i) {
  const a = s.approver, n = WFE.steps.length;
  const who = {
    lead_of_doc: `<p class="small muted">Phiếu thu/chi: ban ghi trên phiếu · Đơn hàng: ban của người bán · Đề xuất: ban của người gửi.</p>`,
    lead_of_ban: `<label>Ban</label><select onchange="wfeSet(${i},'a.ban',this.value)"><option value="">(chọn ban)</option>${opts(BANS, a.ban)}</select>`,
    role: `<label>Vai trò được duyệt</label><div class="row">${Object.entries(ROLES).map(([k, l]) => `<label class="chk"><input type="checkbox" ${(a.roles || []).includes(k) ? 'checked' : ''} onchange="wfeToggle(${i},'roles','${k}',this.checked)">${esc(l)}</label>`).join('')}</div>`,
    perm: `<label>Quyền</label><select onchange="wfeSet(${i},'a.perm',this.value)"><option value="">(chọn quyền)</option>${opts(PERMS.map(p => [p.code, p.area + ': ' + p.label]), a.perm)}</select>`,
    users: `<label>Người duyệt</label><div class="pick">${DB.users.filter(u => u.status === 'active').map(u => `<label class="chk"><input type="checkbox" ${(a.users || []).includes(u.id) ? 'checked' : ''} onchange="wfeToggle(${i},'users','${u.id}',this.checked)">${esc(u.name)} <span class="muted">${u.role} · ${esc(u.ban)}</span></label>`).join('')}</div>`
  }[a.kind] || '';
  return `<div class="stepcard"><div class="row between"><b>Bước ${i + 1}</b><div class="row"><button class="btn sm" ${i ? '' : 'disabled'} onclick="wfeMove(${i},-1)">Lên</button><button class="btn sm" ${i < n - 1 ? '' : 'disabled'} onclick="wfeMove(${i},1)">Xuống</button><button class="btn sm bad" onclick="WFE.steps.splice(${i},1);wfeRender()" title="Xóa bước">${icon('trash', 14)}</button></div></div>
    <div class="grid g2"><div><label>Tên bước</label><input value="${esc(s.name)}" placeholder="VD: TBTC kiểm tra" oninput="wfeSet(${i},'name',this.value)"></div>
      <div><label>Ai duyệt</label><select onchange="wfeSet(${i},'a.kind',this.value,1)">${opts(Object.entries(APPROVER_KINDS), a.kind)}</select></div></div>${who}
    <div class="grid g3"><div><label>Cách duyệt</label><select onchange="wfeSet(${i},'mode',this.value,1)">${opts(Object.entries(WF_MODES), s.mode)}</select></div>
      ${s.mode === 'vote' ? `<div><label>Đạt khi đồng ý > (%)</label><input type="number" min="1" max="99" value="${s.pct || 50}" oninput="wfeSet(${i},'pct',Number(this.value))"></div>
        <div><label>Hòa phiếu thì ai quyết</label><select onchange="wfeSet(${i},'tiebreak',this.value)">${opts([['SA', 'Super Admin']].concat(DB.users.filter(u => u.status === 'active').map(u => [u.id, u.name])), s.tiebreak || 'SA')}</select></div>` : ''}
      <div><label>Chạy bước này</label><select onchange="wfeSet(${i},'over',this.value,1)">${opts(wfOverOpts(), s.over || '')}</select></div>
      ${s.over === 'num' ? `<div><label>Số tiền (đ)</label><input type="number" min="0" step="1000" value="${s.overN || 0}" oninput="wfeSet(${i},'overN',Number(this.value))"></div>` : ''}
      <div><label>Khi bị từ chối</label><select onchange="wfeSet(${i},'onReject',this.value)">${opts(Object.entries(WF_REJECT), s.onReject || 'end')}</select></div>
      <div><label>Nhắc nếu chờ quá (ngày, 0 = không nhắc)</label><input type="number" min="0" value="${s.remindDays || 0}" oninput="wfeSet(${i},'remindDays',Number(this.value))"></div></div>
    ${chk('', s.allowDelegate !== false, 'Cho phép người được ủy quyền duyệt thay', `onchange="wfeSet(${i},'allowDelegate',this.checked)"`)}</div>`;
}
function wfeRender() {
  const el = document.getElementById('wfe_steps'); if (!el) return;
  el.innerHTML = WFE.steps.map(wfeStepHtml).join('') || '<p class="small muted">Chưa có bước nào.</p>';
  wfePrev();
}
function wfeProblems() {
  const p = [];
  if (!WFE.name.trim()) p.push('Nhập tên quy trình');
  if (!WFE.steps.length) p.push('Cần ít nhất một bước duyệt');
  if (WFE.cond.min && WFE.cond.max && WFE.cond.min > WFE.cond.max) p.push('Khoảng số tiền không hợp lệ');
  WFE.steps.forEach((s, i) => {
    const a = s.approver, n = `Bước ${i + 1}: `;
    if (!s.name.trim()) p.push(n + 'nhập tên bước');
    if (a.kind === 'role' && !(a.roles || []).length) p.push(n + 'chọn ít nhất một vai trò');
    if (a.kind === 'perm' && !a.perm) p.push(n + 'chọn quyền');
    if (a.kind === 'users' && !(a.users || []).length) p.push(n + 'chọn ít nhất một người');
    if (a.kind === 'lead_of_ban' && !a.ban) p.push(n + 'chọn ban');
    if (s.mode === 'vote' && !(s.pct >= 1 && s.pct <= 99)) p.push(n + 'tỷ lệ bỏ phiếu phải từ 1 đến 99%');
    if (s.over === 'num' && !(s.overN > 0)) p.push(n + 'nhập số tiền điều kiện');
  });
  return p;
}
function wfePrev() {
  const el = document.getElementById('wfe_prev'); if (!el) return;
  const f = { amount: 0, ban: WFE.cond.bans[0] || '', creator: '', flow: '', campaignId: '', X: DB.config.X, Y: DB.config.Y };
  const warn = WFE.steps.map((s, i) => s.approver.kind !== 'lead_of_doc' && !resolveApprovers(s, f).length ? `Bước ${i + 1} "${s.name || '?'}" hiện không có ai phù hợp: khi chạy sẽ chuyển Super Admin.` : '').filter(Boolean);
  const prob = wfeProblems();
  el.innerHTML = `<div class="flow">${['Gửi'].concat(WFE.steps.map(s => s.name || '(chưa đặt tên)'), ['Hoàn tất']).map((t, i, A) => `<span class="st ${i === 0 ? 'done' : i === A.length - 1 ? '' : 'cur'}">${esc(t)}</span>`).join('<span class="ar">→</span>')}</div>
    <div class="small">${WFE.steps.map((s, i) => `<div>${i + 1}. <b>${esc(s.name || '?')}</b>: ${esc(approverText(s))} · bị từ chối thì ${esc(WF_REJECT[s.onReject || 'end'].toLowerCase())}</div>`).join('')}</div>
    <p class="small muted">Áp dụng cho <b>${esc(docTypeName(WFE.docType))}</b> khi: ${esc(wfCondText(WFE))}.</p>
    ${prob.length ? `<div class="note bad small">${prob.map(esc).join('<br>')}</div>` : ''}${warn.length ? `<div class="note warn small">${warn.map(esc).join('<br>')}</div>` : ''}`;
}

// ----- Loại đề xuất tự tạo (form + quy trình) -----
function wfTypes() {
  return `<div class="row between" style="margin-bottom:12px"><p class="small muted" style="margin:0">Tạo loại đề xuất mới (mượn đồ, xin vắng, mua đồng phục…): tự thiết kế form, rồi gắn quy trình duyệt ở tab "Quy trình duyệt". Loại tự tạo chỉ có kết quả duyệt hoặc từ chối, không tự ghi sổ quỹ hay trừ kho.</p>
    <button class="btn pri" onclick="typeEdit()">${icon('plus', 15)} Tạo loại đề xuất</button></div>
    <div class="tw"><table class="t"><tr><th>Loại đề xuất</th><th>Mã</th><th>Các trường</th><th>Quy trình</th><th>Đã gửi</th><th>Bật</th><th></th></tr>
    ${DB.docTypes.map(t => { const ws = DB.workflows.filter(w => w.docType === t.id), n = DB.requests.filter(r => r.typeId === t.id).length;
      return `<tr><td><b>${esc(t.name)}</b><div class="small muted">${esc(t.desc || '')}</div></td><td><span class="code">${esc(t.prefix)}-${DB.term}-…</span></td>
        <td class="small">${t.fields.map(f => esc(f.label) + (f.required ? ' *' : '')).join(', ')}</td><td class="small">${ws.map(w => esc(w.name) + (w.active ? '' : ' (tắt)')).join('<br>') || tag('Chưa có: Super Admin duyệt', 'warn')}</td><td>${n}</td>
        <td><label class="switch"><input type="checkbox" ${t.active ? 'checked' : ''} onchange="toggleType('${t.id}',this.checked)"><span></span></label></td>
        <td><div class="row"><button class="btn sm" onclick="typeEdit('${t.id}')">${icon('edit', 14)} Sửa form</button><button class="btn sm" onclick="wfEdit(null,'${t.id}')">Thêm quy trình</button><button class="btn sm bad" onclick="delType('${t.id}')">${icon('trash', 14)}</button></div></td></tr>`; }).join('')
      || '<tr><td colspan="7" class="muted">Chưa có loại đề xuất nào</td></tr>'}</table></div>`;
}
function toggleType(id, on) { const t = DB.docTypes.find(x => x.id === id); t.active = on; audit(on ? 'Bật loại đề xuất' : 'Tắt loại đề xuất', t.name); save(); render(); }
function delType(id) {
  const t = DB.docTypes.find(x => x.id === id);
  if (DB.requests.some(r => r.typeId === id)) return toast('Loại này đã có đề xuất được gửi: chỉ tắt được, không xóa được');
  confirmDelete(`loại đề xuất "${esc(t.name)}" và các quy trình của nó`, () => { DB.docTypes = DB.docTypes.filter(x => x.id !== id); DB.workflows = DB.workflows.filter(w => w.docType !== id); audit('Xóa loại đề xuất', t.name); });
}
let FB = [];
function typeEdit(id) {
  const t = id ? DB.docTypes.find(x => x.id === id) : { name: '', prefix: '', desc: '', active: true, fields: [{ id: 'f1', label: 'Nội dung', type: 'para', required: true, options: [] }] };
  FB = clone(t.fields);
  modal(id ? 'Sửa loại đề xuất' : 'Tạo loại đề xuất', `<div class="grid g3"><div><label>Tên loại đề xuất</label><input id="ty_name" value="${esc(t.name)}" placeholder="VD: Đề xuất mượn đồ"></div>
    <div><label>Tiền tố mã (2–6 chữ in hoa)</label><input id="ty_prefix" value="${esc(t.prefix)}" placeholder="MUON" ${id ? 'disabled' : ''}></div><div><label>Mô tả ngắn</label><input id="ty_desc" value="${esc(t.desc || '')}"></div></div>
    <h3>Các trường của form <span class="small muted">(trường "Số tiền" đầu tiên được dùng để xét điều kiện quy trình)</span></h3><div id="fb"></div>
    <button class="btn sm" onclick="FB.push({id:nid('f'),label:'',type:'text',required:false,options:[]});fbRender()">${icon('plus', 14)} Thêm trường</button>
    ${id ? '' : '<div class="note small">Tạo xong, hệ thống tự thêm quy trình mặc định "Trưởng/Phó ban duyệt". Sửa ở tab Quy trình duyệt.</div>'}
    ${chk('ty_active', t.active, 'Cho phép gửi loại đề xuất này')}`,
    [{ label: id ? 'Lưu' : 'Tạo', run() {
      const name = v('ty_name'), prefix = id ? t.prefix : v('ty_prefix').toUpperCase(), fields = FB.filter(f => f.label.trim());
      if (!name) { toast('Nhập tên'); return false; }
      if (!/^[A-Z]{2,6}$/.test(prefix)) { toast('Tiền tố mã gồm 2–6 chữ cái in hoa, không dấu'); return false; }
      if (!id && (Object.values(CODE).includes(prefix) || DB.docTypes.some(x => x.prefix === prefix))) { toast('Tiền tố mã đã được dùng'); return false; }
      if (!fields.length) { toast('Cần ít nhất một trường'); return false; }
      if (fields.some(f => ['choice', 'multi'].includes(f.type) && f.options.length < 2)) { toast('Trường lựa chọn cần ít nhất 2 phương án'); return false; }
      if (id) { Object.assign(t, { name, desc: v('ty_desc'), fields, active: v('ty_active') }); audit('Sửa loại đề xuất', name); }
      else {
        const nt = { id: nid('t'), name, prefix, desc: v('ty_desc'), fields, active: v('ty_active'), creator: ME.id, at: Date.now() };
        DB.docTypes.push(nt);
        DB.workflows.push({ id: nid('w'), name: 'Duyệt ' + name.toLowerCase(), docType: nt.id, priority: 20, active: true, version: 1, cond: { min: 0, max: 0, bans: [], flow: '', campaign: '' }, steps: [newStep({ name: 'Trưởng/Phó ban duyệt', onReject: 'return' })], createdBy: ME.id, updatedBy: ME.id, updatedAt: Date.now() });
        audit('Tạo loại đề xuất', `${name} (${prefix})`);
      }
    } }], true);
  fbRender();
}
function fbRender() {
  const el = document.getElementById('fb'); if (!el) return;
  el.innerHTML = FB.map((f, i) => `<div class="qrow"><span class="muted small">${i + 1}.</span><input placeholder="Tên trường" value="${esc(f.label)}" oninput="FB[${i}].label=this.value" style="flex:2">
    <select onchange="FB[${i}].type=this.value;fbRender()" style="width:auto">${opts(Object.entries(FIELD_TYPES), f.type)}</select>
    ${['choice', 'multi'].includes(f.type) ? `<input placeholder="Phương án, cách nhau bằng dấu phẩy" value="${esc(f.options.join(', '))}" oninput="FB[${i}].options=this.value.split(',').map(x=>x.trim()).filter(Boolean)" style="flex:2">` : ''}
    <label class="chk" style="white-space:nowrap"><input type="checkbox" ${f.required ? 'checked' : ''} onchange="FB[${i}].required=this.checked">Bắt buộc</label>
    <a class="btn sm bad" onclick="FB.splice(${i},1);fbRender()">${icon('x', 14)}</a></div>`).join('') || '<p class="small muted">Chưa có trường nào.</p>';
}

// ----- Thử quy trình: xem một giấy tờ giả định sẽ đi qua những bước nào, tới ai -----
UI.wfs = { type: 'expense', creator: 'u11', ban: '', amount: 1200000, flow: 'truoc', camp: 'no' };
function wfTest() {
  const s = UI.wfs, cu = user(s.creator) || ME, types = Object.entries(BUILTIN_TYPES).concat(DB.docTypes.map(t => [t.id, t.name]));
  const f = { amount: Number(s.amount) || 0, ban: s.ban || cu.ban, creator: cu.id, flow: s.flow, campaignId: s.camp === 'yes' ? 'x' : '', X: DB.config.X, Y: DB.config.Y };
  const w = pickWorkflow(s.type, f);
  return `<div class="card"><h2>Giấy tờ giả định</h2><div class="grid g3">
      <div><label>Loại</label><select onchange="UI.wfs.type=this.value;render()">${opts(types, s.type)}</select></div>
      <div><label>Người gửi</label><select onchange="UI.wfs.creator=this.value;UI.wfs.ban='';render()">${opts(DB.users.filter(u => u.status === 'active').map(u => [u.id, `${u.name} (${u.role} · ${u.ban})`]), cu.id)}</select></div>
      <div><label>Ban liên quan</label><select onchange="UI.wfs.ban=this.value;render()">${opts(BANS, f.ban)}</select></div>
      <div><label>Số tiền (đ)</label><input type="number" step="100000" value="${f.amount}" onchange="UI.wfs.amount=this.value;render()"></div>
      <div><label>Hình thức mua</label><select onchange="UI.wfs.flow=this.value;render()">${opts([['truoc', 'Đề xuất trước'], ['khancap', 'Mua khẩn cấp']], s.flow)}</select></div>
      <div><label>Gắn chiến dịch</label><select onchange="UI.wfs.camp=this.value;render()">${opts([['no', 'Không'], ['yes', 'Có']], s.camp)}</select></div></div></div>
    <div class="card"><h2>Kết quả: quy trình "${esc(w.name)}"</h2>${w.id === '_mac_dinh' ? '<div class="note warn small">Không có quy trình đang bật nào khớp: Super Admin duyệt.</div>' : ''}
      <div class="tw"><table class="t"><tr><th>Bước</th><th>Có chạy?</th><th>Ai duyệt (trừ người gửi)</th><th>Cách duyệt</th><th>Bị từ chối thì</th></tr>
      ${w.steps.map((st, i) => { const on = stepApplies(st, f), ap = stepApprovers(st, f); return `<tr><td>${i + 1}. <b>${esc(st.name)}</b></td><td>${on ? tag('Có', 'ok') : tag('Bỏ qua')}</td>
        <td class="small">${on ? (ap.fallback ? tag('Không có ai phù hợp → Super Admin', 'warn') + '<br>' : '') + ap.list.map(u => esc(u.name) + ' <span class="muted">(' + u.role + ')</span>').join(', ') : '<span class="muted">—</span>'}</td>
        <td class="small">${WF_MODES[st.mode]}${st.mode === 'vote' ? ' > ' + (st.pct || 50) + '%' : ''}</td><td class="small">${WF_REJECT[st.onReject || 'end']}</td></tr>`; }).join('')}</table></div></div>`;
}

// ---------- Đề xuất & xin phép (người dùng gửi, người duyệt xử lý) ----------
const rType = r => DB.docTypes.find(t => t.id === r.typeId) || { name: '(loại đã xóa)', fields: [] };
function requestVisible(r, u = ME) {
  if (r.creator === u.id || can('workflow.manage', u) || isAdmin(u)) return true;
  if (u.role !== 'SA' && leadsBan(u, r.ban)) return true;
  if (r.wf && r.wf.log.some(l => l.uid === u.id || l.nominal === u.id)) return true;
  return wfActions(r, u).length > 0;
}
function requestState(r, s, note) {
  r.status = { pending: 'cho_duyet', approved: 'da_duyet', rejected: 'tu_choi', returned: 'tra_lai' }[s];
  if (s === 'returned') r.returnNote = note || '';
  if (s !== 'pending') notify([r.creator], `Đề xuất ${r.code} "${r.title}": ${R_STATUS[r.status][0]}${note ? ' – ' + note : ''}`, 'requests/' + r.id);
}
VIEWS.requests = {
  render() {
    const r = DB.requests.find(x => x.id === PARAM);
    if (r) return requestVisible(r) ? requestDetail(r) : '<p>Bạn không có quyền xem đề xuất này.</p>';
    const todo = DB.requests.filter(x => wfActions(x).length), mine = DB.requests.filter(x => x.creator === ME.id), all = DB.requests.filter(termVisible).filter(x => requestVisible(x));
    const tab = ['todo', 'mine', 'all'].includes(PARAM) ? PARAM : todo.length ? 'todo' : 'mine';
    const list = { todo, mine, all }[tab].slice().sort((a, b) => b.at - a.at);
    return `<div class="row between"><div><h1>Đề xuất & xin phép</h1><p class="sub">Mượn đồ, xin vắng, đề xuất mua sắm… Mỗi loại đi theo quy trình duyệt riêng do Admin cấu hình.</p></div><button class="btn pri" onclick="newRequest()">${icon('plus', 15)} Tạo đề xuất</button></div>${requestDash(todo, mine, all)}
      <div class="tabs">${[['todo', `Cần tôi duyệt (${todo.length})`], ['mine', `Của tôi (${mine.length})`], ['all', `Tôi xem được (${all.length})`]].map(t => `<a href="#requests/${t[0]}" class="${tab === t[0] ? 'on' : ''}">${t[1]}</a>`).join('')}</div>
      <div class="tw"><table class="t"><tr><th>Mã</th><th>Loại</th><th>Tiêu đề</th><th>Người gửi</th><th>Trạng thái</th><th>Gửi lúc</th><th></th></tr>
      ${list.map(x => `<tr><td style="white-space:nowrap"><a href="#requests/${x.id}">${x.code}</a></td><td class="small">${esc(rType(x).name)}</td><td>${esc(x.title)}</td><td>${esc(uname(x.creator))}<div class="small muted">${esc(x.ban)}</div></td>
        <td>${wfStatusTag(x, R_STATUS, x.status)}</td><td class="small">${fdt(x.at)}</td><td>${wfActions(x).length ? `<a class="btn sm pri" href="#requests/${x.id}">Xử lý</a>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">Không có đề xuất</td></tr>'}</table></div>`;
  }
};
function newRequest() {
  const ts = DB.docTypes.filter(t => t.active);
  if (!ts.length) return toast('Chưa có loại đề xuất nào đang mở');
  modal('Chọn loại đề xuất', `<div class="grid g2">${ts.map(t => `<a class="card typecard" onclick="closeModal();reqForm('${t.id}')"><b>${esc(t.name)}</b><div class="small muted">${esc(t.desc || '')}</div><div class="small" style="margin-top:6px">${t.fields.length} trường · mã ${esc(t.prefix)}-…</div></a>`).join('')}</div>`);
}
function reqField(q, val) {
  const nm = 'rq_' + q.id;
  if (q.type === 'text') return `<input id="${nm}" value="${esc(val || '')}">`;
  if (q.type === 'para') return `<textarea id="${nm}">${esc(val || '')}</textarea>`;
  if (q.type === 'number' || q.type === 'money') return `<input id="${nm}" type="number" min="0" ${q.type === 'money' ? 'step="1000"' : ''} value="${esc(val ?? '')}">`;
  if (q.type === 'date') return `<input id="${nm}" type="date" value="${esc(val || '')}">`;
  const choices = q.type === 'yesno' ? ['Có', 'Không'] : q.options;
  return `<div class="row">${choices.map(o => `<label class="chk"><input type="${q.type === 'multi' ? 'checkbox' : 'radio'}" name="${nm}" value="${esc(o)}" ${(Array.isArray(val) ? val.includes(o) : val === o) ? 'checked' : ''}>${esc(o)}</label>`).join('')}</div>`;
}
const fieldText = (q, a) => a === undefined || a === '' || (Array.isArray(a) && !a.length) ? '' : q.type === 'money' ? money(a) : q.type === 'date' ? fd(new Date(a + 'T00:00')) : Array.isArray(a) ? a.join(', ') : String(a);
function reqForm(typeId, id) {
  const r = id ? DB.requests.find(x => x.id === id) : null, t = DB.docTypes.find(x => x.id === typeId), ans = r ? r.answers : {};
  modal((r ? 'Sửa và gửi lại ' + r.code : esc(t.name)), `${t.desc ? `<p class="small muted">${esc(t.desc)}</p>` : ''}${r && r.returnNote ? `<div class="note warn small">Lý do trả lại: ${esc(r.returnNote)}</div>` : ''}
    <label class="qlabel">Tiêu đề <span style="color:var(--bad)">*</span></label><input id="rq__title" value="${esc(r ? r.title : '')}">
    ${t.fields.map(q => `<label class="qlabel">${esc(q.label)}${q.required ? ' <span style="color:var(--bad)">*</span>' : ''}</label>${reqField(q, ans[q.id])}`).join('')}
    <div id="rq_hint" class="note small"></div>`,
    [{ label: r ? 'Gửi lại' : 'Gửi đề xuất', run() {
      const title = v('rq__title'); if (!title) { toast('Nhập tiêu đề'); return false; }
      const answers = {};
      for (const q of t.fields) {
        let a;
        if (['choice', 'multi', 'yesno'].includes(q.type)) { const ch = [...document.querySelectorAll(`[name="rq_${q.id}"]:checked`)].map(x => x.value); a = q.type === 'multi' ? ch : ch[0] || ''; }
        else a = v('rq_' + q.id);
        if (q.required && (a === '' || (Array.isArray(a) && !a.length))) { toast('Vui lòng điền: ' + q.label); return false; }
        answers[q.id] = a;
      }
      const mf = t.fields.find(q => q.type === 'money'), amount = mf ? Number(answers[mf.id]) || 0 : 0;
      if (r) { Object.assign(r, { title, answers, amount, returnNote: '' }); wfStart(r, t.id); audit('Gửi lại đề xuất', `${r.code} ${title}`); toast('Đã gửi lại ' + r.code); }
      else {
        const nr = { id: nid('rq'), code: genCode(t.prefix, DB.requests), typeId: t.id, title, answers, amount, creator: ME.id, ban: ME.ban, at: Date.now(), X: DB.config.X, Y: DB.config.Y, status: 'cho_duyet', term: DB.term };
        DB.requests.unshift(nr); wfStart(nr, t.id); audit('Gửi đề xuất', `${nr.code} ${title}`); toast('Đã gửi ' + nr.code); location.hash = '#requests/' + nr.id;
      }
    } }]);
  const w = pickWorkflow(t.id, { amount: 0, ban: ME.ban, creator: ME.id, flow: '', campaignId: '', X: DB.config.X, Y: DB.config.Y });
  document.getElementById('rq_hint').innerHTML = `Quy trình duyệt: <b>${esc(w.name)}</b> (${w.steps.map(s => esc(s.name)).join(' → ')}). Bước có điều kiện số tiền có thể được bỏ qua.`;
}
function cancelRequest(id) {
  const r = DB.requests.find(x => x.id === id);
  if (!confirm('Hủy đề xuất ' + r.code + '?')) return;
  r.status = 'huy'; r.wf.state = 'cancelled'; r.wf.log.push({ sys: 'huy', uid: ME.id, at: Date.now(), note: '' }); audit('Hủy đề xuất', r.code); save(); render();
}
function requestDetail(r) {
  const t = rType(r), mine = r.creator === ME.id;
  return `<a class="back" href="#requests">Đề xuất & xin phép</a><div class="row between" style="margin-top:8px"><h1>${r.code} · ${esc(r.title)}</h1>${wfStatusTag(r, R_STATUS, r.status)}</div>
    ${wfFlowHtml(r)}
    <div class="grid g2"><div class="card"><h2>${esc(t.name)}</h2><p class="small muted">Gửi bởi ${esc(uname(r.creator))} (${esc(r.ban)}) · ${fdt(r.at)}</p>
      <div class="report" style="border:0;padding:0"><dl>${t.fields.map(q => `<dt>${esc(q.label)}</dt><dd>${esc(fieldText(q, r.answers[q.id])) || '<span class="muted">—</span>'}</dd>`).join('')}</dl></div>
      ${r.status === 'tra_lai' ? `<div class="note warn small">Bị trả lại: ${esc(r.returnNote || '')}</div>${mine ? `<button class="btn pri" onclick="reqForm('${r.typeId}','${r.id}')">${icon('edit', 15)} Sửa và gửi lại</button>` : ''}` : ''}
      ${mine && r.status === 'cho_duyet' ? `<button class="btn bad sm" onclick="cancelRequest('${r.id}')">Hủy đề xuất</button>` : ''}</div>
    <div class="card"><h2>Xử lý</h2>${wfPanelHtml(r, 'request')}</div></div>${wfLogHtml(r)}`;
}
