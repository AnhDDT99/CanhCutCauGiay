// ===== Quỹ & các túi tiền =====
// Tổng tiền mặt + ngân hàng được chia thành các "túi" để biết tiền đó là của ai, dùng vào việc gì:
//   quy:<nguồn>  Quỹ chi hội, tách theo nguồn hình thành (quỹ TNV đóng theo quý, tài trợ chung, bán hàng, dư chuyển về…)
//   tg:<sự kiện> Tiền tham gia của TNV (cả thành viên lẫn TNV ngoài) — tách hẳn, chỉ dùng cho ăn uống, đi lại, sinh hoạt TNV
//   ct:<chiến dịch> Kinh phí tổ chức chương trình
//   kt:<khoản thu> Khoản thu khác do Ban Tài chính tạo và chọn giữ riêng (không cộng vào quỹ)
// Mỗi giao dịch sổ quỹ thuộc một túi (e.pot, hoặc suy ra theo nguồn / chiến dịch). Chuyển / cấp tiền giữa hai túi là bút toán nội bộ
// (DB.transfers): không đổi tổng tiền, luôn ghi rõ từ túi nào sang túi nào, bao nhiêu, lý do, ai làm.
const FUND_SUBS = {
  tnv: 'Quỹ thành viên (TNV đóng theo quý)', tai_tro: 'Ủng hộ / tài trợ chung', ban_hang: 'Bán hàng (tiền bán − tiền nhập hàng)',
  du_ct: 'Dư kinh phí chương trình chuyển về', du_tg: 'Dư tiền tham gia của TNV sung quỹ', kt: 'Khoản thu khác cộng vào quỹ',
  khac: 'Thu khác của chi hội', dau_ky: 'Số dư chuyển từ khóa trước'
};
const POT_GROUPS = { quy: 'Quỹ chi hội', tg: 'Tiền tham gia của TNV', ct: 'Kinh phí chương trình', kt: 'Khoản thu giữ riêng' };
const colName = id => ((DB.collections || []).find(c => c.id === id) || {}).name || '?';
const potGroup = p => String(p).split(':')[0];
function potName(p, short) {
  const [g, k] = String(p).split(':');
  const n = g === 'quy' ? FUND_SUBS[k] || k : g === 'ct' ? campName(k) : g === 'tg' ? evName(k) : g === 'kt' ? colName(k) : p;
  return short ? n : `${POT_GROUPS[g] || ''} · ${n}`;
}
// Túi của một giao dịch: đã chọn thì theo đó, chưa chọn thì suy ra (dữ liệu cũ, giao dịch tự sinh)
function potOfEntry(e) {
  if (e.pot) return e.pot;
  if (e.type === 'thu') {
    if (e.source === 'tnv') return e.eventId ? 'tg:' + e.eventId : 'quy:tnv';
    if (e.source === 'ban_hang') return 'quy:ban_hang';
    if (e.campaignId) return 'ct:' + e.campaignId;
    return e.source === 'tai_tro' ? 'quy:tai_tro' : 'quy:khac';
  }
  return e.campaignId ? 'ct:' + e.campaignId : 'quy:khac';
}
const canTransfer = () => can('fund.confirm');
// Mọi biến động tiền theo túi (chỉ giao dịch đã xác nhận)
function potMoves() {
  const o = DB.ledger.opening, M = [{ pot: 'quy:dau_ky', amt: o.cash + o.bank, at: 0, kind: 'dau_ky', desc: 'Số dư tiền mặt + ngân hàng đầu khóa' }];
  DB.ledger.entries.filter(e => e.status === 'xac_nhan').forEach(e => M.push({ pot: potOfEntry(e), amt: e.type === 'thu' ? e.amount : -e.amount, at: e.at, kind: e.type, desc: e.desc, e }));
  (DB.transfers || []).forEach(t => { M.push({ pot: t.from, amt: -t.amount, at: t.at, kind: 'ra', t }); M.push({ pot: t.to, amt: t.amount, at: t.at, kind: 'vao', t }); });
  return M;
}
const Z = () => ({ thu: 0, chi: 0, vao: 0, ra: 0, bal: 0 });
function potStats() {
  const S = {};
  potMoves().forEach(m => { const s = S[m.pot] = S[m.pot] || Z(); s.bal += m.amt; if (m.kind === 'thu' || m.kind === 'dau_ky') s.thu += m.amt; else if (m.kind === 'chi') s.chi -= m.amt; else if (m.kind === 'vao') s.vao += m.amt; else s.ra -= m.amt; });
  return S;
}
const potBal = (p, S = potStats()) => (S[p] || Z()).bal;
const sumStats = L => L.reduce((a, s) => { Object.keys(a).forEach(k => a[k] += s[k]); return a; }, Z());
const fundTotal = (S = potStats()) => Object.keys(FUND_SUBS).reduce((a, k) => a + potBal('quy:' + k, S), 0);
const groupTotal = (g, S = potStats()) => Object.entries(S).filter(([p]) => potGroup(p) === g).reduce((a, [, s]) => a + s.bal, 0);
function allPots() {
  const L = Object.keys(FUND_SUBS).map(k => 'quy:' + k)
    .concat(DB.events.filter(e => e.fee > 0 && termVisible(e)).map(e => 'tg:' + e.id))
    .concat(DB.campaigns.filter(c => c.term === DB.term).map(c => 'ct:' + c.id))
    .concat((DB.collections || []).filter(c => !c.toFund).map(c => 'kt:' + c.id));
  Object.keys(potStats()).forEach(p => { if (!L.includes(p)) L.push(p); });
  return L;
}
// Ô chọn túi, chia nhóm; người xem được tiền thấy số dư từng túi
function potOpts(val, auto) {
  const S = potStats(), g = {}; allPots().forEach(p => (g[potGroup(p)] = g[potGroup(p)] || []).push(p));
  return (auto ? `<option value="">${esc(auto)}</option>` : '') + Object.entries(POT_GROUPS).filter(([k]) => g[k]).map(([k, n]) => `<optgroup label="${n}">${g[k].map(p => `<option value="${p}" ${p === val ? 'selected' : ''}>${esc(potName(p, true))}${seesMoney() ? ' · còn ' + money(potBal(p, S)) : ''}</option>`).join('')}</optgroup>`).join('');
}

