// ===== Chiến dịch & sự kiện · KGBC · Khiếu nại · Thông báo, hướng dẫn, tìm kiếm =====
const DAY = 86400000, HOUR = 3600000, RADIUS = 500;
function distM(a, b, c, d) { const R = 6371000, r = x => x * Math.PI / 180, dl = r(c - a), dn = r(d - b); const h = Math.sin(dl / 2) ** 2 + Math.cos(r(a)) * Math.cos(r(c)) * Math.sin(dn / 2) ** 2; return Math.round(2 * R * Math.asin(Math.sqrt(h))); }
const Q_TYPES = { text: 'Trả lời ngắn', para: 'Đoạn văn', yesno: 'Có / Không', choice: 'Chọn một', multi: 'Chọn nhiều' };
const ansText = a => Array.isArray(a) ? a.join(', ') : (a || '');
const camp = id => DB.campaigns.find(c => c.id === id);
const evt = id => DB.events.find(e => e.id === id);
const campEvents = c => DB.events.filter(e => e.campaignId === c.id).sort((a, b) => a.start - b.start);
const evFull = e => e.maxParticipants > 0 && e.regs.length >= e.maxParticipants;
// Form đăng ký: đủ người thì tự khóa; người quản lý vận hành có thể khóa tay (regClosed)
const regOpen = e => e.status === 'open' && Date.now() <= e.end && !evFull(e) && !e.regClosed;
const feeTag = e => e.fee > 0 ? tag('Tiền tham gia ' + money(e.fee), 'pri') : '';
const canRegsDash = () => modOk('campaigns') && (can('campaign.registration.manage') || can('event.manage') || can('campaign.create') || isAdmin());
const attOf = (e, uid) => e.att.find(a => a.uid === uid);
const quotaText = e => e.maxParticipants > 0 ? `${e.regs.length}/${e.maxParticipants} đã đăng ký` : `${e.regs.length} đã đăng ký · không giới hạn`;
const checkinOpen = e => e.status === 'open' && e.ciStart <= Date.now() && Date.now() <= e.ciEnd;
const checkoutOpen = (e, a) => a && !a.outAt && Date.now() <= e.end + 2 * HOUR;
const dur = (a, b) => { const m = Math.round((b - a) / 60000); return `${Math.floor(m / 60)} giờ ${m % 60} phút`; };

// Quyền: chiến dịch/sự kiện do BTT tạo (quyền campaign.create); người tạo + Admin sửa ngày bất kỳ lúc nào;
// người có event.manage (TBNS, TCSK được cấp) sửa thông tin vận hành và bấm kết thúc sự kiện.
const canEditCamp = c => isAdmin() || (can('campaign.create') && c.creator === ME.id);
const canEditEvent = e => isAdmin() || (can('campaign.create') && (e.creator === ME.id || (camp(e.campaignId) || {}).creator === ME.id));
const canOpsEvent = e => canEditEvent(e) || can('event.manage');
const canSeeRegs = e => canOpsEvent(e) || can('campaign.registration.manage') || can('attendance.manual_checkin');

function stateOf(x) {
  const n = Date.now();
  if (x.status === 'completed') return [x.completedBy === 'auto' ? 'Đã kết thúc (tự động)' : 'Đã kết thúc', ''];
  if (n < x.start) return [x.campaignId ? 'Sắp diễn ra' : 'Lên kế hoạch', 'pri'];
  if (n <= x.end) return ['Đang diễn ra', 'ok'];
  return ['Chờ kết thúc · tự động lúc ' + fdt(x.end + 3 * DAY), 'warn'];
}
// Tự kết thúc sau 3 ngày nếu không ai bấm "Kết thúc"
function autoComplete() {
  const n = Date.now(); let changed = false;
  const sys = (action, detail) => DB.audit.unshift({ id: nid('a'), at: n, uid: null, action, detail });
  DB.campaigns.concat(DB.events).forEach(x => {
    if (x.status === 'open' && x.end + 3 * DAY < n) { x.status = 'completed'; x.completedAt = n; x.completedBy = 'auto'; changed = true; sys('Tự động kết thúc', `${x.code} ${x.name} (quá 3 ngày sau giờ kết thúc)`); }
  });
  DB.campaigns.filter(c => c.status === 'completed').forEach(c => campEvents(c).filter(e => e.status === 'open').forEach(e => { e.status = 'completed'; e.completedAt = n; e.completedBy = c.completedBy; changed = true; }));
  if (changed) save();
}
// Nhắc hạn đăng ký sự kiện trong 2 ngày tới (mỗi sự kiện nhắc 1 lần)
function eventReminders() {
  const now = Date.now();
  if (!modOk('campaigns')) return;
  DB.events.filter(e => regOpen(e) && e.deadline > now && e.deadline - now < 2 * DAY && !e.regs.some(r => r.uid === ME.id)).forEach(e => {
    const link = 'events/' + e.id;
    if (!DB.notifs.some(n => n.uid === ME.id && n.link === link && n.text.startsWith('Sắp hết hạn')))
      DB.notifs.unshift({ id: nid('n'), uid: ME.id, text: `Sắp hết hạn đăng ký "${e.name}" (${fdt(e.deadline)})`, link, read: false, at: now });
  });
}

