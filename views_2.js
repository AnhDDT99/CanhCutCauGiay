// ===== Tài chính (thu/chi, sổ quỹ, đối soát, báo cáo) · Quỹ thành viên · Kho & bán hàng =====
// Tiền của khóa chỉ người có quyền finance.view xem được (mặc định BTT + cả Ban Tài chính).
// Người khác chỉ thấy phiếu do mình gửi, phiếu cần mình duyệt, quỹ và công nợ của chính mình.
const V_STATUS = { cho_duyet: ['Chờ duyệt', 'warn'], tra_lai: ['Trả lại để sửa', 'bad'], cho_minh_chung: ['Đã duyệt · chờ minh chứng', 'pri'], da_duyet: ['Đã duyệt', 'ok'], tu_choi: ['Từ chối', 'bad'] };
const vStatusTag = x => wfStatusTag(x, V_STATUS, x.status);
const vApproved = x => ['da_duyet', 'cho_minh_chung'].includes(x.status);
const vType = x => x.type === 'thu' ? 'income' : 'expense';
const campName = id => (DB.campaigns.find(c => c.id === id) || {}).name || '';
const evName = id => (DB.events.find(e => e.id === id) || {}).name || '';

function voucherVisible(x, u = ME) {
  if (x.creator === u.id || seesMoney(u)) return true;
  if (x.wf && x.wf.log.some(l => l.uid === u.id || l.nominal === u.id)) return true;
  return wfActions(x, u).length > 0;
}
function voucherActions(x, u = ME) {
  const a = wfActions(x, u).slice();
  if (x.status === 'cho_minh_chung' && x.creator === u.id) a.push({ kind: 'proof' });
  if (x.status === 'tra_lai' && x.creator === u.id) a.push({ kind: 'resubmit' });
  return a;
}
function ledgerBalance() {
  const b = { cash: DB.ledger.opening.cash, bank: DB.ledger.opening.bank };
  DB.ledger.entries.filter(e => e.status === 'xac_nhan').forEach(e => { const k = e.method === 'tien_mat' ? 'cash' : 'bank'; b[k] += e.type === 'thu' ? e.amount : -e.amount; });
  return b;
}
const campOpts = () => DB.campaigns.filter(c => c.term === DB.term).map(c => [c.id, `${c.code} · ${c.name}`]);
const evOpts = cid => DB.events.filter(e => e.campaignId === cid).map(e => [e.id, `${e.code} · ${e.name}`]);
function refreshEvSel(cid, sel, val) { const el = document.getElementById(sel); if (el) el.innerHTML = '<option value="">(cả chiến dịch)</option>' + opts(evOpts(cid), val); }