// ---------- Chuyển / cấp tiền giữa các túi ----------
function transferForm(from = '', to = '', amount = '', note = '') {
  if (!canTransfer()) return toast('Cần quyền "Ghi và xác nhận giao dịch sổ quỹ"');
  modal('Chuyển / cấp tiền giữa các túi', `<p class="small muted">Chuyển nội bộ không làm đổi tổng tiền mặt + ngân hàng, chỉ ghi lại tiền chuyển từ túi nào sang túi nào. Ví dụ: Quỹ chi hội cấp cho chương trình, chương trình còn dư chuyển về quỹ, tiền tham gia của TNV còn dư sung quỹ.</p>
    <div class="grid g2"><div><label>Từ túi (nguồn)</label><select id="tf_from" onchange="tfHint()">${potOpts(from, '— chọn túi nguồn —')}</select></div>
    <div><label>Sang túi (đích)</label><select id="tf_to" onchange="tfHint()">${potOpts(to, '— chọn túi đích —')}</select></div></div>
    <div class="grid g2"><div><label>Số tiền (đ)</label><input id="tf_amt" type="number" min="1000" step="1000" value="${amount === '' ? '' : Math.round(amount)}" oninput="tfHint()"></div>
    <div><label>Lý do (bắt buộc)</label><input id="tf_note" value="${esc(note)}" placeholder="VD: Quỹ cấp kinh phí in băng rôn"></div></div><div id="tf_hint" class="note small"></div>`,
    [{ label: 'Chuyển tiền', run() {
      const f = v('tf_from'), t = v('tf_to'), a = Number(v('tf_amt'));
      if (!f || !t) { toast('Chọn túi nguồn và túi đích'); return false; }
      if (f === t) { toast('Túi nguồn và túi đích phải khác nhau'); return false; }
      if (!(a > 0)) { toast('Nhập số tiền'); return false; }
      if (!v('tf_note')) { toast('Nhập lý do'); return false; }
      if (a > potBal(f)) { toast(`Túi nguồn chỉ còn ${money(potBal(f))}`); return false; }
      const x = { id: nid('tf'), code: genCode(CODE.transfer, DB.transfers), from: f, to: t, amount: a, note: v('tf_note'), uid: ME.id, at: Date.now() };
      DB.transfers.push(x);
      audit('Chuyển / cấp tiền giữa các túi', `${x.code}: ${potName(f)} → ${potName(t)} · ${money(a)} · ${x.note}`);
      notify(DB.users.filter(u => u.status === 'active' && seesMoney(u)).map(u => u.id), `${who(ME)} chuyển ${money(a)} từ "${potName(f)}" sang "${potName(t)}": ${x.note}`, 'finance/pots');
      toast(`Đã chuyển ${money(a)} (${x.code})`);
    } }]);
  tfHint();
}
function tfHint() {
  const el = document.getElementById('tf_hint'); if (!el) return;
  const f = v('tf_from'), t = v('tf_to'), a = Number(v('tf_amt')) || 0, S = potStats();
  el.innerHTML = f && t ? `<b>${esc(potName(f))}</b>: ${money(potBal(f, S))} → còn <b>${money(potBal(f, S) - a)}</b><br><b>${esc(potName(t))}</b>: ${money(potBal(t, S))} → thành <b>${money(potBal(t, S) + a)}</b>${a > potBal(f, S) ? '<br><span style="color:var(--bad)">Túi nguồn không đủ tiền.</span>' : ''}`
    : 'Chọn túi nguồn và túi đích để xem số dư trước và sau khi chuyển.';
}

