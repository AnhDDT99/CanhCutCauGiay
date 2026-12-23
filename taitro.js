// ===== Nhà tài trợ: hồ sơ, đội tìm tài trợ, khoản tài trợ, xếp hạng =====
// Hiện kim được Ban Tài chính xác nhận mới ghi vào sổ quỹ (vào Quỹ chi hội hoặc chiến dịch).
// Hiện vật, dịch vụ quy đổi ra tiền chỉ để xếp hạng, không cộng vào sổ quỹ.
const SP_TYPES = { doanh_nghiep: 'Doanh nghiệp', to_chuc: 'Tổ chức', ca_nhan: 'Cá nhân' };
const SP_ST = { tiem_nang: ['Tiềm năng', ''], lien_he: ['Đang liên hệ', 'warn'], cam_ket: ['Đã cam kết', 'pri'], da_tai_tro: ['Đã tài trợ', 'ok'], tu_choi: ['Từ chối', 'bad'] };
const GIFT_KIND = { hien_kim: 'Hiện kim', hien_vat: 'Hiện vật', dich_vu: 'Dịch vụ, hỗ trợ khác' };
const GIFT_ST = { cam_ket: ['Cam kết', 'pri'], cho: ['Chờ xác nhận', 'warn'], da_nhan: ['Đã nhận', 'ok'], huy: ['Đã hủy', ''] };
const spOf = id => DB.sponsors.find(s => s.id === id), teamOf = id => DB.teams.find(t => t.id === id), giftOf = id => DB.gifts.find(g => g.id === id);
const canSp = () => can('sponsor.manage');
const spSeeAll = () => canSp() || seesMoney();
const myTeams = (u = ME) => DB.teams.filter(t => t.members.includes(u.id));
const spVisible = s => spSeeAll() || s.owner === ME.id || myTeams().some(t => t.id === s.teamId);
const spEdit = s => canSp() || s.owner === ME.id || ((teamOf(s.teamId) || {}).leader === ME.id);
const teamEdit = t => canSp() || t.leader === ME.id;
const spGifts = s => DB.gifts.filter(g => g.sponsorId === s.id);
const canGiftOk = g => g.kind === 'hien_kim' ? can('fund.confirm') : canSp() || can('inventory.manage');
UI.sp = { q: '', type: '', st: '', rank: '', team: '', time: 'all' };
const inSpTime = g => UI.sp.time === 'all' || new Date(g.date).getFullYear() === Number(DB.term);
const spSum = (s, kind) => spGifts(s).filter(g => g.status === 'da_nhan' && inSpTime(g) && (!kind || (kind === 'hien_kim') === (g.kind === 'hien_kim'))).reduce((a, g) => a + g.amount, 0);
const ranks = () => DB.config.ranks.slice().sort((a, b) => b.min - a.min);
const rankOf = n => ranks().find(r => n >= r.min);
const rankTag = n => { const r = rankOf(n); return r ? `<span class="tag rank rk${Math.min(3, ranks().length - 1 - ranks().indexOf(r))}">${esc(r.name)}</span>` : '<span class="muted small">Chưa xếp hạng</span>'; };
const spLog = (s, text) => s.log.push({ at: Date.now(), uid: ME.id, text });