// Markdown đơn giản và an toàn: tiêu đề, đậm, nghiêng, link http(s), danh sách
function md(src) {
  const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<i>$2</i>')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener">$1</a>');
  const out = []; let list = null;
  const close = () => { if (list) { out.push(`</${list}>`); list = null; } };
  for (const l of String(src || '').split('\n').map(x => x.trimEnd())) {
    let m;
    if ((m = l.match(/^(#{1,3})\s+(.*)/))) { close(); out.push(`<h${m[1].length + 1}>${inline(m[2])}</h${m[1].length + 1}>`); }
    else if ((m = l.match(/^\s*[-*]\s+(.*)/))) { if (list !== 'ul') { close(); out.push('<ul>'); list = 'ul'; } out.push(`<li>${inline(m[1])}</li>`); }
    else if ((m = l.match(/^\s*\d+[.)]\s+(.*)/))) { if (list !== 'ol') { close(); out.push('<ol>'); list = 'ol'; } out.push(`<li>${inline(m[1])}</li>`); }
    else if (!l.trim()) close();
    else { close(); out.push(`<p>${inline(l)}</p>`); }
  }
  close(); return out.join('');
}
const mdEditor = (id, val) => `<h3>Mô tả chi tiết <span class="small muted">(Markdown: ## tiêu đề, **đậm**, *nghiêng*, - danh sách, [chữ](https://link))</span></h3>
  <div class="grid g2"><textarea id="${id}" class="mdsrc" oninput="document.getElementById('${id}_prev').innerHTML=md(this.value)">${esc(val)}</textarea>
  <div class="md card mdprev" id="${id}_prev">${md(val)}</div></div>`;
const attachHtml = list => (list || []).length ? `<h3>${icon('clip', 15)} File đính kèm</h3>${list.map(u => `<div><a href="${esc(u)}" target="_blank" rel="noopener">${esc(u)}</a></div>`).join('')}` : '';
const logHtml = log => (log || []).length ? `<div class="card"><h2>Lịch sử thay đổi</h2><div class="tw"><table class="t small"><tr><th>Lúc</th><th>Người sửa</th><th>Nội dung</th><th>Từ</th><th>Thành</th></tr>${log.slice().reverse().map(l => `<tr><td>${fdt(l.at)}</td><td>${esc(uname(l.by))}</td><td>${esc(l.field)}</td><td>${esc(l.from)}</td><td>${esc(l.to)}</td></tr>`).join('')}</table></div></div>` : '';

// ---------- Danh sách chiến dịch ----------
VIEWS.campaigns = {
  render() {
    const c = camp(PARAM);
    if (c) return campDetail(c);
    const list = DB.campaigns.filter(termVisible).sort((a, b) => (a.status === 'completed') - (b.status === 'completed') || a.start - b.start);
    return `<div class="row between"><div><h1>Chiến dịch & sự kiện</h1><p class="sub">Chiến dịch là khung lớn; bên trong có các sự kiện con để TNV đăng ký và điểm danh.</p></div>${can('campaign.create') ? `<button class="btn pri" onclick="campForm()">Tạo chiến dịch</button>` : ''}</div>${campDash()}
      <div class="grid g3">${list.map(c => { const evs = campEvents(c), mine = evs.filter(e => e.regs.some(r => r.uid === ME.id)).length; return `<div class="card ccard"><div class="row between"><span>${tag(...stateOf(c))}</span><span class="small muted">${c.code}</span></div>
        <h2 style="margin-top:8px"><a href="#campaigns/${c.id}">${esc(c.name)}</a></h2><div class="small muted">${icon('calendar', 14)} ${fd(c.start)} → ${fd(c.end)}${c.fundGoal && seesMoney() ? `<br>${icon('wallet', 14)} Mục tiêu gây quỹ ${money(c.fundGoal)}` : ''}</div>
        <div class="row" style="margin-top:10px"><span class="small">${evs.length ? evs.length + ' sự kiện' : 'Chưa có sự kiện con'}</span><span style="flex:1"></span>${mine ? tag(`Bạn đăng ký ${mine} sự kiện`, 'ok') : ''}</div>
        <div class="row end" style="margin-top:8px"><a class="btn sm" href="#campaigns/${c.id}">Xem chi tiết</a></div></div>`; }).join('')}</div>`;
  }
};
function campDetail(c) {
  const evs = campEvents(c), n = Date.now();
  const evCard = e => { const reg = e.regs.find(r => r.uid === ME.id); return `<div class="evrow"><div class="evdate"><b>${new Date(e.start).getDate()}</b><span>Th${new Date(e.start).getMonth() + 1}</span></div>
    <div style="flex:1;min-width:0"><div class="row"><a href="#events/${e.id}"><b>${esc(e.name)}</b></a><span class="small muted">${e.code}</span></div>
    <div class="small muted">${icon('clock', 13)} ${fdt(e.start)} → ${fdt(e.end)} · ${icon('pin', 13)} ${esc(e.location)}</div>
    <div class="row" style="margin-top:4px">${tag(...stateOf(e))} ${feeTag(e)} ${e.fundraise ? tag('Gây quỹ tập thể', 'pri') : ''} ${evFull(e) ? tag('Đã đủ số lượng', 'bad') : e.regClosed ? tag('Đã khóa đăng ký') : ''} <span class="small">${quotaText(e)}</span> ${reg ? tag(reg.late ? 'Bạn đã đăng ký (muộn)' : 'Bạn đã đăng ký', reg.late ? 'warn' : 'ok') : ''}</div></div>
    <a class="btn sm" href="#events/${e.id}">${reg || !regOpen(e) ? 'Xem' : 'Xem & đăng ký'}</a></div>`; };
  return `<a class="back" href="#campaigns">Danh sách chiến dịch</a>
    <div class="hero card"><div class="row between"><span>${tag(...stateOf(c))} <span class="small muted">${c.code}</span></span><div class="row">
      ${canEditCamp(c) ? `<button class="btn sm" onclick="campForm('${c.id}')">Sửa chiến dịch</button>` : ''}
      ${canEditCamp(c) && c.status === 'open' ? `<button class="btn sm" onclick="completeCampaign('${c.id}')">Kết thúc chiến dịch</button>` : ''}
      ${canEditCamp(c) && c.status === 'completed' ? `<button class="btn sm" onclick="reopen('campaign','${c.id}')">Mở lại</button>` : ''}</div></div>
      <h1 class="htitle">${esc(c.name)}</h1>
      <div class="meta"><span>${icon('calendar', 14)} ${fdt(c.start)} → ${fdt(c.end)}</span><span>${icon('user', 14)} Tạo bởi ${esc(uname(c.creator))}</span>${c.fundGoal && seesMoney() ? `<span>${icon('wallet', 14)} Mục tiêu gây quỹ ${money(c.fundGoal)}</span>` : ''}</div>
      ${c.status === 'open' && n > c.end ? `<div class="note warn small">Chiến dịch đã qua giờ kết thúc. Nếu không ai bấm "Kết thúc", hệ thống tự chuyển sang đã kết thúc lúc ${fdt(c.end + 3 * DAY)}.</div>` : ''}</div>
    <div class="grid cgrid"><div>
      <div class="card"><div class="row between"><h2 style="margin:0">Sự kiện trong chiến dịch (${evs.length})</h2>${can('campaign.create') && c.status === 'open' ? `<button class="btn sm pri" onclick="eventForm('${c.id}')">Thêm sự kiện</button>` : ''}</div>
        ${evs.map(evCard).join('') || '<p class="muted small" style="margin-top:10px">Chưa có sự kiện con. Chiến dịch không bắt buộc có sự kiện ngay khi tạo; BTT thêm sau.</p>'}</div>
      <div class="card md">${md(c.description) || '<p class="muted">Chưa có mô tả.</p>'}${attachHtml(c.attachments)}</div></div>
      <div>${seesMoney() ? `<div class="card"><h2>Tài chính chiến dịch</h2>${campFinanceHtml(c)}</div>` : ''}${kpiCampCard(c)}
        ${campEvents(c).some(e => e.fee > 0) ? `<div class="card"><h2>Sự kiện thu tiền tham gia</h2>${campEvents(c).filter(e => e.fee > 0).map(e => `<div class="small" style="margin:6px 0"><a href="#events/${e.id}">${esc(e.name)}</a> · <b>${money(e.fee)}</b>${e.regs.some(r => r.uid === ME.id) ? ' · ' + tag(...DUES_STATUS[feeState(ME.id, e.id)]) : ''}</div>`).join('')}<p class="small muted">Tiền tham gia do người tạo sự kiện đặt, chỉ dùng cho ăn uống, đi lại, sinh hoạt TNV (tách riêng với kinh phí chương trình và quỹ). Đóng xong bấm "Tôi đã đóng" ở trang sự kiện hoặc Tài chính.</p></div>` : ''}</div></div>
    ${logHtml(c.log)}`;
}
function completeCampaign(id) {
  const c = camp(id);
  if (!confirm(`Kết thúc chiến dịch "${c.name}"? Các sự kiện con chưa kết thúc cũng sẽ kết thúc.`)) return;
  c.status = 'completed'; c.completedAt = Date.now(); c.completedBy = ME.id;
  campEvents(c).filter(e => e.status === 'open').forEach(e => { e.status = 'completed'; e.completedAt = Date.now(); e.completedBy = ME.id; });
  audit('Kết thúc chiến dịch', `${c.code} ${c.name}`); save(); render();
}
function completeEvent(id) {
  const e = evt(id); if (!confirm(`Kết thúc sự kiện "${e.name}"? TNV sẽ không đăng ký, check-in được nữa.`)) return;
  e.status = 'completed'; e.completedAt = Date.now(); e.completedBy = ME.id; audit('Kết thúc sự kiện', `${e.code} ${e.name}`); save(); render();
}
function reopen(kind, id) {
  const x = kind === 'campaign' ? camp(id) : evt(id);
  if (x.end + 3 * DAY < Date.now()) return toast('Đã quá 3 ngày sau giờ kết thúc: hãy sửa ngày kết thúc trước rồi mở lại');
  if (kind === 'event' && camp(x.campaignId).status === 'completed') return toast('Chiến dịch chứa sự kiện này đã kết thúc');
  x.status = 'open'; x.completedAt = null; x.completedBy = null; audit('Mở lại ' + (kind === 'campaign' ? 'chiến dịch' : 'sự kiện'), `${x.code} ${x.name}`); save(); render();
}

// ----- Form chiến dịch -----
function campForm(id) {
  const n = Date.now(), c = id ? camp(id) : { name: '', start: n + 7 * DAY, end: n + 30 * DAY, fundGoal: 0, description: '## Mục đích\n\n## Các hoạt động\n- \n', attachments: [] };
  modal(id ? 'Sửa chiến dịch' : 'Tạo chiến dịch', `<label>Tên chiến dịch</label><input id="cf_name" value="${esc(c.name)}">
    <div class="grid g3"><div><label>Bắt đầu</label><input id="cf_s" type="datetime-local" value="${toDT(c.start)}"></div><div><label>Kết thúc</label><input id="cf_e" type="datetime-local" value="${toDT(c.end)}"></div>
    ${seesMoney() ? `<div><label>Mục tiêu gây quỹ (đ, 0 = không đặt)</label><input id="cf_goal" type="number" min="0" step="100000" value="${c.fundGoal || 0}"></div>` : ''}</div>
    ${id ? `<p class="small muted">Sửa ngày bất kỳ lúc nào; thay đổi được ghi lịch sử và báo cho mọi người đã đăng ký các sự kiện con.</p>` : '<p class="small muted">Không bắt buộc tạo sự kiện con ngay; có thể thêm sau trong trang chiến dịch.</p>'}
    ${mdEditor('cf_desc', c.description)}
    <label>File đính kèm (URL, mỗi dòng một link)</label><textarea id="cf_att" style="min-height:50px">${esc((c.attachments || []).join('\n'))}</textarea>`,
    [{ label: id ? 'Lưu thay đổi' : 'Tạo chiến dịch', run() {
      const d = { name: v('cf_name'), start: fromDT(v('cf_s')), end: fromDT(v('cf_e')), fundGoal: seesMoney() ? Math.max(0, Number(v('cf_goal')) || 0) : (c.fundGoal || 0), description: document.getElementById('cf_desc').value, attachments: v('cf_att').split('\n').map(x => x.trim()).filter(Boolean) };
      if (!d.name) { toast('Nhập tên chiến dịch'); return false; }
      if (!(d.end > d.start)) { toast('Ngày kết thúc phải sau ngày bắt đầu'); return false; }
      if (id) {
        const ch = trackChanges(c, d, { start: ['Ngày bắt đầu', fdt], end: ['Ngày kết thúc', fdt], name: ['Tên', x => x], fundGoal: ['Mục tiêu gây quỹ', money] });
        Object.assign(c, d); audit('Sửa chiến dịch', `${c.code} ${c.name}${ch.length ? ': ' + ch.map(x => x.field).join(', ') : ''}`);
        if (ch.some(x => /Ngày/.test(x.field))) notify(campEvents(c).flatMap(e => e.regs.map(r => r.uid)), `Chiến dịch "${c.name}" đổi lịch: ${fdt(c.start)} → ${fdt(c.end)}`, 'campaigns/' + c.id);
        toast('Đã lưu');
      } else {
        const nc = Object.assign({ id: nid('c'), code: genCode(CODE.campaign, DB.campaigns), creator: ME.id, status: 'open', term: DB.term, log: [] }, d);
        DB.campaigns.unshift(nc); audit('Tạo chiến dịch', `${nc.code} ${nc.name}`); location.hash = '#campaigns/' + nc.id;
      }
    } }], true);
}
function trackChanges(x, d, fields) {
  const out = [];
  Object.entries(fields).forEach(([k, [label, f]]) => { if (k in d && String(x[k]) !== String(d[k])) out.push({ at: Date.now(), by: ME.id, field: label, from: f(x[k]), to: f(d[k]) }); });
  x.log = (x.log || []).concat(out); return out;
}

// ----- Form sự kiện con: BTT sửa toàn bộ; người có event.manage chỉ sửa thông tin vận hành -----
let QB = [];
function eventForm(cid, id) {
  const n = Date.now(), c = camp(cid), e = id ? evt(id) : { name: '', location: '', lat: 21.0285, lng: 105.8542, start: Math.max(n, c.start) + 2 * DAY, end: Math.max(n, c.start) + 2 * DAY + 6 * HOUR, deadline: Math.max(n, c.start) + DAY, ciStart: Math.max(n, c.start) + 2 * DAY - HOUR / 2, ciEnd: Math.max(n, c.start) + 2 * DAY + HOUR, maxParticipants: 0, fee: 0, description: '## Công việc\n\n## Yêu cầu\n- \n\n## Quyền lợi\n- \n', attachments: [], questions: [], regs: [], fundraise: false };
  const full = !id || canEditEvent(e), dis = full ? '' : 'disabled';
  QB = JSON.parse(JSON.stringify(e.questions || []));
  modal(id ? 'Sửa sự kiện' : 'Thêm sự kiện vào "' + esc(c.name) + '"', `${full ? '' : '<div class="note small">Bạn có quyền quản lý vận hành sự kiện: sửa địa điểm, giờ tập trung / điểm danh và hạn đăng ký. Ngày tổ chức và nội dung do BTT (người tạo) sửa.</div>'}
    <h3 style="margin-top:0">Thông tin cơ bản</h3>
    <label>Tên sự kiện</label><input id="ef_name" value="${esc(e.name)}" ${dis}>
    <div class="grid g2"><div><label>Bắt đầu</label><input id="ef_s" type="datetime-local" value="${toDT(e.start)}" ${dis}></div><div><label>Kết thúc</label><input id="ef_e" type="datetime-local" value="${toDT(e.end)}" ${dis}></div>
    <div><label>Địa điểm</label><input id="ef_loc" value="${esc(e.location)}"></div><div class="grid g2"><div><label>Vĩ độ (GPS)</label><input id="ef_lat" value="${e.lat}"></div><div><label>Kinh độ (GPS)</label><input id="ef_lng" value="${e.lng}"></div></div>
    <div><label>Giờ tập trung / mở check-in</label><input id="ef_cs" type="datetime-local" value="${toDT(e.ciStart)}"></div><div><label>Đóng check-in lúc</label><input id="ef_ce" type="datetime-local" value="${toDT(e.ciEnd)}"></div>
    <div><label>Hạn đăng ký</label><input id="ef_d" type="datetime-local" value="${toDT(e.deadline)}"></div>
    <div><label>Số TNV tối đa (0 = không giới hạn)</label><input id="ef_max" type="number" min="0" value="${e.maxParticipants || 0}" ${dis}></div>
    <div><label>Tiền tham gia mỗi TNV (đ, 0 = không thu) · ăn uống, đi lại, sinh hoạt</label><input id="ef_fee" type="number" min="0" step="10000" value="${e.fee || 0}" ${dis}></div></div>
    ${chk('ef_fund', e.fundraise, 'Sự kiện gây quỹ tập thể (tiền thu được trừ vào KPI bán hàng của người tham gia)', dis)}
    ${full ? '<p class="small muted">Có thu tiền tham gia: TNV đăng ký xong đóng tiền rồi bấm "Tôi đã đóng", Ban Tài chính xác nhận; TNV ngoài thì Ban Tài chính ghi nhận trực tiếp. Tiền này vào túi "Tiền tham gia của TNV" của sự kiện, tách riêng với kinh phí chương trình và quỹ.</p>' : ''}
    <p class="small muted">Check-in chỉ được trong khung giờ trên và trong bán kính ${RADIUS} m quanh tọa độ GPS.${id ? ` Hiện có ${e.regs.length} người đăng ký; sửa giờ, địa điểm sẽ báo cho họ.` : ''}</p>
    ${full ? mdEditor('ef_desc', e.description) + `<label>File đính kèm (URL, mỗi dòng một link)</label><textarea id="ef_att" style="min-height:50px">${esc((e.attachments || []).join('\n'))}</textarea>
    <h3>Câu hỏi khi đăng ký <span class="small muted">(không bắt buộc)</span></h3><div id="qb"></div>
    <div class="row"><button class="btn sm" onclick="qbAdd()">Thêm câu hỏi</button><span class="small muted">Gợi ý:</span>
      <button class="btn sm" onclick="qbAdd('Bạn có xe máy không?','yesno')">Có xe máy?</button><button class="btn sm" onclick="qbAdd('Bạn dị ứng gì không?','text')">Dị ứng?</button><button class="btn sm" onclick="qbAdd('Cỡ áo','choice','S, M, L, XL')">Cỡ áo</button></div>` : ''}`,
    [{ label: id ? 'Lưu thay đổi' : 'Tạo sự kiện', run() {
      const d = { location: v('ef_loc'), lat: Number(v('ef_lat')), lng: Number(v('ef_lng')), ciStart: fromDT(v('ef_cs')), ciEnd: fromDT(v('ef_ce')), deadline: fromDT(v('ef_d')) };
      if (full) {
        const qs = QB.filter(q => q.label.trim());
        if (qs.some(q => ['choice', 'multi'].includes(q.type) && q.options.length < 2)) { toast('Câu hỏi lựa chọn cần ít nhất 2 phương án'); return false; }
        Object.assign(d, { name: v('ef_name'), start: fromDT(v('ef_s')), end: fromDT(v('ef_e')), maxParticipants: Math.max(0, parseInt(v('ef_max')) || 0), fee: Math.max(0, Number(v('ef_fee')) || 0), fundraise: v('ef_fund'), description: document.getElementById('ef_desc').value, attachments: v('ef_att').split('\n').map(x => x.trim()).filter(Boolean), questions: qs });
        if (!d.name) { toast('Nhập tên sự kiện'); return false; }
        if (!(d.end > d.start)) { toast('Giờ kết thúc phải sau giờ bắt đầu'); return false; }
        if (id && d.maxParticipants > 0 && d.maxParticipants < e.regs.length) { toast(`Giới hạn không được nhỏ hơn số đã đăng ký (${e.regs.length})`); return false; }
      }
      if (!d.location || isNaN(d.lat) || isNaN(d.lng)) { toast('Cần địa điểm và tọa độ GPS hợp lệ'); return false; }
      if (!(d.ciEnd > d.ciStart)) { toast('Giờ đóng check-in phải sau giờ mở'); return false; }
      if (id) {
        const wasFull = evFull(e);
        const ch = trackChanges(e, d, { start: ['Giờ bắt đầu', fdt], end: ['Giờ kết thúc', fdt], location: ['Địa điểm', x => x], ciStart: ['Giờ tập trung / mở check-in', fdt], ciEnd: ['Đóng check-in', fdt], deadline: ['Hạn đăng ký', fdt], maxParticipants: ['Số lượng tối đa', x => x || 'không giới hạn'], fee: ['Tiền tham gia', x => x ? money(x) : 'miễn phí'] });
        Object.assign(e, d); audit('Sửa sự kiện', `${e.code} ${e.name}${ch.length ? ': ' + ch.map(x => x.field).join(', ') : ''}`);
        const imp = ch.filter(x => /Giờ|Địa điểm|Tiền tham gia/.test(x.field));
        if (imp.length) notify(e.regs.map(r => r.uid), `"${e.name}" thay đổi ${imp.map(x => x.field.toLowerCase() + ': ' + x.to).join('; ')}`, 'events/' + e.id);
        if (wasFull && !evFull(e)) notify(DB.users.filter(u => u.status === 'active' && !e.regs.some(r => r.uid === u.id)).map(u => u.id), `"${e.name}" đã mở thêm chỗ đăng ký`, 'events/' + e.id);
        toast('Đã lưu');
      } else {
        const ne = Object.assign({ id: nid('e'), code: genCode(CODE.event, DB.events), campaignId: cid, creator: ME.id, regs: [], att: [], status: 'open', term: DB.term, log: [] }, d);
        DB.events.push(ne); audit('Tạo sự kiện', `${ne.code} ${ne.name} (${c.code})`);
        notify(DB.users.filter(u => u.status === 'active').map(u => u.id), `Sự kiện mới "${ne.name}" trong ${c.name}${ne.fee ? ', tiền tham gia ' + money(ne.fee) : ''}, hạn đăng ký ${fdt(ne.deadline)}`, 'events/' + ne.id);
      }
    } }], true);
  qbRender();
}
function qbRender() {
  const el = document.getElementById('qb'); if (!el) return;
  el.innerHTML = QB.map((q, i) => `<div class="qrow"><span class="muted small">${i + 1}.</span>
    <input placeholder="Nội dung câu hỏi" value="${esc(q.label)}" oninput="QB[${i}].label=this.value" style="flex:2">
    <select onchange="QB[${i}].type=this.value;qbRender()" style="width:auto">${opts(Object.entries(Q_TYPES), q.type)}</select>
    ${['choice', 'multi'].includes(q.type) ? `<input placeholder="Phương án, cách nhau bằng dấu phẩy" value="${esc(q.options.join(', '))}" oninput="QB[${i}].options=this.value.split(',').map(x=>x.trim()).filter(Boolean)" style="flex:2">` : ''}
    <label class="chk" style="white-space:nowrap"><input type="checkbox" ${q.required ? 'checked' : ''} onchange="QB[${i}].required=this.checked">Bắt buộc</label>
    <a class="btn sm bad" onclick="QB.splice(${i},1);qbRender()">${icon('x', 14)}</a></div>`).join('') || '<p class="small muted">Chưa có câu hỏi nào. TNV chỉ cần bấm "Đăng ký tham gia".</p>';
}
function qbAdd(label = '', type = 'text', options = '') {
  QB.push({ id: nid('q'), label, type, options: options ? options.split(',').map(x => x.trim()) : [], required: !!label }); qbRender();
}

// ---------- Trang sự kiện (landing page nội bộ + điểm danh) ----------
VIEWS.events = {
  render() {
    const e = evt(PARAM);
    if (!e) return '<p>Không tìm thấy sự kiện.</p><a class="back" href="#campaigns">Danh sách chiến dịch</a>';
    return eventDetail(e);
  }
};
function eventCTA(e) {
  const reg = e.regs.find(r => r.uid === ME.id), n = Date.now();
  const fs = reg && e.fee > 0 ? feeState(ME.id, e.id) : '';
  if (reg) return `${tag(reg.late ? 'Bạn đã đăng ký (muộn)' : 'Bạn đã đăng ký', reg.late ? 'warn' : 'ok')} ${n < e.start && !attOf(e, ME.id) && e.status === 'open' ? `<a class="small" onclick="evCancel('${e.id}')" style="margin-left:6px">Hủy đăng ký</a>` : ''}
    ${fs ? `<div class="row" style="margin-top:8px">Tiền tham gia ${money(e.fee)}: ${tag(...DUES_STATUS[fs])}${unpaid(fs) ? `<button class="btn sm pri" onclick="payReport('phi','${e.id}')">Tôi đã đóng</button>` : ''}</div>` : ''}`;
  if (e.status !== 'open' || n > e.end) return tag('Sự kiện đã kết thúc');
  if (evFull(e)) return `<button class="btn big" disabled>Đã đủ số lượng</button>`;
  if (e.regClosed) return `<button class="btn big" disabled>Đã khóa đăng ký</button>`;
  return `<button class="btn pri big" onclick="evRegister('${e.id}')">Đăng ký tham gia</button>${n > e.deadline ? '<div class="small" style="margin-top:6px;color:var(--warn)">Đã quá hạn, đăng ký sẽ bị gắn nhãn "Đăng ký muộn".</div>' : ''}`;
}
function eventDetail(e) {
  const c = camp(e.campaignId), n = Date.now(), reg = e.regs.find(r => r.uid === ME.id), a = attOf(e, ME.id);
  const pct = e.maxParticipants > 0 ? Math.min(100, e.regs.length / e.maxParticipants * 100) : 0;
  const others = campEvents(c).filter(x => x.id !== e.id && x.status === 'open' && x.end > n);
  let att;
  if (!reg) att = '<p class="small muted">Đăng ký tham gia để được điểm danh.</p>';
  else if (a) att = `<div class="note">Check-in lúc <b>${fdt(a.inAt)}</b> ${a.manual ? `(điểm danh bù bởi ${esc(uname(a.by))})` : `(cách địa điểm ${distM(a.inLat, a.inLng, e.lat, e.lng)} m)`}
      ${a.outAt ? `<br>Check-out lúc <b>${fdt(a.outAt)}</b> · có mặt ${dur(a.inAt, a.outAt)}` : ''}</div>
      ${checkoutOpen(e, a) ? `<button class="btn" onclick="evCheckout('${e.id}')">Check-out</button>` : ''}`;
  else if (checkinOpen(e)) att = `<button class="btn ok" onclick="evCheckin('${e.id}')">Check-in GPS</button><p class="small muted">Cần ở trong bán kính ${RADIUS} m quanh địa điểm.</p>`;
  else att = `<p class="small muted">${n < e.ciStart ? 'Nút check-in mở lúc ' + fdt(e.ciStart) + '.' : 'Đã hết giờ check-in. Nếu bạn có mặt mà chưa điểm danh, liên hệ Ban Nhân sự để check-in bù.'}</p>`;
  return `<a class="back" href="#campaigns/${c.id}">${esc(c.name)}</a>
    <div class="hero card"><div class="row between"><span>${tag(...stateOf(e))} ${evFull(e) ? tag('Đã đủ số lượng', 'bad') : ''} <span class="small muted">${e.code}</span></span><div class="row">
      ${canOpsEvent(e) && e.status === 'open' ? `<button class="btn sm" onclick="eventForm('${c.id}','${e.id}')">${canEditEvent(e) ? 'Sửa sự kiện' : 'Sửa thông tin vận hành'}</button><button class="btn sm" onclick="completeEvent('${e.id}')">Kết thúc sự kiện</button>` : ''}
      ${canEditEvent(e) && e.status === 'completed' ? `<button class="btn sm" onclick="eventForm('${c.id}','${e.id}')">Sửa</button><button class="btn sm" onclick="reopen('event','${e.id}')">Mở lại</button>` : ''}</div></div>
      <h1 class="htitle">${esc(e.name)}</h1>
      <div class="meta"><span>${icon('clock', 14)} ${fdt(e.start)} → ${fdt(e.end)}</span><span>${icon('pin', 14)} ${esc(e.location)}</span><span>${icon('calendar', 14)} Hạn đăng ký ${fdt(e.deadline)}</span><span>${icon('wallet', 14)} ${e.fee > 0 ? 'Tiền tham gia ' + money(e.fee) : 'Không thu tiền tham gia'}</span></div>
      ${e.status === 'open' && n > e.end ? `<div class="note warn small">Sự kiện đã qua giờ kết thúc. Nếu không ai bấm "Kết thúc", hệ thống tự kết thúc lúc ${fdt(e.end + 3 * DAY)}.</div>` : ''}
      <div class="row between" style="margin-top:14px;align-items:flex-end"><div style="flex:1;min-width:200px;max-width:380px"><div class="small"><b>${quotaText(e)}</b></div>
        ${e.maxParticipants > 0 ? `<div class="quota"><div style="width:${pct}%;background:${evFull(e) ? 'var(--bad)' : 'var(--pri)'}"></div></div>` : ''}</div><div>${eventCTA(e)}</div></div></div>
    <div class="grid cgrid">
      <div class="card md">${md(e.description) || '<p class="muted">Chưa có mô tả.</p>'}${attachHtml(e.attachments)}
        ${e.questions.length ? `<h3>Khi đăng ký bạn sẽ trả lời</h3><ul>${e.questions.map(q => `<li>${esc(q.label)}${q.required ? ' <span style="color:var(--bad)">*</span>' : ''} <span class="muted small">(${Q_TYPES[q.type]})</span></li>`).join('')}</ul>` : ''}</div>
      <div><div class="card"><h2>Điểm danh</h2><p class="small">Giờ tập trung / check-in: ${fdt(e.ciStart)} → ${fdt(e.ciEnd)}<br>Bán kính cho phép: ${RADIUS} m · Tọa độ ${e.lat}, ${e.lng}</p>${att}</div>${eventSessionCard(e)}
        ${others.length ? `<div class="card"><h2>Sự kiện khác trong chiến dịch</h2><p class="small muted">Bạn được đăng ký nhiều sự kiện nếu còn chỗ.</p>${others.map(x => `<div class="small" style="margin:6px 0"><a href="#events/${x.id}">${esc(x.name)}</a> · ${fd(x.start)} ${x.regs.some(r => r.uid === ME.id) ? tag('Đã đăng ký', 'ok') : evFull(x) ? tag('Đủ', 'bad') : ''}</div>`).join('')}</div>` : ''}
        <div class="card"><h2>Theo dõi lộ trình <span class="tag">V2.0</span></h2><p class="small muted">Phiên bản 2.0: ghi vị trí 3 phút/lần, cảnh báo khi đứng yên quá 20 phút.</p><button class="btn" disabled>Tôi đang nghỉ an toàn</button></div></div></div>
    ${canSeeRegs(e) ? regTable(e) : ''}${logHtml(e.log)}`;
}
function regTable(e) {
  const qs = e.questions || [], manual = can('attendance.manual_checkin') && e.status === 'open' && Date.now() >= e.ciStart;
  const fc = can('dues.confirm'), ng = e.regs.filter(r => r.guest).length;
  const feeCell = r => { const st = feeState(r.uid, e.id); return `<td>${tag(...DUES_STATUS[st])}${fc && unpaid(st) ? `<div style="margin-top:4px"><button class="btn sm" onclick="recordPaid('phi','${e.id}','${r.uid}')">Ghi nhận đã thu</button></div>` : ''}</td>`; };
  const rows = e.regs.map(r => { const a = attOf(e, r.uid); const d = a && !a.manual ? distM(a.inLat, a.inLng, e.lat, e.lng) : null; return `<tr><td>${r.guest ? `${esc(r.guest.name)} ${tag('TNV ngoài', 'pri')}<div class="small muted">${esc([r.guest.phone, r.guest.org, r.guest.note].filter(Boolean).join(' · '))}</div>${canAddGuest(e) && !a && feeState(r.uid, e.id) !== 'xac_nhan' ? `<a class="small linkbad" onclick="removeGuest('${e.id}','${r.uid}')">Bỏ khỏi danh sách</a>` : ''}` : `${esc(uname(r.uid))}<div class="small muted">${esc((user(r.uid) || {}).ban || '')}</div>`}</td><td class="small">${fdt(r.at)} ${r.late ? tag('Đăng ký muộn', 'warn') : ''}</td>
    ${qs.map(q => `<td class="small">${esc(ansText((r.answers || {})[q.id])) || '<span class="muted">—</span>'}</td>`).join('')}
    <td>${a ? `${fdt(a.inAt)}<div>${a.manual ? tag('Bù bởi ' + uname(a.by), 'warn') : tag(d + ' m', 'ok')}</div>` : manual ? `<button class="btn sm" onclick="manualCheckin('${e.id}','${r.uid}')">Check-in bù</button>` : tag('Chưa', 'bad')}</td>
    <td class="small">${a && a.outAt ? fdt(a.outAt) + `<div class="muted">${dur(a.inAt, a.outAt)}</div>` : '—'}</td>${e.fee > 0 ? feeCell(r) : ''}</tr>`; }).join('');
  return `<div class="card"><div class="row between"><h2 style="margin:0">Đăng ký & điểm danh (${e.att.length}/${e.regs.length})${ng ? ` <span class="small muted">· gồm ${ng} TNV ngoài</span>` : ''}</h2><div class="row">${canAddGuest(e) ? `<button class="btn sm" onclick="addGuest('${e.id}')">Thêm TNV ngoài</button>` : ''}${canOpsEvent(e) && e.status === 'open' ? `<button class="btn sm" onclick="toggleReg('${e.id}')">${e.regClosed ? 'Mở lại form đăng ký' : 'Khóa form đăng ký'}</button>` : ''}${e.regs.length ? `<button class="btn sm" onclick="evExport('${e.id}')">Xuất CSV</button>` : ''}</div></div>
    <div class="tw" style="margin-top:10px"><table class="t"><tr><th>TNV</th><th>Đăng ký lúc</th>${qs.map(q => `<th>${esc(q.label)}</th>`).join('')}<th>Check-in</th><th>Check-out</th>${e.fee > 0 ? '<th>Tiền tham gia ' + money(e.fee) + '</th>' : ''}</tr>${rows || `<tr><td colspan="${5 + qs.length}" class="muted">Chưa có ai đăng ký</td></tr>`}</table></div></div>`;
}
function evRegister(id) {
  const e = evt(id), qs = e.questions || [];
  if (!regOpen(e)) return toast(evFull(e) ? 'Đã đủ số lượng' : 'Form đăng ký đang khóa');
  const field = q => {
    const nm = 'cq_' + q.id;
    if (q.type === 'text') return `<input id="${nm}">`;
    if (q.type === 'para') return `<textarea id="${nm}"></textarea>`;
    const choices = q.type === 'yesno' ? ['Có', 'Không'] : q.options;
    return `<div class="row">${choices.map(o => `<label class="chk"><input type="${q.type === 'multi' ? 'checkbox' : 'radio'}" name="${nm}" value="${esc(o)}">${esc(o)}</label>`).join('')}</div>`;
  };
  modal('Đăng ký: ' + esc(e.name), `${Date.now() > e.deadline ? '<div class="note warn small">Đã quá hạn đăng ký, bạn sẽ bị gắn nhãn "Đăng ký muộn".</div>' : ''}
    ${e.maxParticipants > 0 ? `<p class="small muted">Còn ${e.maxParticipants - e.regs.length} chỗ.</p>` : ''}
    ${e.fee > 0 ? `<div class="note small">Sự kiện thu tiền tham gia <b>${money(e.fee)}</b> (ăn uống, đi lại, sinh hoạt TNV). Đăng ký xong, bạn đóng tiền rồi bấm "Tôi đã đóng" để Ban Tài chính xác nhận.</div>` : ''}
    ${qs.map(q => `<label class="qlabel">${esc(q.label)}${q.required ? ' <span style="color:var(--bad)">*</span>' : ''}</label>${field(q)}`).join('') || '<p>Xác nhận đăng ký tham gia sự kiện này?</p>'}`,
    [{ label: 'Gửi đăng ký', run() {
      const answers = {};
      for (const q of qs) {
        let a;
        if (q.type === 'text' || q.type === 'para') a = v('cq_' + q.id);
        else { const ch = [...document.querySelectorAll(`[name="cq_${q.id}"]:checked`)].map(x => x.value); a = q.type === 'multi' ? ch : ch[0] || ''; }
        if (q.required && (!a || !a.length)) { toast('Vui lòng trả lời: ' + q.label); return false; }
        answers[q.id] = a;
      }
      if (evFull(e)) { toast('Rất tiếc, vừa đủ số lượng'); return true; }
      const late = Date.now() > e.deadline;
      e.regs.push({ uid: ME.id, at: Date.now(), late, answers }); audit('Đăng ký sự kiện', `${e.code} ${e.name}${late ? ' (muộn)' : ''}`);
      if (evFull(e)) { notify([e.creator], `"${e.name}" đã đủ ${e.maxParticipants} người, form đăng ký đã tự khóa`, 'events/' + e.id); audit('Khóa đăng ký', e.code + ' (đủ số lượng)'); }
      toast((late ? 'Đã đăng ký (gắn nhãn muộn)' : 'Đăng ký thành công') + (e.fee > 0 ? '. Nhớ đóng tiền tham gia ' + money(e.fee) : ''));
    } }]);
}
function evCancel(id) {
  const e = evt(id);
  if (attOf(e, ME.id)) return toast('Bạn đã check-in, không hủy được');
  if (e.fee > 0 && feeState(ME.id, e.id) === 'xac_nhan') return toast('Bạn đã đóng tiền tham gia. Muốn hủy và hoàn tiền, liên hệ Ban Tài chính.');
  if (!confirm('Hủy đăng ký sự kiện này?')) return;
  e.regs = e.regs.filter(r => r.uid !== ME.id); DB.dues = DB.dues.filter(d => !(d.eventId === e.id && d.uid === ME.id && d.status !== 'xac_nhan')); audit('Hủy đăng ký sự kiện', `${e.code} ${e.name}`); save(); render();
}
function evExport(id) {
  const e = evt(id), qs = e.questions || [];
  const q = s => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const rows = [['Họ tên', 'Loại', 'Email / SĐT', 'Ban / đơn vị', 'Đăng ký lúc', 'Muộn', ...qs.map(x => x.label), 'Check-in', 'Check-in bù', 'Check-out', 'Tiền tham gia'].map(q).join(',')]
    .concat(e.regs.map(r => { const g = r.guest, u = g ? { name: g.name, email: g.phone, ban: g.org } : user(r.uid) || {}, a = attOf(e, r.uid) || {}; return [u.name, g ? 'TNV ngoài' : 'Thành viên', u.email, u.ban, fdt(r.at), r.late ? 'Có' : '', ...qs.map(x => ansText((r.answers || {})[x.id])), fdt(a.inAt), a.manual ? 'Có' : '', fdt(a.outAt), e.fee > 0 ? DUES_STATUS[feeState(r.uid, e.id)][0] : 'Không thu'].map(q).join(','); }));
  download(`${e.code}-dang-ky.csv`, '﻿' + rows.join('\n'), 'text/csv');
}
// ----- TNV ngoài: người không phải thành viên, không có tài khoản; người quản lý đăng ký thêm vào danh sách -----
const canAddGuest = e => e.status === 'open' && (canSeeRegs(e) || can('dues.confirm'));
function addGuest(id) {
  const e = evt(id); if (!canAddGuest(e)) return toast('Bạn không có quyền thêm TNV ngoài');
  if (evFull(e)) return toast('Sự kiện đã đủ số lượng');
  const fc = can('dues.confirm') && e.fee > 0;
  modal('Thêm TNV ngoài · ' + esc(e.name), `<p class="small muted">Người tham gia không phải thành viên chi hội (không có tài khoản). Được tính vào chỉ tiêu, điểm danh và danh sách xuất CSV.</p>
    <div class="grid g2"><div><label>Họ tên</label><input id="gu_n"></div><div><label>Số điện thoại</label><input id="gu_p"></div><div><label>Trường / đơn vị</label><input id="gu_o"></div><div><label>Ghi chú</label><input id="gu_x"></div></div>
    ${fc ? `<label class="chk" style="margin-top:10px"><input type="checkbox" id="gu_paid"> Đã thu tiền tham gia ${money(e.fee)}</label><select id="gu_m" style="width:auto">${opts([['tien_mat', 'Tiền mặt'], ['chuyen_khoan', 'Chuyển khoản']])}</select>`
      : e.fee > 0 ? '<p class="small muted">Tiền tham gia của TNV ngoài do Ban Tài chính ghi nhận khi nhận tiền.</p>' : ''}`,
    [{ label: 'Thêm', run() {
      if (!v('gu_n')) { toast('Nhập họ tên'); return false; }
      const r = { uid: 'g:' + nid('g'), at: Date.now(), late: Date.now() > e.deadline, answers: {}, guest: { name: v('gu_n'), phone: v('gu_p'), org: v('gu_o'), note: v('gu_x'), by: ME.id } };
      e.regs.push(r); audit('Thêm TNV ngoài', `${e.code}: ${r.guest.name}${r.guest.phone ? ' · ' + r.guest.phone : ''}`);
      if (fc && document.getElementById('gu_paid').checked) {
        const d = { id: nid('du'), code: genCode(CODE.fee, DB.dues), uid: r.uid, kind: 'phi', quarter: '', eventId: e.id, colId: '', amount: e.fee, method: v('gu_m'), proof: '', note: 'Ban Tài chính ghi nhận khi thêm TNV ngoài', status: 'xac_nhan', at: Date.now(), confirmedBy: ME.id, confirmedAt: Date.now() };
        DB.dues.push(d); ledgerForDues(d); audit('Ghi nhận đã thu', `${d.code} ${r.guest.name} ${payLabel(d)}`);
      }
      toast('Đã thêm ' + r.guest.name);
    } }]);
}
function removeGuest(id, uid) {
  const e = evt(id), r = e.regs.find(x => x.uid === uid); if (!r || !confirm(`Bỏ ${r.guest.name} khỏi danh sách đăng ký?`)) return;
  e.regs = e.regs.filter(x => x.uid !== uid); DB.dues = DB.dues.filter(d => !(d.uid === uid && d.status !== 'xac_nhan')); audit('Bỏ TNV ngoài', `${e.code}: ${r.guest.name}`); save(); render();
}
function toggleReg(id) {
  const e = evt(id); e.regClosed = !e.regClosed;
  audit(e.regClosed ? 'Khóa form đăng ký' : 'Mở lại form đăng ký', `${e.code} ${e.name}`); save(); render();
}
// ----- Dashboard quản lý mọi form đăng ký sự kiện -----
function regState(e) {
  const n = Date.now();
  if (e.status !== 'open' || n > e.end) return ['Đã kết thúc', '', 4];
  if (e.regClosed) return ['Đã khóa', 'bad', 3];
  if (evFull(e)) return ['Đủ người · tự khóa', 'bad', 2];
  if (n > e.deadline) return ['Quá hạn · nhận muộn', 'warn', 1];
  return ['Đang mở', 'ok', 0];
}
UI.regs = { camp: '', st: 'active' };
VIEWS.regs = {
  render() {
    if (!canRegsDash()) return '<p>Bạn không có quyền xem trang này.</p>';
    const n = Date.now(), f = UI.regs;
    const all = DB.events.filter(termVisible).filter(e => e.term === DB.term || !e.term);
    const list = all.filter(e => (!f.camp || e.campaignId === f.camp) && (f.st === 'all' || (f.st === 'active' ? regState(e)[2] < 4 : regState(e)[0] === f.st)))
      .sort((a, b) => regState(a)[2] - regState(b)[2] || a.deadline - b.deadline);
    const open = all.filter(e => regState(e)[2] === 0), soon = open.filter(e => e.deadline - n < 2 * DAY);
    const stat = (k, v, s) => `<div class="stat"><div><div class="k">${k}</div><div class="v">${v}</div>${s ? `<div class="s">${s}</div>` : ''}</div></div>`;
    return `<h1>Quản lý form đăng ký</h1><p class="sub">Mọi form đăng ký sự kiện của khóa ${esc(DB.term)}: số người so với chỉ tiêu, hạn, đăng ký muộn, điểm danh. Bấm tên sự kiện để xem câu trả lời.</p>
      <div class="grid g4" style="margin-bottom:14px">${stat('Form đang mở', open.length)}${stat('Hết hạn trong 48 giờ', soon.length, soon.map(e => esc(e.name)).slice(0, 2).join(', '))}
        ${stat('Tổng lượt đăng ký', all.reduce((s, e) => s + e.regs.length, 0), `${all.reduce((s, e) => s + e.regs.filter(r => r.late).length, 0)} đăng ký muộn`)}${stat('Form đã đủ người', all.filter(evFull).length)}</div>
      <div class="filters"><select onchange="UI.regs.camp=this.value;render()"><option value="">Mọi chiến dịch</option>${opts(campOpts(), f.camp)}</select>
        <select onchange="UI.regs.st=this.value;render()">${opts([['active', 'Chưa kết thúc'], ['all', 'Tất cả'], ['Đang mở', 'Đang mở'], ['Quá hạn · nhận muộn', 'Quá hạn · nhận muộn'], ['Đủ người · tự khóa', 'Đủ người'], ['Đã khóa', 'Đã khóa'], ['Đã kết thúc', 'Đã kết thúc']], f.st)}</select></div>
      <div class="tw"><table class="t"><tr><th>Sự kiện</th><th>Diễn ra</th><th>Hạn đăng ký</th><th style="min-width:160px">Đăng ký / chỉ tiêu</th><th>Muộn</th><th>Đã check-in</th><th>Phí</th><th>Trạng thái form</th><th style="min-width:200px"></th></tr>
      ${list.map(e => { const st = regState(e), pct = e.maxParticipants ? Math.min(100, e.regs.length / e.maxParticipants * 100) : 0;
        return `<tr><td><a href="#events/${e.id}"><b>${esc(e.name)}</b></a><div class="small muted">${e.code} · ${esc((camp(e.campaignId) || {}).name || '')}</div></td><td class="small">${fdt(e.start)}</td>
        <td class="small">${fdt(e.deadline)}${st[2] === 0 && e.deadline - n < 2 * DAY ? '<div>' + tag('Sắp hết hạn', 'warn') + '</div>' : ''}</td>
        <td><b>${e.regs.length}</b>${e.maxParticipants ? ' / ' + e.maxParticipants : ' · không giới hạn'}${e.maxParticipants ? `<div class="quota"><div style="width:${pct}%;background:${evFull(e) ? 'var(--bad)' : 'var(--pri)'}"></div></div>` : ''}</td>
        <td>${e.regs.filter(r => r.late).length || '—'}</td><td>${e.att.length}/${e.regs.length}</td><td class="small">${e.fee > 0 ? `${money(e.fee)}<div class="muted">${e.regs.filter(r => feeState(r.uid, e.id) === 'xac_nhan').length}/${e.regs.length} đã đóng</div>` : 'Không thu'}</td><td>${tag(st[0], st[1])}</td>
        <td><div class="row"><a class="btn sm" href="#events/${e.id}">Xem câu trả lời</a>${e.regs.length && canSeeRegs(e) ? `<button class="btn sm" onclick="evExport('${e.id}')">CSV</button>` : ''}${canOpsEvent(e) && st[2] < 4 && !evFull(e) ? `<button class="btn sm" onclick="toggleReg('${e.id}')">${e.regClosed ? 'Mở lại' : 'Khóa'}</button>` : ''}</div></td></tr>`; }).join('') || '<tr><td colspan="9" class="muted">Không có form nào</td></tr>'}</table></div>`;
  }
};
// ----- Check-in / check-out -----
function evCheckin(id) {
  const e = evt(id);
  modal('Check-in GPS', `<p class="small">Hệ thống lấy tọa độ hiện tại để kiểm tra bạn ở trong bán kính ${RADIUS} m quanh "${esc(e.location)}".</p>
    <div class="row"><button class="btn pri" onclick="gpsThen(p=>doCheckin('${id}',p.lat,p.lng))">Dùng vị trí thật của thiết bị</button></div>
    <div class="row" style="margin-top:8px"><span class="small muted">Mô phỏng:</span><button class="btn sm" onclick="simPos('${id}',60,'in')">Đang ở gần (~60 m)</button><button class="btn sm" onclick="simPos('${id}',2000,'in')">Đang ở xa (~2 km)</button></div>
    <p class="small muted" style="margin-top:8px">Tọa độ chỉ lưu trong trình duyệt của máy này.</p>`);
}
function evCheckout(id) {
  modal('Check-out', `<p class="small">Ghi nhận giờ ra về. Tọa độ được ghi lại để đối chiếu, không chặn theo khoảng cách.</p>
    <div class="row"><button class="btn pri" onclick="gpsThen(p=>doCheckout('${id}',p.lat,p.lng))">Dùng vị trí thật</button><button class="btn" onclick="simPos('${id}',80,'out')">Mô phỏng vị trí</button></div>`);
}
function simPos(id, m, kind) {
  const e = evt(id), ang = Math.random() * 2 * Math.PI, dLat = m / 111320 * Math.cos(ang), dLng = m / (111320 * Math.cos(e.lat * Math.PI / 180)) * Math.sin(ang);
  (kind === 'in' ? doCheckin : doCheckout)(id, e.lat + dLat, e.lng + dLng);
}
function gpsThen(fn) {
  if (!navigator.geolocation) return toast('Thiết bị không hỗ trợ GPS');
  navigator.geolocation.getCurrentPosition(p => fn({ lat: p.coords.latitude, lng: p.coords.longitude }), () => toast('Không lấy được vị trí'), { enableHighAccuracy: true, timeout: 10000 });
}
function doCheckin(id, lat, lng) {
  const e = evt(id), d = distM(lat, lng, e.lat, e.lng);
  if (!checkinOpen(e)) { closeModal(); return toast('Ngoài khung giờ check-in hợp lệ (' + fdt(e.ciStart) + ' → ' + fdt(e.ciEnd) + ')'); }
  if (d > RADIUS) { audit('Check-in bị chặn', `${e.code}: cách ${d} m`); save(); closeModal(); return toast(`Bạn đang cách địa điểm ${d} m (quá ${RADIUS} m), chưa check-in được`); }
  e.att.push({ uid: ME.id, inAt: Date.now(), inLat: lat, inLng: lng }); audit('Check-in GPS', `${e.code} (${d} m)`); closeModal(); save(); toast(`Đã check-in, cách địa điểm ${d} m`); render();
}
function doCheckout(id, lat, lng) {
  const e = evt(id), a = attOf(e, ME.id);
  if (!checkoutOpen(e, a)) { closeModal(); return toast('Đã hết thời gian check-out'); }
  Object.assign(a, { outAt: Date.now(), outLat: lat, outLng: lng }); audit('Check-out', `${e.code} (có mặt ${dur(a.inAt, a.outAt)})`); closeModal(); save(); toast('Đã check-out'); render();
}
function manualCheckin(id, uid) {
  const e = evt(id);
  modal('Check-in bù: ' + esc(uname(uid)), `<p class="small">Điểm danh thủ công cho TNV (ví dụ không có GPS, điện thoại hết pin). Thao tác được ghi log.</p><label>Giờ có mặt</label><input id="mc_t" type="datetime-local" value="${toDT(Math.min(Date.now(), Math.max(e.ciStart, e.start)))}"><label>Ghi chú</label><input id="mc_n" placeholder="Lý do điểm danh bù">`,
    [{ label: 'Xác nhận check-in bù', run() {
      if (!v('mc_n')) { toast('Nhập lý do'); return false; }
      e.att.push({ uid, inAt: fromDT(v('mc_t')), manual: true, by: ME.id, note: v('mc_n') });
      audit('Check-in bù', `${e.code}: ${uname(uid)} (${v('mc_n')})`); notify([uid], `${who(ME)} đã check-in bù cho bạn ở "${e.name}"`, 'events/' + e.id);
    } }]);
}

// ---------- Không gian báo cáo (KGBC) ----------
const spaceFlag = s => !s.members.some(id => user(id) && ['SA', 'CHT'].includes(user(id).role));
// Super Admin xem được toàn bộ nội dung mọi KGBC kể cả khi chưa được add; CHT chưa được add vẫn chỉ xem thông tin tổng quát
const canSeeSpace = s => s.members.includes(ME.id) || ME.role === 'SA';
// Người tạo KGBC và Super Admin sửa được KGBC: đổi tên, sự kiện, thêm / bớt thành viên
const canEditSpace = s => s.creator === ME.id || ME.role === 'SA';
UI.kg = { mode: 'nguoi', range: 'today', from: '', to: '' };
VIEWS.kgbc = {
  render() {
    const [p0, p1 = '', p2] = PARAM.split('/'), s = DB.spaces.find(x => x.id === p0);
    if (s && canSeeSpace(s)) return spaceDetail(s, p1, p2);
    const mine = DB.spaces.filter(x => x.members.includes(ME.id)), others = isAdmin() ? DB.spaces.filter(x => !x.members.includes(ME.id)) : [];
    const editBtn = x => canEditSpace(x) ? `<button class="btn sm" onclick="spaceForm('${x.id}')">Sửa / thêm người</button>` : '';
    const link = x => x.kind === 'su_kien' ? 'Sự kiện: ' + esc((evt(x.eventId) || {}).name || '') : x.kind === 'doi' ? 'Đội, nhóm việc' : 'Họp thường kỳ';
    const card = x => `<div class="card" style="margin:0"><div class="row between"><h2 style="margin:0"><a href="#kgbc/${x.id}">${esc(x.name)}</a></h2>${spaceFlag(x) ? tag('Vi phạm: chưa add Admin/CHT', 'bad') : ''}</div>
      <div class="small muted" style="margin-top:6px">${link(x)} · Tạo bởi ${esc(uname(x.creator))} · ${x.members.length} thành viên · ${DB.reports.filter(r => r.spaceId === x.id).length} báo cáo · ${spaceTasks(x).length} phiếu nộp</div>${editBtn(x) ? `<div style="margin-top:8px">${editBtn(x)}</div>` : ''}</div>`;
    return `<div class="row between"><div><h1>Báo cáo công việc</h1><p class="sub">Không gian báo cáo (KGBC) theo sự kiện, họp thường kỳ hoặc đội. Mỗi KGBC có báo cáo ngày, phiếu nộp công việc / kế hoạch và nơi tổng hợp link, file. TNV báo trong ban, TB/PB báo trong BCH, BTT báo trong BTT.</p></div>${can('report_space.create') ? `<button class="btn pri" onclick="spaceForm()">Tạo KGBC</button>` : ''}</div>
      ${s && !s.members.includes(ME.id) ? '<div class="note warn">Bạn không phải thành viên KGBC này nên chỉ xem được thông tin tổng quát.</div>' : ''}
      ${kgbcDash()}${myTasksHtml()}<h3>KGBC của tôi</h3><div class="grid g2">${mine.map(card).join('') || '<p class="muted">Bạn chưa thuộc KGBC nào</p>'}</div>
      ${others.length ? `<h3>KGBC khác ${ME.role === 'SA' ? '(bạn chưa được add; Super Admin vẫn mở xem được đầy đủ)' : '(bạn chưa được add nên chỉ xem thông tin tổng quát)'}</h3><div class="grid g2">${others.map(x => `<div class="card" style="margin:0"><div class="row between">${ME.role === 'SA' ? `<a href="#kgbc/${x.id}"><b>${esc(x.name)}</b></a>` : `<b>${esc(x.name)}</b>`}${spaceFlag(x) ? tag('Vi phạm', 'bad') : ''}</div><div class="small muted" style="margin-top:6px">Người tạo: ${esc(uname(x.creator))} (${esc((user(x.creator) || {}).ban || '')}) · ${x.members.length} thành viên · ${DB.reports.filter(r => r.spaceId === x.id).length} báo cáo</div>${editBtn(x) ? `<div style="margin-top:8px">${editBtn(x)}</div>` : ''}</div>`).join('')}</div>` : ''}`;
  }
};
function spaceForm(id) {
  const s = id ? DB.spaces.find(x => x.id === id) : null;
  if (s && !canEditSpace(s)) return toast('Chỉ người tạo KGBC hoặc Super Admin sửa được');
  const owner = s ? s.creator : ME.id, has = uid => s ? s.members.includes(uid) : uid === ME.id;
  const cand = DB.users.filter(u => u.status === 'active' || (s && s.members.includes(u.id)));
  modal(s ? 'Sửa KGBC · thêm / bớt người' : 'Tạo không gian báo cáo', `<label>Tên KGBC</label><input id="sf_name" value="${esc(s ? s.name : '')}"><div class="grid g2"><div><label>Loại</label><select id="sf_kind">${opts([['su_kien', 'Gắn với sự kiện'], ['hop', 'Họp thường kỳ'], ['doi', 'Đội, nhóm việc']], s ? s.kind : '')}</select></div>
    <div><label>Sự kiện</label><select id="sf_e"><option value="">(không)</option>${opts(DB.events.filter(e => e.term === DB.term || (s && e.id === s.eventId)).map(e => [e.id, `${e.code} · ${e.name}`]), s ? s.eventId : '')}</select></div></div>
    <div class="row between" style="margin-top:12px"><label style="margin:0">Thành viên <span class="muted small" id="sf_cnt"></span></label><input id="sf_q" placeholder="Lọc tên, mã TNV, ban" style="max-width:220px" oninput="const q=this.value.toLowerCase();document.querySelectorAll('.sfrow').forEach(r=>r.style.display=r.dataset.k.includes(q)?'':'none')"></div>
    <div class="pick">${cand.map(u => `<label class="chk sfrow" data-k="${esc((u.name + ' ' + (u.code || '') + ' ' + u.ban + ' ' + u.role).toLowerCase())}"><input type="checkbox" class="sfm" value="${u.id}" ${has(u.id) ? 'checked' : ''} ${u.id === owner ? 'disabled' : ''}> ${esc(who(u))} <span class="muted">${u.role} · ${esc(u.ban)}${u.id === owner ? ' · người tạo' : ''}${u.status !== 'active' ? ' · ' + STATUS[u.status][0] : ''}</span></label>`).join('')}</div>
    ${s ? '<p class="small muted">Bỏ tích là gỡ người khỏi KGBC: báo cáo cũ của họ vẫn giữ lại, họ không xem và không báo cáo thêm được nữa.</p>' : ''}
    <div class="note warn small">Quy định: nên add Admin hoặc CHT vào KGBC. Nếu không, KGBC bị gắn cờ vi phạm; CHT chỉ thấy thông tin tổng quát, Super Admin vẫn mở xem được đầy đủ.</div>`,
    [{ label: s ? 'Lưu' : 'Tạo', run() {
      if (!v('sf_name')) { toast('Nhập tên'); return false; }
      const members = [owner, ...[...document.querySelectorAll('.sfm:checked')].map(c => c.value).filter(x => x !== owner)];
      const e = evt(v('sf_e')), base = { name: v('sf_name'), kind: v('sf_kind'), eventId: e ? e.id : '', campaignId: e ? e.campaignId : s && v('sf_kind') === 'doi' ? s.campaignId : '' };
      if (!s) {
        const ns = Object.assign({ id: nid('s'), creator: ME.id, members, at: Date.now() }, base);
        DB.spaces.unshift(ns); notify(members.filter(x => x !== ME.id), `${who(ME)} đã thêm bạn vào KGBC "${ns.name}"`, 'kgbc/' + ns.id); audit('Tạo KGBC', ns.name + (spaceFlag(ns) ? ' (vi phạm: thiếu Admin/CHT)' : ''));
        return;
      }
      const add = members.filter(x => !s.members.includes(x)), rem = s.members.filter(x => !members.includes(x)), oldName = s.name;
      Object.assign(s, base, { members, editedAt: Date.now(), editedBy: ME.id });
      notify(add.filter(x => x !== ME.id), `${who(ME)} đã thêm bạn vào KGBC "${s.name}"`, 'kgbc/' + s.id);
      notify(rem.filter(x => x !== ME.id), `${who(ME)} đã gỡ bạn khỏi KGBC "${s.name}"`, 'kgbc');
      audit('Sửa KGBC', `${oldName}${oldName !== s.name ? ' → ' + s.name : ''}${add.length ? ' · thêm: ' + add.map(uname).join(', ') : ''}${rem.length ? ' · gỡ: ' + rem.map(uname).join(', ') : ''}${spaceFlag(s) ? ' (vi phạm: thiếu Admin/CHT)' : ''}`);
      toast(`Đã lưu${add.length ? ` · thêm ${add.length} người` : ''}${rem.length ? ` · gỡ ${rem.length} người` : ''}`);
    } }]);
}
function rangeOf() {
  const f = UI.kg, t0 = dayStart(Date.now());
  if (f.range === 'today') return [t0, t0 + DAY]; if (f.range === 'yesterday') return [t0 - DAY, t0];
  if (f.range === 'month') { const d = new Date(); return [new Date(d.getFullYear(), d.getMonth(), 1).getTime(), t0 + DAY]; }
  return [f.from ? dayStart(new Date(f.from)) : 0, f.to ? dayStart(new Date(f.to)) + DAY : Infinity];
}
const canEditReport = r => r.uid === ME.id || can('report.edit_all');
function spaceDetail(s, sub = '', tid) {
  const f = UI.kg, [a, b] = rangeOf();
  const reps = DB.reports.filter(r => r.spaceId === s.id && r.day >= a && r.day < b).sort((x, y) => y.day - x.day || y.at - x.at);
  const submitted = new Set(reps.map(r => r.uid)), members = s.members.filter(id => user(id));
  const key = { nguoi: r => uname(r.uid), ban: r => user(r.uid) ? user(r.uid).ban : '?', role: r => user(r.uid) ? ROLES[user(r.uid).role] : '?' }[f.mode];
  const groups = {}; reps.forEach(r => (groups[key(r)] = groups[key(r)] || []).push(r));
  const repHtml = r => `<div class="report"><div class="hd">${ava(user(r.uid))}<div style="flex:1"><b>${esc(r.title)}</b> <span class="small muted">${r.code}</span>
      <div class="small muted">${esc(uname(r.uid))} · Ngày báo cáo ${fd(r.day)} ${dayStart(r.at) > r.day ? tag('Báo cáo bù · tạo lúc ' + fdt(r.at), 'warn') : '· ' + fdt(r.at)} ${r.editedAt ? tag('Đã sửa ' + fdt(r.editedAt) + (r.editedBy !== r.uid ? ' bởi ' + uname(r.editedBy) : '')) : ''}</div></div>
      ${canEditReport(r) ? `<button class="btn sm" onclick="reportForm('${s.id}','${r.id}')">Sửa</button>` : ''}</div><dl>
    ${r.share ? `<dt>Nội dung chia sẻ</dt><dd>${esc(r.share)}</dd>` : ''}<dt>Đã làm</dt><dd>${esc(r.done)}</dd><dt>Kế hoạch tiếp theo</dt><dd>${esc(r.next)}</dd>
    ${r.help || r.tags.length ? `<dt>Cần hỗ trợ</dt><dd>${esc(r.help)} ${r.tags.map(t => tag('@' + uname(t), 'pri')).join(' ')}</dd>` : ''}
    ${r.files.length ? `<dt>File đính kèm</dt><dd>${fileList(r.files)}</dd>` : ''}</dl></div>`;
  const member = s.members.includes(ME.id);
  return `<a class="back" href="#kgbc">Các KGBC</a><div class="row between" style="margin-top:8px"><h1>${esc(s.name)}</h1><div class="row">${canEditSpace(s) ? `<button class="btn" onclick="spaceForm('${s.id}')">Sửa / thêm người</button>` : ''}${member && !sub ? `<button class="btn pri" onclick="reportForm('${s.id}')">Thêm báo cáo ngày</button>` : ''}</div></div>
    ${member ? '' : '<div class="note warn small">Bạn chưa được add vào KGBC này. Super Admin vẫn xem được toàn bộ báo cáo nhưng không nộp báo cáo ở đây; muốn tham gia thì bấm "Sửa / thêm người" để tự add.</div>'}
    <p class="sub">${members.length} thành viên: ${members.map(id => esc(uname(id))).join(', ')}. Tạo bởi ${esc(uname(s.creator))}${s.editedAt ? ` · sửa lần cuối ${fdt(s.editedAt)} bởi ${esc(uname(s.editedBy))}` : ''} ${s.eventId ? '· sự kiện <a href="#events/' + s.eventId + '">' + esc((evt(s.eventId) || {}).name || '') + '</a>' : ''} ${spaceFlag(s) ? tag('Chưa add Admin/CHT', 'bad') : ''}</p>
    ${spaceTabs(s, sub)}` + (sub === 'tasks' ? spaceTasksHtml(s) : sub === 'files' ? spaceFilesHtml(s) : sub === 't' ? ((t => t ? taskDetail(s, t) : '<p>Không tìm thấy phiếu này.</p>')(DB.tasks.find(x => x.id === tid && x.spaceId === s.id))) : `
    <div class="filters"><select onchange="UI.kg.mode=this.value;render()">${opts([['nguoi', 'Xem theo người'], ['ban', 'Theo phòng ban'], ['role', 'Theo vai trò']], f.mode)}</select>
      <select onchange="UI.kg.range=this.value;render()">${opts([['today', 'Hôm nay'], ['yesterday', 'Hôm qua'], ['month', 'Tháng này'], ['custom', 'Tùy chọn']], f.range)}</select>
      ${f.range === 'custom' ? `<input type="date" value="${f.from}" onchange="UI.kg.from=this.value;render()"><input type="date" value="${f.to}" onchange="UI.kg.to=this.value;render()">` : ''}</div>
    <div class="grid g2"><div>${Object.entries(groups).map(([g, rs]) => `<h3>${esc(g)} <span class="muted small">(${rs.length})</span></h3>${rs.map(repHtml).join('')}`).join('') || '<p class="muted">Không có báo cáo trong khoảng thời gian này</p>'}</div>
      <div><div class="card"><h2>Tiến độ: ${submitted.size}/${members.length} báo cáo</h2><div class="barbg"><div class="bar" style="width:${submitted.size / Math.max(1, members.length) * 100}%"></div></div>
        <h3>Chưa nộp</h3>${members.filter(id => !submitted.has(id)).map(id => `<div class="small">${esc(uname(id))} <span class="muted">${user(id).role}</span></div>`).join('') || '<p class="small muted">Mọi người đã nộp</p>'}
        <p class="small muted" style="margin-top:10px">Ngày nghỉ không cần báo cáo. Báo cáo bù cho ngày trước vẫn được ghi nhận kèm thời điểm tạo thật.</p></div></div></div>`);
}
function reportForm(sid, rid) {
  const s = DB.spaces.find(x => x.id === sid), r = rid ? DB.reports.find(x => x.id === rid) : null;
  const val = k => esc(r ? r[k] : '');
  modal(r ? 'Sửa báo cáo ' + r.code : 'Báo cáo công việc', `<div class="grid g2"><div><label>Ngày báo cáo (được báo bù ngày trước)</label><input id="rf_day" type="date" value="${toDay(r ? r.day : Date.now())}" max="${toDay(Date.now())}"></div><div><label>Tiêu đề</label><input id="rf_t" value="${val('title')}"></div></div>
    <label>Nội dung chia sẻ</label><textarea id="rf_s">${val('share')}</textarea>
    <label>Đã làm</label><textarea id="rf_d">${val('done')}</textarea><label>Kế hoạch tiếp theo</label><textarea id="rf_n">${val('next')}</textarea>
    <label>Cần hỗ trợ</label><input id="rf_h" value="${val('help')}"><label>Tag người hỗ trợ</label><div class="row">${s.members.filter(id => id !== ME.id && user(id)).map(id => `<label class="chk"><input type="checkbox" class="rft" value="${id}" ${r && r.tags.includes(id) ? 'checked' : ''}>${esc(uname(id))}</label>`).join('')}</div>
    <label>File đính kèm (URL, mỗi dòng một link)</label><textarea id="rf_f" style="min-height:50px">${esc(r ? r.files.join('\n') : '')}</textarea>`,
    [{ label: r ? 'Lưu' : 'Gửi báo cáo', run() {
      if (!v('rf_t') || !v('rf_d')) { toast('Cần tiêu đề và mục "Đã làm"'); return false; }
      const day = dayStart(new Date(v('rf_day') + 'T00:00'));
      if (!(day <= dayStart(Date.now()))) { toast('Không báo cáo trước cho ngày tương lai'); return false; }
      const tags = [...document.querySelectorAll('.rft:checked')].map(c => c.value);
      const d = { day, title: v('rf_t'), share: v('rf_s'), done: v('rf_d'), next: v('rf_n'), help: v('rf_h'), tags, files: v('rf_f').split('\n').map(x => x.trim()).filter(Boolean) };
      if (r) { const newTags = tags.filter(t => !r.tags.includes(t)); Object.assign(r, d, { editedAt: Date.now(), editedBy: ME.id }); notify(newTags, `${who(ME)} đã tag bạn trong báo cáo "${r.title}"`, 'kgbc/' + sid); audit('Sửa báo cáo', `${r.code} ${r.title}`); }
      else {
        const nr = Object.assign({ id: nid('r'), code: genCode(CODE.report, DB.reports), spaceId: sid, uid: ME.id, at: Date.now(), term: DB.term }, d);
        DB.reports.unshift(nr); notify(tags, `${who(ME)} đã tag bạn trong báo cáo "${nr.title}"`, 'kgbc/' + sid); audit('Gửi báo cáo', `${nr.code} ${s.name}: ${nr.title}${day < dayStart(Date.now()) ? ' (báo cáo bù ' + fd(day) + ')' : ''}`);
      }
    } }], true);
}

// ---------- Khiếu nại / phản ánh ----------
const K_STATUS = { moi: ['Mới tiếp nhận', 'warn'], dang_trao_doi: ['Đang trao đổi', 'pri'], da_xac_nhan: ['Đã xử lý xong', 'ok'], tu_choi: ['Từ chối', 'bad'] };
const kEnd = k => ['da_xac_nhan', 'tu_choi'].includes(k.status); // có kết quả là khóa, không đổi lại
function complaintHandlers(k) {
  return DB.users.filter(u => u.status === 'active' && u.id !== k.targetUid && (
    (k.level === 'ban' && u.ban === k.ban && leadsBan(u, k.ban) && u.role !== 'SA') || ((k.level === 'btt' || k.addedBtt) && isBTT(u))));
}
// Người được mời thêm: k.extra = [{ uid, role: 'xl' cùng xử lý | 'yk' chỉ trao đổi, by, at }]
const K_ROLE = { xl: 'Được mời cùng xử lý', yk: 'Được mời trao đổi' };
const kExtra = k => (k.extra || []).filter(x => (user(x.uid) || {}).status === 'active');
const kInvited = (k, uid, role) => kExtra(k).some(x => x.uid === uid && (!role || x.role === role));
// Người gửi không tự xử lý phản ánh của mình dù được mời
const kCanHandle = (k, u = ME) => complaintHandlers(k).some(h => h.id === u.id) || can('complaint.all', u) || (kInvited(k, u.id, 'xl') && k.from !== u.id && k.targetUid !== u.id);
// Mọi người đang tham gia, trừ người vừa thao tác: dùng để gửi thông báo
const kPeople = k => [...new Set([k.from, ...complaintHandlers(k).map(u => u.id), ...kExtra(k).map(x => x.uid)])].filter(x => x !== ME.id);
const kSys = (k, text) => k.messages.push({ sys: true, uid: ME.id, text, at: Date.now() });
function complaintVisible(k, u = ME) {
  if (k.from === u.id || can('complaint.all', u) || kInvited(k, u.id)) return true;
  if (k.targetUid === u.id) return false;
  return complaintHandlers(k).some(h => h.id === u.id);
}
function senderName(k) {
  if (!k.anonymous) return esc(uname(k.from));
  if (k.from === ME.id) return 'Bạn (ẩn danh)';
  return can('complaint.trace') ? `Ẩn danh <span class="tag bad">danh tính: ${esc(uname(k.from))}</span>` : 'Ẩn danh';
}
VIEWS.complaints = {
  render() {
    const k = DB.complaints.find(x => x.id === PARAM);
    if (k && complaintVisible(k)) return complaintDetail(k);
    const list = DB.complaints.filter(termVisible).filter(x => complaintVisible(x)).sort((a, b) => b.at - a.at);
    return `<div class="row between"><div><h1>Khiếu nại / phản ánh</h1><p class="sub">Ai cũng gửi được, bất kỳ lúc nào. Có thể ẩn danh với người bị phản ánh và người ngoài; SA và CHT vẫn xem được danh tính.</p></div><button class="btn pri" onclick="complaintForm()">Gửi phản ánh</button></div>${complaintDash(list)}
      <div class="tw"><table class="t"><tr><th>Mã</th><th>Tiêu đề</th><th>Người gửi</th><th>Đối tượng</th><th>Cấp xử lý</th><th>Trạng thái</th></tr>
      ${list.map(x => `<tr><td><a href="#complaints/${x.id}">${x.code}</a></td><td><a href="#complaints/${x.id}">${esc(x.title)}</a><div class="small muted">${fdt(x.at)} · ${x.messages.filter(m => !m.sys).length} trao đổi</div></td><td>${senderName(x)}</td>
        <td>${x.targetUid ? esc(uname(x.targetUid)) : esc(x.targetText)}</td><td>${x.level === 'ban' ? esc(x.ban) + (x.addedBtt ? ' + BTT' : '') : tag('Vượt cấp: BTT', 'warn')}${kExtra(x).length ? `<div class="small muted">mời thêm ${kExtra(x).length} người</div>` : ''}</td><td>${tag(...K_STATUS[x.status])}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Không có khiếu nại nào bạn được xem</td></tr>'}</table></div>`;
  }
};
function complaintForm() {
  modal('Gửi phản ánh', `<label>Tiêu đề</label><input id="kf_t"><label>Nội dung</label><textarea id="kf_c"></textarea>
    <div class="grid g2"><div><label>Đối tượng: chọn thành viên (kể cả CHT/CHP)</label><select id="kf_u"><option value="">(không chọn)</option>${opts(DB.users.filter(u => u.id !== ME.id).map(u => [u.id, `${u.name} (${u.role})`]))}</select></div>
    <div><label>…hoặc nhập tự do</label><input id="kf_x" placeholder="VD: quy trình hoàn tiền"></div>
    <div><label>Gửi tới</label><select id="kf_l">${opts([['ban', 'Cấp Ban (TB/PB xử lý)'], ['btt', 'Vượt cấp: Ban Thường trực']])}</select></div><div><label>Ban xử lý (nếu gửi cấp Ban)</label><select id="kf_b">${opts(BANS.filter(b => b !== 'Ban Thường trực'), ME.ban)}</select></div></div>
    ${chk('kf_a', false, 'Ẩn danh với người bị phản ánh và người ngoài')}
    <p class="small muted">Super Admin và Chi hội trưởng vẫn xem được danh tính để chống lạm dụng.</p>`,
    [{ label: 'Gửi', run() {
      if (!v('kf_t') || !v('kf_c')) { toast('Cần tiêu đề và nội dung'); return false; }
      const k = { id: nid('k'), code: genCode(CODE.complaint, DB.complaints), from: ME.id, anonymous: v('kf_a'), targetUid: v('kf_u'), targetText: v('kf_x'), level: v('kf_l'), ban: v('kf_b'), title: v('kf_t'), content: v('kf_c'), status: 'moi', addedBtt: false, at: Date.now(), messages: [], term: DB.term };
      DB.complaints.unshift(k); notify(complaintHandlers(k).map(u => u.id), `Có phản ánh mới ${k.code}: ${k.title}`, 'complaints/' + k.id); audit('Gửi khiếu nại', k.code + (k.anonymous ? ' (ẩn danh)' : ''));
    } }]);
}
function complaintDetail(k) {
  const end = kEnd(k), handler = kCanHandle(k) && !end, base = complaintHandlers(k);
  // Đã xử lý xong và Từ chối là hai kết quả khác nhau nên chỉ hiện một bước cuối
  const steps = [['moi', K_STATUS.moi[0]], ['dang_trao_doi', K_STATUS.dang_trao_doi[0]], end ? [k.status, K_STATUS[k.status][0]] : ['', 'Kết quả']], at = end ? 2 : k.status === 'moi' ? 0 : 1;
  const person = (u, note, x) => `<div class="kper">${ava(u)}<div><b>${esc(u.name)}</b><div class="small muted">${note}</div></div>${x && handler ? `<button class="btn sm" onclick="kRemove('${k.id}','${u.id}')">Gỡ</button>` : ''}</div>`;
  const talk = k.messages.filter(m => !m.sys), log = k.messages.filter(m => m.sys);
  const msg = m => `<div class="msg ${m.uid === ME.id ? 'mine' : ''}"><div class="b">${esc(m.text)}</div><small>${m.uid === k.from ? senderName(k) : esc(uname(m.uid))} · ${fdt(m.at)}</small></div>`;
  return `<a class="back" href="#complaints">Danh sách</a><div class="row between" style="margin-top:8px"><h1>${k.code} · ${esc(k.title)}</h1>${tag(...K_STATUS[k.status])}</div>
    <div class="flow">${steps.map((s, i) => `${i ? '<span class="ar">→</span>' : ''}<span class="st ${i === at ? 'cur' : i < at ? 'done' : ''}">${s[1]}</span>`).join('')}</div>
    <div class="grid g2"><div><div class="card"><p class="small">Người gửi: <b>${senderName(k)}</b> · ${fdt(k.at)}<br>Đối tượng: ${k.targetUid ? esc(uname(k.targetUid)) : esc(k.targetText) || '—'}<br>Cấp xử lý: ${k.level === 'ban' ? esc(k.ban) + (k.addedBtt ? ' (đã thêm BTT)' : '') : 'Ban Thường trực'}</p>
      <div class="note">${esc(k.content)}</div>
      ${end && k.result ? `<div class="kres ${k.status === 'tu_choi' ? 'no' : ''}"><b>${K_STATUS[k.status][0]}</b><div>${k.status === 'tu_choi' ? 'Người từ chối' : 'Người xác nhận'}: <b>${esc(uname(k.result.uid))}</b> · ${fdt(k.result.at)}</div>${k.result.note ? `<div>${esc(k.result.note)}</div>` : ''}</div>` : ''}
      ${handler ? `<div class="row kact">${k.status === 'moi' ? `<button class="btn" onclick="setKStatus('${k.id}','dang_trao_doi')">Bắt đầu trao đổi</button>` : ''}<button class="btn ok" onclick="kFinish('${k.id}','da_xac_nhan')">Xác nhận đã xử lý xong</button><button class="btn bad" onclick="kFinish('${k.id}','tu_choi')">Từ chối</button></div>` : ''}</div>
      <div class="card"><div class="row between"><h2 style="margin:0">Người tham gia</h2>${handler ? `<button class="btn pri" onclick="kInvite('${k.id}')">Thêm người vào xử lý</button>` : ''}</div>
        <div style="margin-top:10px">${base.map(u => person(u, `${ROLES[u.role]} · ${k.level === 'ban' && u.ban === k.ban ? esc(k.ban) : 'Ban Thường trực'}`)).join('')}${kExtra(k).filter(x => !base.some(u => u.id === x.uid)).map(x => person(user(x.uid), `${K_ROLE[x.role]} · ${esc(user(x.uid).ban)}`, x)).join('') || (base.length ? '' : '<p class="muted small">Chưa có ai xử lý</p>')}</div></div>
      <div class="card"><h2>Lịch sử xử lý</h2>${`<div class="klog"><span>${fdt(k.at)}</span><div>${senderName(k)} gửi phản ánh</div></div>` + log.map(m => `<div class="klog"><span>${fdt(m.at)}</span><div>${esc(m.text)}</div></div>`).join('')}</div></div>
    <div class="card"><h2>Trao đổi</h2><div class="chat" id="chatbox">${talk.map(msg).join('') || '<p class="muted small">Chưa có trao đổi</p>'}</div>
      <div class="row" style="margin-top:8px;flex-wrap:nowrap"><input id="km_t" placeholder="Nhập tin nhắn…" style="flex:1;min-width:0" onkeydown="if(event.key==='Enter')sendKMsg('${k.id}')"><button class="btn pri" onclick="sendKMsg('${k.id}')">Gửi</button></div></div></div>`;
}
const cplOf = id => DB.complaints.find(x => x.id === id);
function sendKMsg(id) {
  const k = cplOf(id), t = v('km_t'); if (!t || !complaintVisible(k)) return;
  if (k.status === 'moi' && ME.id !== k.from) { k.status = 'dang_trao_doi'; kSys(k, `${uname(ME.id)} trả lời, bắt đầu trao đổi`); }
  k.messages.push({ uid: ME.id, text: t, at: Date.now() });
  notify(kPeople(k), `Khiếu nại ${k.code} có trao đổi mới`, 'complaints/' + k.id);
  save(); render(); const c = document.getElementById('chatbox'); if (c) c.scrollTop = c.scrollHeight;
}
function setKStatus(id, s, note = '') {
  const k = cplOf(id); if (!kCanHandle(k)) return toast('Bạn không xử lý phản ánh này');
  if (kEnd(k)) return toast(`${k.code} đã có kết quả, không đổi được nữa`);
  k.status = s; if (kEnd(k)) k.result = { uid: ME.id, at: Date.now(), note }; const txt = K_STATUS[s][0] + (note ? ': ' + note : '');
  kSys(k, `${uname(ME.id)} ${{ dang_trao_doi: 'bắt đầu trao đổi', da_xac_nhan: 'xác nhận đã xử lý xong', tu_choi: 'từ chối phản ánh' }[s]}${note ? ': ' + note : ''}`);
  notify(kPeople(k), `Khiếu nại ${k.code}: ${txt}`, 'complaints/' + k.id); audit('Cập nhật khiếu nại', `${k.code}: ${txt}`); save(); render();
}
function kFinish(id, s) {
  const no = s === 'tu_choi';
  modal(no ? 'Từ chối phản ánh' : 'Xác nhận đã xử lý xong', `<label>${no ? 'Lý do từ chối' : 'Kết quả, đã xử lý thế nào'}</label><textarea id="kn_n"></textarea>
    <div class="note warn small">Bấm xong là khóa kết quả, <b>không đổi lại được</b>. Hệ thống ghi tên bạn, thời gian và nội dung trên vào lịch sử, người gửi sẽ thấy.</div>`,
    [{ label: no ? 'Từ chối' : 'Xác nhận đã xử lý xong', cls: no ? 'bad' : 'ok', run() { const n = v('kn_n'); if (!n) { toast(no ? 'Nhập lý do từ chối' : 'Nhập kết quả xử lý'); return false; } setKStatus(id, s, n); } }]);
}
function kInvite(id) {
  const k = cplOf(id); if (!kCanHandle(k) || kEnd(k)) return toast('Không thêm người vào phản ánh này được');
  const base = complaintHandlers(k).map(u => u.id), hidden = k.anonymous && k.from !== ME.id && !can('complaint.trace');
  // Phản ánh ẩn danh: vẫn để người gửi trong danh sách, vì thiếu đúng một tên là lộ danh tính
  const cand = DB.users.filter(u => u.status === 'active' && u.id !== ME.id && !base.includes(u.id) && !kInvited(k, u.id) && (hidden || u.id !== k.from));
  modal('Thêm người vào khiếu nại ' + k.code, `<label>Họ được làm gì</label><select id="ki_r">${opts([['xl', 'Cùng xử lý: trao đổi, xác nhận hoặc từ chối, mời thêm người'], ['yk', 'Chỉ trao đổi: đọc và nhắn tin (người liên quan, người làm chứng)']])}</select>
    <div class="row between" style="margin-top:12px"><label style="margin:0">Chọn bất kỳ ai, kể cả người liên quan</label><input id="ki_q" placeholder="Lọc tên, mã TNV, ban" style="max-width:220px" oninput="const q=this.value.toLowerCase();document.querySelectorAll('.kirow').forEach(r=>r.style.display=r.dataset.k.includes(q)?'':'none')"></div>
    <div class="pick">${cand.map(u => `<label class="chk kirow" data-k="${esc((u.name + ' ' + (u.code || '') + ' ' + u.ban + ' ' + u.role).toLowerCase())}"><input type="checkbox" class="kim" value="${u.id}" data-btt="${isBTT(u) ? 1 : ''}"> ${esc(who(u))} <span class="muted">${u.role} · ${esc(u.ban)}${u.id === k.targetUid ? ' · người bị phản ánh' : ''}${can('view.complaints', u) ? '' : ' · chưa được mở mục Khiếu nại'}</span></label>`).join('') || '<p class="muted small">Mọi người đều đã tham gia</p>'}</div>
    ${cand.some(isBTT) ? `<button class="btn sm" style="margin-top:10px" onclick="document.querySelectorAll('.kim[data-btt=&quot;1&quot;]').forEach(c=>c.checked=true)">Chọn cả Ban Thường trực</button>` : ''}
    <label>Lời nhắn (không bắt buộc)</label><input id="ki_n" placeholder="VD: nhờ bạn kiểm tra phiếu chi này">
    <div class="note warn small">Người được mời đọc được toàn bộ nội dung và các trao đổi trước đó.${k.anonymous ? ' Tên người gửi vẫn được ẩn.' : ''}${k.targetUid ? ' Người bị phản ánh chỉ được mời ở mức "Chỉ trao đổi".' : ''}</div>`,
    [{ label: 'Thêm vào', run() {
      const ids = [...document.querySelectorAll('.kim:checked')].map(c => c.value), role = v('ki_r'), n = v('ki_n');
      if (!ids.length) { toast('Chọn ít nhất một người'); return false; }
      if (role === 'xl' && ids.includes(k.targetUid)) { toast('Người bị phản ánh không được xử lý phản ánh về mình, chỉ mời trao đổi được'); return false; }
      k.extra = (k.extra || []).filter(x => !ids.includes(x.uid)).concat(ids.map(uid => ({ uid, role, by: ME.id, at: Date.now() })));
      const names = ids.map(uname).join(', '), what = role === 'xl' ? 'cùng xử lý' : 'trao đổi';
      kSys(k, `${uname(ME.id)} mời ${names} vào ${what}${n ? ': ' + n : ''}`);
      notify(ids, `${uname(ME.id)} mời bạn vào ${what} khiếu nại ${k.code}${n ? ': ' + n : ''}`, 'complaints/' + k.id);
      audit('Mời người vào khiếu nại', `${k.code}: ${names} (${what})`); toast(`Đã thêm ${ids.length} người`);
    } }]);
}
function kRemove(id, uid) {
  const k = cplOf(id); if (!kCanHandle(k) || kEnd(k)) return;
  modal('Gỡ người khỏi khiếu nại', `<p>Gỡ <b>${esc(uname(uid))}</b> khỏi ${k.code}? Tin nhắn cũ vẫn giữ lại, người này không xem được nữa.</p>`, [{ label: 'Gỡ', cls: 'bad', run() {
    k.extra = k.extra.filter(x => x.uid !== uid); kSys(k, `${uname(ME.id)} đã gỡ ${uname(uid)}`);
    notify([uid].filter(x => x !== ME.id), `Bạn đã được gỡ khỏi khiếu nại ${k.code}`, 'complaints'); audit('Gỡ người khỏi khiếu nại', `${k.code}: ${uname(uid)}`);
  } }]);
}

// ---------- Thông báo, hướng dẫn, tìm kiếm ----------
VIEWS.notifications = {
  render() {
    const list = DB.notifs.filter(n => n.uid === ME.id);
    return `<div class="row between"><h1>Thông báo</h1><button class="btn" onclick="markAllRead()">Đánh dấu tất cả đã đọc</button></div><p class="sub">Phiếu cần duyệt, đơn chờ duyệt, được tag trong báo cáo, phản hồi khiếu nại, đổi lịch sự kiện, sắp hết hạn đăng ký…</p>
      <div class="card">${list.map(n => `<div class="nrow row between"><a onclick="openNotif('${n.id}')">${n.read ? '' : '<span class="dot"></span>'}${esc(n.text)}</a><span class="small muted">${fdt(n.at)}</span></div>`).join('') || '<p class="muted">Chưa có thông báo</p>'}</div>`;
  }
};
VIEWS.help = {
  render() {
    const sec = [['Bắt đầu', 'Đăng nhập bằng email và mật khẩu tạm do TBNS/Admin cấp. Lần đầu đăng nhập bạn phải đổi mật khẩu. Quên mật khẩu: bấm "Quên mật khẩu" ở màn hình đăng nhập, hoặc nhờ TBNS/Admin cấp mật khẩu tạm mới.'],
      ['Hồ sơ và quyền', 'Vào "Thông tin cá nhân" để sửa SĐT, quê quán, ảnh đại diện (dán link ảnh), ngày sinh, đổi mật khẩu và xem các quyền bạn đang có (kể cả quyền Trưởng ban cấp thêm).'],
      ['Đề xuất chi tiêu', 'Tài chính → "Đề xuất thu/chi". Chọn "Đề xuất trước – mua sau" (khuyến khích, cần báo giá) hoặc "Mua khẩn cấp" (nộp minh chứng sau). Có thể gắn phiếu với chiến dịch. Mã phiếu chi dạng EXP-2026-001.'],
      ['Bán hàng', 'Kho & bán hàng → "Tạo đơn hàng" (mã ORD-…). Đơn chờ Ban Hậu cần duyệt; trước khi duyệt bạn tự sửa được, sau khi duyệt thì bấm "Yêu cầu HC sửa". Chưa thu tiền thì ghi nợ; vào "Công nợ TNV" bấm "Báo trả", trả được nhiều lần, TBTC xác nhận từng lần.'],
      ['Chiến dịch và sự kiện', 'Mỗi chiến dịch (CMP-…) có nhiều sự kiện (EVT-…). Bạn đăng ký từng sự kiện, được đăng ký nhiều sự kiện nếu còn chỗ. Đến giờ tập trung, mở sự kiện bấm "Check-in GPS" (phải ở trong 500 m), khi về bấm "Check-out". Không check-in được thì nhờ Ban Nhân sự check-in bù.'],
      ['Báo cáo công việc', 'Mở KGBC bạn tham gia → "Thêm báo cáo ngày". Có thể báo bù cho ngày trước (hệ thống ghi lại giờ tạo thật) và sửa báo cáo của mình. Mã báo cáo RPT-….'],
      ['Phiếu nộp công việc, kế hoạch', 'Trong KGBC, tab "Phiếu nộp": xem việc được giao, hạn nộp, bấm "Nộp" rồi dán link hoặc đính kèm file nhỏ (tối đa 500 KB). Người phụ trách đánh dấu đạt hoặc yêu cầu sửa. Tab "Tổng hợp link & file" gom mọi link, file của KGBC theo ngày và người nộp.'],
      ['Đăng ký hoạt động quý', 'Vào "Đăng ký hoạt động quý", tick một hoặc nhiều quý đang mở và chọn kiểu: chỉ Chi hội, chỉ Hội hoặc cả hai (quỹ bằng tổng hai mức; Thành viên và CTV có mức riêng). Đến quý nào mới phải đóng quỹ quý đó, đóng trước cũng được. Chỉ đăng ký ở Hội thì không được giao KPI; không đăng ký thì quý đó không phải đóng quỹ, vẫn đăng nhập được.'],
      ['KPI và gây quỹ tập thể', 'Kho & bán hàng → "KPI & gây quỹ tập thể": chỉ tiêu của bạn, đã bán bao nhiêu, còn thiếu bao nhiêu. Tham gia buổi gây quỹ tập thể thì tiền thu được chia đều và trừ vào chỉ tiêu.'],
      ['Nhà tài trợ', 'Thêm nhà tài trợ bạn đang liên hệ, ghi nhật ký, ghi khoản cam kết hoặc đã nhận. Hiện kim do Ban Tài chính xác nhận; hiện vật quy đổi ra tiền để xếp hạng.'],
      ['Phiếu bù', 'Khi kho mất, hỏng hàng hoặc tiền bị thiếu, Ban Hậu cần hoặc Ban Tài chính lập phiếu bù. Nếu bạn là người bù thì phiếu hiện ở Kho & bán hàng → Phiếu bù và trong các khoản cần đóng.'],
      ['Khiếu nại', 'Gửi bất kỳ lúc nào, có thể ẩn danh. Gửi cấp Ban để TB/PB xử lý, hoặc vượt cấp lên Ban Thường trực. Người xử lý thêm được bất kỳ ai vào, kể cả người liên quan. Trạng thái: Mới tiếp nhận, Đang trao đổi, rồi Đã xử lý xong hoặc Từ chối. Có kết quả là khóa, lịch sử ghi rõ ai xác nhận.'],
      ['Đóng quỹ, tiền tham gia, khoản thu', 'Tài chính → "Đóng quỹ & tiền tham gia". Đăng ký hoạt động quý thì đóng quỹ quý (phần Chi hội vào Quỹ chi hội, phần Hội được thu hộ và để riêng); sự kiện có thu tiền tham gia thì đóng thêm (tiền này chỉ dùng cho ăn uống, đi lại, sinh hoạt TNV); Ban Tài chính có thể tạo khoản thu khác. Đóng xong bấm "Tôi đã đóng", Ban Tài chính kiểm tra rồi xác nhận. Bạn chỉ thấy khoản của mình, không thấy quỹ chung.'],
      ['Quỹ & các túi tiền (Ban Tài chính)', 'Tài chính → "Quỹ & các túi tiền": Quỹ chi hội tách theo nguồn (quỹ TNV đóng, tài trợ, bán hàng, dư chuyển về…), tiền tham gia của TNV theo từng sự kiện, kinh phí từng chương trình, khoản thu giữ riêng. "Chuyển / cấp tiền" ghi rõ từ túi nào sang túi nào. Phiếu thu/chi và sổ quỹ chọn túi tiền.'],
      ['TNV ngoài', 'Ở trang sự kiện, người quản lý đăng ký bấm "Thêm TNV ngoài" (người không có tài khoản). Ban Tài chính bấm "Ghi nhận đã thu" khi họ nộp tiền tham gia.'],
      ['Công nợ', 'Kho & bán hàng → Công nợ → "Chi tiết công nợ của tôi": từng đơn còn nợ, lịch sử trả, các khoản quỹ/phí chưa đóng.'],
      ['Đề xuất & xin phép', 'Gửi đề xuất mượn đồ, xin vắng, mua đồng phục… Mỗi loại đi theo quy trình duyệt riêng do BTT thiết kế; bị trả lại thì sửa và gửi lại.'],
      ['Quy trình duyệt', 'Người có quyền "Thiết kế quy trình duyệt" vào trang Quy trình duyệt để đặt các bước, người duyệt, điều kiện số tiền, cách bỏ phiếu; tạo loại đề xuất mới với form riêng.'],
      ['Đợt nhặt hàng', 'Hậu cần gom các đơn đã duyệt đang chờ lấy thành một đợt: in danh sách nhặt tổng, đóng gói từng đơn, bấm "Đã nhặt & đóng xong" để chuyển đơn sang Đã lấy.'],
      ['Tìm kiếm', 'Ô tìm kiếm trên cùng: gõ tên thành viên hoặc mã (ORD-, EXP-, INC-, CMP-, EVT-, RPT-, CPL-) rồi Enter.']];
    return `<h1>Hướng dẫn sử dụng nhanh</h1><p class="sub">Dành cho tình nguyện viên mới.</p><div class="grid g2">${sec.map(s => `<div class="card" style="margin:0"><h2>${s[0]}</h2><p class="small">${s[1]}</p></div>`).join('')}</div>`;
  }
};
VIEWS.search = {
  render() {
    const q = decodeURIComponent(PARAM || '').toLowerCase().trim();
    if (!q) return '<h1>Tìm kiếm</h1><p class="muted">Nhập từ khóa ở ô tìm kiếm phía trên.</p>';
    const has = s => String(s || '').toLowerCase().includes(q);
    const M = k => modOk(k);
    const us = M('members') ? DB.users.filter(u => has(u.name) || has(u.email) || has(u.phone)) : [];
    const os = !M('shop') ? [] : DB.orders.filter(o => orderVisible(o) && (has(o.code) || has(o.customer) || has(uname(o.seller))));
    const vs = !M('finance') ? [] : DB.vouchers.filter(x => voucherVisible(x) && (has(x.code) || has(x.reason)));
    const cs = !M('campaigns') ? [] : DB.campaigns.filter(c => has(c.code) || has(c.name));
    const es = !M('campaigns') ? [] : DB.events.filter(e => has(e.code) || has(e.name) || has(e.location));
    const qs = !M('requests') ? [] : DB.requests.filter(r => requestVisible(r) && (has(r.code) || has(r.title)));
    const rs = !M('kgbc') ? [] : DB.reports.filter(r => { const s = DB.spaces.find(x => x.id === r.spaceId); return s && canSeeSpace(s) && (has(r.code) || has(r.title)); });
    const ks = !M('complaints') ? [] : DB.complaints.filter(k => complaintVisible(k) && (has(k.code) || has(k.title)));
    const sp = !M('sponsors') ? [] : DB.sponsors.filter(s => spVisible(s) && (has(s.code) || has(s.name) || has(s.contact)));
    const tk = !M('kgbc') ? [] : DB.tasks.filter(t => { const s = DB.spaces.find(x => x.id === t.spaceId); return s && canSeeSpace(s) && (has(t.code) || has(t.title)); });
    const block = (t, arr, f) => `<div class="card"><h2>${t} (${arr.length})</h2>${arr.map(f).join('') || '<p class="muted small">Không có kết quả</p>'}</div>`;
    return `<h1>Kết quả tìm kiếm: "${esc(q)}"</h1><div class="grid g2">
      ${M('members') ? block('Thành viên', us, u => `<div class="row" style="margin:6px 0">${ava(u)}<a onclick="memberDetail('${u.id}')">${esc(u.name)}</a><span class="small muted">${u.role} · ${esc(u.ban)}</span></div>`) : ''}
      ${block('Phiếu thu/chi', vs, x => `<div class="sr"><a href="#finance/${x.id}">${x.code}</a> · ${money(x.amount)} · ${esc(x.reason)} ${vStatusTag(x)}</div>`)}
      ${block('Đơn hàng', os, o => `<div class="sr"><a href="#shop/o/${o.id}">${o.code}</a> · ${esc(o.customer)} · ${esc(uname(o.seller))} ${oApprovalTag(o)}</div>`)}
      ${block('Đề xuất & xin phép', qs, r => `<div class="sr"><a href="#requests/${r.id}">${r.code}</a> · ${esc(r.title)} · ${esc(uname(r.creator))}</div>`)}
      ${block('Chiến dịch', cs, c => `<div class="sr"><a href="#campaigns/${c.id}">${c.code}</a> · ${esc(c.name)}</div>`)}
      ${block('Sự kiện', es, e => `<div class="sr"><a href="#events/${e.id}">${e.code}</a> · ${esc(e.name)} · ${fd(e.start)}</div>`)}
      ${block('Báo cáo', rs, r => `<div class="sr"><a href="#kgbc/${r.spaceId}">${r.code}</a> · ${esc(r.title)} · ${esc(uname(r.uid))}</div>`)}
      ${block('Nhà tài trợ', sp, s => `<div class="sr"><a href="#sponsors/${s.id}">${s.code}</a> · ${esc(s.name)}</div>`)}
      ${block('Phiếu nộp', tk, t => `<div class="sr"><a href="#kgbc/${t.spaceId}/t/${t.id}">${t.code}</a> · ${esc(t.title)}</div>`)}
      ${block('Khiếu nại', ks, k => `<div class="sr"><a href="#complaints/${k.id}">${k.code}</a> · ${esc(k.title)}</div>`)}</div>`;
  }
};