// ---------- Trang "Quỹ & các túi tiền" ----------
// Số người đã đóng tiền tham gia một sự kiện, tách thành viên / TNV ngoài
function feePayers(eid) { const ds = DB.dues.filter(d => d.eventId === eid && d.status === 'xac_nhan'); return { all: ds.length, guest: ds.filter(d => isGuest(d.uid)).length }; }
function potTable(rows, sumLabel, opt = {}) {
  const S = opt.S, T = sumStats(rows.map(r => S[r.p] || Z())), bt = canTransfer();
  const cell = (n, sign) => n ? (sign || '') + money(n) : '<span class="muted">—</span>';
  return `<div class="tw"><table class="t"><tr><th>${opt.head || 'Túi'}</th><th>Thu vào</th><th>Đã chi</th><th>Nhận chuyển / cấp</th><th>Chuyển / cấp đi</th><th>Còn lại</th>${bt ? '<th></th>' : ''}</tr>
    ${rows.map(r => { const s = S[r.p] || Z(); return `<tr ${r.hl ? 'style="background:#f5f9ff"' : ''}><td style="min-width:190px"><a href="#finance/pot/${r.p}">${r.hl ? '<b>' + esc(potName(r.p, true)) + '</b>' : esc(potName(r.p, true))}</a>${r.extra ? `<div class="small muted">${r.extra}</div>` : ''}</td>
      <td>${cell(s.thu)}</td><td>${cell(s.chi)}</td><td>${cell(s.vao, '+')}</td><td>${cell(s.ra, '−')}</td><td><b style="color:${s.bal < 0 ? 'var(--bad)' : 'var(--text)'}">${money(s.bal)}</b>${s.bal < 0 ? `<div class="small" style="color:var(--bad)">Âm, cần cấp thêm</div>` : ''}</td>
      ${bt ? `<td><div class="row" style="gap:6px">${(r.btns || []).join('')}</div></td>` : ''}</tr>`; }).join('') || `<tr><td colspan="7" class="muted">Chưa có</td></tr>`}
    ${rows.length > 1 ? `<tr class="grp"><td>${sumLabel}</td><td>${money(T.thu)}</td><td>${money(T.chi)}</td><td>${money(T.vao)}</td><td>${money(T.ra)}</td><td>${money(T.bal)}</td>${bt ? '<td></td>' : ''}</tr>` : ''}</table></div>`;
}
const tfBtn = (label, from, to, amt, note) => `<button class="btn sm" onclick="transferForm('${from}','${to}',${amt === '' ? "''" : Math.round(amt)},'${esc(note).replace(/'/g, '&#39;')}')">${label}</button>`;
function finPots() {
  const S = potStats(), b = ledgerBalance(), all = Object.values(S).reduce((a, s) => a + s.bal, 0), cash = b.cash + b.bank, bal = p => potBal(p, S);
  const fund = Object.keys(FUND_SUBS).map(k => ({ p: 'quy:' + k, hl: k === 'tnv', btns: bal('quy:' + k) > 0 ? [tfBtn('Cấp / chuyển', 'quy:' + k, '', '', '')] : [] }));
  const camps = DB.campaigns.filter(c => c.term === DB.term);
  const tgEv = allPots().filter(p => potGroup(p) === 'tg').map(p => evt(p.slice(3))).filter(Boolean);
  const tgRows = tgEv.map(e => { const p = 'tg:' + e.id, n = feePayers(e.id), x = bal(p);
    return { p, extra: `${esc(campName(e.campaignId))} · ${money(e.fee)}/người · ${n.all} người đã đóng${n.guest ? ` (${n.all - n.guest} thành viên, ${n.guest} TNV ngoài)` : ''}`,
      btns: x > 0 ? [tfBtn('Sung quỹ', p, 'quy:du_tg', x, 'Sung quỹ phần dư tiền tham gia ' + e.name), tfBtn('Bù sang kinh phí CT', p, 'ct:' + e.campaignId, x, 'Bù kinh phí chương trình từ tiền tham gia ' + e.name)] : x < 0 ? [tfBtn('Bù thiếu', '', p, -x, 'Bù thiếu tiền tham gia ' + e.name)] : [] }; });
  const ctRows = camps.map(c => { const p = 'ct:' + c.id, x = bal(p);
    return { p, extra: c.code, btns: [x > 0 ? tfBtn('Chuyển dư về quỹ', p, 'quy:du_ct', x, 'Chuyển dư kinh phí ' + c.name + ' về quỹ') : '', tfBtn(x < 0 ? 'Bù thiếu' : 'Cấp thêm', '', p, x < 0 ? -x : '', 'Cấp kinh phí cho ' + c.name)] }; });
  const ktRows = allPots().filter(p => potGroup(p) === 'kt').map(p => { const c = DB.collections.find(x => x.id === p.slice(3)) || {}, x = bal(p);
    return { p, extra: `${money(c.amount || 0)}/người · không cộng vào quỹ`, btns: x > 0 ? [tfBtn('Sung quỹ', p, 'quy:kt', x, 'Sung quỹ phần dư ' + (c.name || ''))] : x < 0 ? [tfBtn('Lấy quỹ bù', '', p, -x, 'Quỹ bù thiếu ' + (c.name || ''))] : [] }; });
  const T = (DB.transfers || []).slice().sort((a, c) => c.at - a.at);
  return `<div class="row between" style="margin-bottom:12px"><p class="small muted" style="margin:0;max-width:760px">Tổng tiền mặt + ngân hàng được chia thành các túi. Tiền tham gia của TNV (cả TNV ngoài) tách hẳn khỏi kinh phí chương trình và khỏi quỹ; thừa / thiếu thì Ban Tài chính chuyển qua lại, mỗi lần chuyển đều ghi từ đâu sang đâu.</p>
      ${canTransfer() ? `<button class="btn pri" onclick="transferForm()">${icon('plus', 15)} Chuyển / cấp tiền</button>` : ''}</div>
    <div class="grid g4" style="margin-bottom:14px">${statTile('Quỹ chi hội', money(fundTotal(S)), `trong đó quỹ TNV đóng ${money(bal('quy:tnv'))}`, '', 'ok')}${statTile('Tiền tham gia của TNV đang giữ', money(groupTotal('tg', S)), tgEv.length + ' sự kiện')}
      ${statTile('Kinh phí chương trình đang giữ', money(groupTotal('ct', S)), camps.length + ' chiến dịch')}${statTile('Khoản thu giữ riêng', money(groupTotal('kt', S)), ktRows.length + ' khoản')}</div>
    <div class="card"><h2>1. Quỹ chi hội · theo nguồn hình thành</h2>${potTable(fund, 'Tổng quỹ chi hội', { S, head: 'Nguồn' })}</div>
    <div class="card"><h2>2. Tiền tham gia của TNV · tách riêng theo sự kiện</h2><p class="small muted">Tiền TNV (thành viên và TNV ngoài) đóng khi tham gia chương trình, chỉ dùng cho ăn uống, đi lại, sinh hoạt của TNV. Không phải kinh phí tổ chức, không phải quỹ.</p>${potTable(tgRows, 'Tổng tiền tham gia', { S, head: 'Sự kiện' })}</div>
    <div class="card"><h2>3. Kinh phí chương trình · theo chiến dịch</h2>${potTable(ctRows, 'Tổng kinh phí chương trình', { S, head: 'Chiến dịch' })}</div>
    ${ktRows.length ? `<div class="card"><h2>4. Khoản thu khác giữ riêng</h2>${potTable(ktRows, 'Tổng khoản giữ riêng', { S, head: 'Khoản thu' })}</div>` : ''}
    <div class="note ${all === cash ? '' : 'warn'} small">Cộng tất cả các túi: <b>${money(all)}</b> · Tiền mặt + ngân hàng theo sổ quỹ: <b>${money(cash)}</b> · ${all === cash ? tag('Khớp', 'ok') : tag('Lệch ' + money(all - cash), 'bad')}</div>
    <div class="card"><h2>Lịch sử chuyển / cấp tiền (${T.length})</h2><div class="tw"><table class="t small"><tr><th>Mã</th><th>Lúc</th><th>Từ túi</th><th></th><th>Sang túi</th><th>Số tiền</th><th>Lý do</th><th>Người làm</th></tr>
      ${T.map(t => `<tr><td style="white-space:nowrap">${t.code}</td><td>${fdt(t.at)}</td><td><a href="#finance/pot/${t.from}">${esc(potName(t.from))}</a></td><td>→</td><td><a href="#finance/pot/${t.to}">${esc(potName(t.to))}</a></td><td><b>${money(t.amount)}</b></td><td>${esc(t.note)}</td><td>${esc(uname(t.uid))}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">Chưa có lần chuyển nào</td></tr>'}</table></div></div>`;
}
// Chi tiết một túi: mọi khoản vào / ra
function potDetail(p) {
  const S = potStats(), s = S[p] || Z(), M = potMoves().filter(m => m.pot === p).sort((a, b) => b.at - a.at), pend = DB.ledger.entries.filter(e => e.status === 'cho' && potOfEntry(e) === p);
  const kind = m => m.kind === 'thu' ? tag('Thu', 'ok') : m.kind === 'chi' ? tag('Chi', 'bad') : m.kind === 'dau_ky' ? tag('Đầu khóa') : m.kind === 'vao' ? tag('Nhận từ: ' + potName(m.t.from), 'pri') : tag('Chuyển sang: ' + potName(m.t.to), 'warn');
  return `<a href="#finance/pots">← Quỹ & các túi tiền</a><div class="row between" style="margin-top:8px"><div><div class="small muted">${POT_GROUPS[potGroup(p)] || ''}</div><h1 style="margin:2px 0">${esc(potName(p, true))}</h1></div>${canTransfer() ? `<div class="row">${tfBtn('Chuyển tiền đi', p, '', '', '')}${tfBtn('Cấp tiền vào', '', p, '', '')}</div>` : ''}</div>
    <div class="grid g4" style="margin:14px 0">${statTile('Thu vào', money(s.thu))}${statTile('Đã chi', money(s.chi))}${statTile('Nhận chuyển / chuyển đi', `+${money(s.vao)} / −${money(s.ra)}`)}${statTile('Còn lại', money(s.bal), '', '', s.bal < 0 ? 'bad' : 'ok')}</div>
    ${pend.length ? `<div class="note warn small">${pend.length} giao dịch chờ xác nhận sổ quỹ (${money(pend.reduce((a, e) => a + e.amount, 0))}) chưa tính vào túi này.</div>` : ''}
    <div class="tw"><table class="t"><tr><th>Lúc</th><th>Loại</th><th>Diễn giải</th><th>Số tiền</th><th>Người làm</th></tr>
    ${M.map(m => `<tr><td class="small">${m.at ? fdt(m.at) : 'Đầu khóa'}</td><td>${kind(m)}</td><td class="small">${esc(m.t ? `${m.t.code} · ${m.t.note}` : m.desc || '')}</td><td><b style="color:${m.amt < 0 ? 'var(--bad)' : 'var(--ok)'}">${m.amt < 0 ? '−' : '+'}${money(Math.abs(m.amt))}</b></td><td class="small">${m.t ? esc(uname(m.t.uid)) : ''}</td></tr>`).join('') || '<tr><td colspan="5" class="muted">Chưa có biến động</td></tr>'}</table></div>`;
}