VIEWS.sponsors = {
  render() {
    const [p0, p1] = PARAM.split('/');
    if (p0 === 't') { const t = teamOf(p1); return t && (spSeeAll() || t.members.includes(ME.id)) ? teamDetail(t) : '<p>Không xem được đội này.</p>'; }
    const s = spOf(p0); if (s) return spVisible(s) ? spDetail(s) : '<p>Bạn chỉ xem được nhà tài trợ do mình hoặc đội của mình phụ trách.</p>';
    const wait = DB.gifts.filter(g => g.status === 'cho' && canGiftOk(g)).length, tabs = [['list', 'Nhà tài trợ'], ['gifts', `Khoản tài trợ${wait ? ` (${wait} chờ)` : ''}`], ['teams', 'Đội tìm tài trợ']], tab = tabs.some(t => t[0] === p0) ? p0 : 'list';
    return `<div class="row between"><div><h1>Nhà tài trợ</h1><p class="sub">${spSeeAll() ? 'Quản lý hồ sơ, khoản tài trợ và xếp hạng nhà tài trợ.' : 'Bạn thấy các nhà tài trợ do mình hoặc đội của mình phụ trách.'}</p></div><div class="row">${canSp() ? `<button class="btn" onclick="${seesMoney() && modOn('finance') ? "location.hash='#finance/config'" : 'rankForm()'}">Mốc xếp hạng</button>` : ''}<button class="btn pri" onclick="spForm()">${icon('plus', 15)} Thêm nhà tài trợ</button></div></div>
      <div class="tabs">${tabs.map(t => `<a href="#sponsors/${t[0]}" class="${tab === t[0] ? 'on' : ''}">${t[1]}</a>`).join('')}</div>${{ list: spList, gifts: giftList, teams: teamList }[tab]()}`;
  }
};
function spList() {
  const f = UI.sp, vis = DB.sponsors.filter(spVisible), L = vis.filter(s => (!f.q || (s.name + ' ' + s.contact + ' ' + s.code).toLowerCase().includes(f.q.toLowerCase())) && (!f.type || s.type === f.type) && (!f.st || s.status === f.st) && (!f.team || s.teamId === f.team) && (!f.rank || (rankOf(spSum(s)) || {}).name === f.rank)).sort((a, b) => spSum(b) - spSum(a));
  const tot = k => vis.reduce((s, x) => s + spSum(x, k), 0);
  return `${sponsorDash(vis)}<div class="grid g4" style="margin-bottom:14px">${statTile('Tổng giá trị đã nhận', money(tot()), `${vis.filter(s => spSum(s)).length} nhà tài trợ`)}${statTile('Hiện kim', money(tot('hien_kim')), 'đã vào sổ quỹ', '', 'ok')}${statTile('Hiện vật, dịch vụ quy đổi', money(tot('khac')), 'chỉ dùng để xếp hạng')}${statTile('Đang cam kết', money(DB.gifts.filter(g => g.status === 'cam_ket' && vis.some(s => s.id === g.sponsorId)).reduce((s, g) => s + g.amount, 0)), 'chưa nhận')}</div>
    <div class="filters"><input placeholder="Tìm tên, người liên hệ" value="${esc(f.q)}" onchange="UI.sp.q=this.value;render()"><select onchange="UI.sp.type=this.value;render()"><option value="">Mọi loại</option>${opts(Object.entries(SP_TYPES), f.type)}</select><select onchange="UI.sp.st=this.value;render()"><option value="">Mọi trạng thái</option>${opts(Object.entries(SP_ST).map(([k, x]) => [k, x[0]]), f.st)}</select>
      <select onchange="UI.sp.rank=this.value;render()"><option value="">Mọi hạng</option>${opts(ranks().map(r => r.name), f.rank)}</select><select onchange="UI.sp.team=this.value;render()"><option value="">Mọi đội</option>${opts(DB.teams.filter(t => spSeeAll() || t.members.includes(ME.id)).map(t => [t.id, t.name]), f.team)}</select><select onchange="UI.sp.time=this.value;render()">${opts([['all', 'Xếp hạng mọi thời gian'], ['term', 'Xếp hạng khóa ' + DB.term]], f.time)}</select></div>
    <div class="tw"><table class="t"><tr><th>Thứ</th><th>Nhà tài trợ</th><th>Hạng</th><th>Trạng thái</th><th>Hiện kim</th><th>Hiện vật, dịch vụ</th><th>Tổng quy đổi</th><th>Phụ trách</th></tr>${L.map((s, i) => `<tr><td>${spSum(s) ? i + 1 : '—'}</td><td><a href="#sponsors/${s.id}"><b>${esc(s.name)}</b></a><div class="small muted">${SP_TYPES[s.type]} · ${esc(s.contact || 'chưa có người liên hệ')}</div></td><td>${rankTag(spSum(s))}</td><td>${tag(...SP_ST[s.status])}</td><td>${money(spSum(s, 'hien_kim'))}</td><td>${money(spSum(s, 'khac'))}</td><td><b>${money(spSum(s))}</b></td><td class="small">${esc(uname(s.owner))}${s.teamId && teamOf(s.teamId) ? `<div class="muted">${esc(teamOf(s.teamId).name)}</div>` : ''}</td></tr>`).join('') || '<tr><td colspan="8" class="muted">Chưa có nhà tài trợ nào</td></tr>'}</table></div>
    <p class="small muted">Các hạng: ${ranks().reverse().map(r => `${esc(r.name)} từ ${money(r.min)}`).join(', ')}.</p>`;
}
function spForm(id, tid) {
  const s = id ? spOf(id) : null, teams = DB.teams.filter(t => canSp() || t.members.includes(ME.id) || (s && s.teamId === t.id)); if (s && !spEdit(s)) return toast('Bạn không sửa được nhà tài trợ này'); const x = k => esc(s ? s[k] || '' : '');
  modal(s ? 'Sửa nhà tài trợ' : 'Thêm nhà tài trợ', `<div class="grid g2"><div><label>Tên</label><input id="sp_n" value="${x('name')}"></div><div><label>Loại</label><select id="sp_t">${opts(Object.entries(SP_TYPES), s ? s.type : '')}</select></div><div><label>Người liên hệ</label><input id="sp_c" value="${x('contact')}"></div><div><label>Số điện thoại</label><input id="sp_p" value="${x('phone')}"></div><div><label>Email</label><input id="sp_e" value="${x('email')}"></div><div><label>Địa chỉ</label><input id="sp_a" value="${x('address')}"></div>
    <div><label>Trạng thái</label><select id="sp_s">${opts(Object.entries(SP_ST).map(([k, y]) => [k, y[0]]), s ? s.status : 'tiem_nang')}</select></div><div><label>Đội phụ trách</label><select id="sp_tm"><option value="">(không thuộc đội)</option>${opts(teams.map(t => [t.id, t.name]), s ? s.teamId : tid || (myTeams()[0] || {}).id)}</select></div>${canSp() ? `<div><label>Người phụ trách</label><select id="sp_o">${opts(colMembers().map(u => [u.id, who(u)]), s ? s.owner : ME.id)}</select></div>` : ''}</div><label>Ghi chú</label><textarea id="sp_x">${x('note')}</textarea>`,
    [{ label: s ? 'Lưu' : 'Thêm', run() {
      if (!v('sp_n')) { toast('Nhập tên nhà tài trợ'); return false; } if (DB.sponsors.some(y => y.id !== id && y.name.toLowerCase() === v('sp_n').toLowerCase())) { toast('Đã có nhà tài trợ trùng tên. Hỏi người quản lý để tránh liên hệ hai lần.'); return false; }
      const d = { name: v('sp_n'), type: v('sp_t'), contact: v('sp_c'), phone: v('sp_p'), email: v('sp_e'), address: v('sp_a'), status: v('sp_s'), teamId: v('sp_tm'), note: v('sp_x'), owner: v('sp_o') || (s ? s.owner : ME.id) };
      if (s) { if (d.owner !== s.owner) notify([d.owner], `Bạn được giao phụ trách nhà tài trợ "${d.name}"`, 'sponsors/' + s.id); if (d.status !== s.status) spLog(s, `Trạng thái: ${SP_ST[s.status][0]} → ${SP_ST[d.status][0]}`); Object.assign(s, d); audit('Sửa nhà tài trợ', s.name); return; }
      const n = Object.assign({ id: nid('sp'), code: genCode(CODE.sponsor, DB.sponsors), creator: ME.id, at: Date.now(), log: [] }, d); spLog(n, 'Thêm vào danh sách'); DB.sponsors.push(n); notify([d.owner], `Bạn được giao phụ trách nhà tài trợ "${d.name}"`, 'sponsors/' + n.id); audit('Thêm nhà tài trợ', `${n.code} ${n.name}`); location.hash = '#sponsors/' + n.id;
    } }], true);
}
function giftRows(L, withSp) {
  return `<div class="tw"><table class="t"><tr><th>Mã</th>${withSp ? '<th>Nhà tài trợ</th>' : ''}<th>Loại</th><th>Nội dung</th><th>Giá trị</th><th>Dùng cho</th><th>Trạng thái</th><th></th></tr>${L.map(g => { const s = spOf(g.sponsorId), ed = spEdit(s) || g.by === ME.id; return `<tr><td style="white-space:nowrap">${g.code}<div class="small muted">${fd(g.date)}</div></td>${withSp ? `<td><a href="#sponsors/${s.id}">${esc(s.name)}</a></td>` : ''}<td>${tag(GIFT_KIND[g.kind], g.kind === 'hien_kim' ? 'ok' : 'pri')}</td><td class="small">${esc(g.desc || '—')}${isUrl(g.proof || '') ? `<div><a href="${esc(g.proof)}" target="_blank" rel="noopener">Minh chứng</a></div>` : ''}<div class="muted">Ghi bởi ${esc(uname(g.by))}</div></td><td><b>${money(g.amount)}</b></td><td class="small">${g.campaignId ? esc(campName(g.campaignId)) : 'Quỹ chi hội'}</td><td>${tag(...GIFT_ST[g.status])}${g.okBy ? `<div class="small muted">${esc(uname(g.okBy))}</div>` : ''}</td>
    <td><div class="row">${g.status === 'cho' && canGiftOk(g) ? `<button class="btn sm ok" onclick="giftOk('${g.id}')">Xác nhận đã nhận</button>` : ''}${g.status === 'cam_ket' && ed ? `<button class="btn sm pri" onclick="giftSend('${g.id}')">Đã nhận, gửi xác nhận</button>` : ''}${['cam_ket', 'cho'].includes(g.status) && (ed || canGiftOk(g)) ? `<button class="btn sm" onclick="giftCancel('${g.id}')">Hủy</button>` : ''}</div></td></tr>`; }).join('') || '<tr><td colspan="8" class="muted">Chưa có khoản nào</td></tr>'}</table></div>`;
}
function giftList() { return giftRows(DB.gifts.filter(g => spVisible(spOf(g.sponsorId))).sort((a, b) => (b.status === 'cho') - (a.status === 'cho') || b.date - a.date), true); }
function spDetail(s) {
  const sum = spSum(s), up = ranks().reverse().find(r => r.min > sum);
  return `<a class="back" href="#sponsors">Nhà tài trợ</a><div class="row between" style="margin-top:8px"><div><h1>${esc(s.name)} ${rankTag(sum)}</h1><p class="sub">${s.code} · ${SP_TYPES[s.type]}</p></div><div class="row">${spEdit(s) ? `<button class="btn" onclick="spForm('${s.id}')">${icon('edit', 14)} Sửa</button>` : ''}<button class="btn pri" onclick="giftForm('${s.id}')">${icon('plus', 15)} Ghi khoản tài trợ</button></div></div>
    <div class="grid g3" style="margin-bottom:14px">${statTile('Tổng quy đổi', money(sum), up ? `còn ${money(up.min - sum)} để lên hạng ${esc(up.name)}` : 'hạng cao nhất')}${statTile('Hiện kim', money(spSum(s, 'hien_kim')), '', '', 'ok')}${statTile('Hiện vật, dịch vụ', money(spSum(s, 'khac')))}</div>
    <div class="grid g2"><div class="card"><div class="row between"><h2 style="margin:0">Thông tin</h2>${tag(...SP_ST[s.status])}</div><table class="t small" style="margin-top:8px"><tr><td>Người liên hệ</td><td>${esc(s.contact || '—')}</td></tr><tr><td>Điện thoại</td><td>${esc(s.phone || '—')}</td></tr><tr><td>Email</td><td>${esc(s.email || '—')}</td></tr><tr><td>Địa chỉ</td><td>${esc(s.address || '—')}</td></tr><tr><td>Phụ trách</td><td>${esc(uname(s.owner))}${teamOf(s.teamId) ? ` · <a href="#sponsors/t/${s.teamId}">${esc(teamOf(s.teamId).name)}</a>` : ''}</td></tr><tr><td>Ghi chú</td><td>${esc(s.note || '—')}</td></tr></table></div>
    <div class="card"><h2>Nhật ký liên hệ</h2><div class="row"><input id="sl_t" placeholder="VD: đã gọi, hẹn gửi hồ sơ thứ 6" style="flex:1"><button class="btn" onclick="spNote('${s.id}')">Ghi</button></div>${s.log.slice().reverse().map(l => `<div class="nrow"><div>${esc(l.text)}</div><div class="small muted">${fdt(l.at)} · ${esc(uname(l.uid))}</div></div>`).join('')}</div></div>
    <h2>Các khoản tài trợ</h2>${giftRows(spGifts(s).sort((a, b) => b.date - a.date))}`;
}
function spNote(id) { const s = spOf(id), t = v('sl_t'); if (!t) return toast('Nhập nội dung'); spLog(s, t); if (s.status === 'tiem_nang') s.status = 'lien_he'; notify([s.owner], `${who(ME)} ghi nhật ký liên hệ "${s.name}": ${t}`, 'sponsors/' + id); save(); render(); }
const giftConfirmers = g => DB.users.filter(u => u.status === 'active' && (g.kind === 'hien_kim' ? can('fund.confirm', u) : can('sponsor.manage', u) || can('inventory.manage', u))).map(u => u.id);
function giftForm(sid) {
  const s = spOf(sid), t = teamOf(s.teamId);
  modal('Ghi khoản tài trợ: ' + esc(s.name), `<div class="grid g2"><div><label>Loại</label><select id="gf_k">${opts(Object.entries(GIFT_KIND))}</select></div><div><label>Giá trị (đ, hiện vật thì quy đổi ra tiền)</label><input id="gf_a" type="number" min="1000" step="1000"></div><div><label>Dùng cho</label><select id="gf_c"><option value="">Quỹ chi hội</option>${opts(campOpts(), t ? t.campaignId : '')}</select></div><div><label>Ngày</label><input id="gf_d" type="date" value="${toDay(Date.now())}"></div></div>
    <label>Nội dung</label><input id="gf_x" placeholder="VD: 200 chai nước / tiền mặt / cho mượn âm thanh"><label>Link minh chứng (nếu có)</label><input id="gf_p" placeholder="https://..."><label>Tình trạng</label><label class="chk"><input type="radio" name="gf_s" value="cam_ket" checked> Mới cam kết, chưa nhận</label><label class="chk"><input type="radio" name="gf_s" value="cho"> Đã nhận, gửi xác nhận</label>
    <p class="small muted">Hiện kim do Ban Tài chính xác nhận và ghi vào sổ quỹ. Hiện vật, dịch vụ do người quản lý nhà tài trợ hoặc Ban Hậu cần xác nhận, chỉ tính để xếp hạng.</p>`,
    [{ label: 'Lưu', run() {
      const a = Number(v('gf_a')), kind = v('gf_k'), st = (document.querySelector('[name=gf_s]:checked') || {}).value; if (!(a > 0)) { toast('Nhập giá trị'); return false; } if (kind !== 'hien_kim' && !v('gf_x')) { toast('Ghi rõ hiện vật hoặc dịch vụ gì'); return false; } if (v('gf_p') && !isUrl(v('gf_p'))) { toast('Link minh chứng chưa đúng'); return false; }
      const g = { id: nid('gf'), code: genCode(CODE.gift, DB.gifts), sponsorId: sid, teamId: s.teamId, kind, amount: a, desc: v('gf_x'), campaignId: v('gf_c'), proof: v('gf_p'), date: new Date((v('gf_d') || toDay(Date.now())) + 'T12:00').getTime(), status: st, by: ME.id, at: Date.now(), term: DB.term };
      DB.gifts.push(g); if (s.status !== 'da_tai_tro') s.status = 'cam_ket'; spLog(s, `${st === 'cho' ? 'Đã nhận' : 'Cam kết'} ${GIFT_KIND[kind].toLowerCase()} ${money(a)}${g.desc ? ': ' + g.desc : ''}`); if (st === 'cho') notify(giftConfirmers(g), `Tài trợ ${g.code} từ "${s.name}" (${money(a)}) chờ xác nhận`, 'sponsors/gifts'); audit('Ghi khoản tài trợ', `${g.code} ${s.name} ${money(a)}`);
    } }]);
}
function giftSend(id) { const g = giftOf(id), s = spOf(g.sponsorId); g.status = 'cho'; notify(giftConfirmers(g), `Tài trợ ${g.code} từ "${s.name}" (${money(g.amount)}) chờ xác nhận`, 'sponsors/gifts'); audit('Báo đã nhận tài trợ', g.code); save(); toast('Đã gửi xác nhận'); render(); }
function giftCancel(id) { const g = giftOf(id); if (!confirm(`Hủy khoản tài trợ ${g.code}?`)) return; g.status = 'huy'; spLog(spOf(g.sponsorId), `Hủy khoản ${g.code} (${money(g.amount)})`); notify([g.by], `Khoản tài trợ ${g.code} đã bị hủy`, 'sponsors/' + g.sponsorId); audit('Hủy khoản tài trợ', g.code); save(); render(); }
function giftOk(id) {
  const g = giftOf(id), s = spOf(g.sponsorId), cash = g.kind === 'hien_kim'; if (!canGiftOk(g)) return toast('Bạn không xác nhận được khoản này');
  modal('Xác nhận đã nhận ' + g.code, `<p class="small">${esc(s.name)} · ${GIFT_KIND[g.kind]} · ${esc(g.desc || '')}</p><label>${cash ? 'Số tiền thực nhận' : 'Giá trị quy đổi'} (đ)</label><input id="go_a" type="number" min="1000" value="${g.amount}">
    ${cash ? `<div class="grid g2"><div><label>Ghi vào</label><select id="go_c"><option value="">Quỹ chi hội · Ủng hộ, tài trợ chung</option>${opts(campOpts(), g.campaignId)}</select></div><div><label>Hình thức</label><select id="go_m">${opts([['ngan_hang', 'Chuyển khoản'], ['tien_mat', 'Tiền mặt']])}</select></div></div>` : '<p class="small muted">Giá trị này chỉ dùng để xếp hạng, không ghi vào sổ quỹ.</p>'}`,
    [{ label: 'Đã nhận', run() {
      const a = Number(v('go_a')); if (!(a > 0)) { toast('Nhập số tiền'); return false; } const old = (rankOf(spSum(s)) || {}).name; g.amount = a; g.status = 'da_nhan'; g.okBy = ME.id; g.okAt = Date.now();
      if (cash) { g.campaignId = v('go_c'); DB.ledger.entries.unshift({ id: nid('e'), at: Date.now(), type: 'thu', amount: a, method: v('go_m'), desc: `${g.code} Tài trợ: ${s.name}`, ref: g.id, status: 'xac_nhan', source: 'tai_tro', campaignId: g.campaignId, eventId: '', pot: g.campaignId ? 'ct:' + g.campaignId : 'quy:tai_tro' }); }
      s.status = 'da_tai_tro'; const nw = (rankOf(spSum(s)) || {}).name; spLog(s, `Đã nhận ${GIFT_KIND[g.kind].toLowerCase()} ${money(a)}${nw && nw !== old ? ` · lên hạng ${nw}` : ''}`); notify([g.by, s.owner, (teamOf(g.teamId) || {}).leader], `Đã xác nhận tài trợ ${money(a)} từ "${s.name}"${nw && nw !== old ? `, lên hạng ${nw}` : ''}`, 'sponsors/' + s.id); audit('Xác nhận tài trợ', `${g.code} ${s.name} ${money(a)}`);
    } }]);
}
// ----- Đội tìm tài trợ -----
const teamSum = (t, st) => DB.gifts.filter(g => g.teamId === t.id && g.status === st).reduce((s, g) => s + g.amount, 0);
function teamList() {
  const L = DB.teams.filter(t => spSeeAll() || t.members.includes(ME.id)).sort((a, b) => b.at - a.at);
  return `${canSp() ? `<div class="row end" style="margin-bottom:12px"><button class="btn pri" onclick="teamForm()">${icon('plus', 15)} Lập đội</button></div>` : ''}<div class="grid g2">${L.map(t => `<div class="card" style="margin:0"><div class="row between"><h2 style="margin:0"><a href="#sponsors/t/${t.id}">${esc(t.name)}</a></h2>${t.members.includes(ME.id) ? tag('Đội của bạn', 'ok') : ''}</div><p class="small muted">Đội trưởng ${esc(uname(t.leader))} · ${t.members.length} người · ${t.campaignId ? esc(campName(t.campaignId)) : 'Quỹ chi hội'}</p><div class="small">Đã nhận <b>${money(teamSum(t, 'da_nhan'))}</b> / mục tiêu ${money(t.goal)}</div>${pctBar(teamSum(t, 'da_nhan'), t.goal)}</div>`).join('') || '<p class="muted">Bạn chưa thuộc đội nào.</p>'}</div>`;
}
function teamForm(id) {
  const t = id ? teamOf(id) : null; if (t ? !teamEdit(t) : !canSp()) return toast('Bạn không có quyền này');
  modal(t ? 'Sửa đội' : 'Lập đội tìm tài trợ', `<div class="grid g2"><div><label>Tên đội</label><input id="tm_n" value="${esc(t ? t.name : '')}"></div><div><label>Tìm tài trợ cho</label><select id="tm_c"><option value="">Quỹ chi hội</option>${opts(campOpts(), t ? t.campaignId : '')}</select></div><div><label>Mục tiêu (đ)</label><input id="tm_g" type="number" min="0" step="100000" value="${t ? t.goal : ''}"></div><div><label>Hạn</label><input id="tm_d" type="date" value="${toDay(t ? t.deadline : Date.now() + 21 * DAY)}"></div><div><label>Đội trưởng</label><select id="tm_l">${opts(colMembers().map(u => [u.id, who(u)]), t ? t.leader : '')}</select></div></div>
    <label>Thành viên đội</label>${colPicker(t ? t.members : [], [])}<label>Nhiệm vụ</label><textarea id="tm_x">${esc(t ? t.note : '')}</textarea>${t ? '' : chk('tm_s', true, 'Tạo luôn KGBC cho đội để báo cáo và nộp kế hoạch')}`,
    [{ label: t ? 'Lưu' : 'Lập đội và thông báo', run() {
      if (!v('tm_n')) { toast('Nhập tên đội'); return false; } if (!v('tm_d')) { toast('Chọn hạn'); return false; } const leader = v('tm_l'), members = [...new Set([leader].concat(koSel()))], d = { name: v('tm_n'), campaignId: v('tm_c'), goal: Number(v('tm_g')) || 0, deadline: dayStart(new Date(v('tm_d') + 'T00:00')) + DAY - 1, leader, members, note: v('tm_x') };
      const say = (ids, x) => notify(ids, `Bạn được thêm vào đội tìm tài trợ "${x.name}"`, 'sponsors/t/' + x.id);
      if (t) { const add = members.filter(m => !t.members.includes(m)); Object.assign(t, d); const s = DB.spaces.find(x => x.id === t.spaceId); if (s) s.members = [...new Set(s.members.concat(add))]; say(add, t); audit('Sửa đội tìm tài trợ', t.name); return; }
      const n = Object.assign({ id: nid('tm'), creator: ME.id, at: Date.now(), spaceId: '' }, d);
      if (v('tm_s')) { const s = { id: nid('s'), name: 'Đội tìm tài trợ: ' + n.name, eventId: '', campaignId: n.campaignId, kind: 'doi', creator: ME.id, members: [...new Set([ME.id].concat(members))], at: Date.now() }; DB.spaces.unshift(s); n.spaceId = s.id; }
      DB.teams.push(n); say(members, n); audit('Lập đội tìm tài trợ', `${n.name} · ${members.length} người`); location.hash = '#sponsors/t/' + n.id;
    } }], true); koCount();
}
function teamDetail(t) {
  const sp = DB.sponsors.filter(s => s.teamId === t.id), G = DB.gifts.filter(g => g.teamId === t.id), sc = DB.spaces.find(s => s.id === t.spaceId), by = id => G.filter(g => g.by === id && g.status === 'da_nhan').reduce((s, g) => s + g.amount, 0);
  return `<a class="back" href="#sponsors/teams">Các đội</a><div class="row between" style="margin-top:8px"><div><h1>${esc(t.name)}</h1><p class="sub">Tìm tài trợ cho ${t.campaignId ? esc(campName(t.campaignId)) : 'Quỹ chi hội'} · hạn ${fd(t.deadline)}</p></div><div class="row">${sc && canSeeSpace(sc) ? `<a class="btn" href="#kgbc/${sc.id}/tasks">Mở KGBC của đội</a>` : ''}${teamEdit(t) ? `<button class="btn" onclick="teamForm('${t.id}')">${icon('edit', 14)} Sửa / thêm người</button>` : ''}<button class="btn pri" onclick="spForm('','${t.id}')">${icon('plus', 15)} Thêm nhà tài trợ</button></div></div>
    <div class="grid g3" style="margin-bottom:14px">${statTile('Đã nhận', money(teamSum(t, 'da_nhan')), `mục tiêu ${money(t.goal)}`, '', 'ok')}${statTile('Đang cam kết', money(teamSum(t, 'cam_ket') + teamSum(t, 'cho')), 'chưa xác nhận')}${statTile('Nhà tài trợ', sp.length, `${sp.filter(s => s.status === 'lien_he').length} đang liên hệ`)}</div>${t.note ? `<div class="card"><h2>Nhiệm vụ</h2><p class="small" style="white-space:pre-wrap;margin:0">${esc(t.note)}</p></div>` : ''}
    <div class="grid g2"><div class="card"><h2>Thành viên</h2><table class="t small">${t.members.map(id => `<tr><td>${esc(uname(id))} ${id === t.leader ? tag('Đội trưởng', 'pri') : ''}</td><td class="r">${sp.filter(s => s.owner === id).length} nhà tài trợ · ${money(by(id))}</td></tr>`).join('')}</table></div>
    <div class="card"><h2>Nhà tài trợ của đội</h2>${sp.map(s => `<div class="nrow row between"><a href="#sponsors/${s.id}">${esc(s.name)}</a>${tag(...SP_ST[s.status])}</div>`).join('') || '<p class="muted small">Chưa có nhà tài trợ nào.</p>'}</div></div><h2>Khoản tài trợ</h2>${giftRows(G.sort((a, b) => b.date - a.date), true)}`;
}
// ----- Mốc xếp hạng (mở từ Thiết lập tài chính) -----
let RK = [];
function rankForm() {
  if (!canSp()) return toast('Bạn không có quyền này'); RK = ranks().reverse().map(r => ({ ...r }));
  modal('Mốc xếp hạng nhà tài trợ', '<p class="small muted">Hạng tính theo tổng giá trị đã nhận, gồm hiện kim và hiện vật, dịch vụ quy đổi. Đổi mốc thì mọi nhà tài trợ được xếp lại ngay.</p><div id="rk_l"></div><a onclick="RK.push({name:\'\',min:0});rkRender()">Thêm hạng</a>', [{ label: 'Lưu', run() {
    if (!RK.length || RK.some(r => !r.name.trim() || !(r.min > 0))) { toast('Mỗi hạng cần tên và mốc lớn hơn 0'); return false; } if (new Set(RK.map(r => r.min)).size < RK.length || new Set(RK.map(r => r.name.trim())).size < RK.length) { toast('Tên hoặc mốc bị trùng'); return false; }
    DB.config.ranks = RK.map(r => ({ name: r.name.trim(), min: r.min })).sort((a, b) => a.min - b.min); UI.sp.rank = ''; audit('Đổi mốc xếp hạng tài trợ', DB.config.ranks.map(r => `${r.name} ${money(r.min)}`).join(', '));
  } }]); rkRender();
}
function rkRender() { document.getElementById('rk_l').innerHTML = RK.map((r, i) => `<div class="row" style="margin:6px 0;flex-wrap:nowrap"><input value="${esc(r.name)}" placeholder="Tên hạng" oninput="RK[${i}].name=this.value"><input type="number" min="0" step="100000" value="${r.min}" oninput="RK[${i}].min=Number(this.value)"><button class="btn sm bad" title="Bỏ hạng" onclick="RK.splice(${i},1);rkRender()">${icon('x', 14)}</button></div>`).join(''); }
