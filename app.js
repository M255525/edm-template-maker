/* 電子報／EDM 版型產生器：畫面
   狀態存 localStorage（edm. 前綴）：state（信件，含本機預覽圖片 dataURL）、tpls（我的範本，不含本機圖片）、open、ai、fs、fold、warnSeen、marquee、mk。
   不寄信、不存收件名單。 */
(function(){
'use strict';
var E = window.EDM, AI = window.EDMAI;
var PFX = 'edm.', ONLINE = 'https://m255525.github.io/edm-template-maker/';
var $ = function(id){ return document.getElementById(id); };
function lsGet(k){ try{ return localStorage.getItem(PFX + k); }catch(e){ return null; } }
function lsSet(k, v){ try{ localStorage.setItem(PFX + k, v); return true; }catch(e){ return false; } }
function lsDel(k){ try{ localStorage.removeItem(PFX + k); }catch(e){} }
function lsJson(k, d){ try{ var v = JSON.parse(lsGet(k)); return v == null ? d : v; }catch(e){ return d; } }
var esc = E.esc;
var standalone = window.matchMedia && matchMedia('(display-mode: standalone)').matches;

/* ---------- 狀態 ---------- */
var firstRun = !lsGet('state');
var S = firstRun ? E.fromTemplate('course') : E.normalize(lsJson('state', null));
var TPLS = lsJson('tpls', []);
var OPEN = lsJson('open', {tpl:true, meta:true, blocks:true});
var OPENB = {}; // 展開中的積木 id
var VIEW = {mode:'desk', dark:false};
function save(){
  if(lsSet('state', JSON.stringify(S))) return;
  if(lsSet('state', JSON.stringify(E.stripData(S)))) toast('瀏覽器空間不足，本機上傳的預覽圖片這次不會記住');
}
function findB(id){ for(var i = 0; i < S.blocks.length; i++) if(S.blocks[i].id === id) return i; return -1; }

var toastT;
function toast(s, label, fn){
  var t = document.querySelector('.toast'); if(!t){ t = document.createElement('div'); t.className = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
  t.innerHTML = '<span>' + esc(s) + '</span>' + (label ? '<button type="button">' + esc(label) + '</button>' : '');
  if(label) t.querySelector('button').onclick = function(){ t.hidden = true; fn(); };
  t.hidden = false; clearTimeout(toastT); toastT = setTimeout(function(){ t.hidden = true; }, label ? 7000 : 3000);
}
function openModal(h){ $('modalBox').innerHTML = h; $('modal').classList.add('show'); }
function closeModal(){ $('modal').classList.remove('show'); }
function download(blob, name){ var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function(){ URL.revokeObjectURL(a.href); a.remove(); }, 1500); }
function fileName(ext){ var s = String(S.meta.subject || '電子報').replace(/\{名字\}[，,]?/g, '').replace(/[\\/:*?"<>|\s]+/g, '_').replace(/^_+/, '').slice(0, 30) || '電子報'; return s + ext; }
function copyText(t, msg){
  function fb(){ var ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); try{ document.execCommand('copy'); }catch(e){} ta.remove(); }
  if(navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).catch(fb); else fb();
  toast(msg || '已複製');
}
function confirmBox(title, msg, okLabel, fn){
  openModal('<h2>' + title + '</h2><p>' + msg + '</p><div class="stack"><button type="button" class="btn red" id="cfOk">' + esc(okLabel) + '</button><button type="button" class="btn alt" data-act="close">取消</button></div>');
  $('cfOk').onclick = function(){ closeModal(); fn(); };
}

/* ---------- 左側面板 ---------- */
function card(id, no, title, sum, body){
  return '<details class="card" data-card="' + id + '"' + (OPEN[id] ? ' open' : '') + '><summary><span class="no">' + no + '</span>' + title + '<span class="sv" id="sv-' + id + '">' + esc(sum) + '</span></summary><div class="cb">' + body + '</div></details>';
}
function fld(label, input, hint){ return '<label class="fld">' + label + input + (hint ? '<span class="hint">' + hint + '</span>' : '') + '</label>'; }
var STAMP_C = {forest:'#2F6B4F', navy:'#1F3F73', coral:'#C8473B', violet:'#5B3F8C', amber:'#C2611F', mono:'#1F1F1F'};
function tplCard(){
  return '<div class="stamps">' + E.TEMPLATES.map(function(t){ return '<button type="button" class="stamp" style="--sc:' + STAMP_C[t.pal] + '" data-tpl="' + t.id + '" title="' + esc(t.d) + '"><span><i>' + t.i + '</i>' + esc(t.n) + '<small>' + esc(t.d) + '</small></span></button>'; }).join('') + '</div>' +
    '<p class="small">套用版型會換掉目前的內容（可以先存成「我的範本」）。範例的單位、人名、網址全部虛構。</p>' +
    '<div class="stack"><button type="button" class="btn grn sm" data-act="mkIn">📥 從課程專案帶入</button><button type="button" class="btn alt sm" data-act="poster">🔗 貼招生海報分享連結</button><button type="button" class="btn alt sm" data-act="blank">📄 空白信件</button></div>' +
    '<div class="sep">我的範本</div>' +
    (TPLS.length ? TPLS.map(function(t, i){ return '<div class="tpl"><b title="' + esc(t.n) + '">' + esc(t.n) + '</b><button type="button" class="btn alt sm" data-tpluse="' + i + '">套用</button><button type="button" class="btn alt sm" data-tpldel="' + i + '" aria-label="刪除範本">✕</button></div>'; }).join('') : '<p class="small">還沒有。改好一封信後按「💾 存成我的範本」，下次換內容就好。</p>') +
    '<div class="stack"><button type="button" class="btn sm" data-act="tplSave">💾 存成我的範本</button><button type="button" class="btn alt sm" data-act="jsonOut">⬇ 匯出 .json</button><label class="btn alt sm">📂 開啟 .json<input type="file" id="jsonIn" accept=".json,application/json" hidden></label></div>';
}
function cntHtml(id, v, max){ var w = Math.round(E.width(v || '')); return '<span class="cnt' + (w > max ? ' over' : '') + '" id="' + id + '">約 ' + w + ' 字' + (w > max ? '（建議 ' + max + ' 字內）' : '') + '</span>'; }
function metaCard(){
  var m = S.meta;
  return fld('主旨', '<input data-m="subject" value="' + esc(m.subject) + '" maxlength="200">' + cntHtml('cntSubj', m.subject, 40), '可用 {名字} 放收件人名字（寄信平台會自動換掉）。') +
    fld('預覽文字（preheader）', '<input data-m="pre" value="' + esc(m.pre) + '" maxlength="300">' + cntHtml('cntPre', m.pre, 90), '收件匣主旨後面那行灰字，補充主旨沒說的事。不會顯示在信件裡。') +
    fld('寄件者名稱（只用在下方收件匣預覽）', '<input data-m="from" value="' + esc(m.from) + '" placeholder="例：青禾職訓學苑">') +
    fld('用什麼寄', '<select data-m="plat">' + E.PLAT_ORDER.map(function(k){ return '<option value="' + k + '"' + (m.plat === k ? ' selected' : '') + '>' + esc(E.PLATS[k].n) + '</option>'; }).join('') + '</select>', platHint()) +
    (m.plat === 'custom' ? fld('退訂網址', '<input type="url" data-m="unsub" value="' + esc(m.unsub) + '" placeholder="https://…（或平台的退訂合併標籤）">') : '') +
    '<label class="chk"><input type="checkbox" data-m="utm.on"' + (m.utm.on ? ' checked' : '') + '>所有連結自動加 UTM（Google Analytics 看得出流量來自電子報）</label>' +
    (m.utm.on ? '<div class="row2">' + fld('utm_campaign（活動名稱）', '<input data-m="utm.camp" value="' + esc(m.utm.camp) + '" placeholder="例：2026-12-ai-office">') + fld('utm_source', '<input data-m="utm.src" value="' + esc(m.utm.src) + '">') + '</div>' : '');
}
function platHint(){
  var p = S.meta.plat;
  if(p === 'mailchimp') return '退訂連結用 *|UNSUB|*、名字用 *|FNAME|*，寄出時 Mailchimp 自動換掉。';
  if(p === 'brevo') return '退訂連結用 {{ unsubscribe }}、名字用 {{ contact.FIRSTNAME }}。';
  if(p === 'custom') return '名字標籤保留成 {名字}，請依你的平台改成對應的合併標籤。';
  return '自己寄沒有退訂連結與名字標籤：頁尾會改成「回信告知即可」，{名字} 會拿掉。請少量寄送、用密件副本。';
}
function bSum(b){
  var v = b.title || b.name || b.label || b.kicker || b.code || (b.body || b.text || b.bio || '').split('\n')[0] || b.org || '';
  if(b.t === 'cards') v = (b.title ? b.title + '・' : '') + b.cols + ' 欄';
  if(b.t === 'divider') v = {line:'細線', dots:'圓點', space:'留白'}[b.kind] + ' ' + b.h + 'px';
  return v;
}
function input(b, f){
  var path = f[0], label = f[1], type = f[2], v = E.getPath(b, path), h = f[3], attr = ' data-b="' + b.id + '" data-f="' + path + '"';
  if(type === 'sep') return '<div class="sep">' + esc(label) + '</div>';
  if(type === 'chk') return '<label class="chk"><input type="checkbox"' + attr + (v ? ' checked' : '') + '>' + esc(label) + '</label>';
  if(type === 'sel') return fld(esc(label), '<select' + attr + '>' + f[3].map(function(o){ return '<option value="' + o[0] + '"' + (String(v) === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select>');
  if(type === 'area') return fld(esc(label), '<textarea' + attr + ' rows="5">' + esc(v) + '</textarea>', h ? esc(h) : '');
  if(type === 'img'){ var isData = /^data:/.test(v || ''); return fld(esc(label), '<span class="imgf">' + (v ? '<img src="' + esc(v) + '" alt="">' : '') + '<input type="' + (isData ? 'text' : 'url') + '"' + attr + ' value="' + esc(isData ? '（本機圖片，只能預覽）' : v) + '"' + (isData ? ' readonly' : '') + ' placeholder="https://…">' + '<label title="從電腦選圖，只供預覽">📁<input type="file" accept="image/*" data-up="' + b.id + '" data-f="' + path + '" hidden></label>' + (v ? '<button type="button" class="btn alt sm" data-clr="' + b.id + '" data-f="' + path + '" aria-label="清除圖片">✕</button>' : '') + '</span>', (h ? esc(h) + '。' : '') + '寄出前要用「圖片網址」（先上傳到寄信平台或圖床）；📁 本機圖片只能預覽。'); }
  var it = type === 'date' ? 'date' : type === 'url' ? 'url' : type === 'num' ? 'number' : 'text';
  return fld(esc(label), '<input type="' + it + '"' + attr + ' value="' + esc(v) + '"' + (type === 'url' ? ' placeholder="https://…"' : '') + (type === 'num' ? ' min="4" max="120"' : '') + '>', h ? esc(h) : '');
}
function blockHtml(b, i){
  var B = E.BLOCKS[b.t], fields = B.f;
  if(b.t === 'cards') fields = fields.filter(function(f){ var m = /^items\.(\d)\./.exec(f[0]); if(m) return +m[1] < b.cols; if(f[2] === 'sep' && /第 3 張/.test(f[1])) return b.cols === 3; return true; });
  return '<details class="blk" data-blk="' + b.id + '"' + (OPENB[b.id] ? ' open' : '') + '><summary><span class="bn">' + B.i + ' ' + esc(B.n) + '</span><span class="bs" id="bs-' + b.id + '">' + esc(bSum(b)) + '</span><span class="tb">' +
    '<button type="button" data-mv="-1" data-id="' + b.id + '" aria-label="上移"' + (i === 0 ? ' disabled' : '') + '>↑</button><button type="button" data-mv="1" data-id="' + b.id + '" aria-label="下移"' + (i === S.blocks.length - 1 ? ' disabled' : '') + '>↓</button>' +
    '<button type="button" data-dup="' + b.id + '" aria-label="複製這塊">⧉</button><button type="button" data-del="' + b.id + '" aria-label="刪除這塊">✕</button></span></summary><div class="cb">' + fields.map(function(f){ return input(b, f); }).join('') + '</div></details>';
}
function blocksCard(){
  return '<p class="small">點右邊預覽裡的任何一塊，這裡就會打開那一塊。</p><div class="blist">' + S.blocks.map(blockHtml).join('') + '</div>' +
    '<div class="addrow"><select id="addType" aria-label="積木種類">' + E.BLOCK_ORDER.map(function(t){ return '<option value="' + t + '">' + E.BLOCKS[t].i + ' ' + esc(E.BLOCKS[t].n) + '</option>'; }).join('') + '</select><button type="button" class="btn" data-act="add">＋ 新增積木</button></div>';
}
function lookCard(){
  var l = S.look;
  return '<div class="pals" role="group" aria-label="配色">' + E.PAL_ORDER.map(function(k){ var p = E.PALETTES[k]; return '<button type="button" class="pal" data-pal="' + k + '" aria-pressed="' + (l.pal === k && !l.c1) + '" title="' + esc(p.n) + '" aria-label="' + esc(p.n) + '" style="background:' + p.c1 + '"><span style="background:' + p.c2 + '"></span></button>'; }).join('') +
    '<label class="small" style="display:flex;align-items:center;gap:.3rem">自訂主色<input type="color" data-c1 value="' + esc(l.c1 || E.PALETTES[l.pal].c1) + '"></label>' + (l.c1 ? '<button type="button" class="btn alt sm" data-act="noc1">還原</button>' : '') + '</div>' +
    '<div class="row2">' + fld('字型', '<select data-look="font">' + Object.keys(E.FONTS).map(function(k){ return '<option value="' + k + '"' + (l.font === k ? ' selected' : '') + '>' + esc(E.FONTS[k].n) + '</option>'; }).join('') + '</select>', '信件只能用收件人電腦裡有的字型') +
    '<label class="chk" style="align-self:center"><input type="checkbox" data-look="round"' + (l.round ? ' checked' : '') + '>圓角</label></div>';
}
var aiS = {msg:'', subj:null, body:null, bid:'', tone:'warm'};
function textBlocks(){ return S.blocks.filter(function(b){ return /^(text|hero|imgtext|speaker)$/.test(b.t); }); }
function bodyKey(b){ return b.t === 'hero' ? 'text' : b.t === 'speaker' ? 'bio' : 'body'; }
function aiCard(){
  var tb = textBlocks(); if(!tb.some(function(b){ return b.id === aiS.bid; })) aiS.bid = tb.length ? tb[0].id : '';
  var r = '<p class="small">AI 只寫主旨、預覽文字、改寫內文；不改日期、費用、網址。AI：' + esc(AI.status()) + '（<a href="#" data-act="aiSet">設定</a>）</p>' +
    '<div class="aibox"><b>✉ 主旨 5 選 1＋預覽文字</b><div class="stack"><button type="button" class="btn sm" data-act="aiSubj">🤖 幫我想主旨</button><button type="button" class="btn alt sm" data-act="aiSubjCopy">📋 複製提示詞</button><button type="button" class="btn alt sm" data-act="aiPaste" data-k="subj">貼上 AI 回覆</button></div>';
  if(aiS.subj) r += '<div class="airesult">' + aiS.subj.subjects.map(function(s, i){ return '<div class="opt"><span>' + esc(s) + '</span><button type="button" class="btn alt sm" data-subj="' + i + '">用這個</button></div>'; }).join('') + (aiS.subj.pre ? '<div class="opt"><span><small>預覽文字：</small>' + esc(aiS.subj.pre) + '</span><button type="button" class="btn alt sm" data-act="usePre">用這個</button></div>' : '') + '</div>';
  r += '</div><div class="aibox"><b>✍ 改寫一塊內文</b>' + (tb.length ? '<div class="row2"><label class="fld">哪一塊<select id="aiBlk">' + tb.map(function(b){ return '<option value="' + b.id + '"' + (b.id === aiS.bid ? ' selected' : '') + '>' + E.BLOCKS[b.t].i + ' ' + esc(E.cut(bSum(b), 16)) + '</option>'; }).join('') + '</select></label>' +
    '<label class="fld">語氣<select id="aiTone">' + Object.keys(AI.TONES).map(function(k){ return '<option value="' + k + '"' + (aiS.tone === k ? ' selected' : '') + '>' + {formal:'正式', warm:'親切', lively:'活潑', short:'精簡'}[k] + '</option>'; }).join('') + '</select></label></div>' +
    '<div class="stack"><button type="button" class="btn sm" data-act="aiBody">🤖 改寫</button><button type="button" class="btn alt sm" data-act="aiBodyCopy">📋 複製提示詞</button><button type="button" class="btn alt sm" data-act="aiPaste" data-k="body">貼上 AI 回覆</button></div>' : '<p class="small">信裡還沒有可以改寫的文字積木。</p>');
  if(aiS.body) r += '<div class="airesult"><pre>' + esc(aiS.body.text) + '</pre>' + (aiS.body.nums.length ? '<div class="small" style="color:var(--bad);font-weight:700">⚠ 出現原文沒有的數字：' + esc(aiS.body.nums.join('、')) + '，請確認是否正確。</div>' : '') + '<div class="stack"><button type="button" class="btn sm" data-act="useBody">套用到這一塊</button></div></div>';
  return r + '</div><p class="small" id="aiMsg" role="status">' + esc(aiS.msg) + '</p>';
}
function renderPanel(){
  var keep = window.scrollY;
  $('panel').innerHTML =
    card('tpl', '1', '起始版型', TPLS.length ? '我的範本 ' + TPLS.length : '8 組', tplCard()) +
    card('meta', '2', '主旨與寄送設定', S.meta.subject, metaCard()) +
    card('blocks', '3', '信件積木', S.blocks.length + ' 塊', blocksCard()) +
    card('look', '4', '配色與字型', (S.look.c1 ? '自訂色' : E.PALETTES[S.look.pal].n), lookCard()) +
    card('ai', '5', '🤖 AI 幫忙寫（選用）', AI.ready() ? '已設定' : '未設定', aiCard());
  window.scrollTo(0, keep);
}

/* ---------- 右側預覽 ---------- */
function render(){
  $('app').innerHTML = '<div class="top"><h1><span class="pmark" aria-hidden="true">EDM</span><span>電子報 EDM 版型產生器<small>積木組信・Gmail／Outlook 不跑版・寄前健檢</small></span></h1>' +
    '<button class="ibtn lictop" type="button" id="licTop" data-act="settings" hidden></button><a class="ibtn" href="manual.html">📖 操作手冊</a><button class="ibtn" type="button" data-act="settings" aria-label="常用設定">⚙</button></div>' +
    '<p class="warn-line">本工具不代寄信、不存收件名單；行銷信請取得收件人同意並附退訂方式。<button type="button" data-act="warn">⚠ 使用警語</button></p>' +
    '<div class="work"><div class="panel" id="panel"></div><div class="pv">' +
      '<div class="bar"><div class="seg" role="group" aria-label="預覽"><span class="lbl">預覽</span><button type="button" class="sg" data-view="desk">💻 電腦</button><button type="button" class="sg" data-view="mob">📱 手機</button><button type="button" class="sg" data-view="dark">🌙 深色模式（模擬）</button><span class="meta-size" id="sizeInfo"></span></div><div id="inbox"></div></div>' +
      '<div class="stage" id="stage"><div class="frame"><iframe id="pvf" title="信件預覽" sandbox="allow-same-origin"></iframe></div></div>' +
      '<div class="bar"><div class="exports">' +
        '<button type="button" class="btn red" data-act="copyHtml">📋 複製 HTML</button><button type="button" class="btn" data-act="dlHtml">⬇ 下載 .html</button><button type="button" class="btn grn" data-act="gmail">✉ 複製到 Gmail／Outlook</button>' +
        '<button type="button" class="btn alt" data-act="plain">📄 純文字版</button><button type="button" class="btn alt" data-act="share">🔗 分享連結</button><button type="button" class="btn alt" data-act="howSend">❓ 怎麼寄出去</button></div></div>' +
      '<div class="bar"><div id="health"></div></div>' +
    '</div></div>' + footer();
  renderPanel(); viewBtns(); refresh();
}
function footer(){
  return '<footer class="foot">👤 創作者 Mark Tsai（蔡豐全）<a href="mailto:tsaimark@gmail.com">tsaimark@gmail.com</a><br><a href="manual.html">📖 操作手冊</a><a href="manual.html#creator">👤 創作者資訊</a><a href="#" data-act="warn">⚠ 使用警語</a>' +
    (standalone ? '' : '<a href="#" data-act="install">📲 加入主畫面</a>') +
    '<br><img src="https://visitor-badge.laobi.icu/badge?page_id=m255525.edmtemplatemaker" alt="訪客次數" height="20" loading="lazy" style="vertical-align:middle;margin-top:.4rem"></footer>';
}
function viewBtns(){ document.querySelectorAll('[data-view]').forEach(function(b){ var v = b.dataset.view; b.setAttribute('aria-pressed', v === 'dark' ? VIEW.dark : VIEW.mode === v); }); var st = $('stage'); if(st) st.classList.toggle('mob', VIEW.mode === 'mob'); var f = $('pvf'); if(f) f.classList.toggle('dark', VIEW.dark); }
var PV_CSS = '<style>[data-bi]{cursor:pointer}[data-bi]:hover{outline:2px dashed #E8634A;outline-offset:-3px}[data-bi].on{outline:3px solid #E8634A;outline-offset:-3px}</style>';
function paint(){
  var f = $('pvf'); if(!f) return;
  var html = E.render(S, {preview:true}).replace('</head>', PV_CSS + (VIEW.dark ? '<style>img{filter:invert(1) hue-rotate(180deg)}</style>' : '') + '</head>');
  var d = f.contentDocument; if(!d) return;
  d.open(); d.write(html); d.close();
  d.addEventListener('click', function(e){
    e.preventDefault();
    var t = e.target.closest && e.target.closest('[data-bi]'); if(!t) return;
    var b = S.blocks[+t.dataset.bi]; if(b) focusBlock(b.id);
  });
  fit();
  setTimeout(fit, 120); setTimeout(fit, 600);
  Array.prototype.forEach.call(d.images, function(im){ im.addEventListener('load', fit); });
}
function fit(){ var f = $('pvf'); if(!f || !f.contentDocument || !f.contentDocument.body) return; f.style.height = '0px'; f.style.height = Math.max(400, f.contentDocument.documentElement.scrollHeight) + 'px'; }
function inbox(){
  var m = S.meta, from = m.from || (S.blocks.filter(function(b){ return b.t === 'header' || b.t === 'footer'; }).map(function(b){ return b.name || b.org; })[0]) || '寄件者', C = E.colors(S.look);
  var subj = (m.subject || '（沒有主旨）').replace(/\{名字\}/g, '王小明'), pre = (m.pre || '（沒有預覽文字：這裡會顯示信件開頭的文字）').replace(/\{名字\}/g, '王小明');
  $('inbox').innerHTML = '<div class="inbox" aria-label="收件匣預覽"><span class="av" style="background:' + C.c1 + '">' + esc(Array.from(from)[0]) + '</span><div class="ib"><div class="fr"><span>' + esc(from) + '</span><small>上午 9:30</small></div><div class="sj"><b>' + esc(subj) + '</b> <span>— ' + esc(pre) + '</span></div></div></div>';
}
var LASTCHK = [];
function health(){
  var list = LASTCHK = E.check(S), sc = E.score(list), col = sc >= 90 ? 'var(--ok)' : sc >= 70 ? '#B7791F' : 'var(--bad)';
  var nb = list.filter(function(r){ return r.lvl === 'bad'; }).length, nw = list.filter(function(r){ return r.lvl === 'warn'; }).length;
  $('health').innerHTML = '<div class="hh"><span class="score" style="color:' + col + '">' + sc + '</span><span>寄前健檢<br><small class="small">' + (nb ? '需處理 ' + nb + ' 項' : '沒有必須處理的問題') + (nw ? '・注意 ' + nw + ' 項' : '') + '</small></span></div>' +
    '<div class="health">' + (list.length ? list.map(function(r, i){ return '<button type="button" class="hi ' + r.lvl + '" data-hi="' + i + '"><span class="d">' + {bad:'需處理', warn:'注意', info:'建議'}[r.lvl] + '</span><span>' + esc(r.msg) + (r.fix === 'addFooter' ? ' <u>按這裡加上頁尾</u>' : '') + '</span></button>'; }).join('') : '<p class="small">👍 都檢查過了。正式寄出前，先寄一封測試信給自己，用手機和電腦各看一次。</p>') + '</div>';
  var kb = E.bytes(E.render(S)) / 1024;
  $('sizeInfo').textContent = '約 ' + kb.toFixed(1) + ' KB';
}
var rT;
function refresh(){ paint(); inbox(); health(); }
function soon(){ clearTimeout(rT); rT = setTimeout(refresh, 250); }
function focusBlock(id){
  OPEN.blocks = true; lsSet('open', JSON.stringify(OPEN)); OPENB[id] = true;
  var c = document.querySelector('[data-card="blocks"]'); if(c && !c.open){ c.open = true; }
  var el = document.querySelector('[data-blk="' + id + '"]'); if(!el){ renderPanel(); el = document.querySelector('[data-blk="' + id + '"]'); }
  if(!el) return;
  el.open = true;
  document.querySelectorAll('.blk.hl').forEach(function(x){ x.classList.remove('hl'); }); el.classList.add('hl');
  el.scrollIntoView({behavior:'smooth', block:'center'});
  var i = findB(id), d = $('pvf').contentDocument;
  if(d){ d.querySelectorAll('[data-bi].on').forEach(function(x){ x.classList.remove('on'); }); var t = d.querySelector('[data-bi="' + i + '"]'); if(t) t.classList.add('on'); }
}
function openCard(id){ OPEN[id] = true; lsSet('open', JSON.stringify(OPEN)); renderPanel(); var c = document.querySelector('[data-card="' + id + '"]'); if(c) c.scrollIntoView({behavior:'smooth', block:'start'}); }

/* ---------- 動作 ---------- */
function applyState(st, msg){ S = E.normalize(st); OPENB = {}; save(); renderPanel(); refresh(); if(msg) toast(msg); }
function useTemplate(id){
  var t = E.TEMPLATES.filter(function(x){ return x.id === id; })[0];
  var prev = E.clone(S);
  applyState(E.fromTemplate(id), '');
  toast('已套用「' + t.n + '」版型（內容虛構，記得換成你的）', '復原', function(){ applyState(prev, '已復原'); });
}
function readImg(file, max){
  return new Promise(function(ok, no){
    if(!file || !/^image\//.test(file.type)) return no(new Error('請選 PNG、JPG 或 WebP 圖片'));
    var fr = new FileReader();
    fr.onload = function(){ var im = new Image(); im.onload = function(){ var k = Math.min(1, max / Math.max(im.width, im.height)), cv = document.createElement('canvas'); cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k); var x = cv.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, cv.width, cv.height); x.drawImage(im, 0, 0, cv.width, cv.height); ok(cv.toDataURL('image/jpeg', .82)); }; im.onerror = function(){ no(new Error('讀不懂這張圖片')); }; im.src = fr.result; };
    fr.onerror = function(){ no(new Error('讀檔失敗')); };
    fr.readAsDataURL(file);
  });
}
function shareUrl(){ return (location.protocol === 'file:' ? ONLINE : location.origin + location.pathname) + '#e=' + E.encodeShare(S); }
function hasData(){ return JSON.stringify(S).indexOf('"data:image') >= 0; }
async function copyRich(){
  var html = E.render(S), text = E.plainText(S);
  if(hasData()) toast('提醒：有本機圖片，貼到信裡多半看不到，請改用圖片網址');
  try{
    if(!window.ClipboardItem || !navigator.clipboard || !navigator.clipboard.write) throw new Error('no');
    await navigator.clipboard.write([new ClipboardItem({'text/html':new Blob([html], {type:'text/html'}), 'text/plain':new Blob([text], {type:'text/plain'})})]);
  }catch(e){
    var d = $('pvf').contentDocument; d.open(); d.write(html); d.close();
    var sel = d.getSelection(), r = d.createRange(); r.selectNodeContents(d.body); sel.removeAllRanges(); sel.addRange(r);
    try{ d.execCommand('copy'); }catch(x){}
    sel.removeAllRanges(); paint();
  }
  openModal('<h2>✉ 已複製，可以貼進信件了</h2><ol><li>打開 Gmail（或 Outlook）按「撰寫」。</li><li>在內文按 <b>Ctrl＋V</b>（Mac：⌘＋V）貼上。</li><li>主旨請另外貼：<input readonly value="' + esc(S.meta.subject.replace(/\{名字\}[，,]?/g, '')) + '" style="width:100%;margin-top:.3rem;padding:.4rem;border:1px solid var(--line);border-radius:.3rem" onclick="this.select()"></li><li><b>先寄給自己</b>，用手機和電腦各看一次再寄給大家；收件人多時用<b>密件副本</b>，別讓大家看到彼此的 Email。</li></ol><p class="small">Gmail 一天能寄的人數有限制，大量寄送請改用 Mailchimp、Brevo 等寄信平台（用「📋 複製 HTML」貼到平台的 HTML 編輯器）。</p><div class="stack"><button type="button" class="btn" data-act="close">好</button></div>');
}
var HOW = '<h2>❓ 怎麼把電子報寄出去</h2><ul>' +
  '<li><b>Mailchimp</b>：建立 Email →「Code your own」→「Paste in code」，貼上「📋 複製 HTML」的內容。主旨、預覽文字在平台另外填。</li>' +
  '<li><b>Brevo（Sendinblue）</b>：建立 Campaign →「Code your own」→ 貼上 HTML。</li>' +
  '<li><b>其他平台</b>：找「HTML 編輯」「自訂程式碼」「匯入 HTML」；退訂連結請在「主旨與寄送設定」填平台給的網址或標籤。</li>' +
  '<li><b>Gmail／Outlook 自己寄</b>：按「✉ 複製到 Gmail／Outlook」，在撰寫視窗貼上。適合幾十人以內，記得用密件副本。</li>' +
  '<li><b>圖片</b>：信件裡的圖片必須是網路上的圖片網址。先把圖上傳到寄信平台的「圖庫」，再把網址貼回積木的圖片欄位。</li>' +
  '<li><b>純文字版</b>：有些平台會要求另附純文字內容，按「📄 純文字版」複製。</li></ul><div class="stack"><button type="button" class="btn" data-act="close">知道了</button></div>';

/* 課程專案（course-link.js；沒有也照常運作）：只讀課程資料，不讀學員名單、不寫回 */
var MK = window.MKCourse && window.MKCourse.store ? window.MKCourse : null;
function mkPick(){
  if(!MK){ toast('這個瀏覽器讀不到課程專案（可能封鎖了網站資料）'); return; }
  var list = MK.store.list();
  openModal('<h2>📥 從課程專案帶入</h2><p class="small">課程專案是同一個網站上各辦訓工具共用的課程資料（課程招生海報、出席簽到 QR、訓練證書產生器…）。會用課程名稱、日期、時數、地點、報名網址、主辦單位、講師排出一封招生信；<b>不會讀學員名單</b>。目前的內容會被換掉。</p>' +
    (list.length ? '<div class="stack" style="flex-direction:column;align-items:stretch">' + list.map(function(d){ return '<button type="button" class="btn alt" data-mkin="' + esc(d.id) + '">' + esc(MK.label(d)) + ' <small>' + esc(MK.when(d)) + '</small></button>'; }).join('') + '</div>' : '<p>這台電腦還沒有課程專案。可以在「課程招生海報產生器」按「📤 存成課程專案」，或開啟別人給你的課程專案檔。</p>') +
    '<div class="stack"><label class="btn alt">📂 開啟課程專案檔（.json）<input type="file" id="mkFile" accept=".json,application/json" hidden></label><button type="button" class="btn alt" data-act="close">取消</button></div>');
}
function mkApply(id){
  var d = MK.store.get(id); if(!d){ toast('找不到這個課程專案'); return; }
  var c = d.course || {};
  var prev = E.clone(S);
  closeModal(); lsSet('mk', d.id);
  applyState(E.fromCourse({title:(c.title || '') + (c.term ? ' ' + c.term : ''), start:c.start, end:c.end, hours:c.hours, place:c.place, url:c.url, org:c.org, teacher:c.teacher, outline:c.outline}), '');
  toast('已用課程專案「' + (c.title || '') + '」排好招生信，請補上講師簡介與費用', '復原', function(){ applyState(prev, '已復原'); });
}
function posterIn(){
  openModal('<h2>🔗 貼招生海報分享連結</h2><p class="small">在「課程招生海報產生器」按「🔗 分享連結」複製網址，貼在下面。會用海報上的課程資料排一封招生信（目前的內容會被換掉）。</p><textarea id="posterLink" style="min-height:5rem" placeholder="https://m255525.github.io/course-poster-maker/#p=…"></textarea><div class="stack"><button type="button" class="btn" id="posterGo">帶入</button><button type="button" class="btn alt" data-act="close">取消</button></div>');
  $('posterGo').onclick = function(){
    var c = E.parsePosterLink($('posterLink').value); if(!c){ toast('看不懂這個連結，請確認有包含「#p=」'); return; }
    var prev = E.clone(S); closeModal(); applyState(E.fromCourse(c), '');
    toast('已用海報資料排好招生信', '復原', function(){ applyState(prev, '已復原'); });
  };
}

/* AI */
function aiNeed(){ if(AI.ready()) return true; toast('請先到「⚙ 常用設定 → 🤖 AI 設定」填入金鑰；沒有金鑰可以按「複製提示詞」'); openSettings('ai'); return false; }
function aiMsg(m){ aiS.msg = m; var e = $('aiMsg'); if(e) e.textContent = m; }
function curBody(){ var i = findB(aiS.bid); return i < 0 ? null : S.blocks[i]; }
function setBodyResult(r){ var b = curBody(); if(!b || !r.body){ aiMsg('AI 沒有回傳改寫內容。'); return; } aiS.body = {text:r.body, nums:E.newNumbers(E.plainText(S), r.body)}; }
async function aiSubj(){ if(!aiNeed()) return; aiMsg('AI 思考中…（約 10～30 秒）'); try{ aiS.subj = await AI.subjects(S, aiMsg); aiS.msg = aiS.subj.subjects.length ? '完成，挑一個喜歡的。' : 'AI 沒有回傳主旨。'; }catch(e){ aiS.msg = '失敗：' + (e && e.message || e); } renderPanel(); }
async function aiBody(){ var b = curBody(); if(!b || !aiNeed()) return; aiMsg('AI 改寫中…'); try{ setBodyResult(await AI.rewrite(S, b[bodyKey(b)] || '', aiS.tone, aiMsg)); aiS.msg = aiS.body ? '完成。看過沒問題再套用。' : aiS.msg; }catch(e){ aiS.msg = '失敗：' + (e && e.message || e); } renderPanel(); }
function aiPaste(k){
  openModal('<h2>貼上 AI 回覆</h2><p class="small">把 AI 的回覆（JSON）整段貼上。</p><textarea id="aiTxt"></textarea><div class="stack"><button type="button" class="btn" id="aiTxtGo">讀取</button><button type="button" class="btn alt" data-act="close">取消</button></div>');
  $('aiTxtGo').onclick = function(){ try{ var r = AI.fromText($('aiTxt').value); if(k === 'subj'){ if(!r.subjects.length && !r.pre) throw new Error('沒有主旨'); aiS.subj = r; } else setBodyResult(r); closeModal(); aiS.msg = '已讀取。'; renderPanel(); }catch(e){ toast('讀不懂：' + e.message); } };
}

/* 設定、警語 */
var WARN_HTML = '<h2>⚠ 使用警語</h2><ul>' +
  '<li>本工具<b>只產生信件版型</b>，不會幫你寄信，也不會儲存收件人名單。</li>' +
  '<li>寄行銷電子報請遵守《個人資料保護法》：收件人的 Email 要是<b>合法取得並同意收到</b>的；每封信要寫明寄件單位、提供<b>退訂方式</b>，收到退訂要停止寄送。</li>' +
  '<li>政府補助、優惠、折扣、名額請照實填寫，不要寫「保證錄取」「保證補助」等誇大字詞。</li>' +
  '<li>圖片請用<b>你有權使用</b>的圖片；放別人的照片要先取得本人同意。不得冒用政府機關、銀行或其他單位的名稱與標誌（那會變成詐騙信）。</li>' +
  '<li>Gmail、Outlook、Apple Mail、手機 App 對 HTML 的支援各不相同，本工具已用相容寫法，但<b>正式寄出前請先寄測試信給自己</b>，用電腦和手機各看一次。深色模式預覽只是模擬。</li>' +
  '<li>資料只存在這台瀏覽器，不會上傳。使用 AI 時，信件文字會送到你在 ⚙ 選的 AI 服務；AI 寫的文字請自己再看一次。</li>' +
  '<li>起始版型裡的單位、人名、網址、價格全部虛構。</li></ul>';
function showWarn(){ openModal(WARN_HTML + '<div class="stack"><button type="button" class="btn" data-act="close">我知道了</button></div>'); }
function sec(id, title, val, body){ return '<details class="set-sec" data-sec="' + id + '"><summary><span class="sst">' + title + '</span><span class="ssv">' + esc(val) + '</span></summary><div class="set-body">' + body + '</div></details>'; }
function aiSettings(){
  var c = AI.cfg(), pv = AI.PROVIDERS[c.provider];
  return '<label class="fld">AI 服務<select data-aicfg="provider">' + Object.keys(AI.PROVIDERS).map(function(k){ return '<option value="' + k + '"' + (c.provider === k ? ' selected' : '') + '>' + esc(AI.PROVIDERS[k].label) + '</option>'; }).join('') + '</select></label>' +
    (c.provider === 'custom' ? '<label class="fld">端點網址<input data-aicfg="base" value="' + esc(c.base || '') + '" placeholder="http://localhost:11434/v1"></label>' : '') +
    '<label class="fld">API 金鑰' + (c.provider === 'custom' ? '（沒有可空白）' : '') + '<input type="password" data-aicfg="key" value="' + esc(c.key || '') + '" autocomplete="off" spellcheck="false"></label>' +
    (pv.models.length ? '<label class="fld">模型<select data-aicfg="model">' + pv.models.map(function(m){ return '<option value="' + m[0] + '"' + (AI.aiModel(c) === m[0] ? ' selected' : '') + '>' + esc(m[1]) + '</option>'; }).join('') + '</select></label>' : '') +
    '<label class="fld">自訂模型名稱（選填）<input data-aicfg="modelCustom" value="' + esc(c.modelCustom || '') + '"></label>' +
    '<p class="small">金鑰只存在這台瀏覽器。公用電腦用完請清空。</p><div class="stack"><button type="button" class="btn red sm" data-act="aiClear">清除金鑰</button></div>';
}
function openSettings(openId){
  var xl = lsGet('fs') === 'xl';
  var h = '<div class="top"><h2 style="flex:1 1 0">⚙ 常用設定</h2><button type="button" class="btn alt sm" data-act="foldall">全部展開／收合</button></div>' +
    sec('view', '顯示', xl ? '大字' : '標準字', '<div class="stack"><button type="button" class="btn' + (xl ? ' alt' : '') + '" data-fontsize="m">標準字</button><button type="button" class="btn' + (xl ? '' : ' alt') + '" data-fontsize="xl">大字</button></div><p class="small">只影響操作畫面，不影響信件。</p>') +
    sec('ai', '🤖 AI 設定', AI.status(), aiSettings()) +
    sec('tpl', '我的範本', TPLS.length + ' 個', '<p class="small">在「① 起始版型」存檔和套用。</p>' + (TPLS.length ? '<div class="stack"><button type="button" class="btn red sm" data-act="wipeTpl">刪除全部範本</button></div>' : '')) +
    sec('lic', '🔑 登入序號', gateOpen ? (gateExp(LICINFO) ? '到期日 ' + expText(gateExp(LICINFO)) : '已登入') : '', '<span id="licBadge" class="lic ' + gateInfo.cls + '">' + esc(gateInfo.text) + '</span><div><span id="headcountBadge" class="lic ' + gateInfo.hcls + '">' + esc(gateInfo.head) + '</span></div><div class="stack"><button type="button" class="btn alt" data-act="logout">登出</button></div><p class="small">登出後這台電腦要重新輸入序號；信件內容、範本、AI 設定不會刪掉。</p>') +
    sec('wipe', '🧹 清除全部資料', '', '<p class="small">清掉目前的信件、我的範本與 AI 金鑰，回到第一次打開的樣子。</p><div class="stack"><button type="button" class="btn red" data-act="wipeAll">清除全部資料</button></div>') +
    sec('about', '關於本工具', '', '<p>👤 創作者 Mark Tsai（蔡豐全）<br><a href="mailto:tsaimark@gmail.com">tsaimark@gmail.com</a></p><div class="stack"><a class="btn alt" href="manual.html">📖 操作手冊</a><a class="btn alt" href="manual.html#creator">👤 創作者資訊</a><button type="button" class="btn alt" data-act="warn">⚠ 使用警語</button>' +
      (standalone ? '' : '<button type="button" class="btn alt" data-act="install">📲 加入主畫面</button>') + '</div><p class="small" style="margin-top:.5rem">訪客數 <img src="https://visitor-badge.laobi.icu/badge?page_id=m255525.edmtemplatemaker" alt="訪客次數" height="20" loading="lazy" style="vertical-align:middle"></p>') +
    '<div class="stack"><button type="button" class="btn" data-act="close">關閉</button></div>';
  openModal(h);
  var open = lsJson('fold', []);
  if(typeof openId === 'string' && open.indexOf(openId) < 0) open.push(openId);
  document.querySelectorAll('.set-sec').forEach(function(d){ d.open = open.indexOf(d.dataset.sec) >= 0; d.addEventListener('toggle', saveFold); });
}
function saveFold(){ var o = []; document.querySelectorAll('.set-sec').forEach(function(d){ if(d.open) o.push(d.dataset.sec); }); lsSet('fold', JSON.stringify(o)); }
function applyView(){ document.documentElement.dataset.fs = lsGet('fs') === 'xl' ? 'xl' : 'm'; }
function install(){
  if(window._dp){ window._dp.prompt(); window._dp = null; return; }
  openModal('<h2>📲 加入主畫面</h2><ul><li><b>電腦（Chrome／Edge）</b>：網址列右邊的安裝圖示。</li><li><b>iPhone／iPad（Safari）</b>：「分享」→「加入主畫面」。</li><li><b>Android（Chrome）</b>：右上角「⋮」→「安裝應用程式」。</li></ul><div class="stack"><button type="button" class="btn" data-act="close">知道了</button></div>');
}

var ACT = {
  logout:function(){ closeModal(); gateLogout(); },
  close:closeModal, warn:showWarn, settings:openSettings, install:install, howSend:function(){ openModal(HOW); },
  aiSet:function(){ openSettings('ai'); },
  aiPaste:function(){ aiPaste('subj'); },
  foldall:function(){ var ds = document.querySelectorAll('.set-sec'), any = Array.prototype.some.call(ds, function(d){ return !d.open; }); ds.forEach(function(d){ d.open = any; }); saveFold(); },
  blank:function(){ var prev = E.clone(S), s = E.blank(); s.look = S.look; s.meta.plat = S.meta.plat; ['header', 'text', 'button', 'footer'].forEach(function(t){ s.blocks.push(E.newBlock(t)); }); applyState(s, ''); toast('已開空白信件', '復原', function(){ applyState(prev, '已復原'); }); },
  mkIn:mkPick, poster:posterIn,
  tplSave:function(){
    openModal('<h2>💾 存成我的範本</h2><label class="fld">範本名稱<input id="tplName" value="' + esc(E.cut(S.meta.subject.replace(/\{名字\}[，,]?/g, '') || '我的電子報', 24)) + '"></label><p class="small">本機上傳的預覽圖片不會存進範本（圖片網址會）。</p><div class="stack"><button type="button" class="btn" id="tplGo">存檔</button><button type="button" class="btn alt" data-act="close">取消</button></div>');
    $('tplGo').onclick = function(){ var n = $('tplName').value.trim() || '我的電子報'; TPLS.unshift({n:n, st:E.stripData(S)}); TPLS = TPLS.slice(0, 30); if(!lsSet('tpls', JSON.stringify(TPLS))){ TPLS.shift(); toast('存不下（瀏覽器空間不足）'); return; } closeModal(); renderPanel(); toast('已存成「' + n + '」'); };
  },
  jsonOut:function(){ download(new Blob([JSON.stringify({app:'edm-template-maker', v:1, state:S}, null, 2)], {type:'application/json'}), fileName('.json')); },
  add:function(){ var t = $('addType').value, b = E.newBlock(t), at = S.blocks.length, fi = -1; S.blocks.forEach(function(x, i){ if(x.t === 'footer') fi = i; }); if(t !== 'footer' && fi >= 0) at = fi; S.blocks.splice(at, 0, b); OPENB[b.id] = true; save(); renderPanel(); refresh(); focusBlock(b.id); },
  addFooter:function(){ var b = E.newBlock('footer'); S.blocks.push(b); OPENB[b.id] = true; save(); renderPanel(); refresh(); focusBlock(b.id); },
  noc1:function(){ S.look.c1 = ''; save(); renderPanel(); refresh(); },
  copyHtml:function(){ if(hasData()) toast('提醒：有本機圖片，寄出前要換成圖片網址'); copyText(E.render(S), '已複製信件 HTML，可以貼到寄信平台的 HTML 編輯器'); },
  dlHtml:function(){ download(new Blob([E.render(S)], {type:'text/html'}), fileName('.html')); },
  gmail:copyRich,
  plain:function(){ var t = E.plainText(S); openModal('<h2>📄 純文字版</h2><p class="small">有些寄信平台要另附純文字內容；收不到 HTML 的收件人會看到這一版。</p><textarea readonly id="plainTxt">' + esc(t) + '</textarea><div class="stack"><button type="button" class="btn" id="plainCopy">📋 複製</button><button type="button" class="btn alt" id="plainDl">⬇ 下載 .txt</button><button type="button" class="btn alt" data-act="close">關閉</button></div>'); $('plainCopy').onclick = function(){ copyText(t, '已複製純文字版'); }; $('plainDl').onclick = function(){ download(new Blob([t], {type:'text/plain'}), fileName('.txt')); }; },
  share:function(){ var u = shareUrl(); copyText(u, '已複製分享連結' + (hasData() ? '（本機圖片不會帶過去）' : '') + (u.length > 8000 ? '；連結很長，部分通訊軟體可能截斷，建議改用「匯出 .json」' : '')); },
  aiSubj:aiSubj, aiBody:aiBody,
  aiSubjCopy:function(){ copyText(AI.subjPrompt(S), '已複製提示詞，貼到任何 AI，再把回覆用「貼上 AI 回覆」貼回來'); },
  aiBodyCopy:function(){ var b = curBody(); if(b) copyText(AI.bodyPrompt(S, b[bodyKey(b)] || '', aiS.tone), '已複製提示詞'); },
  usePre:function(){ S.meta.pre = aiS.subj.pre; save(); renderPanel(); refresh(); toast('已套用預覽文字'); },
  useBody:function(){ var b = curBody(); if(!b || !aiS.body) return; var prev = b[bodyKey(b)]; b[bodyKey(b)] = aiS.body.text; aiS.body = null; save(); renderPanel(); refresh(); toast('已套用', '復原', function(){ var bb = curBody(); if(bb){ bb[bodyKey(bb)] = prev; save(); renderPanel(); refresh(); } }); },
  aiClear:function(){ lsDel('ai'); closeModal(); openSettings('ai'); renderPanel(); toast('已清除金鑰'); },
  wipeTpl:function(){ confirmBox('刪除全部範本', '確定刪除 ' + TPLS.length + ' 個我的範本？', '刪除', function(){ TPLS = []; lsDel('tpls'); renderPanel(); toast('已刪除'); }); },
  wipeAll:function(){ confirmBox('清除全部資料', '會清掉目前的信件、我的範本與 AI 金鑰。', '全部清除', function(){ ['state', 'tpls', 'ai', 'open', 'fold', 'mk'].forEach(lsDel); TPLS = []; S = E.fromTemplate('course'); OPENB = {}; save(); renderPanel(); refresh(); toast('已清除'); }); }
};

document.addEventListener('click', function(e){
  var t = e.target.closest('button,a,[data-act]'); if(!t) return;
  var d = t.dataset;
  if(d.act && ACT[d.act]){ e.preventDefault(); if(d.act === 'aiPaste') aiPaste(d.k); else ACT[d.act](); return; }
  if(d.tpl){ useTemplate(d.tpl); return; }
  if(d.tpluse != null){ var tp = TPLS[+d.tpluse]; if(tp){ var prev = E.clone(S); applyState(tp.st, ''); toast('已套用「' + tp.n + '」', '復原', function(){ applyState(prev, '已復原'); }); } return; }
  if(d.tpldel != null){ var i = +d.tpldel; confirmBox('刪除範本', '確定刪除「' + esc(TPLS[i].n) + '」？', '刪除', function(){ TPLS.splice(i, 1); lsSet('tpls', JSON.stringify(TPLS)); renderPanel(); }); return; }
  if(d.mkin){ mkApply(d.mkin); return; }
  if(d.view){ if(d.view === 'dark') VIEW.dark = !VIEW.dark; else VIEW.mode = d.view; viewBtns(); paint(); return; }
  if(d.pal){ S.look.pal = d.pal; S.look.c1 = ''; save(); renderPanel(); refresh(); return; }
  if(d.mv){ e.preventDefault(); var k = findB(d.id), j = k + (+d.mv); if(j < 0 || j >= S.blocks.length) return; var b = S.blocks.splice(k, 1)[0]; S.blocks.splice(j, 0, b); save(); renderPanel(); refresh(); return; }
  if(d.dup){ e.preventDefault(); var k2 = findB(d.dup), c = E.clone(S.blocks[k2]); c.id = E.uid(); S.blocks.splice(k2 + 1, 0, c); OPENB[c.id] = true; save(); renderPanel(); refresh(); toast('已複製這一塊'); return; }
  if(d.del){ e.preventDefault(); var k3 = findB(d.del), gone = S.blocks.splice(k3, 1)[0]; save(); renderPanel(); refresh(); toast('已刪除「' + E.BLOCKS[gone.t].n + '」', '復原', function(){ S.blocks.splice(k3, 0, gone); save(); renderPanel(); refresh(); }); return; }
  if(d.clr){ var bc = S.blocks[findB(d.clr)]; if(bc){ E.setPath(bc, d.f, ''); save(); renderPanel(); refresh(); } return; }
  if(d.subj != null){ S.meta.subject = aiS.subj.subjects[+d.subj]; save(); renderPanel(); refresh(); toast('已套用主旨'); return; }
  if(d.hi != null){
    var r = LASTCHK[+d.hi]; if(!r) return;
    if(r.fix === 'addFooter'){ ACT.addFooter(); return; }
    if(r.fix === 'utm'){ S.meta.utm.on = true; save(); openCard('meta'); refresh(); toast('已開啟 UTM，記得填活動名稱'); return; }
    if(r.fix === 'meta'){ openCard('meta'); return; }
    if(r.bi >= 0 && S.blocks[r.bi]) focusBlock(S.blocks[r.bi].id);
    return;
  }
  if(d.fontsize){ lsSet('fs', d.fontsize); applyView(); openSettings(); return; }
});
function onField(t, final){
  if(t.dataset.m){
    var k = t.dataset.m, v = t.type === 'checkbox' ? t.checked : t.value;
    E.setPath(S.meta, k, v); save();
    if(k === 'subject'){ $('cntSubj').outerHTML = cntHtml('cntSubj', v, 40); $('sv-meta').textContent = v; }
    if(k === 'pre') $('cntPre').outerHTML = cntHtml('cntPre', v, 90);
    if(k === 'plat' || k === 'utm.on'){ renderPanel(); refresh(); return; }
    soon(); return;
  }
  if(t.dataset.b && t.dataset.f){
    var b = S.blocks[findB(t.dataset.b)]; if(!b) return;
    var cur = E.getPath(b, t.dataset.f), val = t.type === 'checkbox' ? t.checked : (typeof cur === 'number' ? (parseInt(t.value, 10) || 0) : t.value);
    E.setPath(b, t.dataset.f, val); save();
    var s = $('bs-' + b.id); if(s) s.textContent = bSum(b);
    if(t.dataset.f === 'cols' || (final && /img|logo|photo/.test(t.dataset.f))){ renderPanel(); }
    soon(); return;
  }
  if(t.dataset.look){ S.look[t.dataset.look] = t.type === 'checkbox' ? t.checked : t.value; save(); soon(); return; }
  if(t.hasAttribute('data-c1')){ S.look.c1 = t.value; save(); soon(); if(final) renderPanel(); return; }
  if(t.dataset.aicfg){ var c = AI.cfg(); c[t.dataset.aicfg] = t.value; if(t.dataset.aicfg === 'provider') c.model = ''; AI.saveCfg(c); if(t.dataset.aicfg === 'provider') openSettings('ai'); return; }
  if(t.id === 'aiBlk'){ aiS.bid = t.value; aiS.body = null; renderPanel(); return; }
  if(t.id === 'aiTone'){ aiS.tone = t.value; return; }
}
document.addEventListener('input', function(e){ var t = e.target; if(t.type === 'file' || t.tagName === 'SELECT' || t.type === 'checkbox') return; onField(t, false); });
document.addEventListener('change', function(e){
  var t = e.target;
  if(t.type === 'file'){
    var f = t.files && t.files[0]; if(!f) return;
    if(t.dataset.up){ readImg(f, 1200).then(function(u){ var b = S.blocks[findB(t.dataset.up)]; if(b){ E.setPath(b, t.dataset.f, u); save(); renderPanel(); refresh(); toast('已放上本機圖片（只能預覽，寄出前要換成圖片網址）'); } }).catch(function(err){ toast(err.message); }); return; }
    var fr = new FileReader();
    fr.onload = function(){
      t.value = '';
      if(t.id === 'jsonIn'){ try{ var o = JSON.parse(fr.result); var st = o && o.state ? o.state : o; if(!st || !Array.isArray(st.blocks)) throw new Error(); var prev = E.clone(S); applyState(st, ''); toast('已開啟', '復原', function(){ applyState(prev, '已復原'); }); }catch(x){ toast('這不是電子報的 .json 檔'); } return; }
      if(t.id === 'mkFile'){ var r = MK.fromText(fr.result); if(r.error){ toast(r.error); return; } var last = null; r.docs.forEach(function(x){ last = MK.store.put(x) || last; }); if(!last){ toast('存不進這台電腦（瀏覽器空間不足或封鎖網站資料）'); return; } if(r.docs.length === 1) mkApply(last.id); else mkPick(); }
    };
    fr.readAsText(f); return;
  }
  onField(t, true);
});
document.addEventListener('toggle', function(e){
  var d = e.target; if(!d.classList) return;
  if(d.classList.contains('card')){ OPEN[d.dataset.card] = d.open; lsSet('open', JSON.stringify(OPEN)); }
  if(d.classList.contains('blk')){ if(d.open) OPENB[d.dataset.blk] = true; else delete OPENB[d.dataset.blk]; }
}, true);
$('modal').addEventListener('click', function(e){ if(e.target.id === 'modal') closeModal(); });
document.addEventListener('keydown', function(e){ if(e.key === 'Escape' && $('modal').classList.contains('show')) closeModal(); });
window.addEventListener('resize', function(){ clearTimeout(rT); rT = setTimeout(fit, 200); });

/* ---------- 跑馬燈（工作區共用公告，不可關） ---------- */
function initMarquee(){
  var URL_ = "https://script.google.com/macros/s/AKfycbwKX0DNNbY8y4nf90BFTHtxgfqJcHHcZasRrgycl4QAe52_hkjMWSkYk4xOsqU-JPCROw/exec";
  var REFRESH = 20 * 60 * 1000, bar = $('marqueeBar'), track = $('marqueeTrack'), lastKey = null;
  function appendText(c, text){ var re = /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, li = 0, m; while((m = re.exec(text))){ if(m.index > li) c.appendChild(document.createTextNode(text.slice(li, m.index))); var a = document.createElement('a'); a.href = m[2]; a.textContent = m[1]; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.style.color = 'inherit'; a.style.textDecoration = 'underline'; c.appendChild(a); li = re.lastIndex; } if(li < text.length) c.appendChild(document.createTextNode(text.slice(li))); }
  function renderM(items){
    if(!items || !items.length) return;
    var k = JSON.stringify(items); if(k === lastKey) return; lastKey = k; track.innerHTML = '';
    var fr = document.createDocumentFragment();
    function pass(){ items.forEach(function(it, i){ if(i > 0) fr.appendChild(document.createTextNode('　★　')); appendText(fr, String(it)); }); }
    pass(); fr.appendChild(document.createTextNode('　★　')); pass(); track.appendChild(fr);
    bar.classList.add('show'); document.body.classList.add('has-marquee');
    track.style.animationDuration = Math.max(track.scrollWidth / 2 / 60, 12) + 's';
  }
  function fetchM(){ fetch(URL_, {method:'POST', body:JSON.stringify({serial:''})}).then(function(r){ return r.json(); }).then(function(d){ if(d && Array.isArray(d.marquee) && d.marquee.length){ lsSet('marquee', JSON.stringify(d.marquee)); renderM(d.marquee); } }).catch(function(){}); }
  renderM(lsJson('marquee', [])); fetchM(); setInterval(fetchM, REFRESH);
}

window.addEventListener('beforeinstallprompt', function(e){ e.preventDefault(); window._dp = e; });
if('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('service-worker.js').catch(function(){});
function checkHash(){
  var m = location.hash.match(/^#e=([A-Za-z0-9_-]+)/);
  if(!m) return;
  var st = E.decodeShare(m[1]);
  history.replaceState(null, '', location.pathname + location.search);
  if(!st){ toast('分享連結壞掉了，無法開啟'); return; }
  var prev = E.clone(S); applyState(st, '');
  toast('已開啟分享的電子報', '回到我原本的', function(){ applyState(prev, '已復原'); });
}
window.addEventListener('hashchange', checkHash);

/* ---------- 登入序號閘門（2026-11-23，複製自課程招生海報產生器） ----------
   序號在試算表「辦訓相關」的分頁「電子報 EDM 版型產生器」，和訓練證書產生器共用同一支 Apps Script（請求帶 sheet 指定分頁）。
   開啟時 fail-closed：驗證沒通過就整個工具都不能用。已登入後的背景重驗只有連線失敗或 server_error 不上鎖（正在組信不要被打斷），
   序號過期、查無序號才上鎖。序號存 edmEntrySerial（刻意不用 edm. 前綴，⚙ 清除資料不會登出）。 */
var LICENSE_CHECK_URL = 'https://script.google.com/macros/s/AKfycbw2qz-sTKRVkVHGQZLTj73xlJdDiaHG8eNexjAN9XWMrly5BnxVcP8dC0qE3kADHeIl/exec';
var LICENSE_SHEET = '電子報 EDM 版型產生器';
var SERIAL_KEY = 'edmEntrySerial', CLIENT_KEY = 'edmEntryClientId', RECHECK_MS = 20 * 60 * 1000;
// 公開在登入頁的免費試用序號（和課程招生海報產生器同一組字串；本工具分頁那一列 2026-11-23 看過：到 2027/5/17、人數上限 10）。停用時改成 '' 就不顯示。
var FREE_SERIAL = 'FLf9M6zAX8pe';
function rawGet(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }
function rawSet(k, v){ try{ localStorage.setItem(k, v); }catch(e){} }
function rawDel(k){ try{ localStorage.removeItem(k); }catch(e){} }
var gateOpen = false, LICINFO = null;
var gateInfo = {cls:'', text:'尚未驗證', hcls:'', head:''};
var REASON_LABEL = {
  missing_serial:'請輸入登入序號',
  serial_not_found:'查無此序號，請確認有沒有打錯',
  expired:'這組序號已經過期了',
  network_error:'連不上網路，請確認網路後再按一次確認',
  server_error:'驗證暫時失敗，請等一下再試'
};
function clientId(){
  var id = rawGet(CLIENT_KEY);
  if(!id){ id = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : 'c-' + Date.now() + '-' + Math.random().toString(36).slice(2); rawSet(CLIENT_KEY, id); }
  return id;
}
function gateStatus(cls, text){
  gateInfo.cls = cls; gateInfo.text = text;
  var e = $('entryGateStatus'); e.className = 'lic ' + cls; e.textContent = text;
  var b = $('licBadge'); if(b){ b.className = 'lic ' + cls; b.textContent = text; }
}
function gateHead(l){
  var limited = l && typeof l.headcountLimit === 'number', free = l && l.valid && !limited, left = limited ? Math.max(l.headcountRemaining || 0, 0) : 0;
  gateInfo.head = !l ? '' : free ? '此序號不限登入人數' : limited ? '此序號還可登入 ' + left + ' 人（上限 ' + l.headcountLimit + ' 人）' : '';
  gateInfo.hcls = free || left > 0 ? 'ok' : 'bad';
  var g = $('entryGateHeadcount'); g.textContent = l && l.reason === 'headcount_exceeded' ? gateInfo.head : '';
  var b = $('headcountBadge'); if(b){ b.className = 'lic ' + gateInfo.hcls; b.textContent = gateInfo.head; }
}
function checkLicense(serial, attempt, renew){
  attempt = attempt || 1;
  if(!LICENSE_CHECK_URL) return Promise.reject(new Error('尚未設定授權伺服器'));
  var ctl = window.AbortController ? new AbortController() : null, tm = ctl && setTimeout(function(){ ctl.abort(); }, 20000);
  // Apps Script 不回應 OPTIONS 預檢，所以不設 Content-Type
  return fetch(LICENSE_CHECK_URL, {method:'POST', body:JSON.stringify({serial:serial, sheet:LICENSE_SHEET, clientId:clientId(), renew:!!renew}), signal:ctl ? ctl.signal : undefined}).catch(function(){
    throw new Error(REASON_LABEL.network_error);
  }).then(function(r){
    clearTimeout(tm);
    if(!r.ok) throw new Error(REASON_LABEL.server_error);
    return r.text();
  }).then(function(t){
    var d; try{ d = JSON.parse(t); }catch(e){ d = null; }
    if(!d || typeof d.valid !== 'boolean'){
      if(attempt < 3) return checkLicense(serial, attempt + 1, renew);
      throw new Error(REASON_LABEL.server_error);
    }
    return d;
  });
}
// 到期日：後端回傳結束日期當天 00:00（台北）的 ISO，當天結束前都有效。用瀏覽器本地日期顯示、算剩幾天。
function gateExp(l){
  if(!l || !l.expiresAt) return null;
  var e = new Date(l.expiresAt); if(isNaN(e)) return null;
  var end = new Date(e.getFullYear(), e.getMonth(), e.getDate()), t = new Date(Date.now()), today = new Date(t.getFullYear(), t.getMonth(), t.getDate());
  return {y:end.getFullYear(), m:end.getMonth() + 1, d:end.getDate(), left:Math.max(Math.round((end - today) / 86400000), 0)};
}
function expText(x){ return x.y + '/' + x.m + '/' + x.d; }
function gateDays(l){
  var x = gateExp(l); if(!x) return '序號有效';
  return '序號有效，可以用到 ' + expText(x) + '（還有 ' + x.left + ' 天）';
}
function showLicTop(){
  var el = $('licTop'); if(!el) return;
  var x = gateExp(LICINFO);
  el.hidden = !gateOpen || !LICINFO;
  if(el.hidden) return;
  el.className = 'ibtn lictop' + (x && x.left <= 14 ? ' soon' : '');
  el.innerHTML = x ? '🔑 序號到期日 <b>' + expText(x) + '</b><small>（還有 ' + x.left + ' 天）</small>' : '🔑 序號有效';
  el.title = '登入序號的使用期限' + (typeof LICINFO.headcountLimit === 'number' ? '；此序號同時最多 ' + LICINFO.headcountLimit + ' 人登入' : '') + '。點一下看詳細';
}
function gateUnlock(l){
  LICINFO = l; gateStatus('ok', '✓ ' + gateDays(l)); gateHead(l);
  $('entryGate').classList.add('hidden');
  var first = !gateOpen; gateOpen = true; showLicTop();
  if(first){
    if(!lsGet('warnSeen')){ showWarn(); lsSet('warnSeen', '1'); } // 首訪警語改在第一次解鎖後才跳
  }
}
function gateLock(text, l){
  gateOpen = false; LICINFO = null; showLicTop();
  gateStatus('bad', '✗ ' + text); gateHead(l && l.reason === 'headcount_exceeded' ? l : null);
  closeModal(); $('entryGate').classList.remove('hidden');
}
function gateRun(serial, renew){
  if(!serial){ gateLock(REASON_LABEL.missing_serial); return Promise.resolve(); }
  return checkLicense(serial, 1, renew).then(function(l){
    if(l.valid) gateUnlock(l);
    else if(l.reason === 'server_error' && gateOpen) return;
    else gateLock(REASON_LABEL[l.reason] || l.message || '序號驗證失敗', l);
  }).catch(function(e){ if(!gateOpen) gateLock(e.message); });
}
function gateRenew(){ var s = rawGet(SERIAL_KEY); if(s && gateOpen) gateRun(s, true); }
function gateRelease(serial){
  if(!serial || !navigator.sendBeacon || !LICENSE_CHECK_URL) return;
  try{ navigator.sendBeacon(LICENSE_CHECK_URL, new Blob([JSON.stringify({serial:serial, sheet:LICENSE_SHEET, clientId:clientId(), release:true})], {type:'text/plain'})); }catch(e){}
}
function gateLogout(){
  gateRelease(rawGet(SERIAL_KEY)); rawDel(SERIAL_KEY);
  $('entryGateSerial').value = ''; gateLock('已登出，請輸入登入序號');
}
function initGate(){
  var input = $('entryGateSerial'), btn = $('btnEntryGateConfirm');
  btn.onclick = function(){ var s = input.value.trim(); rawSet(SERIAL_KEY, s); gateStatus('', '驗證中…'); gateRun(s, false); };
  input.addEventListener('keydown', function(e){ if(e.key === 'Enter') btn.click(); });
  if(FREE_SERIAL){
    $('gateFreeCode').textContent = FREE_SERIAL;
    $('btnGateFree').onclick = function(){ input.value = FREE_SERIAL; btn.click(); };
    $('btnGateFreeCopy').onclick = function(){
      var b = $('btnGateFreeCopy'), done = function(){ b.textContent = '已複製 ✓'; setTimeout(function(){ b.textContent = '複製序號'; }, 2000); }; // toast 會被閘門蓋住，所以改按鈕文字
      var fb = function(){ var t = document.createElement('textarea'); t.value = FREE_SERIAL; document.body.appendChild(t); t.select(); try{ document.execCommand('copy'); }catch(e){} t.remove(); done(); };
      if(navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(FREE_SERIAL).then(done, fb); else fb();
    };
  } else $('gateFree').hidden = true;
  function maskSerial(hide){ // 預設隱藏，免得旁人看到；要核對時才按顯示
    var t = $('btnEntryGateToggle');
    input.type = hide ? 'password' : 'text';
    t.textContent = hide ? '👁 顯示' : '🙈 隱藏'; t.setAttribute('aria-pressed', String(!hide)); t.setAttribute('aria-label', hide ? '顯示序號' : '隱藏序號');
  }
  $('btnEntryGateToggle').onclick = function(){ maskSerial(input.type === 'text'); };
  btn.addEventListener('click', function(){ maskSerial(true); });
  input.value = rawGet(SERIAL_KEY) || '';
  if(input.value){ gateStatus('', '驗證中…'); gateRun(input.value, false); }
  setInterval(gateRenew, RECHECK_MS);
  window.addEventListener('pagehide', function(){ gateRelease(rawGet(SERIAL_KEY)); }); // 送不出去也沒關係，後端 40 分鐘逾時兜底
}

applyView(); render(); checkHash(); initMarquee();
if(firstRun) save();
initGate(); // 首訪警語改在第一次解鎖後才跳（gateUnlock）
window.__edm = {get gateOpen(){ return gateOpen; }, get S(){ return S; }, refresh:refresh};
})();