// ---------- Tài chính của một chiến dịch: hai túi tách riêng ----------
function campFinance(cid) {
  const S = potStats(), ct = S['ct:' + cid] || Z();
  const tg = DB.events.filter(e => e.campaignId === cid && (e.fee > 0 || S['tg:' + e.id])).map(e => ({ e, s: S['tg:' + e.id] || Z(), n: feePayers(e.id) }));
  const tgSum = sumStats(tg.map(x => x.s));
  const src = {}; DB.ledger.entries.filter(e => e.status === 'xac_nhan' && e.type === 'thu' && potOfEntry(e) === 'ct:' + cid).forEach(e => src[e.source || 'khac'] = (src[e.source || 'khac'] || 0) + e.amount);
  const sold = DB.orders.filter(o => (o.campaignId || '') === cid && o.approval === 'da_duyet' && orderSettled(o) && !orderShort(o).length);
  const rev = sold.reduce((s, o) => s + orderTotal(o), 0), cost = sold.reduce((s, o) => s + o.items.reduce((a, i) => a + (i.cost || 0), 0), 0);
  return { ct, tg, tgSum, src, rev, cost, profit: rev - cost };
}
function campFinanceHtml(c) {
  const f = campFinance(c.id), bt = canTransfer(), r = (k, v, col) => `<tr><td>${k}</td><td style="text-align:right${col ? ';color:var(--' + col + ')' : ''}"><b>${v}</b></td></tr>`;
  return `<h3 style="margin:4px 0 6px">Kinh phí chương trình</h3><table class="t small" style="margin-bottom:6px">
      ${Object.entries(f.src).map(([k, a]) => r('Thu · ' + (SOURCES[k] || k), money(a), 'ok')).join('') || r('Thu', money(0))}
      ${r('Nhận cấp / chuyển vào', '+' + money(f.ct.vao))}${r('Đã chi', '−' + money(f.ct.chi), 'bad')}${r('Chuyển đi (về quỹ / sang túi khác)', '−' + money(f.ct.ra))}${r('Còn lại', money(f.ct.bal), f.ct.bal < 0 ? 'bad' : '')}</table>
    ${bt ? `<div class="row" style="gap:6px;margin-bottom:10px">${f.ct.bal > 0 ? tfBtn('Chuyển dư về quỹ', 'ct:' + c.id, 'quy:du_ct', f.ct.bal, 'Quyết toán: chuyển dư kinh phí ' + c.name + ' về quỹ') : ''}${tfBtn(f.ct.bal < 0 ? 'Lấy quỹ bù thiếu' : 'Cấp thêm kinh phí', '', 'ct:' + c.id, f.ct.bal < 0 ? -f.ct.bal : '', 'Cấp kinh phí cho ' + c.name)}</div>` : ''}
    <h3 style="margin:12px 0 6px">Tiền tham gia của TNV <span class="small muted">(tách riêng: ăn uống, đi lại, sinh hoạt TNV)</span></h3>
    ${f.tg.length ? `<div class="tw"><table class="t small"><tr><th>Sự kiện</th><th>Thu</th><th>Chi</th><th>Chuyển ±</th><th>Còn</th></tr>${f.tg.map(x => `<tr><td><a href="#events/${x.e.id}">${esc(x.e.name)}</a><div class="muted">${x.n.all} người đã đóng${x.n.guest ? ` · ${x.n.guest} TNV ngoài` : ''}</div>
      ${bt && x.s.bal > 0 ? `<div class="row" style="gap:6px;margin-top:4px">${tfBtn('Sung quỹ', 'tg:' + x.e.id, 'quy:du_tg', x.s.bal, 'Sung quỹ phần dư tiền tham gia ' + x.e.name)}${tfBtn('Bù sang kinh phí CT', 'tg:' + x.e.id, 'ct:' + c.id, x.s.bal, 'Bù kinh phí chương trình từ tiền tham gia ' + x.e.name)}</div>` : ''}
      ${bt && x.s.bal < 0 ? `<div style="margin-top:4px">${tfBtn('Bù thiếu', '', 'tg:' + x.e.id, -x.s.bal, 'Bù thiếu tiền tham gia ' + x.e.name)}</div>` : ''}</td>
      <td>${money(x.s.thu)}</td><td>${money(x.s.chi)}</td><td>${money(x.s.vao - x.s.ra)}</td><td><b>${money(x.s.bal)}</b></td></tr>`).join('')}</table></div>` : '<p class="small muted">Chương trình chưa có sự kiện thu tiền tham gia.</p>'}
    ${f.rev ? `<p class="small muted" style="margin-top:8px">Lãi bán hàng gắn chiến dịch: <b>${money(f.profit)}</b> (doanh thu ${money(f.rev)} − giá nhập ${money(f.cost)}). Tiền bán hàng nằm trong Quỹ chi hội · Bán hàng; muốn dùng cho chương trình thì chuyển sang.</p>` : ''}
    ${c.fundGoal ? `<p class="small">Mục tiêu gây quỹ: <b>${money(c.fundGoal)}</b> · đạt <b>${Math.round((f.ct.thu + f.ct.vao) / c.fundGoal * 100)}%</b> (thu + được cấp)</p><div class="quota"><div style="width:${Math.min(100, (f.ct.thu + f.ct.vao) / c.fundGoal * 100)}%;background:var(--pri)"></div></div>` : ''}
    <p class="small muted">Chỉ người được xem tiền thấy mục này.</p>`;
}
UI.rep = { ban: '', mode: 'camp' };
function finReport() {
  const mode = UI.rep.mode, ban = UI.rep.ban;
  const head = `<div class="filters"><select onchange="UI.rep.mode=this.value;render()">${opts([['camp', 'Tổng kết theo chương trình (cả khóa)'], ['ban', 'Chi theo ban']], mode)}</select>
    ${mode === 'ban' ? `<select onchange="UI.rep.ban=this.value;render()"><option value="">Mọi ban</option>${opts(BANS, ban)}</select>` : ''}</div>`;
  if (mode === 'camp') {
    const rows = DB.campaigns.filter(c => c.term === DB.term).map(c => [c, campFinance(c.id)]);
    const tot = rows.reduce((t, [, f]) => { ['thu', 'vao', 'chi', 'ra', 'bal'].forEach(k => { t.ct[k] += f.ct[k]; t.tg[k] += f.tgSum[k]; }); t.profit += f.profit; return t; }, { ct: Z(), tg: Z(), profit: 0 });
    const S = potStats();
    return head + `<p class="small muted">Mỗi chương trình tách 2 phần: <b>kinh phí tổ chức chương trình</b> và <b>tiền tham gia của TNV</b> (ăn uống, đi lại, sinh hoạt). Quỹ chi hội xem ở tab "Quỹ & các túi tiền".</p>
      <div class="tw"><table class="t"><tr><th rowspan="2">Chương trình</th><th colspan="5" class="c">Kinh phí chương trình</th><th colspan="4" class="c">Tiền tham gia của TNV</th><th rowspan="2">Lãi bán hàng (tham khảo)</th></tr>
      <tr><th>Thu</th><th>Được cấp / nhận</th><th>Chi</th><th>Chuyển đi</th><th>Còn</th><th>Thu</th><th>Chi</th><th>Chuyển ±</th><th>Còn</th></tr>
      ${rows.map(([c, f]) => `<tr><td><a href="#campaigns/${c.id}">${esc(c.name)}</a><div class="small muted">${c.code}</div></td><td>${money(f.ct.thu)}</td><td>${money(f.ct.vao)}</td><td>${money(f.ct.chi)}</td><td>${money(f.ct.ra)}</td><td><b>${money(f.ct.bal)}</b></td>
        <td>${money(f.tgSum.thu)}</td><td>${money(f.tgSum.chi)}</td><td>${money(f.tgSum.vao - f.tgSum.ra)}</td><td><b>${money(f.tgSum.bal)}</b></td><td>${money(f.profit)}</td></tr>`).join('')}
      <tr class="grp"><td>Cả khóa ${esc(DB.term)}</td><td>${money(tot.ct.thu)}</td><td>${money(tot.ct.vao)}</td><td>${money(tot.ct.chi)}</td><td>${money(tot.ct.ra)}</td><td>${money(tot.ct.bal)}</td><td>${money(tot.tg.thu)}</td><td>${money(tot.tg.chi)}</td><td>${money(tot.tg.vao - tot.tg.ra)}</td><td>${money(tot.tg.bal)}</td><td>${money(tot.profit)}</td></tr></table></div>
      <div class="grid g3" style="margin-top:14px">${statTile('Quỹ chi hội', money(fundTotal(S)), `quỹ TNV đóng ${money(potBal('quy:tnv', S))}`, "location.hash='#finance/pots'")}${statTile('Kinh phí chương trình còn', money(tot.ct.bal))}${statTile('Tiền tham gia TNV còn', money(tot.tg.bal))}</div>`;
  }
  const ok = DB.vouchers.filter(x => x.term === DB.term && vApproved(x) && (!ban || x.ban === ban));
  const byBan = BANS.map(b => [b, ok.filter(x => x.ban === b && x.type === 'chi').reduce((s, x) => s + x.amount, 0)]).filter(r => r[1] > 0 || !ban);
  const max = Math.max(1, ...byBan.map(r => r[1]));
  return head + `<div class="card"><h2>Chi đã duyệt theo ban · khóa ${esc(DB.term)}</h2>${byBan.map(([b, a]) => `<div class="barrow"><span>${esc(b)}</span><div><div class="bar" style="width:${a / max * 100}%"></div></div><b style="text-align:right">${money(a)}</b></div>`).join('')}</div>`;
}