VIEWS.finance = {
  render() {
    const x = DB.vouchers.find(y => y.id === PARAM);
    if (x) return voucherVisible(x) ? voucherDetail(x) : '<p>Bạn không có quyền xem phiếu này.</p>';
    const m = seesMoney(), [p0, p1] = PARAM.split('/');
    const dueN = ME.role === 'SA' ? 0 : myUnpaid().length;
    const tabs = (m ? [['dash', 'Tổng quan'], ['list', 'Phiếu thu/chi'], ['ledger', 'Sổ quỹ'], ['pots', 'Quỹ & các túi tiền'], ['dues', 'Thu từ TNV'], can('fin.reconcile') && ['reconcile', 'Đối soát cuối kỳ'], ['report', 'Báo cáo khóa ' + DB.term], canSetup() && ['config', 'Thiết lập tài chính']]
      : [['dues', 'Đóng quỹ & tiền tham gia' + (dueN ? ` (${dueN})` : '')], ['list', 'Phiếu đề xuất của tôi']]).filter(Boolean);
    if (p0 === 'pot' && m) return potDetail(PARAM.slice(4));
    if (canOwed()) tabs.splice(m ? 5 : 1, 0, ['owed', 'Ai đã đóng / còn nợ']);
    const tab = tabs.some(t => t[0] === p0) ? p0 : (m ? 'dash' : 'dues');
    const body = { dash: finDash, owed: owedPage, pots: finPots, list: finList, ledger: finLedger, reconcile: finReconcile, report: finReport, config: finConfig, dues: () => duesPage(p1) }[tab]();
    return `<div class="row between"><div><h1>Tài chính</h1><p class="sub">${m ? `Tiền quản lý theo cả khóa ${esc(DB.term)}, gắn theo chiến dịch để thống kê.` : 'Bạn gửi đề xuất chi/thu và theo dõi phiếu của mình. Quỹ của chi hội chỉ BTT và Ban Tài chính xem được.'}</p></div>
      <button class="btn pri" onclick="voucherForm()">${icon('plus', 15)} Đề xuất thu/chi</button></div>
      <div class="tabs">${tabs.map(t => `<a href="#finance/${t[0]}" class="${tab === t[0] ? 'on' : ''}">${t[1]}</a>`).join('')}</div>${body}`;
  }
};
UI.fin = { status: '', ban: '', camp: '', mine: false };
function finList() {
  const f = UI.fin, m = seesMoney();
  const list = DB.vouchers.filter(termVisible).filter(x => voucherVisible(x) && (!f.status || x.status === f.status) && (!f.ban || x.ban === f.ban) && (!f.camp || x.campaignId === f.camp) && (!f.mine || voucherActions(x).length || x.creator === ME.id)).sort((a, b) => b.at - a.at);
  return `<p class="small muted">${m ? 'Bạn xem được mọi phiếu của khóa.' : 'Bạn chỉ thấy phiếu do mình gửi và phiếu đang cần bạn duyệt.'} Không ai sửa được phiếu của người khác.</p>
    <div class="filters"><select onchange="UI.fin.status=this.value;render()"><option value="">Mọi trạng thái</option>${opts(Object.entries(V_STATUS).map(([k, s]) => [k, s[0]]), f.status)}</select>
      ${m ? `<select onchange="UI.fin.ban=this.value;render()"><option value="">Mọi ban</option>${opts(BANS, f.ban)}</select>
      <select onchange="UI.fin.camp=this.value;render()"><option value="">Mọi chiến dịch</option>${opts(campOpts(), f.camp)}</select>
      <label class="chk"><input type="checkbox" ${f.mine ? 'checked' : ''} onchange="UI.fin.mine=this.checked;render()"> Chỉ phiếu của tôi / cần tôi xử lý</label>` : ''}</div>
    <div class="tw"><table class="t"><tr><th>Mã</th><th>Loại</th><th>Số tiền</th><th>Lý do</th><th>Ban</th><th>Người tạo</th><th>Trạng thái</th><th></th></tr>
    ${list.map(x => { const ac = voucherActions(x); return `<tr><td style="white-space:nowrap"><a href="#finance/${x.id}">${x.code}</a>${x.term !== DB.term ? '<br>' + tag('NK ' + x.term) : ''}</td>
      <td>${x.type === 'thu' ? tag('Thu', 'ok') + `<div class="small muted">${SOURCES[x.source] || ''}</div>` : tag('Chi', 'bad')}${x.flow === 'khancap' ? '<br>' + tag('Khẩn cấp', 'warn') : ''}</td><td><b>${money(x.amount)}</b></td>
      <td>${esc(x.reason)}${x.campaignId ? `<div class="small muted">${icon('flag', 12)} ${esc(campName(x.campaignId))}${x.eventId ? ' · ' + esc(evName(x.eventId)) : ''}</div>` : ''}</td><td class="small">${esc(x.ban)}</td><td class="small">${esc(uname(x.creator))}</td>
      <td>${vStatusTag(x)}</td><td>${ac.length ? `<a class="btn sm pri" href="#finance/${x.id}">Xử lý</a>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="8" class="muted">Không có phiếu</td></tr>'}</table></div>`;
}
function voucherForm(id) {
  const x = id ? DB.vouchers.find(y => y.id === id) : null;
  if (x && !(x.creator === ME.id && x.status === 'tra_lai')) return toast('Chỉ sửa được phiếu của mình khi bị trả lại');
  const d = x || { type: 'chi', amount: '', reason: '', proof: '', ban: ME.ban, flow: 'truoc', source: 'tai_tro', campaignId: '', eventId: '' };
  modal(x ? 'Sửa và gửi lại ' + x.code : 'Đề xuất thu/chi', `${x && x.returnNote ? `<div class="note warn small">Lý do trả lại: ${esc(x.returnNote)}</div>` : ''}
    <div class="grid g2"><div><label>Loại</label><select id="vf_type" ${x ? 'disabled' : ''} onchange="document.getElementById('vf_srcw').style.display=this.value==='thu'?'':'none';vfHint()">${opts([['chi', 'Phiếu chi'], ['thu', 'Phiếu thu']], d.type)}</select></div>
    <div><label>Số tiền (đ)</label><input id="vf_amount" type="number" min="1000" step="1000" value="${d.amount}" oninput="vfHint()"></div></div>
    <label>Lý do</label><input id="vf_reason" value="${esc(d.reason)}"><label>Minh chứng (URL)</label><input id="vf_proof" value="${esc(d.proof)}" placeholder="https://drive...">
    <div class="grid g2"><div><label>Ban liên quan</label><select id="vf_ban" onchange="vfHint()">${opts(BANS, d.ban)}</select></div>
    <div><label>Luồng mua</label><select id="vf_flow" onchange="vfHint()">${opts([['truoc', 'Đề xuất trước – mua sau'], ['khancap', 'Mua khẩn cấp – nộp minh chứng sau']], d.flow)}</select></div>
    <div id="vf_srcw" style="display:${d.type === 'thu' ? '' : 'none'}"><label>Nguồn thu</label><select id="vf_src">${opts(Object.entries(SOURCES), d.source || 'tai_tro')}</select></div>
    <div><label>Gắn với chiến dịch (để thống kê)</label><select id="vf_camp" onchange="refreshEvSel(this.value,'vf_ev');vfHint()"><option value="">(không gắn)</option>${opts(campOpts(), d.campaignId)}</select></div>
    <div><label>Sự kiện</label><select id="vf_ev"><option value="">(cả chiến dịch)</option>${opts(evOpts(d.campaignId), d.eventId)}</select></div></div>
    ${seesMoney() ? `<label>Túi tiền (thu vào / chi từ)</label><select id="vf_pot" onchange="vfHint()">${potOpts(d.pot || '', 'Tự động: theo chiến dịch / nguồn thu (Ban Tài chính chỉnh khi xác nhận sổ quỹ)')}</select>` : ''}
    <div id="vf_hint" class="note small"></div>`,
    [{ label: x ? 'Gửi lại' : 'Gửi đề xuất', run() {
      const amount = Number(v('vf_amount')), flow = v('vf_flow');
      if (!(amount > 0) || !v('vf_reason')) { toast('Cần số tiền và lý do'); return false; }
      if (flow === 'truoc' && !v('vf_proof')) { toast('Luồng đề xuất trước cần minh chứng (báo giá, dự toán…)'); return false; }
      const type = x ? x.type : v('vf_type');
      const data = { amount, reason: v('vf_reason'), proof: v('vf_proof'), ban: v('vf_ban'), flow, source: type === 'thu' ? v('vf_src') : '', campaignId: v('vf_camp'), eventId: v('vf_camp') ? v('vf_ev') : '', pot: seesMoney() ? v('vf_pot') : (x ? x.pot || '' : '') };
      if (x) { Object.assign(x, data, { returnNote: '' }); wfStart(x, vType(x)); audit('Gửi lại phiếu', `${x.code} ${money(amount)}`); toast('Đã gửi lại ' + x.code); return; }
      const n = Object.assign({ id: nid('v'), code: genCode(type === 'thu' ? CODE.income : CODE.expense, DB.vouchers), type, creator: ME.id, at: Date.now(), X: DB.config.X, Y: DB.config.Y, status: 'cho_duyet', term: DB.term }, data);
      DB.vouchers.unshift(n); wfStart(n, vType(n)); audit('Tạo phiếu', `${n.code} ${money(amount)}`); toast('Đã gửi ' + n.code);
    } }]);
  vfHint();
}
// Cho người gửi biết trước phiếu sẽ đi qua những bước duyệt nào
function vfHint() {
  const el = document.getElementById('vf_hint'); if (!el) return;
  const t = v('vf_type') === 'thu' ? 'income' : 'expense';
  const f = { amount: Number(v('vf_amount')) || 0, ban: v('vf_ban'), creator: ME.id, flow: v('vf_flow'), campaignId: v('vf_camp'), X: DB.config.X, Y: DB.config.Y };
  const w = pickWorkflow(t, f), st = w.steps.filter(s => stepApplies(s, f));
  el.innerHTML = `Quy trình: <b>${esc(w.name)}</b><br>Các bước duyệt: <b>${st.map(s => esc(s.name)).join(' → ') || 'không có bước nào'}</b>
    ${v('vf_flow') === 'khancap' ? '<br>Mua khẩn cấp: được gửi khi chưa có minh chứng, phải nộp minh chứng sau khi duyệt.' : ''}<br><span class="muted">Ngưỡng và quy trình được chốt tại thời điểm gửi phiếu.</span>
    ${seesMoney() ? (() => { const tp = v('vf_type') === 'thu' ? 'thu' : 'chi', pot = v('vf_pot') || potOfEntry({ type: tp, source: tp === 'thu' ? v('vf_src') : '', campaignId: v('vf_camp'), eventId: v('vf_ev') }), b = potBal(pot);
      return `<br>${tp === 'thu' ? 'Thu vào' : 'Chi từ'}: <b>${esc(potName(pot))}</b> (còn ${money(b)})${tp === 'chi' && f.amount > b ? ' <span style="color:var(--bad)">· không đủ tiền, cần cấp thêm trước khi chi</span>' : ''}`; })() : ''}`;
}
function voucherState(x, s, note) {
  if (s === 'pending') x.status = 'cho_duyet';
  else if (s === 'approved') finishVoucher(x, true);
  else if (s === 'rejected') finishVoucher(x, false, note);
  else { x.status = 'tra_lai'; x.returnNote = note || ''; notify([x.creator], `Phiếu ${x.code} bị trả lại để sửa: ${note || ''}`, 'finance/' + x.id); }
}
function finishVoucher(x, ok, note) {
  if (!ok) { x.status = 'tu_choi'; notify([x.creator], `Phiếu ${x.code} bị từ chối${note ? ': ' + note : ''}`, 'finance/' + x.id); return; }
  x.status = x.flow === 'khancap' && !x.proof ? 'cho_minh_chung' : 'da_duyet';
  DB.ledger.entries.unshift({ id: nid('e'), at: Date.now(), type: x.type, amount: x.amount, method: 'tien_mat', desc: `${x.code} ${x.reason}`, ref: x.id, status: 'cho', source: x.source, campaignId: x.campaignId, eventId: x.eventId, pot: x.pot || '' });
  notify([x.creator], `Phiếu ${x.code} đã được duyệt${x.status === 'cho_minh_chung' ? ', cần nộp minh chứng' : ''}`, 'finance/' + x.id);
  notify(DB.users.filter(u => can('fund.confirm', u)).map(u => u.id), `Có giao dịch ${x.code} chờ xác nhận trong sổ quỹ`, 'finance/ledger');
}
function voucherDetail(x) {
  const mine = x.creator === ME.id;
  return `<a class="back" href="#finance">Danh sách phiếu</a><div class="row between" style="margin-top:8px"><h1>${x.code} · ${x.type === 'thu' ? 'Phiếu thu' : 'Phiếu chi'} ${money(x.amount)}</h1>${vStatusTag(x)}</div>
    ${wfFlowHtml(x)}
    <div class="grid g2"><div class="card"><h2>Thông tin</h2><table class="t small">
      <tr><td>Lý do</td><td>${esc(x.reason)}</td></tr><tr><td>Ban</td><td>${esc(x.ban)}</td></tr><tr><td>Người tạo</td><td>${esc(uname(x.creator))} · ${fdt(x.at)}</td></tr>
      ${x.type === 'thu' ? `<tr><td>Nguồn thu</td><td>${SOURCES[x.source] || '—'}</td></tr>` : ''}
      ${seesMoney() ? `<tr><td>Túi tiền</td><td>${esc(potName(x.pot || potOfEntry({ type: x.type, source: x.source, campaignId: x.campaignId, eventId: x.eventId })))}${x.pot ? '' : ' <span class="muted">(tự động)</span>'}</td></tr>` : ''}
      <tr><td>Chiến dịch</td><td>${x.campaignId ? `<a href="#campaigns/${x.campaignId}">${esc(campName(x.campaignId))}</a>${x.eventId ? ' · ' + esc(evName(x.eventId)) : ''}` : '<span class="muted">Không gắn</span>'}</td></tr>
      <tr><td>Luồng</td><td>${x.flow === 'khancap' ? 'Mua khẩn cấp – nộp minh chứng sau' : 'Đề xuất trước – mua sau'}</td></tr>
      <tr><td>Minh chứng</td><td>${x.proof ? `<a href="${esc(x.proof)}" target="_blank" rel="noopener">${esc(x.proof)}</a>` : tag('Chưa có', 'warn')}</td></tr>
      <tr><td>Ngưỡng áp dụng</td><td>X = ${money(x.X)}, Y = ${money(x.Y)} (chốt khi gửi phiếu)</td></tr></table>
      ${x.status === 'tra_lai' ? `<div class="note warn small">Bị trả lại: ${esc(x.returnNote || '')}</div>${mine ? `<button class="btn pri" onclick="voucherForm('${x.id}')">${icon('edit', 15)} Sửa và gửi lại</button>` : ''}` : ''}
      ${x.status === 'cho_minh_chung' && mine ? `<label>Link minh chứng</label><div class="row"><input id="vd_proof" placeholder="https://..." style="flex:1"><button class="btn pri" onclick="submitProof('${x.id}')">Nộp minh chứng</button></div>` : ''}</div>
    <div class="card"><h2>Xử lý</h2>${wfPanelHtml(x, vType(x))}</div></div>${wfLogHtml(x)}`;
}
function submitProof(id) {
  const x = DB.vouchers.find(y => y.id === id), p = v('vd_proof');
  if (!p) return toast('Nhập link minh chứng');
  x.proof = p; x.status = 'da_duyet'; x.wf.log.push({ sys: 'gui', uid: ME.id, at: Date.now(), note: 'Nộp minh chứng: ' + p }); audit('Nộp minh chứng', x.code); save(); render();
}
function finLedger() {
  const b = ledgerBalance(), E = DB.ledger.entries, c = can('fund.confirm');
  return `<div class="grid g3" style="margin-bottom:14px"><div class="stat"><div><div class="k">Tiền mặt (đã xác nhận)</div><div class="v">${money(b.cash)}</div></div></div><div class="stat"><div><div class="k">Ngân hàng (đã xác nhận)</div><div class="v">${money(b.bank)}</div></div></div>
    <div class="stat"><div><div class="k">Chờ xác nhận</div><div class="v">${E.filter(e => e.status === 'cho').length}</div><div class="s">giao dịch</div></div></div></div>
    ${c ? `<div class="row end" style="margin-bottom:8px"><button class="btn" onclick="ledgerForm()">${icon('plus', 15)} Ghi giao dịch thủ công</button></div>` : '<p class="small muted">Bạn xem được sổ quỹ; ghi và xác nhận giao dịch cần quyền "Ghi và xác nhận giao dịch sổ quỹ".</p>'}
    <div class="tw"><table class="t"><tr><th>Ngày</th><th>Loại</th><th>Số tiền</th><th>Hình thức</th><th>Diễn giải</th><th>Túi tiền</th><th>Trạng thái</th><th></th></tr>
    ${E.map(e => `<tr><td class="small">${fdt(e.at)}</td><td>${e.type === 'thu' ? tag('Thu', 'ok') + `<div class="small muted">${SOURCES[e.source] || ''}</div>` : tag('Chi', 'bad')}</td><td><b>${money(e.amount)}</b></td>
      <td>${e.status === 'cho' && c ? `<select id="lm_${e.id}" style="width:auto">${opts([['tien_mat', 'Tiền mặt'], ['ngan_hang', 'Ngân hàng']], e.method)}</select>` : e.method === 'tien_mat' ? 'Tiền mặt' : 'Ngân hàng'}</td>
      <td>${esc(e.desc)}</td><td class="small">${e.status === 'cho' && c ? `<select id="lp_${e.id}" style="width:auto;max-width:220px">${potOpts(potOfEntry(e))}</select>` : `<a href="#finance/pot/${potOfEntry(e)}">${esc(potName(potOfEntry(e)))}</a>`}</td><td>${e.status === 'cho' ? tag('Chờ xác nhận', 'warn') : tag('Đã xác nhận', 'ok')}</td><td>${e.status === 'cho' && c ? `<button class="btn sm ok" onclick="confirmEntry('${e.id}')">Xác nhận</button>` : ''}</td></tr>`).join('')}</table></div>`;
}
function confirmEntry(id) { const e = DB.ledger.entries.find(x => x.id === id); e.method = v('lm_' + id); if (v('lp_' + id)) e.pot = v('lp_' + id); e.status = 'xac_nhan'; audit('Xác nhận sổ quỹ', `${e.desc} ${money(e.amount)} · ${potName(potOfEntry(e))}`); save(); render(); }
function ledgerForm() {
  modal('Ghi giao dịch sổ quỹ', `<div class="grid g2"><div><label>Loại</label><select id="lf_type" onchange="document.getElementById('lf_srcw').style.display=this.value==='thu'?'':'none'">${opts([['thu', 'Thu'], ['chi', 'Chi']])}</select></div><div><label>Số tiền</label><input id="lf_amount" type="number"></div>
    <div><label>Hình thức</label><select id="lf_method">${opts([['tien_mat', 'Tiền mặt'], ['ngan_hang', 'Ngân hàng']])}</select></div><div id="lf_srcw"><label>Nguồn thu</label><select id="lf_src">${opts(Object.entries(SOURCES), 'khac')}</select></div>
    <div><label>Chiến dịch</label><select id="lf_camp"><option value="">(không gắn)</option>${opts(campOpts())}</select></div></div>
    <label>Túi tiền (thu vào / chi từ)</label><select id="lf_pot">${potOpts('', 'Tự động: theo chiến dịch / nguồn thu')}</select><label>Diễn giải</label><input id="lf_desc">`,
    [{ label: 'Ghi sổ', run() { const amount = Number(v('lf_amount')); if (!(amount > 0) || !v('lf_desc')) { toast('Thiếu thông tin'); return false; }
      const type = v('lf_type');
      DB.ledger.entries.unshift({ id: nid('e'), at: Date.now(), type, amount, method: v('lf_method'), desc: v('lf_desc'), ref: '', status: 'cho', source: type === 'thu' ? v('lf_src') : '', campaignId: v('lf_camp'), eventId: '', pot: v('lf_pot') }); audit('Ghi sổ quỹ', v('lf_desc')); } }]);
}
function finReconcile() {
  const b = ledgerBalance();
  return `<div class="grid g2"><div class="card"><h2>Đối soát</h2><p class="small muted">Nhập số dư thực tế đếm được và sao kê ngân hàng để so với số dư hệ thống.</p>
      <div class="grid g2"><div><label>Tiền mặt thực tế</label><input id="rc_cash" type="number" value="${b.cash}"></div><div><label>Ngân hàng thực tế</label><input id="rc_bank" type="number" value="${b.bank}"></div></div>
      <div class="row end" style="margin-top:10px"><button class="btn pri" onclick="doReconcile()">So sánh và lưu</button></div></div>
    <div class="card"><h2>Lịch sử đối soát</h2>${DB.reconciles.map(r => `<div class="mcard small"><b>${fdt(r.at)}</b> bởi ${esc(uname(r.uid))}<br>Tiền mặt: hệ thống ${money(r.sysCash)} · thực tế ${money(r.cash)} · ${diffTag(r.cash - r.sysCash)}<br>Ngân hàng: hệ thống ${money(r.sysBank)} · thực tế ${money(r.bank)} · ${diffTag(r.bank - r.sysBank)}<br>Tổng chênh lệch: ${diffTag(r.cash + r.bank - r.sysCash - r.sysBank)}</div>`).join('') || '<p class="muted">Chưa đối soát lần nào</p>'}</div></div>`;
}
const diffTag = d => d === 0 ? tag('Khớp', 'ok') : tag('Chênh ' + (d > 0 ? '+' : '') + money(d), 'bad');
function doReconcile() {
  const b = ledgerBalance(), r = { at: Date.now(), uid: ME.id, cash: Number(v('rc_cash')), bank: Number(v('rc_bank')), sysCash: b.cash, sysBank: b.bank };
  DB.reconciles.unshift(r); audit('Đối soát cuối kỳ', `Chênh tiền mặt ${money(r.cash - r.sysCash)}, ngân hàng ${money(r.bank - r.sysBank)}`); save(); render();
}
// Thống kê tiền theo chiến dịch (cid = '' là các khoản chung của khóa, không gắn chiến dịch)
// campFinance, campFinanceHtml, finReport: xem quy.js (tách túi tiền)
// ---------- Thiết lập tài chính: mọi mức tiền, mã QR, ngưỡng, mốc hạng đặt ở một chỗ, các phần khác chỉ lấy ra dùng ----------
// Mức quỹ quý: quyền fin.config, hoặc vừa quản lý đợt quý vừa xác nhận quỹ (mặc định Trưởng ban Tài chính)
const canDuesCfg = () => can('fin.config') || (can('quarter.manage') && can('dues.confirm'));
const canSetup = () => can('fin.config') || can('dues.confirm') || canSp();
const DUES_KEYS = { TV: 'dues', CTV: 'duesCTV', HTV: 'duesH', HCTV: 'duesHCTV' };
const cfgRates = () => Object.fromEntries(Object.entries(DUES_KEYS).map(([k, c]) => [k, DB.config[c] || 0]));
const ratesText = M => `Thành viên: Chi hội ${money(M.TV)}, Hội ${money(M.HTV)} · CTV: Chi hội ${money(M.CTV)}, Hội ${money(M.HCTV)}`;
const roundDiff = r => Object.entries(cfgRates()).some(([k, x]) => qRate0(r, k) !== x);
function finConfig() {
  const M = cfgRates(), ed = canDuesCfg(), rounds = DB.qrounds.filter(r => r.quarter >= curQuarter()).sort((a, b) => a.quarter < b.quarter ? -1 : 1);
  const cell = k => `<td>${ed ? `<input id="cf_${k}" type="number" min="0" step="10000" value="${M[k]}" oninput="duesCfgSum()">` : money(M[k])}</td>`;
  const dues = `<div class="card"><h2>Quỹ quý</h2><p class="small muted">Đăng ký hoạt động quý tự lấy mức ở đây. Quỹ Hội không thu qua Chi hội thì để 0.</p>
    <table class="t small pl"><tr><th>Mỗi quý (đ)</th><th>Thành viên</th><th>CTV</th></tr><tr><td>Chỉ Chi hội</td>${cell('TV')}${cell('CTV')}</tr><tr><td>Chỉ Hội</td>${cell('HTV')}${cell('HCTV')}</tr>
      <tr><td><b>Cả hai</b></td><td><b id="cf_sTV">${money(M.TV + M.HTV)}</b></td><td><b id="cf_sCTV">${money(M.CTV + M.HCTV)}</b></td></tr></table>
    ${ed ? `${rounds.length ? `<h3>Áp dụng luôn cho quý đã mở</h3>${rounds.map(r => `<label class="chk"><input type="checkbox" class="cf_ap" value="${r.quarter}" ${r.quarter > curQuarter() ? 'checked' : ''}> ${qLabel(r.quarter)}${r.quarter === curQuarter() ? ' (quý này)' : ''} <span class="muted small">· ${qUnpaidRegs(r.quarter).length} người chưa đóng${roundDiff(r) ? ' · đang theo mức khác' : ''}</span></label>`).join('')}
      <p class="small muted">Quý được tick: người chưa đóng tính lại theo mức mới và nhận thông báo; ai đã đóng hoặc đang chờ xác nhận giữ số tiền cũ. Quý không tick giữ nguyên.</p>` : ''}
      <div class="row end"><button class="btn pri" onclick="saveDuesCfg()">Lưu mức quỹ</button></div>` : ''}</div>`;
  const lim = can('fin.config') ? `<div class="card"><h2>Ngưỡng duyệt thu / chi</h2><div class="grid g2"><div><label>Ngưỡng X (đ)</label><input id="cf_x" type="number" value="${DB.config.X}"></div><div><label>Ngưỡng Y (đ)</label><input id="cf_y" type="number" value="${DB.config.Y}"></div></div>
    <p class="small muted">Dùng trong điều kiện của các bước duyệt, xem ở trang Quy trình duyệt. Phiếu đã gửi giữ nguyên ngưỡng lúc gửi.</p><div class="row end"><button class="btn pri" onclick="saveLimits()">Lưu ngưỡng</button></div></div>` : '';
  const rk = canSp() ? `<div class="card"><h2>Hạng nhà tài trợ</h2><table class="t small pl">${ranks().map(r => `<tr><td>${esc(r.name)}</td><td class="r">từ ${money(r.min)}</td></tr>`).join('')}</table><div class="row end" style="margin-top:10px"><button class="btn" onclick="rankForm()">Sửa mốc hạng</button></div></div>` : '';
  return `<p class="small muted">Các mức tiền dùng chung đặt một lần ở đây. Tiền tham gia đặt trong từng sự kiện; khoản thu phát sinh tạo ở <a href="#finance/dues/kt">Khoản thu khác</a>.</p><div class="grid g2" style="align-items:start">${dues}${can('dues.confirm') || can('fin.config') ? qrConfigCard() : ''}${lim}${rk}</div>`;
}
function duesCfgSum() { [['TV', 'HTV'], ['CTV', 'HCTV']].forEach(([a, b]) => { document.getElementById('cf_s' + a).textContent = money((Number(v('cf_' + a)) || 0) + (Number(v('cf_' + b)) || 0)); }); }
function saveDuesCfg() {
  if (!canDuesCfg()) return toast('Bạn không có quyền đổi mức quỹ');
  const old = cfgRates(), M = Object.fromEntries(Object.keys(DUES_KEYS).map(k => [k, Number(v('cf_' + k))]));
  if (!(M.TV > 0 && M.CTV > 0)) return toast('Mức quỹ Chi hội phải lớn hơn 0');
  if (!(M.HTV >= 0 && M.HCTV >= 0)) return toast('Mức quỹ Hội không được âm');
  const ap = [...document.querySelectorAll('.cf_ap:checked')].map(c => c.value);
  Object.entries(DUES_KEYS).forEach(([k, c]) => { DB.config[c] = M[k]; });
  const done = [], who1 = {};
  ap.forEach(q => { const r = roundOf(q); if (!r || !roundDiff(r)) return; Object.assign(r, M); done.push(qLabel(q)); qRepriceRound(q).forEach(g => (who1[g.uid] = who1[g.uid] || []).push(`${qLabel(q)} ${money(g.amount)}`)); });
  Object.entries(who1).forEach(([uid, L]) => notify([uid], `Mức quỹ quý đã đổi, số tiền của bạn giờ là: ${L.join(', ')}`, 'finance/dues/mine'));
  const chg = Object.keys(M).some(k => M[k] !== old[k]), n = Object.keys(who1).length;
  if (!chg && !done.length) return toast('Không có gì thay đổi');
  audit('Đổi mức quỹ quý', `${ratesText(old)} → ${ratesText(M)}${done.length ? ' · áp dụng cho ' + done.join(', ') : ''}`);
  save(); render(); toast(`Đã lưu mức quỹ${done.length ? `, áp dụng cho ${done.join(', ')}` : ''}${n ? `, tính lại cho ${n} người` : ''}`);
}
function saveLimits() {
  const X = Number(v('cf_x')), Y = Number(v('cf_y')); if (!(X > 0 && Y > X)) return toast('Cần 0 < X < Y');
  audit('Đổi ngưỡng duyệt', `X ${money(DB.config.X)}→${money(X)}, Y ${money(DB.config.Y)}→${money(Y)}`); Object.assign(DB.config, { X, Y }); save(); toast('Đã lưu'); render();
}

// ---------- Quỹ thành viên theo quý + phí tham gia sự kiện ----------
// TNV đóng tiền rồi bấm "Tôi đã đóng" → Ban Tài chính (quyền dues.confirm) kiểm tra, xác nhận → ghi thu vào sổ quỹ.
// Bản ghi DB.dues: quỹ quý có quarter; phí sự kiện có eventId (số tiền chốt theo phí lúc báo).
const DUES_STATUS = { xac_nhan: ['Đã đóng', 'ok'], cho: ['Chờ Ban Tài chính kiểm tra', 'warn'], tu_choi: ['Chưa nhận được', 'bad'], none: ['Chưa đóng', 'bad'] };
// Các quý đã tới của khóa, cộng các quý sau nếu đã mở đợt đăng ký
function quarters() { const L = calQuarters(), z = L[L.length - 1]; return L.concat(DB.qrounds.map(r => r.quarter).filter(q => q > z).sort()); }
function calQuarters() {
  const y = Number(DB.term) || new Date().getFullYear(), now = new Date();
  const last = y < now.getFullYear() ? 4 : Math.floor(now.getMonth() / 3) + 1;
  return Array.from({ length: last }, (_, i) => `${y}-Q${i + 1}`);
}
const qLabel = q => `Quý ${q.split('-Q')[1]}/${q.split('-')[0]}`;
const qEnd = q => { const [y, n] = q.split('-Q').map(Number); return new Date(y, n * 3, 1).getTime() - 1; };
const curQuarter = () => calQuarters().slice(-1)[0];
// Chỉ người đã đăng ký hoạt động quý đó mới phải đóng quỹ (xem hoatdong.js)
const duesRequired = (u, q) => u.status === 'active' && u.role !== 'SA' && qState(u, q) === 'dk' && duesAmt(u, q) > 0;
const latest = list => list.sort((a, b) => b.at - a.at)[0];
const duesOf = (uid, q) => latest(DB.dues.filter(d => d.uid === uid && d.quarter === q));
const duesState = (uid, q) => { const d = duesOf(uid, q); return d ? d.status : 'none'; };
const feeOf = (uid, eid) => latest(DB.dues.filter(d => d.uid === uid && d.eventId === eid));
const feeState = (uid, eid) => { const d = feeOf(uid, eid); return d ? d.status : 'none'; };
const paidEvents = () => DB.events.filter(e => e.fee > 0 && termVisible(e));
// Phần Chi hội và phần Hội trong một lần đóng quỹ quý
const dSplit = d => d.parts || { ch: d.amount, h: 0 };
const duesNote = p => p.h ? p.ch ? ' (Chi hội + Hội)' : ' (Hội)' : '';
const duesCollected = (k = 'ch') => DB.dues.filter(d => d.status === 'xac_nhan' && (d.quarter || '').startsWith(DB.term)).reduce((s, d) => s + dSplit(d)[k], 0);
const payLabel = d => d.eventId ? 'Tiền tham gia: ' + evName(d.eventId) : d.colId ? 'Khoản thu: ' + colName(d.colId) : d.compId ? 'Tiền bù theo phiếu ' + (compOf(d.compId) || {}).code : 'Quỹ ' + qLabel(d.quarter) + duesNote(dSplit(d));
const unpaid = s => ['none', 'tu_choi'].includes(s);
// Các khoản một người còn phải đóng (chưa báo hoặc bị báo chưa nhận)
function myUnpaid(u = ME) {
  const q = quarters().filter(q => qDue(q) && duesRequired(u, q) && unpaid(duesState(u.id, q))).map(q => ({ kind: 'quy', key: q, label: 'Quỹ ' + qLabel(q) + duesNote(duesParts(u, q)), amount: duesAmt(u, q) }));
  const f = paidEvents().filter(e => e.regs.some(r => r.uid === u.id) && unpaid(feeState(u.id, e.id))).map(e => ({ kind: 'phi', key: e.id, label: 'Tiền tham gia: ' + e.name, amount: e.fee }));
  const k = openCols().filter(c => colTargets(c).some(x => x.id === u.id) && unpaid(colState(u.id, c.id))).map(c => ({ kind: 'kt', key: c.id, label: 'Khoản thu: ' + c.name, amount: c.amount }));
  const b = DB.comps.filter(c => c.uid === u.id && c.status === 'cho_bu' && unpaid((buDue(c.id) || { status: 'none' }).status)).map(c => ({ kind: 'bu', key: c.id, label: 'Tiền bù theo phiếu ' + c.code, amount: c.pay }));
  return q.concat(f, k, b);
}
VIEWS.dues = { render() { setTimeout(() => location.replace('#finance/dues' + (PARAM ? '/' + PARAM : ''))); return ''; } };
function duesPage(sub) {
  const tabs = [['mine', 'Của tôi'], can('dues.confirm') && ['confirm', `Chờ xác nhận (${DB.dues.filter(d => d.status === 'cho').length})`], seesMoney() && ['overview', 'Tổng hợp cả chi hội'], (can('dues.confirm') || seesMoney()) && ['kt', 'Khoản thu khác']].filter(Boolean);
  const tab = tabs.some(t => t[0] === sub) ? sub : (can('dues.confirm') && DB.dues.some(d => d.status === 'cho') ? 'confirm' : 'mine');
  return `<p class="small muted">Ba loại tách riêng: <b>quỹ quý</b> theo kiểu <a href="#quarter">đăng ký hoạt động quý</a> (quỹ Chi hội, quỹ Hội hoặc tổng cả hai; đến quý nào mới phải đóng quý đó); <b>tiền tham gia chương trình</b> do người tạo sự kiện đặt (chỉ dùng cho ăn uống, đi lại, sinh hoạt TNV); <b>khoản thu khác</b> do Ban Tài chính tạo. Đóng xong bấm "Tôi đã đóng", Ban Tài chính kiểm tra rồi xác nhận.</p>
    <div class="row" style="margin-bottom:12px">${tabs.map(t => `<a class="btn sm ${tab === t[0] ? 'pri' : ''}" href="#finance/dues/${t[0]}">${t[1]}</a>`).join('')}</div>${{ mine: duesMine, confirm: duesConfirm, overview: duesOverview, kt: duesKt }[tab]()}`;
}
function duesMine() {
  if (ME.role === 'SA') return '<p class="muted">Super Admin không phải đóng quỹ thành viên.</p>';
  const cols = (DB.collections || []).filter(c => c.term === DB.term && colTargets(c).some(u => u.id === ME.id) && (c.status === 'open' || colOf(ME.id, c.id)));
  const card = (title, amount, d, kind, key) => { const s = d ? d.status : 'none', btn = `payReport('${kind}','${key}')`; return `<div class="card" style="margin:0"><div class="row between" style="align-items:flex-start"><b>${title}</b>${kind === 'quy' && !qDue(key) && unpaid(s) ? tag('Chưa đến kỳ') : tag(...DUES_STATUS[s])}</div>
      <div class="small muted" style="margin-top:6px">${money(d && !unpaid(s) ? d.amount : amount)}${kind === 'quy' ? ' · ' + partsText(d && !unpaid(s) ? dSplit(d) : duesParts(ME, key)) : ''}${d ? ` · báo lúc ${fdt(d.at)}` : ''}</div>
      ${s === 'tu_choi' ? `<div class="small" style="color:var(--bad);margin-top:6px">${esc(d.rejectNote || '')}</div>` : ''}
      ${s === 'xac_nhan' ? `<div class="small muted" style="margin-top:6px">Xác nhận bởi ${esc(uname(d.confirmedBy))}</div>` : ''}
      ${unpaid(s) ? `<div class="row" style="margin-top:10px;gap:10px"><button class="btn pri sm" onclick="${btn}">${kind === 'quy' && !qDue(key) ? 'Đóng trước' : 'Tôi đã đóng'}</button>${qrInfo(kind, key) ? `<a class="small" onclick="qrShow('${kind}','${key}')">Mã QR chuyển khoản</a>` : ''}</div>` : ''}</div>`; };
  const qs = quarters().filter(q => duesRequired(ME, q)).reverse();
  const evs = paidEvents().filter(e => e.regs.some(r => r.uid === ME.id));
  const left = myUnpaid(), bus = DB.comps.filter(c => c.uid === ME.id && c.payer === 'nguoi_tien' && ['cho_bu', 'xong'].includes(c.status));
  return `${left.length ? `<div class="note warn">Bạn còn <b>${left.length}</b> khoản chưa đóng, tổng <b>${money(left.reduce((s, x) => s + x.amount, 0))}</b>.</div>` : '<div class="note">Bạn đã đóng đủ các khoản.</div>'}
    <h2>Quỹ thành viên theo quý</h2><div class="grid g4">${qs.map(q => card(qLabel(q), duesAmt(ME, q), duesOf(ME.id, q), 'quy', q)).join('') || '<p class="muted">Bạn chưa đăng ký hoạt động quý nào nên chưa phải đóng. <a href="#quarter">Đăng ký hoạt động quý</a></p>'}</div>
    <h2 style="margin-top:18px">Tiền tham gia chương trình đã đăng ký</h2><div class="grid g4">${evs.map(e => card(`<a href="#events/${e.id}">${esc(e.name)}</a>`, e.fee, feeOf(ME.id, e.id), 'phi', e.id)).join('') || '<p class="muted small">Bạn chưa đăng ký sự kiện nào thu tiền tham gia.</p>'}</div>
    <h2 style="margin-top:18px">Khoản thu khác</h2><div class="grid g4">${cols.map(c => card(`${esc(c.name)}<div class="small muted" style="font-weight:400">hạn ${fd(c.deadline)}</div>`, c.amount, colOf(ME.id, c.id), 'kt', c.id)).join('') || '<p class="muted small">Không có khoản thu nào.</p>'}</div>
    ${bus.length ? `<h2 style="margin-top:18px">Tiền bù</h2><div class="grid g4">${bus.map(c => card(`${c.code}<div class="small muted" style="font-weight:400">${esc(c.reason)}</div>`, c.pay, buDue(c.id), 'bu', c.id)).join('')}</div>` : ''}`;
}
function payReport(kind, key) {
  const e = kind === 'phi' ? DB.events.find(x => x.id === key) : null, c = kind === 'kt' ? DB.collections.find(x => x.id === key) : null;
  const bu = kind === 'bu' ? compOf(key) : null;
  const amount = e ? e.fee : c ? c.amount : bu ? bu.pay : duesAmt(ME, key), label = e ? 'tiền tham gia "' + e.name + '"' : c ? 'khoản thu "' + c.name + '"' : bu ? 'tiền bù theo phiếu ' + bu.code : 'quỹ ' + qLabel(key) + duesNote(duesParts(ME, key));
  modal('Báo đã đóng ' + esc(label), `${qrBlock(qrInfo(kind, key), payContent(kind, key))}<p class="small">Số tiền: <b>${money(amount)}</b>${kind === 'quy' ? ` (${partsText(duesParts(ME, key))})` : ''}. Sau khi bạn gửi, Ban Tài chính kiểm tra tiền đã về rồi xác nhận.</p>
    <div class="grid g2"><div><label>Hình thức</label><select id="du_m">${opts([['chuyen_khoan', 'Chuyển khoản'], ['tien_mat', 'Tiền mặt']])}</select></div><div><label>Link ảnh chuyển khoản (nếu có)</label><input id="du_p" placeholder="https://..."></div></div>
    <label>Ghi chú</label><input id="du_n" placeholder="VD: nộp tiền mặt cho chị Châu">`,
    [{ label: 'Gửi Ban Tài chính kiểm tra', run() {
      const d = { id: nid('du'), code: genCode(e ? CODE.fee : c ? CODE.colPay : bu ? CODE.buPay : CODE.dues, DB.dues), uid: ME.id, kind, quarter: kind === 'quy' ? key : '', eventId: e ? e.id : '', colId: c ? c.id : '', compId: bu ? bu.id : '', amount, parts: kind === 'quy' ? duesParts(ME, key) : undefined, method: v('du_m'), proof: v('du_p'), note: v('du_n'), status: 'cho', at: Date.now() };
      DB.dues.push(d); audit('Báo đóng tiền', `${d.code} ${payLabel(d)}`);
      notify(DB.users.filter(u => u.status === 'active' && can('dues.confirm', u)).map(u => u.id), `${who(ME)} báo đã đóng ${label}, cần kiểm tra`, 'finance/dues/confirm');
      toast('Đã gửi, chờ Ban Tài chính xác nhận');
    } }]);
}
function duesConfirm() {
  const L = DB.dues.filter(d => d.status === 'cho').sort((a, b) => a.at - b.at);
  return `<div class="tw"><table class="t"><tr><th>Mã</th><th>Thành viên</th><th>Khoản</th><th>Số tiền</th><th>Hình thức</th><th>Ghi chú / minh chứng</th><th>Báo lúc</th><th></th></tr>
    ${L.map(d => `<tr><td style="white-space:nowrap">${d.code}</td><td><a href="#shop/debt/${d.uid}">${esc(uname(d.uid))}</a><div class="small muted">${esc((user(d.uid) || {}).ban || '')}</div></td><td>${esc(payLabel(d))}</td><td><b>${money(d.amount)}</b>${d.quarter && dSplit(d).h ? `<div class="small muted">${partsText(dSplit(d))}</div>` : ''}</td><td>${d.method === 'tien_mat' ? 'Tiền mặt' : 'Chuyển khoản'}</td>
      <td class="small">${esc(d.note)}${d.proof ? `<div><a href="${esc(d.proof)}" target="_blank" rel="noopener">Ảnh chuyển khoản</a></div>` : ''}</td><td class="small">${fdt(d.at)}</td>
      <td><div class="row"><button class="btn sm ok" onclick="duesDecide('${d.id}',true)">${icon('check', 14)}Đã nhận tiền</button><button class="btn sm bad" onclick="duesDecide('${d.id}',false)">Chưa nhận</button></div></td></tr>`).join('') || '<tr><td colspan="8" class="muted">Không có khoản nào chờ xác nhận</td></tr>'}</table></div>`;
}
function duesDecide(id, ok) {
  const d = DB.dues.find(x => x.id === id), e = d.eventId ? DB.events.find(x => x.id === d.eventId) : null;
  const done = note => {
    d.status = ok ? 'xac_nhan' : 'tu_choi'; d.confirmedBy = ME.id; d.confirmedAt = Date.now(); d.rejectNote = note || '';
    if (ok) ledgerForDues(d);
    notify([d.uid], ok ? `Ban Tài chính đã xác nhận bạn đóng ${payLabel(d)}` : `Ban Tài chính chưa nhận được ${payLabel(d)} của bạn: ${note}`, 'finance/dues');
    audit(ok ? 'Xác nhận đóng tiền' : 'Từ chối khoản đóng tiền', `${d.code} ${uname(d.uid)} ${payLabel(d)}`);
  };
  if (ok) { done(); save(); render(); return; }
  modal('Chưa nhận được tiền', '<label>Nhắn cho thành viên</label><input id="dd_n" value="Chưa thấy tiền về, bạn kiểm tra lại giúp">', [{ label: 'Gửi', run() { if (!v('dd_n')) { toast('Nhập lời nhắn'); return false; } done(v('dd_n')); } }]);
}
UI.dues = { ban: '', level: '' };
function duesOverview() {
  const qs = quarters(), us = DB.users.filter(u => u.status === 'active' && u.role !== 'SA' && (!UI.dues.ban || u.ban === UI.dues.ban) && (!UI.dues.level || levelOf(u) === UI.dues.level));
  const sum = q => { const need = us.filter(u => duesRequired(u, q)); return [need.filter(u => duesState(u.id, q) === 'xac_nhan').length, need.length]; };
  const cq = curQuarter(), left = us.filter(u => duesRequired(u, cq) && unpaid(duesState(u.id, cq)));
  const evs = paidEvents();
  return `<div class="filters"><select onchange="UI.dues.ban=this.value;render()"><option value="">Mọi ban</option>${opts(BANS, UI.dues.ban)}</select>${levelSelect(UI.dues.level, 'UI.dues.level=this.value;render()')}
      <span class="small">Đã thu cả khóa: quỹ Chi hội <b>${money(duesCollected())}</b> · thu hộ quỹ Hội <b>${money(duesCollected('h'))}</b></span><span style="flex:1"></span>${left.length && can('dues.confirm') ? `<button class="btn sm" onclick="duesRemind()">Nhắc ${left.length} người chưa đóng ${qLabel(cq)}</button>` : ''}</div>
    <div class="tw"><table class="t"><tr><th>Thành viên</th>${qs.map(q => { const [a, b] = sum(q); return `<th class="c">${qLabel(q)}<div style="font-weight:400;text-transform:none">${a}/${b} đã đóng</div></th>`; }).join('')}</tr>
    ${us.map(u => `<tr><td><a href="#shop/debt/${u.id}">${esc(who(u))}</a><div class="small muted">${esc(u.ban)} · ${levelOf(u) === 'CTV' ? 'CTV' : 'Thành viên'}</div></td>${qs.map(q => `<td class="c">${duesRequired(u, q) ? `${!qDue(q) && unpaid(duesState(u.id, q)) ? tag('Chưa đến kỳ') : tag(...DUES_STATUS[duesState(u.id, q)])}<div class="small muted">${money(duesAmt(u, q))}${duesNote(duesParts(u, q))}</div>` : `<span class="muted small">${u.joined > qEnd(q) ? 'chưa vào' : qState(u, q) === 'none' && (roundOf(q) || {}).status === 'open' ? 'chưa đăng ký' : 'không hoạt động'}</span>`}</td>`).join('')}</tr>`).join('')}</table></div>
    <h2 style="margin-top:18px">Tiền tham gia chương trình <span class="small muted">(tách riêng, không phải quỹ)</span></h2>
    <div class="tw"><table class="t"><tr><th>Sự kiện</th><th>Mức / người</th><th>Đăng ký</th><th>Đã đóng</th><th>Chờ kiểm tra</th><th>Chưa đóng</th><th>Đã thu</th></tr>
    ${evs.map(e => { const st = e.regs.map(r => feeState(r.uid, e.id)); return `<tr><td><a href="#events/${e.id}">${esc(e.name)}</a><div class="small muted">${esc(campName(e.campaignId))}</div></td><td>${money(e.fee)}</td><td>${e.regs.length}${e.regs.some(r => isGuest(r.uid)) ? `<div class="small muted">${e.regs.filter(r => isGuest(r.uid)).length} TNV ngoài</div>` : ''}</td>
      <td>${st.filter(x => x === 'xac_nhan').length}</td><td>${st.filter(x => x === 'cho').length}</td><td>${st.filter(unpaid).length}</td>
      <td><b>${money(DB.dues.filter(d => d.eventId === e.id && d.status === 'xac_nhan').reduce((s, d) => s + d.amount, 0))}</b></td></tr>`; }).join('') || '<tr><td colspan="7" class="muted">Chưa có sự kiện thu tiền tham gia</td></tr>'}</table></div>`;
}
function duesRemind() {
  const cq = curQuarter(), ids = DB.users.filter(u => duesRequired(u, cq) && unpaid(duesState(u.id, cq))).map(u => u.id);
  ids.forEach(id => notify([id], `Nhắc đóng quỹ ${qLabel(cq)}: ${money(duesAmt(user(id), cq))}`, 'finance/dues')); audit('Nhắc đóng quỹ', `${ids.length} người, ${qLabel(cq)}`); save(); toast(`Đã nhắc ${ids.length} người`);
}

// ---------- Kho & bán hàng ----------
const O_STATUS = { cho_nhat: ['Chờ nhặt & đóng gói', ''], cho_lay: ['Đã đóng gói · chờ TNV lấy', 'warn'], cho_xn: ['Chờ xác nhận bàn giao', 'warn'], tranh_chap: ['Chưa thống nhất', 'bad'], da_nhan: ['TNV đã nhận hàng', 'pri'], da_giao: ['Đã giao cho khách', 'ok'] };
const O_APPROVAL = { cho_duyet: ['Chờ duyệt', 'warn'], da_duyet: ['HC đã duyệt', 'ok'], tra_lai: ['Trả lại để sửa', 'bad'], tu_choi: ['Từ chối', 'bad'] };
const product = id => DB.products.find(p => p.id === id);
const pname = id => (product(id) || {}).name || '(sản phẩm đã xóa)';
const orderTotal = o => o.items.reduce((s, i) => s + i.price * i.qty, 0);
const orderDebt = o => DB.debts.find(d => d.orderId === o.id);
const orderSettled = o => o.paid || (orderDebt(o) && debtLeft(orderDebt(o)) === 0);
const canWave = () => can('order.approve') || can('inventory.manage');
const orderVisible = (o, u = ME) => o.seller === u.id || can('order.view_all', u) || can('order.approve', u) || can('inventory.manage', u);
const debtPaid = d => d.payments.filter(p => p.status === 'xac_nhan').reduce((s, p) => s + p.amount, 0);
const debtPending = d => d.payments.filter(p => p.status === 'cho').reduce((s, p) => s + p.amount, 0);
const debtLeft = d => Math.max(0, d.amount - debtPaid(d));
function stockOf(p) {
  if (p.type === 'combo') return Math.min(...p.items.map(i => Math.floor(stockOf(product(i.pid)) / i.qty)));
  return DB.lots.filter(l => l.pid === p.id).reduce((s, l) => s + l.remaining, 0);
}
// Tách combo thành sản phẩm lẻ để nhặt hàng / đóng gói
function explode(pid, qty) {
  const p = product(pid);
  if (!p || p.type !== 'combo') return [{ pid, qty }];
  return p.items.flatMap(i => explode(i.pid, i.qty * qty));
}
function sumLines(lines) { const m = {}; lines.forEach(l => m[l.pid] = (m[l.pid] || 0) + l.qty); return Object.entries(m).map(([pid, qty]) => ({ pid, qty })); }
function comboAutoPrice(items, d) { return Math.round(items.reduce((s, i) => s + product(i.pid).price * i.qty, 0) * (1 - d / 100) / 1000) * 1000; }
// Xuất kho lô cũ trước (FIFO). Trả về giá vốn và các lô đã lấy để hoàn lại khi sửa/xóa đơn
// Hết hàng vẫn cho đặt: phần lấy được thì giữ hàng ngay, phần thiếu ghi vào short và chờ kho nhập thêm
function consume(pid, qty) {
  const p = product(pid);
  if (p.type === 'combo') return p.items.reduce((r, i) => { const x = consume(i.pid, i.qty * qty); return { cost: r.cost + x.cost, alloc: r.alloc.concat(x.alloc), short: r.short.concat(x.short) }; }, { cost: 0, alloc: [], short: [] });
  let need = qty, cost = 0; const alloc = [];
  for (const l of DB.lots.filter(l => l.pid === pid && l.remaining > 0).sort((a, b) => a.date - b.date)) {
    if (!need) break;
    const take = Math.min(need, l.remaining); cost += take * l.cost; l.remaining -= take; alloc.push({ lot: l.id, qty: take }); need -= take;
  }
  return { cost, alloc, short: need ? [{ pid, qty: need }] : [] };
}
function restoreStock(o) { o.items.forEach(i => { (i.alloc || []).forEach(a => { const l = DB.lots.find(x => x.id === a.lot); if (l) l.remaining += a.qty; }); i.alloc = []; i.short = []; i.cost = 0; }); }
// Món còn thiếu của một đơn (đã tách combo)
const orderShort = o => o.approval === 'tu_choi' ? [] : sumLines(o.items.flatMap(i => i.short || []));
const shortText = L => L.map(l => `${l.qty} ${pname(l.pid)}`).join(', ');
// Tổng thiếu theo sản phẩm lẻ trên mọi đơn đang chờ hàng
function shortages() { const m = {}; DB.orders.forEach(o => orderShort(o).forEach(l => { const r = m[l.pid] = m[l.pid] || { qty: 0, orders: [] }; r.qty += l.qty; r.orders.push(o); })); return m; }
const invUsers = () => DB.users.filter(u => u.status === 'active' && can('inventory.manage', u)).map(u => u.id);
// Nhập lô mới → tự bù cho các đơn đang thiếu, đơn đặt trước được bù trước
function fillShortages(pid) {
  const done = [];
  DB.orders.filter(o => o.approval !== 'tu_choi' && orderShort(o).some(l => l.pid === pid)).sort((a, b) => a.at - b.at).forEach(o => {
    o.items.forEach(i => {
      (i.short || []).filter(sh => sh.pid === pid).forEach(sh => {
        const r = consume(pid, sh.qty); i.alloc = (i.alloc || []).concat(r.alloc); i.cost = (i.cost || 0) + r.cost; sh.qty = r.short.length ? r.short[0].qty : 0;
      });
      i.short = (i.short || []).filter(sh => sh.qty > 0);
    });
    if (!orderShort(o).length) { done.push(o); o.waitingStock = false; o.wf && o.wf.log.push({ sys: 'gui', uid: ME.id, at: Date.now(), note: 'Kho đã nhập đủ hàng cho đơn' }); }
  });
  done.forEach(o => notify([o.seller].concat(approvers(o)), `Đơn ${o.code} đã đủ hàng, có thể nhặt hàng`, 'shop/o/' + o.id));
  return done;
}

VIEWS.shop = {
  render() {
    if (PARAM.startsWith('o/')) { const o = DB.orders.find(x => x.id === PARAM.slice(2)); return o && orderVisible(o) ? orderDetail(o) : '<p>Không xem được đơn hàng này.</p>'; }
    if (PARAM.startsWith('debt/')) { const uid = PARAM.slice(5); return uid === ME.id || can('debt.confirm') || seesMoney() ? debtDetail(uid) : '<p>Bạn chỉ xem được công nợ của chính mình.</p>'; }
    if (PARAM.startsWith('w/')) { const w = DB.waves.find(x => x.id === PARAM.slice(2)); return w && canWave() ? waveDetail(w) : '<p>Không xem được đợt nhặt hàng này.</p>'; }
    if (PARAM.startsWith('k/')) { const k = kpiOf(PARAM.slice(2)); return k && kpiVisible(k) ? kpiDetail(k) : '<p>Không xem được đợt KPI này.</p>'; }
    if (PARAM.startsWith('s/')) { const s = sesOf(PARAM.slice(2)); return s && sesVisible(s) ? sessionDetail(s) : '<p>Không xem được buổi gây quỹ này.</p>'; }
    const tabs = [canShopDash() && ['dash', 'Tổng quan'], ['orders', 'Đơn hàng'], ['kpi', 'KPI & gây quỹ tập thể'], canWave() && ['waves', 'Đợt nhặt hàng'], seesStock() && ['kho', 'Bảng kho'], ['products', seesStock() ? 'Sản phẩm & tồn kho' : 'Bảng giá sản phẩm'], can('inventory.manage') && ['lots', 'Lô hàng (nhập kho)'], ['debts', can('debt.confirm') ? 'Công nợ TNV' : 'Công nợ của tôi'], (canBuNew() || DB.comps.some(buVisible)) && ['bu', 'Phiếu bù'], can('shop.profit') && ['profit', 'Báo cáo lãi']].filter(Boolean);
    const tab = tabs.some(t => t[0] === PARAM) ? PARAM : (canShopDash() ? 'dash' : 'orders');
    const body = { dash: shopDash, kpi: shopKpi, kho: shopKho, bu: shopBu, orders: shopOrders, waves: shopWaves, products: shopProducts, lots: shopLots, debts: shopDebts, profit: shopProfit }[tab]();
    return `<div class="row between"><div><h1>Kho & bán hàng</h1><p class="sub">Mọi TNV tạo được đơn; Ban Hậu cần duyệt, gom đơn thành đợt nhặt hàng để đóng gói. Đơn chưa thu tiền tự động ghi nợ cho người bán.</p></div><button class="btn pri" onclick="orderForm()">${icon('plus', 15)} Tạo đơn hàng</button></div>
      <div class="tabs">${tabs.map(t => `<a href="#shop/${t[0]}" class="${tab === t[0] ? 'on' : ''}">${t[1]}</a>`).join('')}</div>${body}`;
  }
};
// ----- Sản phẩm: thêm, sửa, ngừng bán, xóa -----
function shopProducts() {
  const inv = can('inventory.manage');
  if (!seesStock()) return `<div class="tw"><table class="t"><tr><th>Sản phẩm</th><th>Giá bán</th><th>Gồm</th></tr>${DB.products.filter(p => p.active !== false).map(p => `<tr><td><b>${esc(p.name)}</b>${p.type === 'combo' ? ' ' + tag('Combo', 'pri') : ''}</td><td>${money(p.price)}</td><td class="small">${p.type === 'combo' ? p.items.map(i => `${i.qty} × ${esc(pname(i.pid))}`).join(', ') : '—'}</td></tr>`).join('')}</table></div>`;
  return `${inv ? `<div class="row end" style="margin-bottom:8px"><button class="btn" onclick="productForm('le')">${icon('plus', 15)} Sản phẩm lẻ</button><button class="btn" onclick="productForm('combo')">${icon('plus', 15)} Combo</button></div>` : ''}
    ${shortBanner()}
    <div class="tw"><table class="t"><tr><th>Sản phẩm</th><th>Loại</th><th>Giá bán</th><th>Thành phần</th><th title="Tổng số đã nhập qua các lô">Đã nhập</th><th title="Đã giữ / xuất cho đơn hàng (không tính đơn bị từ chối)">Đã xuất cho đơn</th><th>Tồn kho</th><th>Đơn đang thiếu</th>${inv ? '<th></th>' : ''}</tr>
    ${DB.products.filter(p => inv || p.active !== false).map(p => { const s = stockOf(p), sh = (shortages()[p.id] || { qty: 0, orders: [] }), le = p.type === 'le';
      const nhap = le ? DB.lots.filter(l => l.pid === p.id).reduce((a, l) => a + l.qty, 0) : null, xuat = le ? DB.orders.flatMap(o => o.items.flatMap(i => i.alloc || [])).filter(a => (DB.lots.find(l => l.id === a.lot) || {}).pid === p.id).reduce((x, a) => x + a.qty, 0) : null;
      return `<tr><td><b>${esc(p.name)}</b>${p.active === false ? ' ' + tag('Ngừng bán') : ''}</td><td>${p.type === 'combo' ? tag('Combo', 'pri') : 'Lẻ'}</td><td>${money(p.price)}${p.type === 'combo' ? `<div class="small muted">${p.priceMode === 'auto' ? `Tự tính từ giá lẻ, giảm ${p.discount}%` : 'Nhập tay'}</div>` : ''}</td>
      <td class="small">${p.type === 'combo' ? p.items.map(i => `${i.qty} × ${esc(pname(i.pid))}`).join(', ') : '—'}</td><td>${le ? nhap : '—'}</td><td>${le ? xuat : '—'}</td>
      <td><b>${s}</b>${le && nhap - xuat - DB.lots.filter(l => l.pid === p.id).reduce((a, l) => a + lotLost(l.id), 0) !== s ? ' ' + tag('Lệch sổ', 'bad') : ''}${le && s <= p.warn ? ' ' + tag(s ? 'Sắp hết' : 'Hết hàng', 'bad') : ''}</td>
      <td>${sh.qty ? `${tag('Thiếu ' + sh.qty, 'bad')}<div class="small muted">${sh.orders.map(o => `<a href="#shop/o/${o.id}">${o.code}</a>`).join(', ')}</div>` : '—'}</td>
      ${inv ? `<td><div class="row"><button class="btn sm" onclick="productForm('${p.type}','${p.id}')">${icon('edit', 14)} Sửa</button><button class="btn sm" onclick="toggleProduct('${p.id}')">${p.active === false ? 'Bán lại' : 'Ngừng bán'}</button><button class="btn sm bad" onclick="deleteProduct('${p.id}')" title="Xóa">${icon('trash', 14)}</button></div></td>` : ''}</tr>`; }).join('')}</table></div>`;
}
function shortBanner() {
  const m = Object.entries(shortages()); if (!m.length) return '';
  return `<div class="note warn"><b>Cần nhập thêm hàng</b> cho các đơn đã đặt khi hết hàng: ${m.map(([pid, r]) => `<b>${r.qty} ${esc(pname(pid))}</b> (${r.orders.length} đơn)`).join(', ')}.
    ${can('inventory.manage') ? ' Nhập lô mới, hệ thống tự bù cho đơn đặt trước.' : ''}</div>`;
}
function productForm(type, id) {
  const p = id ? product(id) : null, les = DB.products.filter(x => x.type === 'le' && x.id !== id && (x.active !== false || (p && p.items && p.items.some(i => i.pid === x.id))));
  const qtyOf = pid => p && p.items ? (p.items.find(i => i.pid === pid) || {}).qty || 0 : 0;
  modal((p ? 'Sửa ' : 'Tạo ') + (type === 'combo' ? 'combo' : 'sản phẩm lẻ'), `<label>Tên</label><input id="pf_name" value="${esc(p ? p.name : '')}">
    ${type === 'le' ? `<div class="grid g2"><div><label>Giá bán</label><input id="pf_price" type="number" value="${p ? p.price : ''}"></div><div><label>Cảnh báo khi tồn ≤</label><input id="pf_warn" type="number" value="${p ? p.warn : 10}"></div></div>`
    : `<label>Thành phần (số lượng mỗi sản phẩm, để 0 nếu không dùng)</label>${les.map(x => `<div class="row" style="margin:4px 0"><input id="pc_${x.id}" type="number" value="${qtyOf(x.id)}" min="0" style="width:80px" oninput="pcHint()"> ${esc(x.name)} <span class="muted small">(${money(x.price)})</span></div>`).join('')}
      <div class="grid g2"><div><label>Cách tính giá</label><select id="pf_mode" onchange="pcHint()">${opts([['auto', 'Tự tính từ giá lẻ có giảm %'], ['manual', 'Tự nhập giá']], p ? p.priceMode : 'auto')}</select></div><div><label>Giảm % / Giá nhập tay</label><input id="pf_val" type="number" value="${p ? (p.priceMode === 'auto' ? p.discount : p.price) : 10}" oninput="pcHint()"></div></div><div id="pc_hint" class="note small"></div>`}
    ${p ? '<p class="small muted">Đổi giá chỉ áp dụng cho đơn tạo sau; đơn cũ giữ giá lúc bán.</p>' : ''}`,
    [{ label: p ? 'Lưu' : 'Tạo', run() {
      const name = v('pf_name'); if (!name) { toast('Nhập tên'); return false; }
      let d;
      if (type === 'le') { d = { name, price: Number(v('pf_price')), warn: Number(v('pf_warn')) }; if (!(d.price > 0)) { toast('Nhập giá bán'); return false; } }
      else {
        const items = les.map(x => ({ pid: x.id, qty: Number(v('pc_' + x.id)) })).filter(i => i.qty > 0);
        if (!items.length) { toast('Chọn ít nhất một thành phần'); return false; }
        const mode = v('pf_mode'), val = Number(v('pf_val'));
        d = { name, items, priceMode: mode, discount: mode === 'auto' ? val : 0, price: mode === 'auto' ? comboAutoPrice(items, val) : val };
      }
      if (p) { audit('Sửa sản phẩm', `${p.name}${p.price !== d.price ? ': giá ' + money(p.price) + ' → ' + money(d.price) : ''}`); Object.assign(p, d); }
      else { DB.products.push(Object.assign({ id: nid('p'), type, warn: 0, active: true }, d)); audit('Tạo sản phẩm', name); }
    } }]);
  if (type === 'combo') pcHint();
}
function pcHint() {
  const items = DB.products.filter(p => p.type === 'le').map(p => ({ pid: p.id, qty: Number(v('pc_' + p.id)) || 0 })).filter(i => i.qty > 0);
  const el = document.getElementById('pc_hint'); if (!el) return;
  el.innerHTML = v('pf_mode') === 'auto' ? `Giá combo tự tính: <b>${money(items.length ? comboAutoPrice(items, Number(v('pf_val')) || 0) : 0)}</b>` : `Giá combo: <b>${money(Number(v('pf_val')) || 0)}</b>`;
}
function toggleProduct(id) { const p = product(id); p.active = p.active === false; audit(p.active ? 'Bán lại sản phẩm' : 'Ngừng bán sản phẩm', p.name); save(); render(); }
// Xóa hẳn chỉ khi chưa từng bán, không nằm trong combo và không còn lô hàng; nếu không thì chỉ ngừng bán
function deleteProduct(id) {
  const p = product(id);
  const used = DB.orders.some(o => o.items.some(i => i.pid === id)), inCombo = DB.products.some(x => x.type === 'combo' && x.items.some(i => i.pid === id)), lots = DB.lots.some(l => l.pid === id);
  if (used || inCombo || lots) return toast(`Không xóa được "${p.name}" vì ${used ? 'đã có đơn hàng' : inCombo ? 'đang nằm trong combo' : 'còn lô hàng trong kho'}. Hãy bấm "Ngừng bán".`);
  confirmDelete('sản phẩm "' + esc(p.name) + '"', () => { DB.products = DB.products.filter(x => x.id !== id); audit('Xóa sản phẩm', p.name); });
}
function shopLots() {
  return `<div class="row end" style="margin-bottom:8px"><button class="btn pri" onclick="lotForm()">${icon('plus', 15)} Nhập lô hàng</button></div>
    <div class="tw"><table class="t"><tr><th>Ngày nhập</th><th>Sản phẩm</th><th>Số lượng nhập</th><th>Còn lại</th><th>Giá nhập / cái</th><th>Tổng tiền nhập</th></tr>
    ${DB.lots.slice().sort((a, b) => b.date - a.date).map(l => `<tr><td>${fd(l.date)}</td><td>${esc(pname(l.pid))}</td><td>${l.qty}</td><td>${l.remaining}</td><td>${money(l.cost)}</td><td>${money(l.cost * l.qty)}</td></tr>`).join('')}</table></div>`;
}
function lotForm() {
  modal('Nhập lô hàng', `<label>Sản phẩm</label><select id="lt_p">${opts(DB.products.filter(p => p.type === 'le').map(p => [p.id, p.name + (shortages()[p.id] ? ` (đang thiếu ${shortages()[p.id].qty} cho đơn)` : '')]))}</select>
    <div class="grid g2"><div><label>Số lượng</label><input id="lt_q" type="number"></div><div><label>Giá nhập / cái</label><input id="lt_c" type="number"></div></div>
    ${chk('lt_led', true, 'Ghi khoản chi vào sổ quỹ (chờ xác nhận)')}`,
    [{ label: 'Nhập kho', run() {
      const q = Number(v('lt_q')), c = Number(v('lt_c')); if (!(q > 0 && c >= 0)) { toast('Thiếu số lượng hoặc giá'); return false; }
      const p = product(v('lt_p')); DB.lots.push({ id: nid('l'), pid: p.id, date: Date.now(), qty: q, remaining: q, cost: c });
      const filled = fillShortages(p.id); if (filled.length) toast(`Đã bù hàng cho ${filled.length} đơn đang thiếu: ${filled.map(o => o.code).join(', ')}`);
      if (v('lt_led')) DB.ledger.entries.unshift({ id: nid('e'), at: Date.now(), type: 'chi', amount: q * c, method: 'tien_mat', desc: `Nhập ${q} ${p.name}`, ref: '', status: 'cho', source: '', campaignId: '', eventId: '', pot: 'quy:ban_hang' });
      audit('Nhập kho', `${q} ${p.name} × ${money(c)}`);
    } }]);
}

// ----- Đơn hàng -----
UI.ord = { mine: false, status: '', approval: '', short: false };
// Sửa đơn: chưa duyệt / bị trả lại → người bán tự sửa; đã duyệt → HC sửa hộ hoặc trả lại; đã duyệt và thu đủ tiền → liên hệ hỗ trợ
const orderLocked = o => o.approval === 'da_duyet' && orderSettled(o);
const canSellerEdit = o => o.seller === ME.id && ['cho_duyet', 'tra_lai'].includes(o.approval);
// Đã bàn giao cho TNV (hoặc đang bàn giao) thì không sửa đơn nữa
const canHcEdit = o => can('order.approve') && !orderLocked(o) && o.approval !== 'tu_choi' && ['cho_nhat', 'cho_lay'].includes(o.status);
const oApprovalTag = o => wfStatusTag(o, O_APPROVAL, o.approval);
const waveOf = o => DB.waves.find(w => w.status === 'dang_nhat' && w.orderIds.includes(o.id));
function orderActions(o) {
  const a = [];
  wfActions(o).forEach((x, i) => {
    const s = wfStep(o), vote = s.mode === 'vote' || x.kind === 'tie', who = x.kind === 'deleg' ? ' thay ' + esc(uname(x.nominal)) : '';
    a.push(`<button class="btn sm ok" onclick="wfDo('order','${o.id}',${i},'ok')" ${orderShort(o).length ? 'title="Đơn đang thiếu hàng: vẫn duyệt được, kho đã được báo nhập thêm"' : ''}>${icon('check', 14)}${vote ? 'Đồng ý' : 'Duyệt'}${who}</button>`);
    a.push(`<button class="btn sm" onclick="orderReject('${o.id}',${i})">${vote ? 'Phản đối' : REJ_LABEL[s.onReject || 'end']}</button>`);
  });
  if (orderLocked(o)) return a.join(' ') + '<span class="small muted">Đã thu đủ tiền · cần sửa thì liên hệ hỗ trợ</span>';
  if (can('order.approve') && o.approval === 'da_duyet' && o.seller !== ME.id && ['cho_nhat', 'cho_lay'].includes(o.status)) a.push(`<button class="btn sm" onclick="returnOrder('${o.id}')">Trả lại để sửa</button>`);
  if (canSellerEdit(o) || (canHcEdit(o) && o.seller !== ME.id)) a.push(`<button class="btn sm" onclick="orderForm('${o.id}')">${icon('edit', 14)}${o.seller === ME.id ? 'Sửa' : 'Sửa hộ'}</button>`);
  if (o.seller === ME.id && o.approval === 'da_duyet') a.push(`<button class="btn sm" onclick="requestOrderEdit('${o.id}')">Yêu cầu HC sửa</button>`);
  if (o.seller === ME.id && o.approval !== 'da_duyet') a.push(`<button class="btn sm bad" onclick="deleteOrder('${o.id}')">Xóa</button>`);
  return a.join(' ');
}
const payTag = o => { if (o.paid) return tag('Thu khi bán', 'ok'); const d = orderDebt(o); return d ? (debtLeft(d) ? tag('Còn nợ ' + money(debtLeft(d)), 'warn') : tag('Đã trả đủ', 'ok')) : '—'; };
const delivCell = o => `${oStatusTag(o)}${o.status === 'tranh_chap' && o.dispute ? `<div class="small" style="color:var(--bad)">${esc(o.dispute.note)}</div>` : ''}<div class="row" style="margin-top:6px;gap:8px">${delivActions(o, false)}</div>`;
function shopOrders() {
  const f = UI.ord, all = can('order.view_all') || canWave();
  const list = DB.orders.filter(termVisible).filter(o => orderVisible(o) && (!f.mine || o.seller === ME.id) && (!f.status || o.status === f.status) && (!f.approval || o.approval === f.approval) && (!f.short || orderShort(o).length)).sort((a, b) => b.at - a.at);
  return `<p class="small muted">${all ? 'Bạn xem được mọi đơn hàng.' : 'Bạn chỉ xem được đơn hàng do mình tạo.'} Bấm mã đơn để xem chi tiết và danh sách đóng gói.</p>
    <div class="filters"><select onchange="UI.ord.approval=this.value;render()"><option value="">Mọi trạng thái duyệt</option>${opts(Object.entries(O_APPROVAL).map(([k, s]) => [k, s[0]]), f.approval)}</select>
    <select onchange="UI.ord.status=this.value;render()"><option value="">Mọi trạng thái giao</option>${opts(Object.entries(O_STATUS).map(([k, s]) => [k, s[0]]), f.status)}</select>
    ${seesStock() ? `<label class="chk"><input type="checkbox" ${f.short ? 'checked' : ''} onchange="UI.ord.short=this.checked;render()"> Chỉ đơn đang thiếu hàng</label>` : ''}
    ${all ? `<label class="chk"><input type="checkbox" ${f.mine ? 'checked' : ''} onchange="UI.ord.mine=this.checked;render()"> Chỉ đơn của tôi</label>` : ''}</div>
    <div class="tw"><table class="t"><tr><th>Mã</th><th>Người bán</th><th>Khách hàng</th><th>Sản phẩm</th><th>Tổng</th><th>Thanh toán</th><th>Duyệt</th><th>Giao hàng</th><th style="min-width:180px">Thao tác</th></tr>
    ${list.map(o => `<tr><td style="white-space:nowrap"><a href="#shop/o/${o.id}"><b>${o.code}</b></a><div class="small muted">${fd(o.at)}</div>${o.campaignId ? `<div class="small muted">${icon('flag', 12)} ${esc(campName(o.campaignId))}</div>` : ''}</td><td>${o.sessionId ? `<a href="#shop/s/${o.sessionId}">Gây quỹ tập thể</a>` : esc(uname(o.seller))}</td><td>${esc(o.customer)}<div class="small muted">${esc(o.address)}</div></td>
      <td class="small">${o.items.map(i => `${i.qty} × ${esc(pname(i.pid))}`).join('<br>')}</td><td><b>${money(orderTotal(o))}</b></td><td>${payTag(o)}</td>
      <td>${oApprovalTag(o)}${orderShort(o).length ? (seesStock() ? `<div>${tag('Thiếu hàng', 'bad')}</div><div class="small" style="color:var(--bad)">${esc(shortText(orderShort(o)))}</div>` : `<div>${tag('Chờ hàng về', 'warn')}</div>`) : ''}${o.approval === 'tra_lai' && o.returnNote ? `<div class="small" style="color:var(--bad)">${esc(o.returnNote)}</div>` : ''}${o.editRequest ? `<div class="small" style="color:var(--warn)">Người bán nhờ sửa: ${esc(o.editRequest.note)}</div>` : ''}</td>
      <td style="min-width:170px">${delivCell(o)}</td><td><div class="row">${orderActions(o)}</div></td></tr>`).join('') || '<tr><td colspan="9" class="muted">Không có đơn hàng</td></tr>'}</table></div>`;
}
// Chi tiết đơn: thông tin giao hàng, sản phẩm, danh sách đóng gói (combo tách thành từng món), lô lấy hàng, duyệt
function orderDetail(o) {
  const pack = sumLines(o.items.flatMap(i => explode(i.pid, i.qty))), w = waveOf(o), lots = {};
  o.items.forEach(i => (i.alloc || []).forEach(a => lots[a.lot] = (lots[a.lot] || 0) + a.qty));
  return `<a class="back" href="#shop/orders">Danh sách đơn hàng</a><div class="row between" style="margin-top:8px"><h1>${o.code}</h1><div class="row">${oApprovalTag(o)} ${oStatusTag(o)} ${payTag(o)}</div></div>
    ${wfFlowHtml(o)}
    ${orderShort(o).length && !seesStock() ? '<div class="note warn">Đơn đang chờ hàng về. Đủ hàng, Hậu cần sẽ đóng gói và báo bạn đến lấy.</div>' : orderShort(o).length ? `<div class="note warn">Đơn đặt khi hết hàng, <b>đang thiếu ${esc(shortText(orderShort(o)))}</b>. Hậu cần vẫn duyệt được đơn; kho đã được báo cần nhập thêm. Nhập lô mới thì hệ thống tự bù cho đơn đặt trước; đủ hàng mới vào đợt nhặt hàng. Giá vốn phần thiếu tính theo giá nhập của lô bù.</div>` : ''}
    <div class="grid g2"><div class="card"><h2>Giao hàng</h2><table class="t small"><tr><td>Khách hàng</td><td><b>${esc(o.customer)}</b></td></tr><tr><td>Số điện thoại</td><td>${esc(o.phone || '—')}</td></tr><tr><td>Địa chỉ</td><td>${esc(o.address || '—')}</td></tr>
        <tr><td>Ghi chú</td><td>${esc(o.note || '—')}</td></tr><tr><td>Người bán</td><td>${esc(uname(o.seller))} · ${fdt(o.at)}</td></tr><tr><td>Đợt nhặt hàng</td><td>${w ? (canWave() ? `<a href="#shop/w/${w.id}">${w.code}</a>` : w.code) : '<span class="muted">Chưa vào đợt nào</span>'}</td></tr>
        <tr><td>Giao hàng</td><td>${oStatusTag(o)}</td></tr></table>
        <div class="row" style="margin-top:10px">${orderActions(o)}</div></div>
      <div class="card"><div class="row between"><h2 style="margin:0">Danh sách đóng gói</h2><button class="btn sm" onclick="printPacking('${o.id}')">In phiếu đóng gói</button></div>
        <p class="small muted">Combo đã được tách thành từng món để người đóng hàng nhặt đủ.</p>
        <table class="t"><tr><th style="width:40px"></th><th>Món</th><th>Số lượng</th></tr>${pack.map(l => { const sh = (orderShort(o).find(x => x.pid === l.pid) || {}).qty; return `<tr><td><input type="checkbox" style="width:auto"></td><td>${esc(pname(l.pid))}</td><td><b>${l.qty}</b>${sh && seesStock() ? ' ' + tag('thiếu ' + sh, 'bad') : ''}</td></tr>`; }).join('')}</table>
        ${Object.keys(lots).length && seesStock() ? `<p class="small muted" style="margin-top:8px">Lấy từ lô: ${Object.entries(lots).map(([id, q]) => { const l = DB.lots.find(x => x.id === id); return l ? `${esc(pname(l.pid))} lô nhập ${fd(l.date)} × ${q}` : ''; }).filter(Boolean).join('; ')}</p>` : ''}</div></div>
    ${delivCard(o)}
    <div class="card"><h2>Sản phẩm trong đơn</h2><div class="tw"><table class="t"><tr><th>Sản phẩm</th><th>Số lượng</th><th>Đơn giá</th><th>Thành tiền</th></tr>
      ${o.items.map(i => { const p = product(i.pid); return `<tr><td><b>${esc(pname(i.pid))}</b>${p && p.type === 'combo' ? `<div class="small muted">Gồm: ${p.items.map(c => `${c.qty * i.qty} ${esc(pname(c.pid))}`).join(', ')}</div>` : ''}</td><td>${i.qty}</td><td>${money(i.price)}</td><td>${money(i.price * i.qty)}</td></tr>`; }).join('')}
      <tr class="grp"><td colspan="3">Tổng cộng</td><td>${money(orderTotal(o))}</td></tr></table></div></div>
    <div class="grid g2"><div class="card"><h2>Duyệt đơn</h2>${wfPanelHtml(o, 'order')}</div><div>${wfLogHtml(o)}</div></div>`;
}
function packingHtml(o) {
  const pack = sumLines(o.items.flatMap(i => explode(i.pid, i.qty)));
  return `<div class="slip"><h2>${o.code} · ${esc(o.customer)}</h2><p>${esc(o.phone || '')} · ${esc(o.address || '')}${o.note ? '<br>Ghi chú: ' + esc(o.note) : ''}</p>
    <table class="t"><tr><th style="width:30px"></th><th>Món</th><th>SL</th></tr>${pack.map(l => `<tr><td>[ ]</td><td>${esc(pname(l.pid))}</td><td>${l.qty}</td></tr>`).join('')}</table>
    <p class="small">Sản phẩm: ${o.items.map(i => `${i.qty} × ${esc(pname(i.pid))}`).join(', ')} · Người bán: ${esc(uname(o.seller))} · ${o.paid ? 'Đã thu tiền' : 'Chưa thu tiền: ' + money(orderTotal(o))}</p></div>`;
}
function printHtml(html) {
  let el = document.getElementById('print'); if (!el) { el = document.createElement('div'); el.id = 'print'; document.body.appendChild(el); }
  el.innerHTML = html; document.body.classList.add('printing'); window.print();
  setTimeout(() => document.body.classList.remove('printing'), 500);
}
function printPacking(id) { printHtml(packingHtml(DB.orders.find(o => o.id === id))); }
// ----- Giao nhận: đóng gói → TNV đến lấy → bàn giao hai bên xác nhận → TNV giao khách -----
// Hai bên: bên TNV là người bán; bên Hậu cần là người có quyền duyệt đơn / quản lý kho nhưng KHÔNG phải người bán (không tự xác nhận cả hai phía)
const isHcSide = o => canWave() && o.seller !== ME.id;
const isTnvSide = o => o.seller === ME.id;
const hcUsers = o => [...new Set(approvers(o).concat(invUsers()))].filter(id => id !== o.seller);
const D_ACT = { dong_goi: 'Đóng gói xong, báo TNV đến lấy', hc_giao: 'Hậu cần báo: đã giao hàng cho TNV', tnv_nhan: 'TNV báo: đã nhận hàng', xac_nhan: 'Bên còn lại xác nhận bàn giao', tu_choi: 'Bên còn lại từ chối bàn giao', rut_lai: 'Rút lại báo bàn giao', mo_lai: 'Hậu cần mở lại bàn giao', giao_khach: 'Đã giao cho khách', mo_dong_goi: 'Đóng gói lại (đơn bị sửa / trả lại)' };
function dlog(o, act, note) { o.deliv = (o.deliv || []).concat([{ act, uid: ME.id, at: Date.now(), note: note || '' }]); audit('Giao nhận đơn hàng', `${o.code}: ${D_ACT[act]}${note ? ' · ' + note : ''}`); }
const oStatusTag = o => o.approval !== 'da_duyet' ? '<span class="muted small">Chờ duyệt xong</span>'
  : o.status === 'cho_nhat' && waveOf(o) ? tag('Đang nhặt · ' + waveOf(o).code, 'warn') : tag(...O_STATUS[o.status]);
const canPack = o => canWave() && o.approval === 'da_duyet' && o.status === 'cho_nhat' && !orderShort(o).length;
function packOrders(os, w) {
  os.forEach(o => { o.status = 'cho_lay'; o.handover = null; dlog(o, 'dong_goi', w ? w.code : ''); notify([o.seller], `Đơn ${o.code} đã đóng gói xong, mời bạn đến kho lấy hàng và bấm "Tôi đã nhận hàng"`, 'shop/o/' + o.id); });
  DB.waves.filter(x => x.status === 'dang_nhat').forEach(x => { if (!waveOrders(x).some(o => o.approval === 'da_duyet' && o.status === 'cho_nhat')) { x.status = 'xong'; x.doneBy = ME.id; x.doneAt = Date.now(); } });
}
function packOrder(id) { const o = DB.orders.find(x => x.id === id); if (!canPack(o)) return toast('Đơn này chưa đóng gói được'); packOrders([o], waveOf(o)); save(); toast(`Đã báo ${uname(o.seller)} đến lấy đơn ${o.code}`); render(); }
// Báo bàn giao (ai bấm trước cũng được)
function handClaim(id) {
  const o = DB.orders.find(x => x.id === id), tnv = isTnvSide(o);
  if (o.status !== 'cho_lay' || (!tnv && !isHcSide(o))) return toast('Bạn không thao tác được ở bước này');
  o.status = 'cho_xn'; o.handover = { side: tnv ? 'tnv' : 'hc', uid: ME.id, at: Date.now() }; dlog(o, tnv ? 'tnv_nhan' : 'hc_giao');
  notify(tnv ? hcUsers(o) : [o.seller], tnv ? `${who(ME)} báo đã nhận hàng đơn ${o.code}, cần Hậu cần xác nhận` : `${who(ME)} báo đã giao đơn ${o.code} cho bạn, bạn xác nhận đã nhận nhé`, 'shop/o/' + o.id);
  save(); toast('Đã báo, chờ bên còn lại xác nhận'); render();
}
// Bên còn lại: người kia báo phía TNV thì Hậu cần xác nhận, và ngược lại
const canAnswer = o => o.status === 'cho_xn' && o.handover && o.handover.uid !== ME.id && (o.handover.side === 'tnv' ? isHcSide(o) : isTnvSide(o));
function handConfirm(id) {
  const o = DB.orders.find(x => x.id === id); if (!canAnswer(o)) return toast('Bạn không thao tác được ở bước này');
  o.status = 'da_nhan'; dlog(o, 'xac_nhan'); o.handover.confirmedBy = ME.id; o.handover.confirmedAt = Date.now();
  notify([o.handover.uid].concat(o.handover.side === 'tnv' ? [] : [o.seller]).filter(x => x !== ME.id), `Bàn giao đơn ${o.code} đã được ${who(ME)} xác nhận`, 'shop/o/' + o.id);
  save(); toast('Đã xác nhận bàn giao'); render();
}
function handReject(id) {
  const o = DB.orders.find(x => x.id === id); if (!canAnswer(o)) return toast('Bạn không thao tác được ở bước này');
  modal('Từ chối bàn giao ' + o.code, `<p class="small muted">${esc(uname(o.handover.uid))} báo ${o.handover.side === 'tnv' ? 'đã nhận hàng' : 'đã giao hàng'} lúc ${fdt(o.handover.at)}. Từ chối nghĩa là hai bên chưa thống nhất: đơn chuyển sang "Chưa thống nhất", Hậu cần kiểm tra rồi mở lại bàn giao.</p>
    <label>Lý do (bắt buộc)</label><textarea id="hr_note" placeholder="VD: chưa nhận được hàng / thiếu 1 mũ"></textarea>`,
    [{ label: 'Từ chối bàn giao', cls: 'bad', run() {
      if (!v('hr_note')) { toast('Nhập lý do'); return false; }
      o.status = 'tranh_chap'; o.dispute = { uid: ME.id, note: v('hr_note'), at: Date.now(), claim: o.handover }; dlog(o, 'tu_choi', v('hr_note'));
      notify([...new Set([o.seller, o.handover.uid].concat(hcUsers(o)))].filter(x => x !== ME.id), `Bàn giao đơn ${o.code} chưa thống nhất: ${who(ME)} từ chối (${v('hr_note')})`, 'shop/o/' + o.id);
      toast('Đã ghi nhận, Hậu cần sẽ kiểm tra');
    } }]);
}
function handWithdraw(id) {
  const o = DB.orders.find(x => x.id === id); if (o.status !== 'cho_xn' || o.handover.uid !== ME.id) return;
  o.status = 'cho_lay'; o.handover = null; dlog(o, 'rut_lai'); save(); toast('Đã rút lại'); render();
}
function handReopen(id) {
  const o = DB.orders.find(x => x.id === id); if (o.status !== 'tranh_chap' || !isHcSide(o)) return toast('Chỉ Hậu cần (không phải người bán) mở lại được');
  modal('Mở lại bàn giao ' + o.code, `<p class="small muted">Lý do từ chối: <b>${esc(o.dispute.note)}</b> (${esc(uname(o.dispute.uid))}, ${fdt(o.dispute.at)}). Sau khi hai bên đã kiểm tra lại, mở lại để bàn giao và xác nhận lại từ đầu.</p>
    <label>Kết quả kiểm tra (bắt buộc)</label><textarea id="hp_note" placeholder="VD: đã kiểm kho, giao bổ sung 1 mũ"></textarea>`,
    [{ label: 'Mở lại bàn giao', cls: 'pri', run() {
      if (!v('hp_note')) { toast('Nhập kết quả kiểm tra'); return false; }
      o.status = 'cho_lay'; o.handover = null; dlog(o, 'mo_lai', v('hp_note'));
      notify([o.seller, o.dispute.uid].filter(x => x !== ME.id), `Đơn ${o.code} đã được mở lại bàn giao: ${v('hp_note')}`, 'shop/o/' + o.id);
    } }]);
}
function deliverCustomer(id) {
  const o = DB.orders.find(x => x.id === id); if (o.status !== 'da_nhan') return; if (!isTnvSide(o)) return toast('Chỉ người tạo đơn xác nhận đã giao cho khách');
  o.status = 'da_giao'; dlog(o, 'giao_khach');
  save(); toast('Đã đánh dấu giao cho khách'); render();
}
// Nút giao nhận: xác nhận to, từ chối nhỏ. big = trang chi tiết đơn; nhỏ gọn ở danh sách
function delivActions(o, big) {
  if (o.approval !== 'da_duyet') return '';
  const B = (fn, label, ic = 'check') => `<button class="btn pri ${big ? 'lg' : 'sm'}" onclick="${fn}('${o.id}')">${icon(ic, big ? 16 : 14)}${label}</button>`;
  const small = (fn, label) => `<a class="small linkbad" onclick="${fn}('${o.id}')">${label}</a>`;
  const out = [];
  if (canPack(o)) out.push(B('packOrder', 'Đã đóng gói, báo TNV đến lấy'));
  if (o.status === 'cho_lay') { if (isTnvSide(o)) out.push(B('handClaim', 'Tôi đã nhận hàng')); else if (isHcSide(o)) out.push(B('handClaim', 'Đã giao hàng cho TNV')); }
  if (canAnswer(o)) out.push(B('handConfirm', o.handover.side === 'tnv' ? 'Xác nhận đã giao cho TNV' : 'Xác nhận tôi đã nhận hàng'), small('handReject', 'Từ chối'));
  if (o.status === 'cho_xn' && o.handover.uid === ME.id) out.push(`<span class="small muted">Chờ ${o.handover.side === 'tnv' ? 'Hậu cần' : esc(uname(o.seller))} xác nhận</span>`, small('handWithdraw', 'Rút lại'));
  if (o.status === 'tranh_chap' && isHcSide(o)) out.push(B('handReopen', 'Mở lại bàn giao', 'edit'));
  if (o.status === 'da_nhan' && isTnvSide(o)) out.push(B('deliverCustomer', 'Đã giao cho khách', 'check'));
  return out.join(' ');
}
const D_STEPS = [['cho_nhat', 'Nhặt & đóng gói'], ['cho_lay', 'Chờ TNV lấy'], ['cho_xn', 'Bàn giao (2 bên xác nhận)'], ['da_nhan', 'TNV đã nhận'], ['da_giao', 'Đã giao khách']];
function delivFlow(o) {
  const idx = o.status === 'tranh_chap' ? 2 : D_STEPS.findIndex(s => s[0] === o.status);
  return `<div class="flow">${D_STEPS.map((s, i) => `<span class="st ${o.approval !== 'da_duyet' ? '' : i < idx || o.status === 'da_giao' ? 'done' : i === idx ? (o.status === 'tranh_chap' ? 'rej' : 'cur') : ''}">${i === 2 && o.status === 'tranh_chap' ? 'Chưa thống nhất' : s[1]}</span>`).join('<span class="ar">→</span>')}</div>`;
}
function delivCard(o) {
  const L = (o.deliv || []).slice().reverse();
  const hint = o.approval !== 'da_duyet' ? 'Đơn cần được duyệt xong mới nhặt và đóng gói.'
    : { cho_nhat: () => orderShort(o).length ? 'Đơn còn thiếu hàng, chờ kho nhập bù rồi mới đóng gói.' : 'Hậu cần nhặt hàng (riêng đơn này hoặc gom vào đợt) rồi bấm "Đã đóng gói" để báo TNV.',
      cho_lay: () => 'Đã đóng gói. Khi TNV lấy hàng, một trong hai bên bấm báo bàn giao, bên kia xác nhận.',
      cho_xn: () => `${esc(uname(o.handover.uid))} đã báo ${o.handover.side === 'tnv' ? '<b>đã nhận hàng</b>' : '<b>đã giao hàng cho TNV</b>'} lúc ${fdt(o.handover.at)}. Chờ ${o.handover.side === 'tnv' ? 'Hậu cần' : esc(uname(o.seller))} xác nhận.`,
      tranh_chap: () => `<b>Chưa thống nhất:</b> ${esc(uname(o.dispute.uid))} từ chối lúc ${fdt(o.dispute.at)} · "${esc(o.dispute.note)}". Hậu cần kiểm tra rồi mở lại bàn giao.`,
      da_nhan: () => isTnvSide(o) ? 'Hai bên đã xác nhận bàn giao. Bạn đang giữ hàng, giao cho khách xong thì bấm "Đã giao cho khách".' : `Hai bên đã xác nhận bàn giao. Chờ ${esc(uname(o.seller))} giao cho khách và tự xác nhận.`, da_giao: () => 'Đơn đã hoàn tất giao hàng.' }[o.status]();
  return `<div class="card"><h2>Giao nhận hàng</h2>${delivFlow(o)}<div class="note ${o.status === 'tranh_chap' ? 'bad' : ''} small">${hint}</div>
    <div class="row" style="margin:12px 0;align-items:center;gap:12px">${delivActions(o, true)}</div>
    ${L.length ? `<details ${o.status === 'tranh_chap' ? 'open' : ''}><summary class="small">Nhật ký giao nhận (${L.length})</summary><div class="tw" style="margin-top:6px"><table class="t small"><tr><th>Lúc</th><th>Thao tác</th><th>Người làm</th><th>Ghi chú</th></tr>
      ${L.map(l => `<tr><td>${fdt(l.at)}</td><td>${l.act === 'tu_choi' ? tag(D_ACT[l.act], 'bad') : esc(D_ACT[l.act] || l.act)}</td><td>${esc(uname(l.uid))}</td><td>${esc(l.note)}</td></tr>`).join('')}</table></div></details>` : ''}</div>`;
}

const approvers = o => DB.users.filter(u => u.status === 'active' && u.id !== o.seller && can('order.approve', u)).map(u => u.id);
function orderState(o, s, note) {
  if (s === 'pending') { o.approval = 'cho_duyet'; return; }
  if (s === 'approved') { o.approval = 'da_duyet'; o.approvedBy = ME.id; o.approvedAt = Date.now(); o.editRequest = null; notify([o.seller], `Đơn ${o.code} đã được duyệt`, 'shop/o/' + o.id); return; }
  if (s === 'returned') { o.approval = 'tra_lai'; o.returnNote = note || ''; o.returnedBy = ME.id; o.editRequest = null; notify([o.seller], `Đơn ${o.code} bị trả lại để sửa: ${note || ''}`, 'shop/o/' + o.id); return; }
  o.approval = 'tu_choi'; restoreStock(o);
  const d = orderDebt(o); if (d && !debtPaid(d)) DB.debts = DB.debts.filter(x => x !== d);
  DB.ledger.entries = DB.ledger.entries.filter(e => !(e.ref === o.id && e.status === 'cho'));
  notify([o.seller], `Đơn ${o.code} bị từ chối${note ? ': ' + note : ''}. Hàng đã trả lại kho.`, 'shop/o/' + o.id);
}
function orderReject(id, i) {
  const o = DB.orders.find(x => x.id === id), s = wfStep(o);
  modal(`${REJ_LABEL[s.onReject || 'end']}: đơn ${o.code}`, '<label>Lý do / cần sửa gì</label><textarea id="ro_note"></textarea>', [{ label: 'Xác nhận', cls: 'bad', run() {
    const a = wfActions(o)[i]; if (!a) { toast('Bạn không còn thao tác ở bước này'); return true; }
    if (!v('ro_note')) { toast('Nhập lý do'); return false; }
    wfAct(o, a, 'no', v('ro_note'));
  } }]);
}
// Hậu cần trả lại đơn đã duyệt (trước khi giao) để người bán sửa
function returnOrder(id) {
  const o = DB.orders.find(x => x.id === id);
  modal('Trả lại đơn ' + o.code, '<label>Lý do / cần sửa gì</label><textarea id="ro_note"></textarea>', [{ label: 'Trả lại', run() {
    if (!v('ro_note')) { toast('Nhập lý do'); return false; }
    o.approval = 'tra_lai'; o.returnNote = v('ro_note'); o.returnedBy = ME.id; o.editRequest = null; o.wf.state = 'returned';
    if (o.status !== 'cho_nhat') { o.status = 'cho_nhat'; dlog(o, 'mo_dong_goi', 'Trả lại để sửa'); }
    o.wf.log.push({ sys: 'tra_lai_sau_duyet', uid: ME.id, at: Date.now(), note: o.returnNote });
    audit('Trả lại đơn hàng', `${o.code}: ${o.returnNote}`); notify([o.seller], `Đơn ${o.code} bị trả lại để sửa: ${o.returnNote}`, 'shop/o/' + o.id);
  } }]);
}
function requestOrderEdit(id) {
  const o = DB.orders.find(x => x.id === id);
  modal('Yêu cầu Hậu cần sửa đơn ' + o.code, '<p class="small muted">Đơn đã được duyệt nên bạn không tự sửa được. Mô tả nội dung cần sửa, Hậu cần sẽ sửa hộ hoặc trả lại cho bạn sửa.</p><label>Cần sửa gì</label><textarea id="re_note"></textarea>', [{ label: 'Gửi yêu cầu', run() {
    if (!v('re_note')) { toast('Nhập nội dung'); return false; }
    o.editRequest = { note: v('re_note'), at: Date.now() }; audit('Yêu cầu sửa đơn', `${o.code}: ${o.editRequest.note}`); notify(approvers(o), `${who(ME)} nhờ sửa đơn ${o.code}: ${o.editRequest.note}`, 'shop/o/' + o.id);
  } }]);
}
function deleteOrder(id) {
  const o = DB.orders.find(x => x.id === id), d = orderDebt(o);
  if (orderGot(o)) return toast('Tiền của đơn đã xác nhận vào sổ quỹ, không xóa được. Liên hệ hỗ trợ.');
  if (d && debtPaid(d)) return toast('Đơn đã có khoản trả nợ được xác nhận, không xóa được. Liên hệ hỗ trợ.');
  confirmDelete('đơn ' + o.code, () => {
    restoreStock(o); DB.orders = DB.orders.filter(x => x.id !== id); DB.debts = DB.debts.filter(x => x.orderId !== id);
    DB.ledger.entries = DB.ledger.entries.filter(e => !(e.ref === id && e.status === 'cho'));
    DB.waves.forEach(w => w.orderIds = w.orderIds.filter(x => x !== id));
    audit('Xóa đơn hàng', o.code); toast('Đã xóa ' + o.code);
  });
}
let ORDER_LINES = 1;
// Người đang có KPI thì chọn sẵn chiến dịch của đợt KPI đó để đơn được tính
const myKpiCamp = () => { const n = Date.now(), k = DB.kpis.find(x => x.uids.includes(ME.id) && x.from <= n && n <= x.to); return k ? k.campaignId : ''; };
function orderForm(id) {
  const o = id ? DB.orders.find(x => x.id === id) : null;
  if (o && !(canSellerEdit(o) || canHcEdit(o))) return toast('Bạn không sửa được đơn này');
  const lines = o ? o.items : [{}];
  ORDER_LINES = lines.length; ORDER_EDIT = o;
  const d = o && orderDebt(o), lockPaid = d && d.payments.length;
  modal(o ? `Sửa đơn ${o.code}${o.seller !== ME.id ? ' (Hậu cần sửa hộ)' : ''}` : 'Tạo đơn hàng', `<div class="grid g3"><div><label>Khách hàng</label><input id="of_c" value="${esc(o ? o.customer : '')}"></div><div><label>Số điện thoại</label><input id="of_ph" value="${esc(o ? o.phone || '' : '')}"></div><div><label>Địa chỉ</label><input id="of_a" value="${esc(o ? o.address : '')}"></div></div>
    <label>Sản phẩm</label><div id="of_lines">${lines.map((l, i) => orderLine(i, l, o)).join('')}</div><a onclick="addOrderLine()">${icon('plus', 14)} Thêm sản phẩm</a>
    <div class="ototal"><span>Tổng tiền đơn hàng<small id="of_cnt"></small></span><b id="of_total"></b></div>
    <div class="grid g2" style="margin-top:6px"><div><label>Ghi chú giao hàng</label><input id="of_n" value="${esc(o ? o.note || '' : '')}" placeholder="VD: gọi trước khi giao"></div><div><label>Thuộc chiến dịch (tiền thu tính cho chiến dịch đó)</label><select id="of_camp"><option value="">(không, tiền vào Quỹ bán hàng)</option>${opts(campOpts(), o ? o.campaignId : myKpiCamp())}</select></div></div>
    ${chk('of_paid', o ? o.paid : false, 'Đã thu tiền của khách', lockPaid ? 'disabled' : '')}
    <div class="note small">${o ? (o.seller === ME.id ? 'Sửa xong, đơn được gửi duyệt lại.' : 'Hậu cần sửa hộ: đơn giữ trạng thái đã duyệt, thay đổi được ghi log.') : 'Đơn mới đi theo quy trình duyệt đơn hàng. Nếu chưa thu tiền, số tiền tự động ghi vào công nợ của bạn. Hết hàng vẫn đặt được: kho được báo để nhập thêm.'}</div>`,
    [{ label: o ? 'Lưu đơn' : 'Tạo đơn', run() {
      const rl = readLines(), items = rl.items; if (rl.err) { toast(rl.err); return false; }
      if (!v('of_c') || !items.length) { toast('Cần khách hàng và ít nhất một sản phẩm'); return false; }
      if (o) restoreStock(o);
      items.forEach(i => { const old = o && o.items.find(x => x.pid === i.pid); i.price = old ? old.price : product(i.pid).price; const r = consume(i.pid, i.qty); i.cost = r.cost; i.alloc = r.alloc; i.short = r.short; });
      const lack = sumLines(items.flatMap(i => i.short));
      const paid = lockPaid ? o.paid : v('of_paid'), total = items.reduce((s, i) => s + i.price * i.qty, 0);
      const base = { customer: v('of_c'), phone: v('of_ph'), address: v('of_a'), note: v('of_n'), items, paid, campaignId: v('of_camp') };
      let ord;
      if (o) {
        if (d && total < debtPaid(d)) { restoreStock({ items }); o.items.forEach(i => { const r = consume(i.pid, i.qty); i.alloc = r.alloc; i.cost = r.cost; i.short = r.short; }); toast('Tổng đơn mới nhỏ hơn số tiền đã trả'); return false; }
        const before = money(orderTotal(o)), oldCamp = o.campaignId || ''; Object.assign(o, base); if (oldCamp !== (o.campaignId || '')) moveOrderCampaign(o, oldCamp);
        o.history = (o.history || []).concat([{ at: Date.now(), by: ME.id, note: `Sửa đơn (${before} → ${money(total)})` }]);
        if (o.seller === ME.id) { o.returnNote = ''; wfStart(o, 'order'); }
        else { o.editRequest = null; if (o.status === 'cho_lay') { o.status = 'cho_nhat'; dlog(o, 'mo_dong_goi', 'Hậu cần sửa hộ'); } o.wf.log.push({ sys: 'gui', uid: ME.id, at: Date.now(), note: `Hậu cần sửa hộ (${before} → ${money(total)})` }); notify([o.seller], `Hậu cần đã sửa hộ đơn ${o.code}`, 'shop/o/' + o.id); }
        ord = o; audit(o.seller === ME.id ? 'Sửa đơn hàng' : 'Hậu cần sửa hộ đơn', `${o.code} ${money(total)}`);
      } else {
        ord = Object.assign({ id: nid('o'), code: genCode(CODE.order, DB.orders), seller: ME.id, status: 'cho_nhat', approval: 'cho_duyet', at: Date.now(), term: DB.term, history: [] }, base);
        DB.orders.unshift(ord); wfStart(ord, 'order'); audit('Tạo đơn hàng', `${ord.code} ${money(total)}`); toast('Đã tạo ' + ord.code);
      }
      // Thiếu hàng: vẫn nhận đơn và vẫn duyệt được; báo người quản lý kho nhập thêm
      ord.waitingStock = lack.length > 0;
      if (lack.length) { notify(invUsers(), `Đơn ${ord.code} đặt khi hết hàng, thiếu ${shortText(lack)}: cần nhập thêm`, 'shop/products'); toast(seesStock() ? `Đã nhận đơn ${ord.code}, đang thiếu ${shortText(lack)}. Kho đã được báo nhập thêm.` : `Đã nhận đơn ${ord.code}. Một phần hàng phải chờ nhập thêm.`); }
      // Đồng bộ sổ quỹ / công nợ theo trạng thái thanh toán
      DB.ledger.entries = DB.ledger.entries.filter(e => !(e.ref === ord.id && e.status === 'cho'));
      const dd = orderDebt(ord);
      if (paid) { if (dd && !dd.payments.length) DB.debts = DB.debts.filter(x => x !== dd); if (!DB.ledger.entries.some(e => e.ref === ord.id)) DB.ledger.entries.unshift({ id: nid('e'), at: Date.now(), type: 'thu', amount: total, method: 'tien_mat', desc: `${ord.code} bán hàng`, ref: ord.id, status: 'cho', source: 'ban_hang', campaignId: ord.campaignId, eventId: '' }); }
      else if (dd) dd.amount = total;
      else DB.debts.unshift({ id: nid('d'), uid: ord.seller, orderId: ord.id, amount: total, payments: [] });
      DB.products.filter(p => p.type === 'le' && stockOf(p) <= p.warn).forEach(p => notify(DB.users.filter(u => can('inventory.manage', u)).map(u => u.id), `Tồn kho "${p.name}" sắp hết (còn ${stockOf(p)})`, 'shop/products'));
    } }], true);
  orderSum();
}
// Thành tiền từng dòng và tổng tiền ngay khi nhập. Sửa đơn: sản phẩm đã có trong đơn giữ giá lúc đặt, giống lúc lưu
let ORDER_EDIT = null;
function orderSum() {
  if (!document.getElementById('of_total')) return;
  const other = Math.max(0, Number(v('ss_o')) || 0); // chỉ có ở phiếu buổi gây quỹ
  let total = other, n = 0;
  document.querySelectorAll('#of_lines .oline').forEach(r => {
    const pid = r.querySelector('select').value, qty = Math.max(0, Number(r.querySelector('input').value) || 0), old = ORDER_EDIT && ORDER_EDIT.items.find(x => x.pid === pid);
    const price = pid ? (old ? old.price : product(pid).price) : 0;
    r.querySelector('.oamt').innerHTML = pid && qty ? `<b>${money(price * qty)}</b><small>${qty} × ${money(price)}</small>` : '';
    if (pid && qty) { total += price * qty; n += qty; }
  });
  document.getElementById('of_total').textContent = money(total);
  document.getElementById('of_cnt').textContent = [n && `${n} sản phẩm`, other && 'gồm tiền khác ' + money(other)].filter(Boolean).join(' · ') || 'Chọn sản phẩm để tính tiền';
}
function orderLine(i, l = {}, o) {
  const avail = p => stockOf(p) + (o ? sumLines(o.items.flatMap(x => explode(x.pid, x.qty))).filter(x => x.pid === p.id).reduce((s, x) => s + x.qty, 0) : 0);
  const ps = DB.products.filter(p => p.active !== false || p.id === l.pid);
  return `<div class="row oline" id="ol_r${i}" style="margin:4px 0"><select id="ol_p${i}" style="flex:1;min-width:0" onchange="const q=document.getElementById('ol_q${i}');if(!this.value)q.value='';else if(!q.value)q.value=1;orderSum()"><option value="">— chọn sản phẩm —</option>${opts(ps.map(p => [p.id, `${p.name} · ${money(p.price)}${seesStock() ? ` · ${avail(p) > 0 ? 'còn ' + avail(p) : 'hết hàng, đặt trước chờ nhập'}` : ''}`]), l.pid)}</select><input id="ol_q${i}" type="number" value="${l.qty ?? ''}" min="1" placeholder="SL" style="width:80px" oninput="orderSum()"><div class="oamt"></div>
    <button class="btn sm bad" title="Bỏ sản phẩm này" onclick="document.getElementById('ol_r${i}').remove();orderSum()">${icon('x', 14)}</button></div>`;
}
function addOrderLine() { document.getElementById('of_lines').insertAdjacentHTML('beforeend', orderLine(ORDER_LINES++)); }

// ----- Đợt nhặt hàng (wave): gom các đơn đã duyệt, chờ lấy → danh sách nhặt tổng → đóng gói từng đơn -----
const W_STATUS = { dang_nhat: ['Đang nhặt', 'warn'], xong: ['Đã nhặt & đóng xong', 'ok'], huy: ['Đã hủy', ''] };
const waveOrders = w => w.orderIds.map(id => DB.orders.find(o => o.id === id)).filter(Boolean);
const waveEligible = () => DB.orders.filter(o => o.approval === 'da_duyet' && o.status === 'cho_nhat' && !waveOf(o) && !orderShort(o).length);
function shopWaves() {
  const el = waveEligible(), wait = DB.orders.filter(o => o.approval === 'da_duyet' && o.status === 'cho_nhat' && orderShort(o).length);
  return `${wait.length ? `<div class="note warn small">${wait.length} đơn đã duyệt nhưng đang thiếu hàng (${wait.map(o => o.code).join(', ')}), chưa gom vào đợt được. Nhập lô mới ở tab Lô hàng để bù.</div>` : ''}
    <div class="row between" style="margin-bottom:12px"><p class="small muted" style="margin:0">${el.length} đơn đã duyệt, đủ hàng, chờ nhặt và chưa vào đợt nào. Gom thành đợt để nhặt một lần; đóng gói xong thì báo TNV từng đơn hoặc cả đợt. Đơn lẻ cũng đóng gói được ngay ở trang chi tiết đơn.</p>
    <button class="btn pri" onclick="waveForm()" ${el.length ? '' : 'disabled'}>${icon('plus', 15)} Tạo đợt nhặt hàng</button></div>
    <div class="tw"><table class="t"><tr><th>Mã đợt</th><th>Số đơn</th><th>Tổng số món</th><th>Tạo bởi</th><th>Trạng thái</th><th></th></tr>
    ${DB.waves.slice().sort((a, b) => b.at - a.at).map(w => { const os = waveOrders(w); return `<tr><td><a href="#shop/w/${w.id}"><b>${w.code}</b></a>${w.note ? `<div class="small muted">${esc(w.note)}</div>` : ''}</td><td>${os.length}</td>
      <td>${sumLines(os.flatMap(o => o.items.flatMap(i => explode(i.pid, i.qty)))).reduce((s, l) => s + l.qty, 0)}</td><td class="small">${esc(uname(w.creator))} · ${fdt(w.at)}</td><td>${tag(...W_STATUS[w.status])}</td><td><a class="btn sm" href="#shop/w/${w.id}">Mở</a></td></tr>`; }).join('') || '<tr><td colspan="6" class="muted">Chưa có đợt nào</td></tr>'}</table></div>`;
}
function waveForm() {
  const el = waveEligible();
  modal('Tạo đợt nhặt hàng', `<p class="small muted">Chọn các đơn đã duyệt, đủ hàng, đang chờ nhặt.</p>
    <label class="chk"><input type="checkbox" checked onchange="document.querySelectorAll('.wvo').forEach(c=>c.checked=this.checked)"> Chọn tất cả</label>
    <div class="pick">${el.map(o => `<label class="chk"><input type="checkbox" class="wvo" value="${o.id}" checked> <b>${o.code}</b> · ${esc(o.customer)} · ${o.items.map(i => `${i.qty} ${esc(pname(i.pid))}`).join(', ')}</label>`).join('')}</div>
    <label>Ghi chú đợt</label><input id="wv_n" placeholder="VD: giao chiều thứ 7 ở KTX Mỹ Đình">`,
    [{ label: 'Tạo đợt', run() {
      const ids = [...document.querySelectorAll('.wvo:checked')].map(c => c.value);
      if (!ids.length) { toast('Chọn ít nhất một đơn'); return false; }
      const w = { id: nid('wv'), code: genCode(CODE.wave, DB.waves), orderIds: ids, status: 'dang_nhat', creator: ME.id, at: Date.now(), note: v('wv_n') };
      DB.waves.push(w); audit('Tạo đợt nhặt hàng', `${w.code}: ${ids.length} đơn`); location.hash = '#shop/w/' + w.id;
    } }]);
}
function waveDetail(w) {
  const os = waveOrders(w), bad = os.filter(o => o.approval !== 'da_duyet'), ok = os.filter(o => o.approval === 'da_duyet');
  const pick = sumLines(ok.flatMap(o => o.items.flatMap(i => explode(i.pid, i.qty))));
  const lots = {}; ok.forEach(o => o.items.forEach(i => (i.alloc || []).forEach(a => lots[a.lot] = (lots[a.lot] || 0) + a.qty)));
  const lotTxt = pid => Object.entries(lots).map(([id, q]) => [DB.lots.find(l => l.id === id), q]).filter(([l]) => l && l.pid === pid).sort((a, b) => a[0].date - b[0].date).map(([l, q]) => `lô ${fd(l.date)}: ${q}`).join(', ');
  return `<a class="back" href="#shop/waves">Đợt nhặt hàng</a><div class="row between" style="margin-top:8px"><h1>${w.code}</h1>${tag(...W_STATUS[w.status])}</div>
    <p class="sub">${ok.length} đơn · tạo bởi ${esc(uname(w.creator))} ${fdt(w.at)}${w.note ? ' · ' + esc(w.note) : ''}${w.doneAt ? ` · xong lúc ${fdt(w.doneAt)} bởi ${esc(uname(w.doneBy))}` : ''}</p>
    ${bad.length ? `<div class="note warn small">${bad.map(o => o.code).join(', ')} không còn ở trạng thái đã duyệt (bị trả lại hoặc từ chối), không nhặt các đơn này.</div>` : ''}
    <div class="row" style="margin-bottom:14px">${w.status === 'dang_nhat' ? `<button class="btn pri" onclick="waveDone('${w.id}')">${icon('check', 15)} Đóng gói xong cả đợt, báo TNV (${ok.filter(o => o.status === 'cho_nhat').length} đơn)</button><button class="btn" onclick="waveCancel('${w.id}')">Hủy đợt</button>` : ''}<button class="btn" onclick="printWave('${w.id}')">In danh sách nhặt + phiếu đóng gói</button></div>
    <div class="grid g2"><div class="card"><h2>Danh sách nhặt hàng (tổng)</h2><p class="small muted">Lấy lô nhập cũ trước. Combo đã tách thành từng món.</p>
      <table class="t"><tr><th style="width:40px"></th><th>Món</th><th>Tổng SL</th><th>Lấy từ</th></tr>${pick.map(l => `<tr><td><input type="checkbox" style="width:auto"></td><td>${esc(pname(l.pid))}</td><td><b>${l.qty}</b></td><td class="small muted">${lotTxt(l.pid)}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">Trống</td></tr>'}</table></div>
    <div class="card"><h2>Đóng gói từng đơn</h2><p class="small muted">Đơn nào đóng xong thì bấm ngay để báo TNV đó, hoặc bấm nút cả đợt ở trên.</p>${ok.map(o => { const pk = sumLines(o.items.flatMap(i => explode(i.pid, i.qty))); return `<div class="mcard"><div class="row between"><a href="#shop/o/${o.id}"><b>${o.code}</b></a>${tag(...O_STATUS[o.status])}</div>
        <div class="small">${esc(o.customer)} · ${esc(o.phone || '')} · ${esc(o.address)}${o.note ? '<br>Ghi chú: ' + esc(o.note) : ''}</div><div class="small" style="margin-top:6px">${pk.map(l => `${l.qty} × ${esc(pname(l.pid))}`).join(' · ')}</div>
        <div class="row between" style="margin-top:8px">${canPack(o) ? `<button class="btn pri sm" onclick="packOrder('${o.id}')">${icon('check', 14)}Đã đóng gói, báo TNV</button>` : '<span></span>'}${w.status === 'dang_nhat' && o.status === 'cho_nhat' ? `<a class="small" onclick="waveRemove('${w.id}','${o.id}')">Bỏ đơn khỏi đợt</a>` : ''}</div></div>`; }).join('')}</div></div>`;
}
function waveDone(id) {
  const w = DB.waves.find(x => x.id === id), os = waveOrders(w).filter(o => canPack(o));
  packOrders(os, w); w.status = 'xong'; w.doneBy = w.doneBy || ME.id; w.doneAt = w.doneAt || Date.now();
  audit('Hoàn tất đợt nhặt hàng', `${w.code}: ${os.length} đơn đóng gói xong, đã báo TNV`); save(); toast(`Đã báo ${os.length} TNV đến lấy hàng`); render();
}
function waveCancel(id) { const w = DB.waves.find(x => x.id === id); if (!confirm('Hủy đợt ' + w.code + '? Các đơn quay về danh sách chờ.')) return; w.status = 'huy'; audit('Hủy đợt nhặt hàng', w.code); save(); render(); }
function waveRemove(wid, oid) { const w = DB.waves.find(x => x.id === wid); w.orderIds = w.orderIds.filter(x => x !== oid); audit('Bỏ đơn khỏi đợt', `${w.code}: ${(DB.orders.find(o => o.id === oid) || {}).code}`); save(); render(); }
function printWave(id) {
  const w = DB.waves.find(x => x.id === id), ok = waveOrders(w).filter(o => o.approval === 'da_duyet');
  const pick = sumLines(ok.flatMap(o => o.items.flatMap(i => explode(i.pid, i.qty))));
  printHtml(`<div class="slip"><h2>${w.code} · danh sách nhặt hàng (${ok.length} đơn)</h2><table class="t"><tr><th style="width:30px"></th><th>Món</th><th>Tổng SL</th></tr>${pick.map(l => `<tr><td>[ ]</td><td>${esc(pname(l.pid))}</td><td>${l.qty}</td></tr>`).join('')}</table></div>` + ok.map(packingHtml).join(''));
}


// ----- Công nợ TNV -----
function shopDebts() {
  const all = can('debt.confirm'), list = DB.debts.filter(d => all || d.uid === ME.id);
  const mine = DB.debts.filter(d => d.uid === ME.id), myLeft = mine.reduce((s, d) => s + debtLeft(d), 0);
  const pend = all ? DB.debts.flatMap(d => d.payments.filter(p => p.status === 'cho').map(p => ({ d, p }))) : [];
  const st = d => debtLeft(d) === 0 ? tag('Đã trả đủ', 'ok') : debtPending(d) ? tag('Có khoản chờ xác nhận', 'warn') : tag('Đang nợ', 'bad');
  return `${ME.role !== 'SA' ? `<div class="note row between"><span>${myLeft ? `Bạn còn nợ <b>${money(myLeft)}</b> tiền hàng. Có thể trả nhiều lần: bấm "Báo trả" ở từng đơn, nhập số tiền đã nộp; TBTC xác nhận từng lần.` : 'Bạn không còn nợ tiền hàng.'}</span><a class="btn sm" href="#shop/debt/${ME.id}">Chi tiết công nợ của tôi</a></div>` : ''}
    ${all ? debtSummaryTable() : ''}
    ${pend.length ? `<div class="card"><h2>Chờ xác nhận (${pend.length})</h2><div class="tw"><table class="t"><tr><th>TNV</th><th>Đơn</th><th>Số tiền nộp</th><th>Báo lúc</th><th></th></tr>
      ${pend.map(({ d, p }) => { const o = DB.orders.find(x => x.id === d.orderId); return `<tr><td>${esc(user(d.uid) ? uname(d.uid) : (d.orphanName || '?') + ' (đã xóa)')}</td><td>${o ? o.code : '—'}</td><td><b>${money(p.amount)}</b></td><td class="small">${fdt(p.at)}</td>
        <td><div class="row"><button class="btn sm ok" onclick="confirmPayment('${d.id}','${p.id}',true)">${icon('check', 14)}Đã nhận tiền</button><button class="btn sm bad" onclick="confirmPayment('${d.id}','${p.id}',false)">Chưa nhận</button></div></td></tr>`; }).join('')}</table></div></div>` : ''}
    ${all ? '<h2>Tất cả khoản nợ theo đơn</h2>' : ''}<div class="tw"><table class="t"><tr><th>TNV</th><th>Đơn</th><th>Tiền đơn</th><th>Đã trả (xác nhận)</th><th>Chờ xác nhận</th><th>Còn nợ</th><th>Trạng thái</th><th></th></tr>
    ${list.map(d => { const o = DB.orders.find(x => x.id === d.orderId); return `<tr><td>${user(d.uid) ? `<a href="#shop/debt/${d.uid}">${esc(uname(d.uid))}</a>` : esc(d.orphanName || '?') + ' ' + tag('Nợ treo', 'bad')}</td><td>${o ? `<a href="#shop/o/${o.id}">${o.code}</a><div class="small muted">${esc(o.customer)}</div>` : '—'}</td><td>${money(d.amount)}</td><td>${money(debtPaid(d))}</td><td>${debtPending(d) ? money(debtPending(d)) : '—'}</td><td><b>${money(debtLeft(d))}</b></td><td>${st(d)}</td>
      <td>${d.uid === ME.id && debtLeft(d) - debtPending(d) > 0 ? `<button class="btn sm pri" onclick="payDebt('${d.id}')">Báo trả</button>` : ''} ${d.payments.length ? `<a class="small" onclick="debtHistory('${d.id}')">Lịch sử</a>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="8" class="muted">Không có công nợ</td></tr>'}</table></div>`;
}
function payDebt(id) {
  const d = DB.debts.find(x => x.id === id), max = debtLeft(d) - debtPending(d);
  modal('Báo trả nợ', `<p class="small">Còn nợ ${money(debtLeft(d))}${debtPending(d) ? `, trong đó ${money(debtPending(d))} đang chờ xác nhận` : ''}. Bạn có thể trả một phần.</p><label>Số tiền đã nộp</label><input id="pd_amt" type="number" value="${max}" max="${max}" min="1000" step="1000">`,
    [{ label: 'Gửi TBTC xác nhận', run() {
      const a = Number(v('pd_amt')); if (!(a > 0 && a <= max)) { toast('Số tiền phải từ 1 đến ' + money(max)); return false; }
      d.payments.push({ id: nid('dp'), amount: a, at: Date.now(), status: 'cho' });
      notify(DB.users.filter(u => can('debt.confirm', u)).map(u => u.id), `${who(ME)} báo đã trả ${money(a)} tiền hàng, cần xác nhận`, 'shop/debts'); audit('Báo trả nợ', money(a));
      toast('Đã gửi TBTC xác nhận');
    } }]);
}
function confirmPayment(did, pid, ok) {
  const d = DB.debts.find(x => x.id === did), p = d.payments.find(x => x.id === pid), o = DB.orders.find(x => x.id === d.orderId);
  p.status = ok ? 'xac_nhan' : 'tu_choi'; p.confirmedBy = ME.id; p.confirmedAt = Date.now();
  if (ok) {
    DB.ledger.entries.unshift({ id: nid('e'), at: Date.now(), type: 'thu', amount: p.amount, method: 'tien_mat', desc: `${o ? o.code : ''} ${uname(d.uid)} trả nợ`, ref: p.id, status: 'xac_nhan', source: 'ban_hang', campaignId: o ? o.campaignId : '', eventId: '' });
  }
  notify([d.uid], ok ? `TBTC đã xác nhận bạn trả ${money(p.amount)}. Còn nợ ${money(debtLeft(d))}` : `TBTC chưa nhận được khoản ${money(p.amount)} bạn báo trả`, 'shop/debts');
  audit(ok ? 'Xác nhận trả nợ' : 'Từ chối khoản trả nợ', `${uname(d.uid)} ${money(p.amount)}`); save(); render();
}
function debtHistory(id) {
  const d = DB.debts.find(x => x.id === id), S = { cho: ['Chờ xác nhận', 'warn'], xac_nhan: ['Đã xác nhận', 'ok'], tu_choi: ['Chưa nhận', 'bad'] };
  modal('Lịch sử trả nợ', `<table class="t small"><tr><th>Lúc báo</th><th>Số tiền</th><th>Trạng thái</th><th>Xác nhận bởi</th></tr>${d.payments.map(p => `<tr><td>${fdt(p.at)}</td><td>${money(p.amount)}</td><td>${tag(...S[p.status])}</td><td>${p.confirmedBy ? esc(uname(p.confirmedBy)) + ' · ' + fdt(p.confirmedAt) : '—'}</td></tr>`).join('')}</table>`);
}
function shopProfit() {
  // Tiền: mọi đơn đã duyệt trong khóa. Đã nhận = thu khi bán + các lần trả nợ đã xác nhận
  const ap = DB.orders.filter(termVisible).filter(o => o.approval === 'da_duyet');
  const cash = o => { const d = orderDebt(o); return o.paid ? { got: orderTotal(o), pend: 0, left: 0 } : d ? { got: debtPaid(d), pend: debtPending(d), left: debtLeft(d) } : { got: 0, pend: 0, left: orderTotal(o) }; };
  const T = ap.reduce((t, o) => { const c = cash(o); t.sale += orderTotal(o); t.got += c.got; t.pend += c.pend; t.left += c.left; return t; }, { sale: 0, got: 0, pend: 0, left: 0 });
  const bySeller = {}; ap.forEach(o => { const c = cash(o), k = sellerKey(o), r = bySeller[k] = bySeller[k] || { n: 0, sale: 0, got: 0, pend: 0, left: 0 }; r.n++; r.sale += orderTotal(o); r.got += c.got; r.pend += c.pend; r.left += c.left; });
  // Lãi (giữ cách tính cũ): chỉ đơn đã thu đủ tiền và đã đủ hàng (đơn còn thiếu chưa có giá vốn cuối, giá nhập lô bù có thể khác)
  const base = ap.filter(orderSettled), pend = base.filter(o => orderShort(o).length), os = base.filter(o => !orderShort(o).length);
  const rows = {}; os.forEach(o => o.items.forEach(i => { const r = rows[i.pid] = rows[i.pid] || { qty: 0, rev: 0, cost: 0 }; r.qty += i.qty; r.rev += i.price * i.qty; r.cost += i.cost; }));
  const R = Object.values(rows).reduce((s, r) => s + r.rev, 0), Cc = Object.values(rows).reduce((s, r) => s + r.cost, 0);
  const notYet = ap.filter(o => !orderSettled(o) && !orderShort(o).length), gNot = notYet.reduce((s, o) => s + orderTotal(o) - o.items.reduce((a, i) => a + (i.cost || 0), 0), 0);
  const canDebt = can('debt.confirm') || seesMoney();
  return `<h2 style="margin:4px 0 10px">Tiền bán hàng · khóa ${esc(DB.term)}</h2><p class="small muted" style="margin-top:-4px">Tính trên mọi đơn đã duyệt. "Đã nhận" gồm tiền thu ngay khi bán và các lần TNV trả nợ đã được xác nhận.</p>
    <div class="grid g4" style="margin-bottom:14px">${statTile('Doanh số đơn đã duyệt', money(T.sale), ap.length + ' đơn')}${statTile('Thực tế đã nhận', money(T.got), T.sale ? Math.round(T.got / T.sale * 100) + '% doanh số' : '', '', 'ok')}
      ${statTile('Chờ xác nhận', money(T.pend), 'TNV đã báo trả, chưa kiểm tra', can('debt.confirm') ? "location.hash='#shop/debts'" : '', T.pend ? 'warn' : '')}${statTile('TNV còn nợ', money(T.left), `${Object.values(bySeller).filter(r => r.left).length} người`, "location.hash='#shop/debts'", T.left ? 'bad' : '')}</div>
    <div class="card"><h2>Theo người bán</h2><div class="tw"><table class="t"><tr><th>Người bán</th><th>Số đơn</th><th>Doanh số</th><th>Đã nhận</th><th>Chờ xác nhận</th><th>Còn nợ</th><th></th></tr>
      ${Object.entries(bySeller).sort((a, b) => b[1].left - a[1].left || b[1].sale - a[1].sale).map(([uid, r]) => `<tr><td><span style="white-space:nowrap">${uid === '#ss' ? 'Gây quỹ tập thể' : esc(uname(uid))}</span></td><td>${r.n}</td><td>${money(r.sale)}</td><td>${money(r.got)}</td><td>${r.pend ? tag(money(r.pend), 'warn') : '—'}</td><td><b style="color:${r.left ? 'var(--bad)' : 'var(--ok)'}">${r.left ? money(r.left) : 'Đủ'}</b></td><td>${canDebt && uid !== '#ss' ? `<a class="btn sm" href="#shop/debt/${uid}">Chi tiết</a>` : ''}</td></tr>`).join('') || '<tr><td colspan="7" class="muted">Chưa có đơn</td></tr>'}
      ${ap.length ? `<tr class="grp"><td>Tổng</td><td>${ap.length}</td><td>${money(T.sale)}</td><td>${money(T.got)}</td><td>${money(T.pend)}</td><td>${money(T.left)}</td><td></td></tr>` : ''}</table></div></div>
    <h2 style="margin:18px 0 10px">Lãi đã thực hiện</h2><p class="small muted" style="margin-top:-4px">Tính trên đơn đã thu đủ tiền. Giá vốn lấy theo giá nhập thực tế của từng lô đã xuất cho đơn (lô cũ xuất trước; phần đặt khi hết hàng lấy giá của lô nhập bù).</p>
    ${pend.length ? `<div class="note warn small">${pend.length} đơn đã thu tiền nhưng còn thiếu hàng (${pend.map(o => o.code).join(', ')}) chưa được tính lãi, vì giá nhập của lô bù chưa biết.</div>` : ''}
    <div class="grid g3" style="margin-bottom:14px">${statTile('Doanh thu đã thu đủ', money(R), os.length + ' đơn')}${statTile('Giá vốn theo lô', money(Cc), '')}${statTile('Lãi đã thực hiện', money(R - Cc), notYet.length ? `Còn ${money(gNot)} lãi nằm trong ${notYet.length} đơn TNV chưa trả đủ` : '', '', 'ok')}</div>
    <div class="tw"><table class="t"><tr><th>Sản phẩm</th><th>Số lượng bán</th><th>Doanh thu</th><th>Giá vốn</th><th>Lãi</th></tr>${Object.entries(rows).map(([pid, r]) => `<tr><td>${esc(product(pid) ? product(pid).name : '?')}</td><td>${r.qty}</td><td>${money(r.rev)}</td><td>${money(r.cost)}</td><td><b>${money(r.rev - r.cost)}</b></td></tr>`).join('') || '<tr><td colspan="5" class="muted">Chưa có đơn nào thu đủ tiền</td></tr>'}</table></div>`;
}

// ----- Chi tiết công nợ của một TNV: tiền hàng theo từng đơn, lịch sử trả, các khoản quỹ/phí chưa đóng -----
function debtSummary(uid) {
  const ds = DB.debts.filter(d => d.uid === uid);
  return { ds, total: ds.reduce((s, d) => s + d.amount, 0), paid: ds.reduce((s, d) => s + debtPaid(d), 0), pend: ds.reduce((s, d) => s + debtPending(d), 0), left: ds.reduce((s, d) => s + debtLeft(d), 0) };
}
function debtSummaryTable() {
  const uids = [...new Set(DB.debts.map(d => d.uid))].filter(id => user(id));
  const rows = uids.map(id => [user(id), debtSummary(id), myUnpaid(user(id))]).filter(([, s, o]) => s.left || s.pend || o.length).sort((a, b) => b[1].left - a[1].left);
  return `<div class="card"><h2>Tổng hợp theo TNV</h2><div class="tw"><table class="t"><tr><th>TNV</th><th>Số đơn ghi nợ</th><th>Tiền hàng</th><th>Đã trả</th><th>Chờ xác nhận</th><th>Còn nợ tiền hàng</th><th>Quỹ / tiền tham gia / khoản thu chưa đóng</th><th></th></tr>
    ${rows.map(([u, s, o]) => `<tr><td>${esc(who(u))}<div class="small muted">${u.role} · ${esc(u.ban)}</div></td><td>${s.ds.length}</td><td>${money(s.total)}</td><td>${money(s.paid)}</td><td>${s.pend ? money(s.pend) : '—'}</td><td><b>${money(s.left)}</b></td>
      <td>${o.length ? `${o.length} khoản · ${money(o.reduce((a, x) => a + x.amount, 0))}` : '—'}</td><td><a class="btn sm" href="#shop/debt/${u.id}">Chi tiết</a></td></tr>`).join('') || '<tr><td colspan="8" class="muted">Không ai còn nợ</td></tr>'}</table></div></div>`;
}
function debtDetail(uid) {
  const u = user(uid); if (!u) return '<p>Không tìm thấy thành viên.</p>';
  const s = debtSummary(uid), other = u.role === 'SA' ? [] : myUnpaid(u), self = uid === ME.id, conf = can('debt.confirm');
  const pays = s.ds.flatMap(d => d.payments.map(p => ({ d, p }))).sort((a, b) => b.p.at - a.p.at);
  const PS = { cho: ['Chờ xác nhận', 'warn'], xac_nhan: ['Đã xác nhận', 'ok'], tu_choi: ['Chưa nhận', 'bad'] };
  const st = d => debtLeft(d) === 0 ? tag('Đã trả đủ', 'ok') : debtPending(d) ? tag('Có khoản chờ xác nhận', 'warn') : tag('Đang nợ', 'bad');
  return `<a class="back" href="#shop/debts">Công nợ</a><div class="row between" style="margin-top:8px"><div class="row">${ava(u)}<div><h1 style="margin:0">Công nợ của ${esc(who(u))}</h1><div class="small muted">${ROLES[u.role]} · ${esc(u.ban)}</div></div></div></div>
    <div class="grid g4" style="margin:14px 0"><div class="stat"><div><div class="k">Tiền hàng ghi nợ</div><div class="v">${money(s.total)}</div><div class="s">${s.ds.length} đơn</div></div></div>
      <div class="stat"><div><div class="k">Đã trả (xác nhận)</div><div class="v" style="color:var(--ok)">${money(s.paid)}</div></div></div>
      <div class="stat"><div><div class="k">Chờ xác nhận</div><div class="v">${money(s.pend)}</div></div></div>
      <div class="stat"><div><div class="k">Còn nợ tiền hàng</div><div class="v" style="color:${s.left ? 'var(--bad)' : 'var(--ok)'}">${money(s.left)}</div></div></div></div>
    <div class="card"><h2>Nợ tiền hàng theo đơn</h2><div class="tw"><table class="t"><tr><th>Đơn</th><th>Khách hàng</th><th>Sản phẩm</th><th>Tiền đơn</th><th>Đã trả</th><th>Chờ xác nhận</th><th>Còn nợ</th><th>Trạng thái</th><th></th></tr>
      ${s.ds.map(d => { const o = DB.orders.find(x => x.id === d.orderId); return `<tr><td style="white-space:nowrap">${o ? `<a href="#shop/o/${o.id}"><b>${o.code}</b></a><div class="small muted">${fd(o.at)}</div>` : '—'}</td><td>${o ? esc(o.customer) : '—'}</td>
        <td class="small">${o ? o.items.map(i => `${i.qty} × ${esc(pname(i.pid))}`).join('<br>') : ''}</td><td>${money(d.amount)}</td><td>${money(debtPaid(d))}</td><td>${debtPending(d) ? money(debtPending(d)) : '—'}</td><td><b>${money(debtLeft(d))}</b></td><td>${st(d)}</td>
        <td>${self && debtLeft(d) - debtPending(d) > 0 ? `<button class="btn sm pri" onclick="payDebt('${d.id}')">Báo trả</button>` : ''}</td></tr>`; }).join('') || '<tr><td colspan="9" class="muted">Không có đơn ghi nợ</td></tr>'}</table></div></div>
    <div class="grid g2"><div class="card"><h2>Lịch sử trả nợ</h2><div class="tw"><table class="t small"><tr><th>Lúc báo</th><th>Đơn</th><th>Số tiền</th><th>Trạng thái</th><th>Xác nhận</th></tr>
      ${pays.map(({ d, p }) => { const o = DB.orders.find(x => x.id === d.orderId); return `<tr><td>${fdt(p.at)}</td><td>${o ? o.code : '—'}</td><td><b>${money(p.amount)}</b></td><td>${tag(...PS[p.status])}</td>
        <td>${p.status === 'cho' && conf ? `<div class="row"><button class="btn sm ok" onclick="confirmPayment('${d.id}','${p.id}',true)">Đã nhận</button><button class="btn sm bad" onclick="confirmPayment('${d.id}','${p.id}',false)">Chưa nhận</button></div>` : p.confirmedBy ? esc(uname(p.confirmedBy)) + '<div class="muted">' + fdt(p.confirmedAt) + '</div>' : '—'}</td></tr>`; }).join('') || '<tr><td colspan="5" class="muted">Chưa có lần trả nào</td></tr>'}</table></div></div>
    <div class="card"><h2>Quỹ thành viên, tiền tham gia & khoản thu chưa đóng</h2>${other.length ? `<table class="t small">${other.map(x => `<tr><td>${esc(x.label)}</td><td style="text-align:right"><b>${money(x.amount)}</b></td><td>${self ? `<button class="btn sm pri" onclick="payReport('${x.kind}','${x.key}')">Tôi đã đóng</button>` : ''}</td></tr>`).join('')}
      <tr class="grp"><td>Tổng</td><td style="text-align:right">${money(other.reduce((a, x) => a + x.amount, 0))}</td><td></td></tr></table>` : '<p class="muted small">Không còn khoản nào.</p>'}
      ${DB.dues.some(d => d.uid === uid && d.status === 'cho') ? `<p class="small muted">Đang chờ Ban Tài chính kiểm tra: ${DB.dues.filter(d => d.uid === uid && d.status === 'cho').map(d => esc(payLabel(d))).join(', ')}.</p>` : ''}</div></div>`;
}

// ---------- Công cụ chung cho các trang tổng quan ----------
const RANGES_SHOP = [['7', '7 ngày qua'], ['30', '30 ngày qua'], ['term', 'Cả khóa'], ['all', 'Tất cả thời gian']];
const RANGES_FIN = [['month', 'Tháng này'], ['3m', '3 tháng gần nhất'], ['term', 'Cả khóa']];
function rangeFrom(k) {
  const n = Date.now(), d = new Date();
  if (k === '7') return n - 7 * 86400000;
  if (k === '30') return n - 30 * 86400000;
  if (k === 'month') return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
  if (k === '3m') return new Date(d.getFullYear(), d.getMonth() - 2, 1).getTime();
  if (k === 'all') return 0;
  return new Date(Number(DB.term) || d.getFullYear(), 0, 1).getTime();
}
// Các khoảng thời gian để vẽ cột: theo ngày (7 ngày), theo tuần (30 ngày), theo tháng (cả khóa)
function buckets(k) {
  const t0 = new Date().setHours(0, 0, 0, 0), D = 86400000, dm = t => { const d = new Date(t); return `${d.getDate()}/${d.getMonth() + 1}`; };
  if (k === '7') return Array.from({ length: 7 }, (_, i) => { const a = t0 - (6 - i) * D; return { label: dm(a), from: a, to: a + D }; });
  if (k === '30') return Array.from({ length: 5 }, (_, i) => { const a = t0 - (34 - i * 7) * D + D, b = a + 7 * D; return { label: `${dm(a)}–${dm(b - D)}`, from: a, to: b }; });
  if (k === 'month') { const d = new Date(), y = d.getFullYear(), m = d.getMonth(), end = new Date(y, m + 1, 1).getTime();
    return [1, 8, 15, 22, 29].map(a => ({ label: `${a}–${Math.min(a + 6, new Date(y, m + 1, 0).getDate())}/${m + 1}`, from: new Date(y, m, a).getTime(), to: Math.min(new Date(y, m, a + 7).getTime(), end) })).filter(b => b.from < end); }
  if (k === 'all') { const d = new Date(); return Array.from({ length: 12 }, (_, i) => { const a = new Date(d.getFullYear(), d.getMonth() - 11 + i, 1); return { label: `T${a.getMonth() + 1}/${String(a.getFullYear()).slice(2)}`, from: i ? a.getTime() : 0, to: new Date(a.getFullYear(), a.getMonth() + 1, 1).getTime() }; }); }
  if (k === '3m') { const d = new Date(); return [2, 1, 0].map(i => { const a = new Date(d.getFullYear(), d.getMonth() - i, 1); return { label: `T${a.getMonth() + 1}/${a.getFullYear()}`, from: a.getTime(), to: new Date(a.getFullYear(), a.getMonth() + 1, 1).getTime() }; }); }
  const y = Number(DB.term) || new Date().getFullYear(), last = y < new Date().getFullYear() ? 11 : new Date().getMonth();
  return Array.from({ length: last + 1 }, (_, m) => ({ label: 'T' + (m + 1), from: new Date(y, m, 1).getTime(), to: new Date(y, m + 1, 1).getTime() }));
}
function statTile(k, v, s, go, color) {
  return `<div class="stat ${go ? 'click' : ''}" ${go ? `onclick="${go}" title="Bấm để xem danh sách"` : ''}><div><div class="k">${k}</div><div class="v" ${color ? `style="color:var(--${color})"` : ''}>${v}</div>${s ? `<div class="s">${s}</div>` : ''}</div>${go ? `<span class="small muted">${icon('chevron', 14)}</span>` : ''}</div>`;
}
// Thanh ngang một màu: rows = [nhãn, giá trị, chữ hiển thị, link?]
function hbars(rows, empty = 'Chưa có dữ liệu') {
  const max = Math.max(1, ...rows.map(r => r[1]));
  return rows.map(r => `<div class="barrow" title="${esc(r[0])}: ${esc(r[2])}"><span>${r[3] ? `<a href="${r[3]}">${esc(r[0])}</a>` : esc(r[0])}</span><div><div class="bar" style="width:${Math.max(0, r[1]) / max * 100}%"></div></div><b style="text-align:right">${r[2]}</b></div>`).join('') || `<p class="muted small">${empty}</p>`;
}
// Biểu đồ cột (1 hoặc 2 dãy, một trục). Di chuột vào cột để xem số; bảng số liệu luôn đi kèm
function vchart(groups, series, fmt = money) {
  const max = niceMax(Math.max(1, ...groups.flatMap(g => g.vals)));
  return `<div class="vwrap"><div class="ys">${[1, 0.75, 0.5, 0.25, 0].map(k => `<span>${compact(max * k)}</span>`).join('')}</div><div class="vbody"><div class="vchart">${groups.map(g => `<div class="grp"><div class="bars">${g.vals.map((x, i) => `<div class="b ${series[i].cls}" style="height:${x > 0 ? Math.max(3, x / max * 100) : 0}%" title="${esc(g.label)} · ${esc(series[i].name)}: ${fmt(x)}"></div>`).join('')}</div></div>`).join('')}</div>
    <div class="vlabels">${groups.map(g => `<span>${esc(g.label)}</span>`).join('')}</div></div></div>${series.length > 1 ? `<div class="legend">${series.map(s => `<span><i class="${s.cls}"></i>${esc(s.name)}</span>`).join('')}</div>` : ''}`;
}
function vtable(groups, series, fmt = money) {
  return `<details class="small" style="margin-top:8px"><summary>Xem dạng bảng</summary><div class="tw"><table class="t small"><tr><th></th>${groups.map(g => `<th>${esc(g.label)}</th>`).join('')}<th>Tổng</th></tr>
    ${series.map((s, i) => `<tr><td><i class="dotk ${s.cls}"></i>${esc(s.name)}</td>${groups.map(g => `<td>${fmt(g.vals[i])}</td>`).join('')}<td><b>${fmt(groups.reduce((a, g) => a + g.vals[i], 0))}</b></td></tr>`).join('')}</table></div></details>`;
}

// ---------- Tổng quan thu chi (chỉ người xem được tiền) ----------
UI.fd = { range: 'term' };
function finDash() {
  const f = UI.fd, from = rangeFrom(f.range), b = ledgerBalance(), E = DB.ledger.entries.filter(e => e.status === 'xac_nhan');
  const inR = E.filter(e => e.at >= from), thu = inR.filter(e => e.type === 'thu').reduce((s, e) => s + e.amount, 0), chi = inR.filter(e => e.type === 'chi').reduce((s, e) => s + e.amount, 0);
  const pendV = DB.vouchers.filter(x => x.status === 'cho_duyet'), pendE = DB.ledger.entries.filter(e => e.status === 'cho');
  const proofV = DB.vouchers.filter(x => x.status === 'cho_minh_chung'), owed = owedRows(), owe = owed.reduce((s, r) => s + r.total, 0);
  const G = buckets(f.range).map(g => ({ label: g.label, vals: ['thu', 'chi'].map(t => E.filter(e => e.type === t && e.at >= g.from && e.at < g.to).reduce((s, e) => s + e.amount, 0)) }));
  const S = [{ name: 'Thu', cls: 's1' }, { name: 'Chi', cls: 's2' }];
  const bySteps = {}; pendV.forEach(x => { const s = wfStep(x), k = s ? s.name : 'Khác'; const r = bySteps[k] = bySteps[k] || { n: 0, amt: 0 }; r.n++; r.amt += x.amount; });
  const src = Object.keys(SOURCES).map(k => [SOURCES[k], inR.filter(e => e.type === 'thu' && (e.source || 'khac') === k).reduce((s, e) => s + e.amount, 0)]);
  const apChi = DB.vouchers.filter(x => x.type === 'chi' && vApproved(x) && x.at >= from);
  const byBan = BANS.map(bn => [bn, apChi.filter(x => x.ban === bn).reduce((s, x) => s + x.amount, 0)]).filter(r => r[1] > 0).sort((a, c) => c[1] - a[1]);
  const byCamp = DB.campaigns.filter(c => c.term === DB.term).map(c => [c.name, apChi.filter(x => x.campaignId === c.id).reduce((s, x) => s + x.amount, 0), c.id]).concat([['Không gắn chiến dịch', apChi.filter(x => !x.campaignId).reduce((s, x) => s + x.amount, 0), '']]).filter(r => r[1] > 0).sort((a, c) => c[1] - a[1]);
  const lbl = RANGES_FIN.find(r => r[0] === f.range)[1].toLowerCase();
  return `<div class="filters"><select onchange="UI.fd.range=this.value;render()">${opts(RANGES_FIN, f.range)}</select><span class="small muted">Thu, chi tính theo giao dịch sổ quỹ đã xác nhận.</span><span style="flex:1"></span>${can('dues.confirm') ? `<button class="btn sm pri" onclick="collectionForm()">${icon('plus', 14)} Tạo khoản thu</button>` : ''}${canTransfer() ? `<button class="btn sm" onclick="transferForm()">Chuyển / cấp tiền</button>` : ''}</div>
    <div class="grid g4" style="margin-bottom:14px">
      ${statTile('Tổng tiền (mặt + NH)', money(b.cash + b.bank), `Tiền mặt ${money(b.cash)} · NH ${money(b.bank)}`, "location.hash='#finance/ledger'")}
      ${statTile('Quỹ chi hội', money(fundTotal()), `trong đó quỹ TNV đóng ${money(potBal('quy:tnv'))}`, "location.hash='#finance/pots'", 'ok')}
      ${statTile('Kinh phí chương trình đang giữ', money(groupTotal('ct')), 'theo từng chiến dịch', "location.hash='#finance/pots'")}
      ${statTile('Tiền giữ riêng, không phải quỹ', money(groupTotal('tg') + groupTotal('kt') + groupTotal('hoi')), `tiền tham gia ${money(groupTotal('tg'))} · khoản riêng ${money(groupTotal('kt'))} · thu hộ quỹ Hội ${money(groupTotal('hoi'))}`, "location.hash='#finance/pots'")}
      ${statTile('Thu ' + lbl, money(thu), `${inR.filter(e => e.type === 'thu').length} giao dịch · chi ${money(chi)}`, '', 'ok')}
      ${statTile('Phiếu đang chờ duyệt', pendV.length, `${money(pendV.reduce((s, x) => s + x.amount, 0))} · ${proofV.length} chờ minh chứng`, "UI.fin.status='cho_duyet';location.hash='#finance/list'", pendV.length ? 'warn' : '')}
      ${statTile('Chờ xác nhận sổ quỹ', pendE.length, money(pendE.reduce((s, e) => s + e.amount, 0)), "location.hash='#finance/ledger'", pendE.length ? 'warn' : '')}
      ${statTile('Thành viên còn phải nộp', money(owe), `${owed.filter(r => r.total > 0).length} người · quỹ, tiền tham gia, khoản thu, tiền hàng`, "location.hash='#finance/owed'", owe ? 'bad' : '')}</div>
    <div class="card"><h2>Thu và chi · ${lbl}${f.range === 'month' ? ' (theo tuần)' : ' (theo tháng)'}</h2>${vchart(G, S)}${vtable(G, S)}</div>
    <div class="grid g2">
      <div class="card"><h2>Phiếu chờ duyệt đang ở bước nào</h2>${Object.keys(bySteps).length ? `<table class="t small"><tr><th>Bước</th><th>Số phiếu</th><th>Tổng tiền</th></tr>${Object.entries(bySteps).map(([k, r]) => `<tr><td>${esc(k)}</td><td>${r.n}</td><td>${money(r.amt)}</td></tr>`).join('')}</table>
        <p class="small muted">${pendV.slice(0, 6).map(x => `<a href="#finance/${x.id}">${x.code}</a> (${money(x.amount)}, chờ ${Math.max(0, Math.round((Date.now() - (x.wf.enteredAt || x.at)) / 86400000))} ngày)`).join(' · ')}</p>` : '<p class="muted small">Không có phiếu nào đang chờ.</p>'}</div>
      <div class="card"><h2>Thu theo nguồn · ${lbl}</h2>${hbars(src.map(r => [r[0], r[1], money(r[1])]))}</div>
      <div class="card"><h2>Chi đã duyệt theo ban · ${lbl}</h2>${hbars(byBan.map(r => [r[0], r[1], money(r[1])]), 'Chưa có khoản chi nào được duyệt')}</div>
      <div class="card"><h2>Chi đã duyệt theo chiến dịch · ${lbl}</h2>${hbars(byCamp.map(r => [r[0], r[1], money(r[1]), r[2] ? '#campaigns/' + r[2] : '']), 'Chưa có khoản chi nào được duyệt')}</div></div>
    <div class="card"><h2>Khoản chi lớn nhất · ${lbl}</h2><div class="tw"><table class="t small"><tr><th>Phiếu</th><th>Lý do</th><th>Ban</th><th>Chiến dịch</th><th>Người đề xuất</th><th>Số tiền</th></tr>
      ${apChi.slice().sort((a, c) => c.amount - a.amount).slice(0, 5).map(x => `<tr><td><a href="#finance/${x.id}">${x.code}</a></td><td>${esc(x.reason)}</td><td>${esc(x.ban)}</td><td>${esc(campName(x.campaignId)) || '—'}</td><td>${esc(uname(x.creator))}</td><td><b>${money(x.amount)}</b></td></tr>`).join('') || '<tr><td colspan="6" class="muted">Chưa có</td></tr>'}</table></div></div>`;
}

// ---------- Ai đã đóng / còn nợ: gộp quỹ quý, phí sự kiện, nợ tiền hàng theo từng người ----------
const canOwed = () => seesMoney() || can('dues.confirm') || can('debt.confirm');
function owedRows() {
  return DB.users.filter(u => u.role !== 'SA' && (u.status === 'active' || DB.debts.some(d => d.uid === u.id && debtLeft(d)))).map(u => {
    const un = u.status === 'active' ? myUnpaid(u) : [], ds = debtSummary(u.id), qs = quarters().filter(q => qDue(q) && duesRequired(u, q));
    const q = un.filter(x => x.kind === 'quy'), p = un.filter(x => x.kind === 'phi'), k = un.filter(x => ['kt', 'bu'].includes(x.kind));
    const my = DB.dues.filter(d => d.uid === u.id);
    return { u, qNeed: qs.length, qPaid: qs.filter(x => duesState(u.id, x) === 'xac_nhan').length, qOwe: q.reduce((s, x) => s + x.amount, 0), pOwe: p.reduce((s, x) => s + x.amount, 0), pList: p, kOwe: k.reduce((s, x) => s + x.amount, 0), kList: k, debt: ds.left,
      pend: my.filter(d => d.status === 'cho').reduce((s, d) => s + d.amount, 0) + ds.pend,
      paid: my.filter(d => d.status === 'xac_nhan' && ((d.quarter || '').startsWith(DB.term) || (d.quarter && !qDue(d.quarter)) || d.eventId || d.colId || d.compId)).reduce((s, d) => s + d.amount, 0) + ds.paid,
      get total() { return this.qOwe + this.pOwe + this.kOwe + this.debt; } };
  });
}
UI.ow = { ban: '', only: true, q: '', level: '' };
function owedFiltered() {
  const f = UI.ow, q = f.q.toLowerCase();
  return owedRows().filter(r => (!f.ban || r.u.ban === f.ban) && (!f.level || levelOf(r.u) === f.level) && (!f.only || r.total > 0 || r.pend > 0) && (!q || (r.u.name + ' ' + (r.u.code || '')).toLowerCase().includes(q)))
    .sort((a, b) => b.total - a.total || a.u.name.localeCompare(b.u.name));
}
function owedPage() {
  const all = owedRows(), L = owedFiltered(), f = UI.ow, sum = k => L.reduce((s, r) => s + r[k], 0), canDetail = can('debt.confirm') || seesMoney();
  const remindable = L.filter(r => r.total > 0 && r.u.status === 'active').length;
  return `<div class="grid g4" style="margin-bottom:14px">
      ${statTile('Tổng còn phải thu', money(all.reduce((s, r) => s + r.total, 0)), 'quỹ quý + tiền tham gia + khoản thu + tiền hàng', '', 'bad')}
      ${statTile('Số người còn nợ', `${all.filter(r => r.total > 0).length} / ${all.length}`, 'thành viên')}
      ${statTile('Chờ Ban Tài chính xác nhận', money(all.reduce((s, r) => s + r.pend, 0)), 'đã báo đóng / báo trả', can('dues.confirm') ? "location.hash='#finance/dues/confirm'" : '', 'warn')}
      ${statTile('Đã thu trong khóa', money(all.reduce((s, r) => s + r.paid, 0)), 'từ thành viên (đã xác nhận)', '', 'ok')}</div>
    <div class="filters"><input placeholder="Tìm tên hoặc mã TNV" value="${esc(f.q)}" onchange="UI.ow.q=this.value;render()">
      <select onchange="UI.ow.ban=this.value;render()"><option value="">Mọi ban</option>${opts(BANS, f.ban)}</select>${levelSelect(f.level, 'UI.ow.level=this.value;render()')}
      <label class="chk"><input type="checkbox" ${f.only ? 'checked' : ''} onchange="UI.ow.only=this.checked;render()"> Chỉ người còn nợ / đang chờ xác nhận</label><span style="flex:1"></span>
      ${(can('dues.confirm') || can('debt.confirm')) && remindable ? `<button class="btn sm" onclick="owedRemind()">Nhắc ${remindable} người đang lọc</button>` : ''}<button class="btn sm" onclick="owedCSV()">Xuất CSV</button></div>
    <div class="tw"><table class="t"><tr><th>Thành viên</th><th>Quỹ quý</th><th>Tiền tham gia chưa đóng</th><th>Khoản thu khác</th><th>Nợ tiền hàng</th><th>Chờ xác nhận</th><th>Tổng còn phải nộp</th><th></th></tr>
    ${L.map(r => `<tr><td><span style="white-space:nowrap">${esc(who(r.u))}</span><div class="small muted">${ROLES[r.u.role]}${levelOf(r.u) === 'CTV' ? ' · CTV' : ''} · ${esc(r.u.ban)}${r.u.status !== 'active' ? ' · ' + STATUS[r.u.status][0] : ''}</div></td>
      <td>${r.qNeed ? `${r.qPaid}/${r.qNeed} quý` : '—'}${r.qOwe ? `<div class="small" style="color:var(--bad)">thiếu ${money(r.qOwe)}</div>` : ''}</td>
      <td>${r.pOwe ? `<b>${money(r.pOwe)}</b><div class="small muted">${r.pList.map(x => esc(x.label.replace('Tiền tham gia: ', ''))).join(', ')}</div>` : '—'}</td>
      <td>${r.kOwe ? `<b>${money(r.kOwe)}</b><div class="small muted">${r.kList.map(x => esc(x.label.replace('Khoản thu: ', ''))).join(', ')}</div>` : '—'}</td>
      <td>${r.debt ? `<b>${money(r.debt)}</b>` : '—'}</td><td>${r.pend ? tag(money(r.pend), 'warn') : '—'}</td>
      <td><b style="color:${r.total ? 'var(--bad)' : 'var(--ok)'}">${r.total ? money(r.total) : 'Đủ'}</b></td>
      <td>${canDetail ? `<a class="btn sm" href="#shop/debt/${r.u.id}">Chi tiết</a>` : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">Không có ai trong bộ lọc này</td></tr>'}
    ${L.length ? `<tr class="grp"><td>Tổng ${L.length} người</td><td>${money(sum('qOwe'))}</td><td>${money(sum('pOwe'))}</td><td>${money(sum('kOwe'))}</td><td>${money(sum('debt'))}</td><td>${money(sum('pend'))}</td><td>${money(L.reduce((s, r) => s + r.total, 0))}</td><td></td></tr>` : ''}</table></div>
    <p class="small muted">Quỹ quý chỉ tính cho người đã đăng ký hoạt động quý đó. "Chờ xác nhận" là khoản thành viên đã báo đóng / báo trả nhưng Ban Tài chính chưa kiểm tra, chưa trừ vào số còn nợ.</p>`;
}
function owedRemind() {
  const L = owedFiltered().filter(r => r.total > 0 && r.u.status === 'active');
  L.forEach(r => notify([r.u.id], `Nhắc: bạn còn phải nộp ${money(r.total)}${[r.qOwe && 'quỹ quý ' + money(r.qOwe), r.pOwe && 'tiền tham gia ' + money(r.pOwe), r.kOwe && 'khoản thu khác ' + money(r.kOwe), r.debt && 'tiền hàng ' + money(r.debt)].filter(Boolean).map(x => ' · ' + x).join('')}`, 'shop/debt/' + r.u.id));
  audit('Nhắc thành viên nộp tiền', `${L.length} người, tổng ${money(L.reduce((s, r) => s + r.total, 0))}`); save(); toast(`Đã nhắc ${L.length} người`);
}
function owedCSV() {
  const q = s => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const rows = [['Mã TNV', 'Họ tên', 'Ban', 'Role', 'Quỹ quý đã đóng', 'Quỹ quý cần đóng', 'Quỹ quý còn thiếu', 'Tiền tham gia còn thiếu', 'Sự kiện chưa đóng tiền tham gia', 'Khoản thu khác còn thiếu', 'Nợ tiền hàng', 'Chờ xác nhận', 'Tổng còn phải nộp']].concat(
    owedFiltered().map(r => [r.u.code, r.u.name, r.u.ban, ROLES[r.u.role], r.qPaid, r.qNeed, r.qOwe, r.pOwe, r.pList.map(x => x.label.replace('Tiền tham gia: ', '')).join('; '), r.kOwe, r.debt, r.pend, r.total]));
  download(`cong-no-thanh-vien-${DB.term}.csv`, '﻿' + rows.map(r => r.map(q).join(',')).join('\n'), 'text/csv'); audit('Xuất CSV công nợ thành viên', owedFiltered().length + ' dòng');
}

// ---------- Tổng quan đơn hàng (Hậu cần, người xem mọi đơn) ----------
UI.sd = { range: '30', camp: '', all: {} };
// Thẻ xếp hạng: mặc định 6 dòng đầu, bấm để xem tất cả
const allBtn = (k, n) => n > 6 ? `<a class="small" onclick="UI.sd.all.${k}=!UI.sd.all.${k};render()">${UI.sd.all[k] ? 'Thu gọn (6 đầu)' : `Xem tất cả (${n})`}</a>` : n ? `<span class="small muted">Đang hiện cả ${n}</span>` : '';
const canShopDash = () => canWave() || can('order.view_all');
function ordGo(f) { UI.ord = Object.assign({ mine: false, status: '', approval: '', short: false }, f); location.hash = '#shop/orders'; }
function shopDash() {
  const f = UI.sd, from = rangeFrom(f.range), live = DB.orders.filter(o => o.approval !== 'tu_choi' && termVisible(o) && (!f.camp || o.campaignId === f.camp));
  const inR = live.filter(o => o.at >= from), n = fn => live.filter(fn).length, sh = Object.entries(shortages());
  const unpaid = live.reduce((s, o) => s + (o.paid ? 0 : orderDebt(o) ? debtLeft(orderDebt(o)) : 0), 0);
  const G = buckets(f.range).map(g => ({ label: g.label, vals: [inR.filter(o => o.at >= g.from && o.at < g.to).reduce((s, o) => s + orderTotal(o), 0)] }));
  const sellers = {}; inR.forEach(o => { const k = sellerKey(o), r = sellers[k] = sellers[k] || [0, 0]; r[0] += orderTotal(o); r[1]++; });
  const prods = sumLines(inR.flatMap(o => o.items.map(i => ({ pid: i.pid, qty: i.qty })))).sort((a, b) => b.qty - a.qty);
  const lbl = RANGES_SHOP.find(r => r[0] === f.range)[1].toLowerCase(), openW = DB.waves.filter(w => w.status === 'dang_nhat');
  return `<div class="filters"><select onchange="UI.sd.range=this.value;render()">${opts(RANGES_SHOP, f.range)}</select>
      <select onchange="UI.sd.camp=this.value;render()"><option value="">Mọi chiến dịch</option>${opts(campOpts(), f.camp)}</select><span class="small muted">Bấm vào ô số để mở danh sách đơn đã lọc sẵn.</span></div>
    ${sh.length ? `<div class="note warn"><b>Cần nhập thêm hàng:</b> ${sh.map(([pid, r]) => `${r.qty} ${esc(pname(pid))} (${r.orders.length} đơn)`).join(', ')}. ${can('inventory.manage') ? '<a href="#shop/lots">Nhập lô hàng</a>' : ''}</div>` : ''}
    <div class="grid g4" style="margin-bottom:14px">
      ${statTile('Chờ duyệt', n(o => o.approval === 'cho_duyet'), `${n(o => o.approval === 'tra_lai')} đơn bị trả lại chờ người bán sửa`, "ordGo({approval:'cho_duyet'})", n(o => o.approval === 'cho_duyet') ? 'warn' : '')}
      ${statTile('Chờ nhặt & đóng gói', n(o => o.approval === 'da_duyet' && o.status === 'cho_nhat'), `${n(o => orderShort(o).length)} đơn thiếu hàng · ${waveEligible().length} chưa vào đợt · ${openW.length} đợt đang nhặt`, "ordGo({approval:'da_duyet',status:'cho_nhat'})")}
      ${statTile('Đã đóng gói, chờ TNV lấy', n(o => o.status === 'cho_lay'), 'đã báo TNV đến lấy', "ordGo({status:'cho_lay'})")}
      ${statTile('Chờ xác nhận bàn giao', n(o => o.status === 'cho_xn'), 'một bên đã báo, chờ bên kia', "ordGo({status:'cho_xn'})", n(o => o.status === 'cho_xn') ? 'warn' : '')}
      ${statTile('Chưa thống nhất', n(o => o.status === 'tranh_chap'), 'bị từ chối bàn giao, Hậu cần cần mở lại', "ordGo({status:'tranh_chap'})", n(o => o.status === 'tranh_chap') ? 'bad' : '')}
      ${statTile('TNV đang giữ hàng', n(o => o.status === 'da_nhan'), 'đã nhận từ kho, chưa giao khách', "ordGo({status:'da_nhan'})")}
      ${statTile('Đã giao khách · ' + lbl, inR.filter(o => o.status === 'da_giao').length, `${n(o => o.status === 'da_giao')} đơn cả khóa`, "ordGo({status:'da_giao'})", 'ok')}
      ${statTile('Doanh số · ' + lbl, money(inR.reduce((s, o) => s + orderTotal(o), 0)), `${inR.length} đơn · TNV còn nợ ${money(unpaid)}`, "location.hash='#shop/profit'")}</div>
    <div class="card"><h2>Doanh số · ${lbl}</h2>${vchart(G, [{ name: 'Doanh số', cls: 's1' }])}${vtable(G, [{ name: 'Doanh số', cls: 's1' }])}</div>
    <div class="grid g2">
      <div class="card"><div class="row between"><h2 style="margin:0">Người bán nhiều nhất · ${lbl}</h2>${allBtn('sellers', Object.keys(sellers).length)}</div>${hbars(Object.entries(sellers).sort((a, b) => b[1][0] - a[1][0]).slice(0, UI.sd.all.sellers ? 999 : 6).map(([uid, r]) => [uid === '#ss' ? 'Gây quỹ tập thể' : uname(uid), r[0], `${money(r[0])} · ${r[1]} đơn`]))}</div>
      <div class="card"><div class="row between"><h2 style="margin:0">Sản phẩm bán chạy · ${lbl}</h2>${allBtn('prods', prods.length)}</div>${hbars(prods.slice(0, UI.sd.all.prods ? 999 : 6).map(l => [pname(l.pid), l.qty, l.qty + ' cái']))}</div></div>`;
}