// ---------- Khoản thu khác do Ban Tài chính tạo ----------
// Mỗi khoản: số tiền mỗi người, danh sách người phải đóng (chọn nhanh theo cả chi hội / ban / người đăng ký sự kiện rồi tick bớt, thêm từng người),
// hạn, cộng vào quỹ hay giữ riêng, mã QR chuyển khoản. Tạo xong gửi thông báo đến đúng những người đó.
// TNV đóng rồi báo như quỹ quý; Ban Tài chính xác nhận hoặc ghi nhận trực tiếp người nộp tiền mặt.
const colMembers = () => DB.users.filter(u => u.status === 'active' && u.role !== 'SA');
// target 'all' / 'ban' là kiểu cũ (tính lại theo danh sách hiện tại); khoản tạo mới lưu danh sách người cố định (uids)
const colTargets = c => colMembers().filter(u => c.target === 'all' || (c.target === 'ban' && u.ban === c.ban) || (c.target !== 'all' && c.target !== 'ban' && (c.uids || []).includes(u.id)));
const colScope = c => c.scopeDesc || (c.target === 'all' ? 'Tất cả thành viên đang hoạt động' : c.target === 'ban' ? c.ban : 'Chọn từng người');
const colOf = (uid, cid) => latest(DB.dues.filter(d => d.uid === uid && d.colId === cid));
const colState = (uid, cid) => { const d = colOf(uid, cid); return d ? d.status : 'none'; };
const openCols = () => (DB.collections || []).filter(c => c.status === 'open' && c.term === DB.term);
const colPot = c => c.toFund ? 'quy:kt' : 'kt:' + c.id;
UI.kt = { open: '' };
function duesKt() {
  const L = (DB.collections || []).filter(c => c.term === DB.term).sort((a, b) => b.at - a.at), mng = can('dues.confirm');
  return `<div class="row between" style="margin-bottom:10px"><p class="small muted" style="margin:0;max-width:720px">Các khoản Ban Tài chính tự tạo, ví dụ tiền thuê xe, ăn uống, sinh nhật TNV. Chọn ai phải đóng (cả chi hội, theo ban, theo người đăng ký sự kiện hoặc tick từng người), gắn mã QR chuyển khoản; tạo xong hệ thống gửi thông báo đến đúng những người đó. Mỗi khoản chọn <b>cộng vào Quỹ chi hội</b> hoặc <b>giữ riêng</b>.</p>
      ${mng ? `<div class="row"><button class="btn" onclick="qrConfigModal()">Mã QR chung${DB.config.qr ? '' : ' (chưa có)'}</button><button class="btn pri" onclick="collectionForm()">${icon('plus', 15)} Tạo khoản thu</button></div>` : ''}</div>
    ${L.map(c => { const T = colTargets(c), st = T.map(u => colState(u.id, c.id)), got = DB.dues.filter(d => d.colId === c.id && d.status === 'xac_nhan').reduce((s, d) => s + d.amount, 0), open = UI.kt.open === c.id, q = qrInfo('kt', c.id);
      return `<div class="card"><div class="row between"><div><h2 style="margin:0">${esc(c.name)} <span class="small muted">${c.code}</span></h2>
        <div class="small muted" style="margin-top:4px">${money(c.amount)}/người · ${esc(colScope(c))} (${T.length} người) · hạn ${fd(c.deadline)}${c.campaignId ? ' · ' + esc(campName(c.campaignId)) : ''} · tạo bởi ${esc(uname(c.creator))}</div></div>
        <div class="row">${c.toFund ? tag('Cộng vào quỹ', 'ok') : tag('Giữ riêng', 'pri')} ${q ? `<a onclick="qrShow('kt','${c.id}')">${tag('Có mã QR', 'pri')}</a>` : tag('Không gắn QR')} ${c.status === 'open' ? tag('Đang thu', 'warn') : tag('Đã đóng')}</div></div>
        ${c.note ? `<p class="small">${esc(c.note)}</p>` : ''}
        <div class="row" style="margin-top:8px;gap:16px"><span class="small">Đã đóng <b>${st.filter(x => x === 'xac_nhan').length}/${T.length}</b> · chờ kiểm tra ${st.filter(x => x === 'cho').length} · chưa đóng ${st.filter(unpaid).length}</span><span class="small">Đã thu <b>${money(got)}</b>${seesMoney() ? ` · túi "${esc(potName(colPot(c)))}" còn ${money(potBal(colPot(c)))}` : ''}</span><span style="flex:1"></span>
          <a class="btn sm" onclick="UI.kt.open=UI.kt.open==='${c.id}'?'':'${c.id}';render()">${open ? 'Thu gọn' : 'Xem từng người'}</a>${mng && c.status === 'open' ? `<button class="btn sm" onclick="collectionForm('${c.id}')">${icon('edit', 14)} Sửa / thêm người</button><button class="btn sm" onclick="colRemind('${c.id}')">Nhắc người chưa đóng</button><button class="btn sm" onclick="colClose('${c.id}')">Đóng khoản thu</button>` : ''}</div>
        ${open ? `<div class="tw" style="margin-top:10px"><table class="t small"><tr><th>Thành viên</th><th>Trạng thái</th><th>Báo / xác nhận</th><th></th></tr>${T.map(u => { const d = colOf(u.id, c.id), s = d ? d.status : 'none';
          return `<tr><td>${esc(who(u))}<div class="muted">${esc(u.ban)}</div></td><td>${tag(...DUES_STATUS[s])}</td><td>${d ? `${fdt(d.at)}${d.confirmedBy ? ' · xác nhận bởi ' + esc(uname(d.confirmedBy)) : ''}` : '—'}</td>
            <td>${mng && unpaid(s) ? `<button class="btn sm" onclick="recordPaid('kt','${c.id}','${u.id}')">Ghi nhận đã thu</button>` : ''}</td></tr>`; }).join('')}</table></div>` : ''}</div>`; }).join('') || '<p class="muted">Chưa có khoản thu nào.</p>'}`;
}

// ----- Bộ chọn người phải đóng: tick nhóm để chọn / bỏ cả nhóm, rồi chỉnh từng người -----
let KO_G = [], KO_PICK = []; // KO_PICK: các nhóm người dùng đã tick (để ghi mô tả phạm vi)
function colGroups() {
  const M = colMembers(), G = [['all', 'Tất cả thành viên đang hoạt động', M.map(u => u.id)]];
  BANS.forEach(b => { const ids = M.filter(u => u.ban === b).map(u => u.id); if (ids.length) G.push(['ban:' + b, b, ids]); });
  DB.events.filter(e => termVisible(e)).sort((a, b) => b.start - a.start).slice(0, 15).forEach(e => { const ids = e.regs.map(r => r.uid).filter(id => M.some(u => u.id === id)); if (ids.length) G.push(['ev:' + e.id, 'Đăng ký: ' + e.name, ids]); });
  return G;
}
function colPicker(sel, lock, picked = []) {
  const G = KO_G = colGroups(); KO_PICK = picked.filter(k => G.some(g => g[0] === k));
  const grp = g => `<label class="chk"><input type="checkbox" class="kog" value="${esc(g[0])}" onchange="koGroup(this)"> <span>${esc(g[1])} <span class="muted">(${g[2].length})</span></span></label>`;
  const part = (p, t) => G.some(g => g[0].startsWith(p)) ? `<div class="small muted" style="margin-top:8px">${t}</div>${G.filter(g => g[0].startsWith(p)).map(grp).join('')}` : '';
  return `<div class="grid g2" style="align-items:start">
    <div><div class="small"><b>Chọn nhanh theo nhóm</b></div><div class="pick" style="max-height:290px;margin-top:6px">${grp(G[0])}${part('ban:', 'Theo ban')}${part('ev:', 'Theo người đã đăng ký sự kiện')}</div>
      <p class="small muted">Tick nhóm để chọn / bỏ cả nhóm, rồi tick thêm hoặc bỏ từng người ở bên phải. Chỉ gồm thành viên đang hoạt động (không gồm tài khoản bị khóa / tạm nghỉ). TNV ngoài không có tài khoản: Ban Tài chính ghi nhận ở trang sự kiện.</p></div>
    <div><div class="small"><b>Từng người</b> · <span id="ko_cnt"></span></div><input id="ko_q" placeholder="Tìm tên, mã TNV, ban…" oninput="koFilter()" style="margin-top:6px">
      <div class="pick" style="max-height:250px;margin-top:6px">${colMembers().map(u => `<label class="chk ko_row" data-s="${esc((u.name + ' ' + (u.code || '') + ' ' + u.ban).toLowerCase())}"><input type="checkbox" class="kom" value="${u.id}" onchange="koCount()" ${sel.includes(u.id) ? 'checked' : ''} ${lock.includes(u.id) ? 'disabled title="Đã đóng hoặc đã báo đóng, không bỏ ra được"' : ''}> <span>${esc(who(u))} <span class="muted">${esc(u.ban)}</span>${lock.includes(u.id) ? ' <span class="muted">· đã đóng / báo</span>' : ''}</span></label>`).join('')}</div>
      <div class="row" style="gap:14px;margin-top:6px"><a class="small" onclick="koAll(true)">Chọn hết người đang hiện</a><a class="small" onclick="koAll(false)">Bỏ chọn người đang hiện</a></div></div></div>`;
}
const koSel = () => [...document.querySelectorAll('.kom:checked')].map(i => i.value);
function koGroup(cb) { const g = KO_G.find(x => x[0] === cb.value); KO_PICK = KO_PICK.filter(k => k !== cb.value).concat(cb.checked ? [cb.value] : []); document.querySelectorAll('.kom').forEach(i => { if (g[2].includes(i.value) && !i.disabled) i.checked = cb.checked; }); koCount(); }
function koCount() {
  const s = koSel(), el = document.getElementById('ko_cnt'); if (el) el.innerHTML = `đã chọn <b>${s.length}</b> người`;
  document.querySelectorAll('.kog').forEach(cb => { const g = KO_G.find(x => x[0] === cb.value); cb.checked = g[2].every(id => s.includes(id)); });
  KO_PICK = KO_PICK.filter(k => { const g = KO_G.find(x => x[0] === k); return g && g[2].every(id => s.includes(id)); });
}
function koFilter() { const q = v('ko_q').toLowerCase(); document.querySelectorAll('.ko_row').forEach(r => r.style.display = !q || r.dataset.s.includes(q) ? '' : 'none'); }
function koAll(on) { document.querySelectorAll('.ko_row').forEach(r => { const i = r.querySelector('input'); if (r.style.display !== 'none' && !i.disabled) i.checked = on; }); koCount(); }
// Mô tả ngắn phạm vi đã chọn, VD "Ban Hậu cần, Ban Truyền thông + 2 người chọn riêng"
function koDesc(sel) {
  const full = KO_G.filter(g => KO_PICK.includes(g[0]) && g[2].every(id => sel.includes(id)));
  if (full.some(g => g[0] === 'all') || sel.length === colMembers().length) return 'Tất cả thành viên đang hoạt động';
  const groups = full.filter(g => !full.some(h => h !== g && h[2].length > g[2].length && g[2].every(id => h[2].includes(id))));
  const cover = new Set(groups.flatMap(g => g[2])), extra = sel.filter(id => !cover.has(id)).length;
  return groups.length ? groups.map(g => g[1]).join(', ') + (extra ? ` + ${extra} người chọn riêng` : '') : `${sel.length} người chọn riêng`;
}

// ----- Mã QR chuyển khoản: mã chung của chi hội (Cấu hình) hoặc mã riêng cho từng khoản thu. Ảnh lưu ngay trên máy -----
let QR_TMP = null;
function qrUpload(inp, imgId) {
  const f = inp.files[0]; if (!f) return; if (!/^image\//.test(f.type)) return toast('Chọn file ảnh (PNG, JPG)');
  const r = new FileReader();
  r.onload = () => { const im = new Image(); im.onload = () => {
    const k = Math.min(1, 480 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height);
    QR_TMP = c.toDataURL(f.type === 'image/jpeg' ? 'image/jpeg' : 'image/png', 0.92); const el = document.getElementById(imgId); el.src = QR_TMP; el.style.display = '';
  }; im.src = r.result; };
  r.readAsDataURL(f);
}
function qrInfo(kind, key) {
  const def = DB.config.qr ? { img: DB.config.qr, bank: DB.config.bank || {} } : null;
  if (kind !== 'kt') return def;
  const c = (DB.collections || []).find(x => x.id === key); if (!c) return def;
  return c.qrMode === 'own' && c.qr ? { img: c.qr, bank: c.bank || {} } : c.qrMode === 'none' ? null : def;
}
// Nội dung chuyển khoản gợi ý: mã khoản + mã TNV, để Ban Tài chính đối chiếu sao kê
const payContent = (kind, key, u = ME) => `${kind === 'kt' ? ((DB.collections || []).find(x => x.id === key) || {}).code : kind === 'phi' ? (evt(key) || {}).code : 'QUY ' + key} ${u.code || ''}`.trim();
function qrBlock(q, content) {
  if (!q) return '';
  const b = q.bank || {}, row = (k, x) => x ? `<div>${k}: <b>${esc(x)}</b></div>` : '';
  return `<div class="qrbox"><img src="${q.img}" alt="Mã QR chuyển khoản"><div class="small" style="flex:1;min-width:180px">${row('Ngân hàng', b.name)}${row('Số tài khoản', b.acc)}${row('Chủ tài khoản', b.holder)}
    ${content ? `<div style="margin-top:6px">Nội dung chuyển khoản: <b>${esc(content)}</b></div>` : ''}<div class="muted" style="margin-top:6px">Mở app ngân hàng quét mã, nhập đúng số tiền và nội dung để Ban Tài chính đối chiếu nhanh.</div>
    <a class="btn sm" style="margin-top:8px" href="${q.img}" download="ma-qr-chuyen-khoan">Tải ảnh QR</a></div></div>`;
}
function qrShow(kind, key) { modal('Mã QR chuyển khoản', qrBlock(qrInfo(kind, key), payContent(kind, key))); }
const bankFields = (b, p) => `<div class="grid g3"><div><label>Ngân hàng</label><input id="${p}_bn" value="${esc((b || {}).name || '')}" placeholder="VD: MB Bank"></div><div><label>Số tài khoản</label><input id="${p}_ba" value="${esc((b || {}).acc || '')}"></div><div><label>Chủ tài khoản</label><input id="${p}_bh" value="${esc((b || {}).holder || '')}"></div></div>`;
const bankRead = p => ({ name: v(p + '_bn'), acc: v(p + '_ba'), holder: v(p + '_bh') });
const qrImgTag = (id, src) => `<img id="${id}" src="${src || ''}" alt="Mã QR" style="width:120px;height:120px;object-fit:contain;border:1px solid var(--line);border-radius:4px;background:#fff;${src ? '' : 'display:none'}">`;
function qrConfigCard() {
  return `<div class="card" style="max-width:560px"><h2>Mã QR chuyển khoản chung</h2><p class="small muted">Hiện cho thành viên khi đóng quỹ quý, tiền tham gia và các khoản thu chọn "dùng mã QR chung". Ảnh chỉ lưu trên máy này.</p>
    <div class="row" style="align-items:flex-start;gap:12px">${qrImgTag('cf_qrimg', DB.config.qr)}<div style="flex:1"><label>Chọn ảnh QR (xuất từ app ngân hàng)</label><input type="file" accept="image/*" onchange="qrUpload(this,'cf_qrimg')"></div></div>
    ${bankFields(DB.config.bank, 'cf')}<div class="row end" style="margin-top:10px">${DB.config.qr ? '<button class="btn" onclick="saveQr(true)">Gỡ mã QR</button>' : ''}<button class="btn pri" onclick="saveQr()">Lưu mã QR</button></div></div>`;
}
// Ban Tài chính (quyền xác nhận quỹ) đổi mã QR chung ngay ở tab Khoản thu, không cần quyền Cấu hình
function qrConfigModal() {
  if (!can('dues.confirm') && !can('fin.config')) return toast('Cần quyền của Ban Tài chính');
  QR_TMP = null;
  modal('Mã QR chuyển khoản chung', `<p class="small muted">Hiện cho thành viên khi đóng quỹ quý, tiền tham gia và các khoản thu chọn "dùng mã QR chung". Ảnh chỉ lưu trên máy này.</p>
    <div class="row" style="align-items:flex-start;gap:12px">${qrImgTag('cf_qrimg', DB.config.qr)}<div style="flex:1"><label>Chọn ảnh QR (xuất từ app ngân hàng)</label><input type="file" accept="image/*" onchange="qrUpload(this,'cf_qrimg')"></div></div>${bankFields(DB.config.bank, 'cf')}`,
    [DB.config.qr && { label: 'Gỡ mã QR', cls: '', run() { saveQr(true); } }, { label: 'Lưu mã QR', run() { if (!QR_TMP && !DB.config.qr) { toast('Chọn ảnh mã QR'); return false; } saveQr(); } }].filter(Boolean));
}
function saveQr(remove) {
  if (remove) { if (!confirm('Gỡ mã QR chung? Các khoản đang dùng mã chung sẽ không còn hiện QR.')) return; DB.config.qr = ''; DB.config.bank = {}; audit('Gỡ mã QR chuyển khoản chung', ''); }
  else { if (!QR_TMP && !DB.config.qr) return toast('Chọn ảnh mã QR'); if (QR_TMP) DB.config.qr = QR_TMP; DB.config.bank = bankRead('cf'); audit('Đổi mã QR chuyển khoản chung', [DB.config.bank.name, DB.config.bank.acc].filter(Boolean).join(' · ')); }
  QR_TMP = null; save(); toast('Đã lưu'); render();
}

function collectionForm(id) {
  if (!can('dues.confirm')) return toast('Chỉ Ban Tài chính (quyền xác nhận quỹ) tạo được khoản thu');
  const c0 = id ? DB.collections.find(x => x.id === id) : null, paid = c0 ? DB.dues.filter(d => d.colId === c0.id && d.status !== 'tu_choi') : [];
  const lock = [...new Set(paid.map(d => d.uid))], sel = c0 ? colTargets(c0).map(u => u.id) : [], conf = paid.some(d => d.status === 'xac_nhan');
  QR_TMP = c0 && c0.qrMode === 'own' ? c0.qr : null;
  const qm = c0 ? c0.qrMode || 'def' : DB.config.qr ? 'def' : 'own';
  modal(c0 ? 'Sửa khoản thu ' + c0.code : 'Tạo khoản thu', `<label>Tên khoản thu</label><input id="ko_name" value="${esc(c0 ? c0.name : '')}" placeholder="VD: Tiền thuê xe đi Yên Bài / Sinh nhật TNV tháng 12">
    <div class="grid g3"><div><label>Số tiền mỗi người (đ)</label><input id="ko_amt" type="number" min="1000" step="1000" value="${c0 ? c0.amount : ''}" ${paid.length ? 'disabled title="Đã có người đóng, không đổi số tiền được"' : ''}></div>
    <div><label>Hạn đóng</label><input id="ko_dl" type="date" value="${toDay(c0 ? c0.deadline : Date.now() + 7 * DAY)}"></div>
    <div><label>Gắn chương trình (không bắt buộc)</label><select id="ko_camp"><option value="">(không gắn)</option>${opts(campOpts(), c0 ? c0.campaignId : '')}</select></div></div>
    <label>Ai phải đóng (sẽ nhận thông báo)</label>${colPicker(sel, lock, c0 ? c0.scopeGroups || (c0.target === 'all' ? ['all'] : c0.target === 'ban' ? ['ban:' + c0.ban] : []) : [])}
    <label>Mã QR chuyển khoản</label><select id="ko_qrm" onchange="document.getElementById('ko_qrw').style.display=this.value==='own'?'':'none'">${opts([DB.config.qr && ['def', 'Dùng mã QR chung của chi hội'], ['own', 'Tải mã QR riêng cho khoản này'], ['none', 'Không gắn mã QR (thu tiền mặt)']].filter(Boolean), qm)}</select>
    <div id="ko_qrw" style="${qm === 'own' ? '' : 'display:none'}"><div class="row" style="align-items:flex-start;gap:12px;margin-top:8px">${qrImgTag('ko_qrimg', QR_TMP)}<div style="flex:1"><input type="file" accept="image/*" onchange="qrUpload(this,'ko_qrimg')"><p class="small muted">Ảnh QR xuất từ app ngân hàng (PNG / JPG), VD tài khoản riêng của người thu khoản này.</p></div></div>${bankFields(c0 && c0.bank, 'ko')}</div>
    <label>Tiền thu được đi đâu</label>
    <label class="chk"><input type="radio" name="ko_fund" value="1" ${c0 && c0.toFund ? 'checked' : ''} ${conf ? 'disabled' : ''}> <span><b>Cộng vào Quỹ chi hội</b> (nguồn "Khoản thu khác cộng vào quỹ")</span></label>
    <label class="chk"><input type="radio" name="ko_fund" value="0" ${!c0 || !c0.toFund ? 'checked' : ''} ${conf ? 'disabled' : ''}> <span><b>Giữ riêng, không cộng vào quỹ</b>: chi riêng cho việc này; dư / thiếu thì Ban Tài chính chọn có bù trừ với quỹ hay không</span></label>
    ${conf ? '<p class="small muted">Đã có tiền xác nhận vào sổ quỹ nên không đổi được nơi nhận tiền; muốn chuyển thì dùng "Chuyển / cấp tiền".</p>' : ''}
    <label>Ghi chú cho thành viên</label><input id="ko_note" value="${esc(c0 ? c0.note : '')}" placeholder="VD: chuyển khoản cho chị Châu, ghi rõ họ tên">`,
    [{ label: c0 ? 'Lưu và thông báo' : 'Tạo và gửi thông báo', run() {
      const amt = Number(v('ko_amt')), uids = koSel(), qrm = v('ko_qrm');
      if (!v('ko_name') || !(amt > 0)) { toast('Cần tên và số tiền'); return false; }
      if (!v('ko_dl')) { toast('Chọn hạn đóng'); return false; }
      if (!uids.length) { toast('Chọn ít nhất một người phải đóng'); return false; }
      if (qrm === 'own' && !QR_TMP) { toast('Tải ảnh mã QR lên, hoặc chọn không gắn mã QR'); return false; }
      const d = { name: v('ko_name'), amount: amt, target: 'list', ban: '', uids, scopeDesc: koDesc(uids), scopeGroups: KO_PICK.slice(), deadline: dayStart(new Date(v('ko_dl') + 'T00:00')) + DAY - 1, campaignId: v('ko_camp'),
        toFund: conf ? c0.toFund : (document.querySelector('[name=ko_fund]:checked') || {}).value === '1', note: v('ko_note'), qrMode: qrm, qr: qrm === 'own' ? QR_TMP : '', bank: qrm === 'own' ? bankRead('ko') : {} };
      const qrTxt = qrInfo('kt', '') && qrm === 'def' || qrm === 'own' ? ' Có mã QR chuyển khoản.' : '';
      const msg = c => `Khoản thu "${c.name}": ${money(c.amount)}, hạn ${fd(c.deadline)}${c.note ? '. ' + c.note : ''}.${qrTxt}`;
      if (!c0) {
        const c = Object.assign({ id: nid('kt'), code: genCode(CODE.collection, DB.collections), creator: ME.id, at: Date.now(), status: 'open', term: DB.term }, d);
        DB.collections.push(c); UI.kt.open = c.id;
        notify(uids, 'Khoản thu mới. ' + msg(c), 'finance/dues/mine');
        audit('Tạo khoản thu khác', `${c.code} ${c.name} · ${money(c.amount)}/người · ${c.scopeDesc} (${uids.length} người) · ${c.toFund ? 'cộng vào quỹ' : 'giữ riêng'}${qrTxt ? ' · có QR' : ''}`);
        toast(`Đã tạo ${c.code} và gửi thông báo đến ${uids.length} người`);
        if (!location.hash.startsWith('#finance/dues/kt')) location.hash = '#finance/dues/kt';
      } else {
        const before = colTargets(c0).map(u => u.id), add = uids.filter(x => !before.includes(x)), rem = before.filter(x => !uids.includes(x));
        const chg = [c0.name !== d.name && 'tên', c0.deadline !== d.deadline && 'hạn', c0.note !== d.note && 'ghi chú', (c0.qrMode || 'def') !== qrm || (qrm === 'own' && c0.qr !== d.qr) ? 'mã QR' : ''].filter(Boolean);
        Object.assign(c0, d);
        notify(add, 'Khoản thu mới. ' + msg(c0), 'finance/dues/mine');
        notify(rem, `Bạn không còn phải đóng "${c0.name}" (Ban Tài chính đã bỏ bạn khỏi danh sách)`, 'finance/dues/mine');
        if (chg.length) notify(uids.filter(x => !add.includes(x) && unpaid(colState(x, c0.id))), `Khoản thu "${c0.name}" được cập nhật (${chg.join(', ')}). ${msg(c0)}`, 'finance/dues/mine');
        audit('Sửa khoản thu', `${c0.code} ${c0.name}: ${add.length ? 'thêm ' + add.map(uname).join(', ') + '; ' : ''}${rem.length ? 'bỏ ' + rem.map(uname).join(', ') + '; ' : ''}${chg.length ? 'đổi ' + chg.join(', ') : ''}`.replace(/[;: ]+$/, ''));
        toast(`Đã lưu${add.length ? ` · báo ${add.length} người mới` : ''}${rem.length ? ` · báo ${rem.length} người được bỏ` : ''}`);
      }
    } }], true);
  koCount();
}
function colRemind(id) {
  const c = DB.collections.find(x => x.id === id), ids = colTargets(c).filter(u => unpaid(colState(u.id, c.id))).map(u => u.id);
  notify(ids, `Nhắc đóng "${c.name}": ${money(c.amount)}, hạn ${fd(c.deadline)}`, 'finance/dues/mine'); audit('Nhắc đóng khoản thu', `${c.code}: ${ids.length} người`); save(); toast(`Đã nhắc ${ids.length} người`);
}
function colClose(id) {
  const c = DB.collections.find(x => x.id === id); if (!confirm(`Đóng khoản thu "${c.name}"? Người chưa đóng sẽ không còn thấy khoản này.`)) return;
  c.status = 'closed'; c.closedBy = ME.id; c.closedAt = Date.now(); audit('Đóng khoản thu', c.code + ' ' + c.name); save(); render();
}
// Ban Tài chính ghi nhận trực tiếp một người đã nộp tiền (nộp tiền mặt tại chỗ, TNV ngoài không có tài khoản…)
function recordPaid(kind, key, uid) {
  const e = kind === 'phi' ? evt(key) : null, c = kind === 'kt' ? DB.collections.find(x => x.id === key) : null, amount = e ? e.fee : c ? c.amount : DB.config.dues;
  const label = e ? `tiền tham gia "${e.name}"` : c ? `"${c.name}"` : 'quỹ ' + qLabel(key);
  modal('Ghi nhận đã thu', `<p class="small">${esc(uname(uid))} · ${esc(label)} · <b>${money(amount)}</b></p><label>Hình thức</label><select id="rp_m">${opts([['tien_mat', 'Tiền mặt'], ['chuyen_khoan', 'Chuyển khoản']])}</select><label>Ghi chú</label><input id="rp_n" placeholder="VD: nộp tại buổi tập trung">`,
    [{ label: 'Ghi nhận', run() {
      const d = { id: nid('du'), code: genCode(kind === 'phi' ? CODE.fee : kind === 'kt' ? CODE.colPay : CODE.dues, DB.dues), uid, kind, quarter: kind === 'quy' ? key : '', eventId: e ? e.id : '', colId: c ? c.id : '', amount, method: v('rp_m'), proof: '', note: v('rp_n') || 'Ban Tài chính ghi nhận trực tiếp', status: 'xac_nhan', at: Date.now(), confirmedBy: ME.id, confirmedAt: Date.now() };
      DB.dues.push(d); ledgerForDues(d); audit('Ghi nhận đã thu', `${d.code} ${uname(uid)} ${payLabel(d)}`); notify([uid], `Ban Tài chính đã ghi nhận bạn đóng ${payLabel(d)}`, 'finance/dues');
      toast('Đã ghi nhận ' + d.code);
    } }]);
}
// Ghi thu vào sổ quỹ đúng túi cho một khoản thành viên / TNV ngoài đã nộp
function ledgerForDues(d) {
  const e = d.eventId ? evt(d.eventId) : null, c = d.colId ? DB.collections.find(x => x.id === d.colId) : null;
  const pot = e ? 'tg:' + e.id : c ? colPot(c) : 'quy:tnv';
  DB.ledger.entries.unshift({ id: nid('e'), at: Date.now(), type: 'thu', amount: d.amount, method: d.method === 'tien_mat' ? 'tien_mat' : 'ngan_hang', desc: `${d.code} ${payLabel(d)} – ${uname(d.uid)}`, ref: d.id, status: 'xac_nhan', source: 'tnv', campaignId: e ? e.campaignId : c ? c.campaignId : '', eventId: e ? e.id : '', pot });
}
