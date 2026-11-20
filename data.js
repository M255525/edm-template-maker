/* 電子報／EDM 版型產生器：引擎（純函式，瀏覽器與 Node 共用）
 * - 狀態 → 相容主流信箱的電子報 HTML（table 排版、全部 inline style、Outlook 用 MSO 條件註解＋VML 按鈕；
 *   <style> 只放手機 media query，給支援的信箱用，不支援的也不會壞）
 * - 純文字版、寄前健檢、UTM、分享編碼、課程專案／招生海報帶入、AI 回傳清理
 * 改了跑 node tools/test_engine.mjs */
(function(root){
'use strict';

/* ---------- 小工具 ---------- */
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]; }); }
function unesc(s){ return String(s).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'); }
function cut(s, n){ s = String(s == null ? '' : s); return s.length > n ? s.slice(0, n) : s; }
function clone(o){ return JSON.parse(JSON.stringify(o)); }
function str(v){ return String(v == null ? '' : v).trim(); }
function bytes(s){ if(typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s).length; return Buffer.byteLength(s, 'utf8'); }
function b64e(s){ if(typeof Buffer !== 'undefined') return Buffer.from(s, 'utf-8').toString('base64'); var b = new TextEncoder().encode(s), t = ''; b.forEach(function(x){ t += String.fromCharCode(x); }); return btoa(t); }
function b64d(s){ if(typeof Buffer !== 'undefined') return Buffer.from(s, 'base64').toString('utf-8'); var t = atob(s); return new TextDecoder().decode(Uint8Array.from(t, function(ch){ return ch.charCodeAt(0); })); }
var uid = (function(){ var n = 0; return function(){ n++; return 'b' + Date.now().toString(36).slice(-4) + n.toString(36) + Math.floor(Math.random() * 1296).toString(36); }; })();
var WD = ['日', '一', '二', '三', '四', '五', '六'];
function isoOk(d){ var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str(d)); if(!m) return null; var dt = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); return dt.getUTCMonth() === +m[2] - 1 ? dt : null; }
function dateText(d){ var dt = isoOk(d); if(!dt) return str(d); return dt.getUTCFullYear() + '/' + (dt.getUTCMonth() + 1) + '/' + dt.getUTCDate() + '（' + WD[dt.getUTCDay()] + '）'; }
function width(s){ var w = 0; Array.from(String(s)).forEach(function(ch){ w += /[\u0000-ÿ]/.test(ch) ? .55 : 1; }); return w; }

/* ---------- 顏色 ---------- */
function hexRgb(h){ var m = /^#?([0-9a-f]{6})$/i.exec(str(h)); if(!m) return null; var n = parseInt(m[1], 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
function rgbHex(r){ return '#' + r.map(function(x){ x = Math.max(0, Math.min(255, Math.round(x))); return (x < 16 ? '0' : '') + x.toString(16); }).join('').toUpperCase(); }
function mix(h, w, k){ var a = hexRgb(h), b = hexRgb(w); return rgbHex(a.map(function(x, i){ return x + (b[i] - x) * k; })); }
function lum(h){ var c = hexRgb(h).map(function(x){ x /= 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }); return .2126 * c[0] + .7152 * c[1] + .0722 * c[2]; }
function contrast(a, b){ var x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
function onColor(bg){ return contrast(bg, '#FFFFFF') >= contrast(bg, '#1F1F1F') ? '#FFFFFF' : '#1F1F1F'; }

var PALETTES = {
  forest: {n:'墨綠', c1:'#2F6B4F', c2:'#E2A93B', bg:'#EEF2EC'},
  navy:   {n:'海軍藍', c1:'#1F3F73', c2:'#E8634A', bg:'#ECEFF5'},
  coral:  {n:'珊瑚紅', c1:'#C8473B', c2:'#2E5D7D', bg:'#F7EEEA'},
  violet: {n:'紫羅蘭', c1:'#5B3F8C', c2:'#E7B63E', bg:'#F0ECF6'},
  amber:  {n:'暖橘', c1:'#C2611F', c2:'#2F6B4F', bg:'#F7F0E6'},
  mono:   {n:'極簡黑', c1:'#1F1F1F', c2:'#C8473B', bg:'#F2F2F0'}
};
var PAL_ORDER = ['forest', 'navy', 'coral', 'violet', 'amber', 'mono'];
var FONTS = {
  sans:  {n:'黑體（推薦）', css:"'Microsoft JhengHei','PingFang TC','Heiti TC','Noto Sans TC',Arial,sans-serif"},
  serif: {n:'明體', css:"'PMingLiU','Songti TC','Noto Serif TC',Georgia,serif"}
};
function colors(look){
  var p = PALETTES[look && look.pal] || PALETTES.forest;
  var c1 = hexRgb(look && look.c1) ? look.c1.toUpperCase() : p.c1;
  var bg = (look && look.c1 && hexRgb(look.c1)) ? mix(c1, '#FFFFFF', .9) : p.bg;
  return {c1:c1, c2:p.c2, bg:bg, soft:mix(c1, '#FFFFFF', .9), on:onColor(c1), ink:'#2B2B2B', sub:'#6B6B6B', line:'#E3E3E3', link:contrast(c1, '#FFFFFF') >= 3 ? c1 : '#1F5FA8'};
}

/* ---------- 寄信平台（合併標籤） ---------- */
var PLATS = {
  mailchimp: {n:'Mailchimp', name:'*|FNAME|*', unsub:'*|UNSUB|*', web:'*|ARCHIVE|*'},
  brevo:     {n:'Brevo（Sendinblue）', name:'{{ contact.FIRSTNAME }}', unsub:'{{ unsubscribe }}', web:'{{ mirror }}'},
  custom:    {n:'其他平台（自己填退訂網址）', name:'', unsub:'', web:''},
  personal:  {n:'Gmail／Outlook 自己寄（少量）', name:'', unsub:'', web:''}
};
var PLAT_ORDER = ['mailchimp', 'brevo', 'custom', 'personal'];
function isMerge(u){ return /^\*\|[A-Z_:0-9]+\|\*$/.test(u) || /^\{\{[^{}]+\}\}$/.test(u) || /^\[[A-Za-z_]+\]$/.test(u); }

/* ---------- 積木定義 ---------- */
var ALIGN = [['left', '靠左'], ['center', '置中']];
function itemFields(i){ var p = 'items.' + i + '.'; return [['', '— 第 ' + (i + 1) + ' 張卡片 —', 'sep'], [p + 'img', '圖片網址', 'img'], [p + 'alt', '圖片說明（alt）', 'text'], [p + 'title', '標題', 'text'], [p + 'text', '說明', 'area'], [p + 'price', '價格／標籤（選填）', 'text'], [p + 'btn', '按鈕文字（選填）', 'text'], [p + 'href', '按鈕連結', 'url']]; }
function blankItem(){ return {img:'', alt:'', title:'', text:'', price:'', btn:'', href:''}; }
var BLOCKS = {
  header:  {n:'頁首 Logo', i:'🏷', def:{logo:'', name:'', tagline:'', align:'center', brand:false, href:''},
    f:[['logo', 'Logo 圖片網址（選填，沒有就顯示文字）', 'img'], ['name', '單位／品牌名稱', 'text'], ['tagline', '一句話標語（選填）', 'text'], ['href', '點 Logo 連到（選填）', 'url'], ['align', '對齊', 'sel', ALIGN], ['brand', '用主色當底色', 'chk']]},
  hero:    {n:'主視覺', i:'🖼', def:{img:'', alt:'', href:'', kicker:'', title:'', text:'', btn:'', bhref:''},
    f:[['img', '主視覺圖片網址（選填，沒有就用主色色塊）', 'img', '建議寬 1200px（顯示 600px）'], ['alt', '圖片說明（alt）', 'text', '圖片被擋時會顯示這段字'], ['href', '點圖片連到（選填）', 'url'], ['kicker', '小標（選填）', 'text'], ['title', '大標題', 'text'], ['text', '說明文字', 'area'], ['btn', '按鈕文字（選填）', 'text'], ['bhref', '按鈕連結', 'url']]},
  text:    {n:'標題＋內文', i:'📝', def:{title:'', body:'', align:'left', big:false},
    f:[['title', '標題（選填）', 'text'], ['body', '內文', 'area', '空一行＝新段落；「- 」開頭＝條列；**粗體**；[文字](網址)＝連結；{名字}＝收件人名字'], ['align', '對齊', 'sel', ALIGN], ['big', '大標題', 'chk']]},
  button:  {n:'按鈕', i:'🔘', def:{label:'立即報名', href:'', align:'center', full:false, outline:false, note:''},
    f:[['label', '按鈕文字', 'text'], ['href', '連結', 'url'], ['note', '按鈕下方小字（選填）', 'text'], ['align', '對齊', 'sel', ALIGN], ['full', '滿版寬度', 'chk'], ['outline', '外框樣式（次要按鈕）', 'chk']]},
  imgtext: {n:'圖文左右', i:'🪟', def:{img:'', alt:'', href:'', title:'', body:'', btn:'', bhref:'', side:'left'},
    f:[['img', '圖片網址', 'img', '建議 560×420（顯示 260px 寬）'], ['alt', '圖片說明（alt）', 'text'], ['href', '點圖片連到（選填）', 'url'], ['side', '圖片位置', 'sel', [['left', '圖在左'], ['right', '圖在右']]], ['title', '標題', 'text'], ['body', '內文', 'area'], ['btn', '連結文字（選填）', 'text'], ['bhref', '連結', 'url']]},
  cards:   {n:'雙欄／三欄卡片', i:'🗂', def:{title:'', cols:2, items:[blankItem(), blankItem(), blankItem()]},
    f:[['title', '區塊標題（選填）', 'text'], ['cols', '欄數', 'sel', [['2', '兩欄'], ['3', '三欄']]]].concat(itemFields(0), itemFields(1), itemFields(2))},
  event:   {n:'活動資訊卡', i:'📅', def:{title:'', date:'', time:'', place:'', fee:'', seats:'', deadline:'', btn:'我要報名', href:'', cal:true},
    f:[['title', '活動／課程名稱', 'text'], ['date', '日期', 'date'], ['time', '時間', 'text', '例：19:00–21:00'], ['place', '地點', 'text'], ['fee', '費用', 'text'], ['seats', '名額（選填）', 'text'], ['deadline', '報名截止（選填）', 'date'], ['btn', '按鈕文字', 'text'], ['href', '報名連結', 'url'], ['cal', '附「加入 Google 日曆」連結', 'chk']]},
  speaker: {n:'講師／人物介紹', i:'👤', def:{photo:'', name:'', title:'', bio:''},
    f:[['photo', '照片網址（選填）', 'img', '正方形，顯示 96px 圓形'], ['name', '姓名', 'text'], ['title', '頭銜', 'text'], ['bio', '簡介', 'area']]},
  coupon:  {n:'優惠券', i:'🎟', def:{title:'', code:'', note:'', expire:''},
    f:[['title', '標題', 'text'], ['code', '優惠碼', 'text'], ['note', '使用說明', 'area'], ['expire', '使用期限（選填）', 'date']]},
  divider: {n:'分隔線／留白', i:'➖', def:{kind:'line', h:24},
    f:[['kind', '樣式', 'sel', [['line', '細線'], ['dots', '圓點'], ['space', '只留白']]], ['h', '高度（px）', 'num']]},
  social:  {n:'社群連結', i:'🔗', def:{title:'追蹤我們', fb:'', ig:'', line:'', yt:'', web:''},
    f:[['title', '標題（選填）', 'text'], ['fb', 'Facebook 網址', 'url'], ['ig', 'Instagram 網址', 'url'], ['line', 'LINE 官方帳號網址', 'url'], ['yt', 'YouTube 網址', 'url'], ['web', '官網', 'url']]},
  footer:  {n:'頁尾＋退訂', i:'📮', def:{org:'', addr:'', contact:'', reason:''},
    f:[['org', '寄件單位名稱', 'text'], ['addr', '地址（選填）', 'text'], ['contact', '聯絡方式', 'text', '電話或 Email'], ['reason', '為什麼會收到這封信', 'text', '例：您曾報名本單位課程並同意收到課程資訊']]}
};
var BLOCK_ORDER = ['header', 'hero', 'text', 'button', 'imgtext', 'cards', 'event', 'speaker', 'coupon', 'divider', 'social', 'footer'];
function newBlock(t, data){
  var B = BLOCKS[t]; if(!B) return null;
  var b = clone(B.def); b.id = uid(); b.t = t;
  if(data) Object.keys(data).forEach(function(k){ if(k === 'items'){ data.items.forEach(function(it, i){ if(i < 3) Object.keys(it).forEach(function(f){ b.items[i][f] = it[f]; }); }); } else b[k] = data[k]; });
  return b;
}

/* ---------- 狀態 ---------- */
function blank(){
  return {v:1, meta:{subject:'', pre:'', from:'', plat:'mailchimp', unsub:'', utm:{on:false, src:'newsletter', med:'email', camp:''}}, look:{pal:'forest', c1:'', font:'sans', round:true}, blocks:[]};
}
function getPath(o, p){ var a = p.split('.'); for(var i = 0; i < a.length; i++){ if(o == null) return undefined; o = o[a[i]]; } return o; }
function setPath(o, p, v){ var a = p.split('.'); for(var i = 0; i < a.length - 1; i++) o = o[a[i]]; o[a[a.length - 1]] = v; }
function normBlock(x){
  if(!x || !BLOCKS[x.t]) return null;
  var b = newBlock(x.t), d = BLOCKS[x.t].def;
  if(typeof x.id === 'string' && /^[\w-]{1,24}$/.test(x.id)) b.id = x.id;
  Object.keys(d).forEach(function(k){
    if(k === 'items'){ if(Array.isArray(x.items)) x.items.slice(0, 3).forEach(function(it, i){ if(it) Object.keys(b.items[i]).forEach(function(f){ if(it[f] != null) b.items[i][f] = cut(it[f], f === 'img' ? 2000000 : 1000); }); }); return; }
    if(x[k] == null) return;
    if(typeof d[k] === 'boolean') b[k] = !!x[k];
    else if(typeof d[k] === 'number') b[k] = Math.max(0, Math.min(200, parseInt(x[k], 10) || 0));
    else b[k] = cut(x[k], /img|logo|photo/.test(k) ? 2000000 : 4000);
  });
  if(b.t === 'cards') b.cols = +b.cols === 3 ? 3 : 2;
  if(b.align && b.align !== 'center') b.align = 'left';
  return b;
}
function normalize(s){
  var b = blank();
  if(!s || typeof s !== 'object') return b;
  var m = s.meta || {};
  ['subject', 'pre', 'from', 'unsub'].forEach(function(k){ if(m[k] != null) b.meta[k] = cut(m[k], 400); });
  if(PLATS[m.plat]) b.meta.plat = m.plat;
  if(m.utm){ b.meta.utm.on = !!m.utm.on; ['src', 'med', 'camp'].forEach(function(k){ if(m.utm[k] != null) b.meta.utm[k] = cut(m.utm[k], 60); }); }
  var l = s.look || {};
  if(PALETTES[l.pal]) b.look.pal = l.pal;
  if(hexRgb(l.c1)) b.look.c1 = l.c1;
  if(FONTS[l.font]) b.look.font = l.font;
  if(l.round != null) b.look.round = !!l.round;
  b.blocks = (Array.isArray(s.blocks) ? s.blocks : []).slice(0, 40).map(normBlock).filter(Boolean);
  return b;
}

/* ---------- 連結處理 ---------- */
function addUtm(u, utm){
  u = str(u);
  if(!utm || !utm.on || !/^https?:\/\//i.test(u) || /calendar\.google\.com/.test(u)) return u;
  var hash = '', i = u.indexOf('#'); if(i >= 0){ hash = u.slice(i); u = u.slice(0, i); }
  if(/[?&]utm_source=/.test(u)) return u + hash;
  var q = [['utm_source', utm.src || 'newsletter'], ['utm_medium', utm.med || 'email'], ['utm_campaign', utm.camp]].filter(function(p){ return str(p[1]); }).map(function(p){ return p[0] + '=' + encodeURIComponent(str(p[1])); }).join('&');
  return q ? u + (u.indexOf('?') >= 0 ? (/[?&]$/.test(u) ? '' : '&') : '?') + q + hash : u + hash;
}
function calUrl(e){
  var d = isoOk(e.date); if(!d) return '';
  var ymd = e.date.replace(/-/g, ''), m = /(\d{1,2})[:：](\d{2})\s*[-–~～至到]\s*(\d{1,2})[:：](\d{2})/.exec(e.time || ''), dates;
  function pad(x){ return ('0' + x).slice(-2); }
  if(m) dates = ymd + 'T' + pad(m[1]) + m[2] + '00/' + ymd + 'T' + pad(m[3]) + m[4] + '00';
  else { var n = new Date(d.getTime() + 864e5); dates = ymd + '/' + n.toISOString().slice(0, 10).replace(/-/g, ''); }
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent(e.title || '活動') + '&dates=' + dates + '&ctz=Asia%2FTaipei' + (e.place ? '&location=' + encodeURIComponent(e.place) : '') + (e.href ? '&details=' + encodeURIComponent('報名／詳情：' + e.href) : '');
}

/* ---------- HTML 產生 ---------- */
var W = 600, PAD = 24, IN = W - PAD * 2;
function ctx(st, opt){
  var C = colors(st.look), plat = PLATS[st.meta.plat] || PLATS.custom;
  var font = (FONTS[st.look.font] || FONTS.sans).css;
  return {st:st, C:C, font:font, plat:st.meta.plat, P:plat, preview:!!(opt && opt.preview), r:st.look.round ? 8 : 0,
    href:function(u){ u = str(u); if(isMerge(u)) return u; if(/^(javascript|data|vbscript):/i.test(u.replace(/[\s\x00-\x1f]/g, ''))) return '#'; return addUtm(u, st.meta.utm); },
    name:function(s){ if(opt && opt.preview) return s.replace(/\{名字\}/g, '王小明'); var tok = st.meta.plat === 'personal' || st.meta.plat === 'custom' ? '' : plat.name; return s.replace(/\{名字\}/g, tok || (st.meta.plat === 'custom' ? '{名字}' : '')); }};
}
function fs(x, size, color, extra){ return 'margin:0;font-family:' + x.font + ';font-size:' + size + 'px;line-height:' + (size >= 22 ? 1.35 : 1.7) + ';color:' + color + ';' + (extra || ''); }
function a(x, u, inner, style){ return '<a href="' + esc(x.href(u)) + '" target="_blank" style="' + (style || 'color:' + x.C.link + ';text-decoration:underline') + '">' + inner + '</a>'; }
function inline(x, s){
  s = esc(x.name(s));
  s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function(m, t, u){ return a(x, unesc(u), t); });
  return s;
}
function rich(x, text, size, color, align){
  var paras = str(text).split(/\n\s*\n/).filter(function(p){ return p.trim(); }), out = '';
  paras.forEach(function(p, pi){
    var lines = p.split('\n'), mb = pi === paras.length - 1 ? 0 : 14;
    if(lines.every(function(l){ return /^\s*[-•・*]\s+/.test(l); })){
      out += '<ul style="margin:0 0 ' + mb + 'px;padding:0 0 0 22px;' + fs(x, size, color).replace('margin:0;', '') + 'text-align:left">' + lines.map(function(l){ return '<li style="margin:0 0 4px">' + inline(x, l.replace(/^\s*[-•・*]\s+/, '')) + '</li>'; }).join('') + '</ul>';
    } else out += '<p style="' + fs(x, size, color, 'margin-bottom:' + mb + 'px;text-align:' + (align || 'left') + ';') + '">' + lines.map(function(l){ return inline(x, l); }).join('<br>') + '</p>';
  });
  return out;
}
function img(x, src, alt, w, href, extra){
  if(!str(src)) return '';
  var t = '<img src="' + esc(src) + '" alt="' + esc(alt) + '" width="' + w + '" style="display:block;width:100%;max-width:' + w + 'px;height:auto;border:0;outline:none;text-decoration:none;' + (extra || '') + 'font-family:' + x.font + ';font-size:14px;color:' + x.C.sub + '">';
  return str(href) ? '<a href="' + esc(x.href(href)) + '" target="_blank" style="text-decoration:none">' + t + '</a>' : t;
}
function btn(x, label, href, o){
  o = o || {};
  var bg = o.outline ? '#FFFFFF' : x.C.c1, fg = o.outline ? x.C.c1 : x.C.on, wpx = o.full ? (o.w || IN) : Math.max(160, Math.min(o.w || IN, Math.round(width(label) * 17 + 64))), h = 46, u = esc(x.href(href) || '#');
  var vml = '<!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="' + u + '" style="height:' + h + 'px;v-text-anchor:middle;width:' + wpx + 'px" arcsize="' + (x.r ? 14 : 0) + '%" ' + (o.outline ? 'strokecolor="' + x.C.c1 + '" strokeweight="2px"' : 'stroke="f"') + ' fillcolor="' + bg + '"><w:anchorlock/><center style="color:' + fg + ';font-family:' + esc(x.font) + ';font-size:16px;font-weight:bold">' + esc(label) + '</center></v:roundrect><![endif]-->';
  var html = '<!--[if !mso]><!--><a href="' + u + '" target="_blank" style="display:' + (o.full ? 'block' : 'inline-block') + ';background:' + bg + ';color:' + fg + ';font-family:' + x.font + ';font-size:16px;font-weight:bold;line-height:' + (h - 4 - (o.outline ? 4 : 0)) + 'px;text-align:center;text-decoration:none;padding:0 28px;border-radius:' + x.r + 'px;' + (o.outline ? 'border:2px solid ' + x.C.c1 + ';' : 'border:2px solid ' + bg + ';') + '-webkit-text-size-adjust:none;mso-hide:all">' + esc(label) + '</a><!--<![endif]-->';
  return vml + html;
}
function cols(cells, align){
  var s = '<!--[if mso]><table role="presentation" width="' + cells.reduce(function(t, c){ return t + c.w; }, 0) + '" cellpadding="0" cellspacing="0" border="0"><tr><![endif]-->';
  cells.forEach(function(c){ s += '<!--[if mso]><td width="' + c.w + '" valign="top"><![endif]--><div class="col" style="display:inline-block;width:100%;max-width:' + c.w + 'px;vertical-align:top;text-align:left">' + c.html + '</div><!--[if mso]></td><![endif]-->'; });
  return '<div style="font-size:0;text-align:' + (align || 'center') + '">' + s + '<!--[if mso]></tr></table><![endif]--></div>';
}
function pad(t, r, b, l, inner){ return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td style="padding:' + t + 'px ' + r + 'px ' + b + 'px ' + l + 'px">' + inner + '</td></tr></table>'; }
function h2(x, t, size, align, color){ return str(t) ? '<h2 style="' + fs(x, size || 22, color || x.C.ink, 'font-weight:bold;margin-bottom:10px;text-align:' + (align || 'left') + ';') + '">' + inline(x, t) + '</h2>' : ''; }

var R = {
  header:function(x, b){
    var bg = b.brand ? x.C.c1 : '#FFFFFF', fg = b.brand ? x.C.on : x.C.ink, al = b.align === 'center' ? 'center' : 'left';
    var logo = str(b.logo) ? '<div style="text-align:' + al + '">' + (str(b.href) ? '<a href="' + esc(x.href(b.href)) + '" target="_blank">' : '') + '<img src="' + esc(b.logo) + '" alt="' + esc(b.name || 'Logo') + '" width="160" style="display:' + (al === 'center' ? 'inline-block' : 'block') + ';width:160px;max-width:160px;height:auto;border:0;font-family:' + x.font + ';font-size:18px;font-weight:bold;color:' + fg + '">' + (str(b.href) ? '</a>' : '') + '</div>'
      : (str(b.name) ? '<p style="' + fs(x, 22, fg, 'font-weight:bold;letter-spacing:1px;text-align:' + al + ';') + '">' + (str(b.href) ? a(x, b.href, esc(b.name), 'color:' + fg + ';text-decoration:none') : esc(b.name)) + '</p>' : '');
    return {bg:bg, pt:20, pb:18, html:logo + (str(b.tagline) ? '<p style="' + fs(x, 13, b.brand ? fg : x.C.sub, 'margin-top:4px;text-align:' + al + ';') + '">' + esc(b.tagline) + '</p>' : '') + (b.brand ? '' : '<div style="height:3px;line-height:3px;font-size:0;background:' + x.C.c1 + ';margin-top:16px">&nbsp;</div>')};
  },
  hero:function(x, b){
    var hasImg = !!str(b.img), out = '';
    if(hasImg) out += img(x, b.img, b.alt || b.title, W, b.href);
    var body = (str(b.kicker) ? '<p style="' + fs(x, 13, hasImg ? x.C.c1 : x.C.on, 'font-weight:bold;letter-spacing:2px;margin-bottom:8px;') + '">' + esc(b.kicker) + '</p>' : '') +
      (str(b.title) ? '<h1 style="' + fs(x, hasImg ? 26 : 30, hasImg ? x.C.ink : x.C.on, 'font-weight:bold;margin-bottom:10px;') + '">' + inline(x, b.title) + '</h1>' : '') +
      (str(b.text) ? rich(x, b.text, 16, hasImg ? x.C.ink : x.C.on) : '') +
      (str(b.btn) ? '<div style="margin-top:20px">' + (hasImg ? btn(x, b.btn, b.bhref) : btn(Object.assign({}, x, {C:Object.assign({}, x.C, {c1:x.C.on, on:x.C.c1})}), b.btn, b.bhref)) + '</div>' : '');
    if(hasImg) return {pt:0, pb:str(body) ? 4 : 0, flush:true, html:out + (body ? pad(22, PAD, 8, PAD, body) : '')};
    return {bg:x.C.c1, pt:40, pb:40, html:body || '<p style="' + fs(x, 16, x.C.on) + '">（主視覺：請填標題或放圖片網址）</p>'};
  },
  text:function(x, b){ return {html:h2(x, b.title, b.big ? 26 : 20, b.align) + rich(x, b.body, 16, x.C.ink, b.align)}; },
  button:function(x, b){ return {html:'<div style="text-align:' + (b.align === 'center' ? 'center' : 'left') + '">' + btn(x, b.label || '按鈕', b.href, {full:b.full, outline:b.outline}) + '</div>' + (str(b.note) ? '<p style="' + fs(x, 13, x.C.sub, 'margin-top:8px;text-align:' + (b.align === 'center' ? 'center' : 'left') + ';') + '">' + inline(x, b.note) + '</p>' : '')}; },
  imgtext:function(x, b){
    var iw = 260, tw = IN - iw;
    var im = {w:iw, html:pad(0, b.side === 'right' ? 0 : 16, 12, b.side === 'right' ? 16 : 0, str(b.img) ? img(x, b.img, b.alt || b.title, iw - 16, b.href, 'border-radius:' + x.r + 'px;') : '<div style="height:150px;background:' + x.C.soft + ';border-radius:' + x.r + 'px"></div>')};
    var tx = {w:tw, html:pad(0, 0, 0, 0, h2(x, b.title, 19) + rich(x, b.body, 15, x.C.ink) + (str(b.btn) ? '<p style="' + fs(x, 15, x.C.link, 'margin-top:10px;font-weight:bold;') + '">' + a(x, b.bhref, esc(b.btn) + ' →', 'color:' + x.C.link + ';text-decoration:none') + '</p>' : ''))};
    return {html:cols(b.side === 'right' ? [tx, im] : [im, tx], 'left')};
  },
  cards:function(x, b){
    var n = b.cols === 3 ? 3 : 2, cw = Math.floor((IN + 16) / n), items = b.items.slice(0, n);
    var cells = items.map(function(it){
      var inner = (str(it.img) ? img(x, it.img, it.alt || it.title, cw - 16, it.href, 'border-radius:' + x.r + 'px;') : '') +
        '<div style="padding-top:' + (str(it.img) ? 10 : 0) + 'px">' + h2(x, it.title, n === 3 ? 16 : 18) +
        (str(it.price) ? '<p style="' + fs(x, 15, x.C.c1, 'font-weight:bold;margin-bottom:6px;') + '">' + esc(it.price) + '</p>' : '') +
        rich(x, it.text, n === 3 ? 14 : 15, x.C.ink) +
        (str(it.btn) ? '<p style="' + fs(x, 15, x.C.link, 'margin-top:10px;font-weight:bold;') + '">' + a(x, it.href, esc(it.btn) + ' →', 'color:' + x.C.link + ';text-decoration:none') + '</p>' : '') + '</div>';
      return {w:cw, html:pad(0, 8, 18, 8, inner)};
    });
    return {html:h2(x, b.title, 20, 'left') + '<div style="margin:0 -8px">' + cols(cells, 'left') + '</div>'};
  },
  event:function(x, b){
    var rows = [['日期', dateText(b.date)], ['時間', b.time], ['地點', b.place], ['費用', b.fee], ['名額', b.seats], ['報名截止', dateText(b.deadline)]].filter(function(r){ return str(r[1]); });
    var tbl = '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">' + rows.map(function(r){ return '<tr><td width="84" valign="top" style="' + fs(x, 14, x.C.c1, 'font-weight:bold;padding:5px 0;') + '">' + r[0] + '</td><td valign="top" style="' + fs(x, 15, x.C.ink, 'padding:5px 0;') + '">' + esc(r[1]) + '</td></tr>'; }).join('') + '</table>';
    var cal = b.cal ? calUrl(b) : '';
    var inner = h2(x, b.title, 20) + tbl + (str(b.btn) ? '<div style="margin-top:16px">' + btn(x, b.btn, b.href, {w:IN - 40}) + '</div>' : '') +
      (cal ? '<p style="' + fs(x, 14, x.C.link, 'margin-top:12px;') + '"><a href="' + esc(cal) + '" target="_blank" style="color:' + x.C.link + ';text-decoration:underline">📅 加入 Google 日曆</a></p>' : '');
    return {html:'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:' + x.C.soft + ';border-left:5px solid ' + x.C.c1 + ';border-radius:' + x.r + 'px"><tr><td style="padding:20px 20px 20px 22px">' + inner + '</td></tr></table>'};
  },
  speaker:function(x, b){
    var ph = {w:120, html:str(b.photo) ? '<img src="' + esc(b.photo) + '" alt="' + esc(b.name) + '" width="96" height="96" style="display:block;width:96px;height:96px;border-radius:48px;border:0;object-fit:cover;margin:0 0 12px">' : '<div style="width:96px;height:96px;border-radius:48px;background:' + x.C.soft + ';text-align:center;line-height:96px;font-size:40px;font-family:' + x.font + ';color:' + x.C.c1 + ';margin:0 0 12px">' + esc(Array.from(str(b.name) || '師')[0]) + '</div>'};
    var tx = {w:IN - 120, html:'<p style="' + fs(x, 18, x.C.ink, 'font-weight:bold;') + '">' + esc(b.name) + '</p>' + (str(b.title) ? '<p style="' + fs(x, 14, x.C.c1, 'margin-bottom:8px;font-weight:bold;') + '">' + esc(b.title) + '</p>' : '') + rich(x, b.bio, 15, x.C.ink)};
    return {html:cols([ph, tx], 'left')};
  },
  coupon:function(x, b){
    return {html:'<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border:2px dashed ' + x.C.c1 + ';border-radius:' + x.r + 'px;background:' + x.C.soft + '"><tr><td style="padding:22px;text-align:center">' +
      h2(x, b.title, 20, 'center') + (str(b.code) ? '<p style="' + fs(x, 28, x.C.c1, 'font-weight:bold;letter-spacing:4px;font-family:Consolas,\'Courier New\',monospace;margin:6px 0 10px;') + '">' + esc(b.code) + '</p>' : '') +
      rich(x, b.note, 14, x.C.ink, 'center') + (str(b.expire) ? '<p style="' + fs(x, 13, x.C.sub, 'margin-top:8px;text-align:center;') + '">使用期限至 ' + esc(dateText(b.expire)) + '</p>' : '') + '</td></tr></table>'};
  },
  divider:function(x, b){
    var h = Math.max(4, Math.min(120, +b.h || 24));
    if(b.kind === 'space') return {pt:0, pb:0, html:'<div style="height:' + h + 'px;line-height:' + h + 'px;font-size:0">&nbsp;</div>'};
    if(b.kind === 'dots') return {pt:Math.round(h / 2), pb:Math.round(h / 2), html:'<p style="' + fs(x, 18, x.C.c1, 'text-align:center;letter-spacing:10px;line-height:18px;') + '">•••</p>'};
    return {pt:Math.round(h / 2), pb:Math.round(h / 2), html:'<div style="height:1px;line-height:1px;font-size:0;background:' + x.C.line + '">&nbsp;</div>'};
  },
  social:function(x, b){
    var ls = [['fb', 'Facebook'], ['ig', 'Instagram'], ['line', 'LINE'], ['yt', 'YouTube'], ['web', '官網']].filter(function(p){ return str(b[p[0]]); });
    if(!ls.length) return {html:'<p style="' + fs(x, 14, x.C.sub, 'text-align:center;') + '">（社群連結：請填網址）</p>'};
    return {html:h2(x, b.title, 16, 'center') + '<p style="' + fs(x, 14, x.C.ink, 'text-align:center;') + '">' + ls.map(function(p){ return a(x, b[p[0]], p[1], 'display:inline-block;margin:4px 4px;padding:6px 14px;border:1.5px solid ' + x.C.c1 + ';border-radius:' + (x.r ? 20 : 0) + 'px;color:' + x.C.c1 + ';text-decoration:none;font-weight:bold'); }).join(' ') + '</p>'};
  },
  footer:function(x, b){
    var P = x.P, unsub;
    if(x.plat === 'personal') unsub = '若不想再收到這類信件，直接回覆這封信告訴我們即可。';
    else { var u = x.plat === 'custom' ? str(x.st.meta.unsub) : P.unsub; unsub = '不想再收到？' + (u ? '<a href="' + esc(u) + '" target="_blank" style="color:' + x.C.sub + ';text-decoration:underline">取消訂閱</a>' : '<span style="color:#C8473B">（請在「信件設定」填退訂網址）</span>'); }
    var lines = [str(b.org) ? '<strong>' + esc(b.org) + '</strong>' : '', esc(b.addr), esc(b.contact), esc(b.reason), unsub].filter(Boolean);
    return {bg:x.C.bg, pt:22, pb:28, html:'<p style="' + fs(x, 12, x.C.sub, 'text-align:center;line-height:1.8;') + '">' + lines.join('<br>') + '</p>'};
  }
};

function render(st, opt){
  st = normalize(st); var x = ctx(st, opt), m = st.meta;
  var rows = st.blocks.map(function(b, i){
    var r = R[b.t](x, b), pt = r.pt != null ? r.pt : 14, pb = r.pb != null ? r.pb : 14;
    var first = i === 0 ? 'padding-top:' + (pt + (r.flush ? 0 : 10)) + 'px;' : 'padding-top:' + pt + 'px;';
    return '<tr><td class="' + (r.flush ? '' : 'px') + '"' + (x.preview ? ' data-bi="' + i + '"' : '') + ' style="' + first + 'padding-bottom:' + pb + 'px;padding-left:' + (r.flush ? 0 : PAD) + 'px;padding-right:' + (r.flush ? 0 : PAD) + 'px;background:' + (r.bg || '#FFFFFF') + '">' + r.html + '</td></tr>';
  }).join('\n');
  if(!rows) rows = '<tr><td style="padding:60px 24px;text-align:center;background:#FFFFFF;' + fs(x, 15, x.C.sub) + '">（還沒有內容：從左邊挑一個起始版型，或新增積木）</td></tr>';
  var pre = str(m.pre) ? '<div style="display:none;font-size:1px;color:' + x.C.bg + ';line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all">' + esc(x.name(m.pre)) + new Array(40).join('&#847;&zwnj;&nbsp;') + '</div>' : '';
  return '<!DOCTYPE html>\n<html lang="zh-Hant" xmlns="http://www.w3.org/1999/xhtml" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<meta http-equiv="X-UA-Compatible" content="IE=edge">\n<meta name="x-apple-disable-message-reformatting">\n<meta name="format-detection" content="telephone=no,address=no,email=no,date=no">\n<meta name="color-scheme" content="light">\n<meta name="supported-color-schemes" content="light">\n<title>' + esc(x.name(m.subject)) + '</title>\n' +
    '<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->\n' +
    '<style>body{margin:0;padding:0}table,td{mso-table-lspace:0pt;mso-table-rspace:0pt}img{-ms-interpolation-mode:bicubic}@media screen and (max-width:620px){.col{max-width:100%!important;display:block!important}.px{padding-left:16px!important;padding-right:16px!important}}</style>\n</head>\n' +
    '<body style="margin:0;padding:0;background:' + x.C.bg + ';word-spacing:normal">\n' + pre + '\n' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:' + x.C.bg + '"><tr><td align="center" style="padding:24px 8px">\n' +
    '<!--[if mso]><table role="presentation" width="' + W + '" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->\n' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:' + W + 'px;background:#FFFFFF;border-radius:' + x.r + 'px;overflow:hidden">\n' + rows + '\n</table>\n' +
    '<!--[if mso]></td></tr></table><![endif]-->\n</td></tr></table>\n</body>\n</html>\n';
}

/* ---------- 純文字版 ---------- */
function plainInline(x, s){ return x.name(str(s)).replace(/\*\*(.+?)\*\*/g, '$1').replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, function(m, t, u){ return t + '（' + x.href(u) + '）'; }); }
function plainText(st){
  st = normalize(st); var x = ctx(st), out = [];
  function L(s){ if(str(s)) out.push(s); }
  function link(t, u){ if(str(t) && str(u)) out.push(t + '：' + x.href(u)); else if(str(t)) out.push(t); }
  st.blocks.forEach(function(b){
    var pi = function(s){ return plainInline(x, s); };
    switch(b.t){
      case 'header': L(b.name); L(b.tagline); out.push('=================='); break;
      case 'hero': L(b.kicker); L(pi(b.title)); L(pi(b.text)); link(b.btn, b.bhref); break;
      case 'text': L(b.title ? '【' + pi(b.title) + '】' : ''); L(pi(b.body)); break;
      case 'button': link(b.label, b.href); L(pi(b.note)); break;
      case 'imgtext': L(b.title ? '【' + pi(b.title) + '】' : ''); L(pi(b.body)); link(b.btn, b.bhref); break;
      case 'cards': L(b.title ? '【' + pi(b.title) + '】' : ''); b.items.slice(0, b.cols).forEach(function(it){ L(it.title ? '■ ' + pi(it.title) + (it.price ? '　' + it.price : '') : ''); L(pi(it.text)); link(it.btn, it.href); }); break;
      case 'event': L(b.title ? '【' + pi(b.title) + '】' : ''); L([['日期', dateText(b.date)], ['時間', b.time], ['地點', b.place], ['費用', b.fee], ['名額', b.seats], ['報名截止', dateText(b.deadline)]].filter(function(r){ return str(r[1]); }).map(function(r){ return r[0] + '：' + r[1]; }).join('\n')); link(b.btn, b.href); break;
      case 'speaker': L((b.name || '') + (b.title ? '（' + b.title + '）' : '')); L(pi(b.bio)); break;
      case 'coupon': L(b.title ? '【' + pi(b.title) + '】' : ''); L(b.code ? '優惠碼：' + b.code : ''); L(pi(b.note)); L(b.expire ? '使用期限至 ' + dateText(b.expire) : ''); break;
      case 'divider': if(b.kind !== 'space') out.push('------------------'); break;
      case 'social': [['fb', 'Facebook'], ['ig', 'Instagram'], ['line', 'LINE'], ['yt', 'YouTube'], ['web', '官網']].forEach(function(p){ if(str(b[p[0]])) out.push(p[1] + '：' + x.href(b[p[0]])); }); break;
      case 'footer': out.push('=================='); L(b.org); L(b.addr); L(b.contact); L(b.reason);
        if(st.meta.plat === 'personal') out.push('若不想再收到這類信件，直接回覆這封信告訴我們即可。');
        else { var u = st.meta.plat === 'custom' ? str(st.meta.unsub) : x.P.unsub; if(u) out.push('取消訂閱：' + u); }
        break;
    }
  });
  return out.join('\n\n').replace(/\n{3,}/g, '\n\n') + '\n';
}

/* ---------- 寄前健檢 ---------- */
var SPAM_ZH = ['免費賺', '保證賺', '穩賺', '暴利', '一夜致富', '輕鬆月入', '躺著賺', '百分百', '100%保證', '限時搶購', '最後機會', '立即匯款', '中獎', '恭喜您獲得', '點擊領取', '帳戶異常', '驗證您的帳戶', '貸款免審', '借錢', '博弈', '加我LINE', '速速', '保證錄取', '保證就業', '保證補助'];
var SPAM_EN = ['FREE!!!', 'CLICK HERE', 'ACT NOW', 'WINNER', 'CASH', '100% FREE', 'RISK-FREE', 'GUARANTEED', 'URGENT', 'BUY NOW'];
function linkOk(u){ u = str(u); return isMerge(u) || /^https?:\/\/[^\s/]+\.[^\s]+/i.test(u) || /^mailto:[^\s@]+@[^\s@]+$/i.test(u) || /^tel:[+\d\-\s()]+$/i.test(u); }
function imgOk(u){ u = str(u); if(!u) return 'none'; if(/^data:/i.test(u)) return 'data'; if(/^http:\/\//i.test(u)) return 'http'; if(!/^https:\/\/[^\s/]+\.[^\s]+/i.test(u)) return 'bad'; return 'ok'; }
function collect(st){ // 每塊的連結、圖片、文字
  var L = [], I = [], T = [];
  st.blocks.forEach(function(b, i){
    function link(label, u, need){ if(str(label) || need) L.push({bi:i, label:str(label) || '連結', u:str(u)}); }
    function im(u, alt, what){ if(str(u)) I.push({bi:i, u:str(u), alt:str(alt), what:what}); }
    function tx(s){ s = str(s); if(s){ T.push(s); var re = /\[([^\]]+)\]\(([^)\s]+)\)/g, mm; while((mm = re.exec(s))) L.push({bi:i, label:mm[1], u:mm[2]}); } }
    switch(b.t){
      case 'header': im(b.logo, b.name, 'Logo'); if(str(b.href)) link('Logo 連結', b.href); tx(b.name); tx(b.tagline); break;
      case 'hero': im(b.img, b.alt, '主視覺'); if(str(b.href)) link('主視覺圖片連結', b.href); link(b.btn, b.bhref); tx(b.title); tx(b.text); tx(b.kicker); break;
      case 'text': tx(b.title); tx(b.body); break;
      case 'button': link(b.label || '按鈕', b.href, true); tx(b.label); tx(b.note); break;
      case 'imgtext': im(b.img, b.alt, '圖片'); if(str(b.href)) link('圖片連結', b.href); link(b.btn, b.bhref); tx(b.title); tx(b.body); break;
      case 'cards': b.items.slice(0, b.cols).forEach(function(it, k){ im(it.img, it.alt, '第 ' + (k + 1) + ' 張卡片圖片'); link(it.btn, it.href); tx(it.title); tx(it.text); tx(it.price); }); tx(b.title); break;
      case 'event': link(b.btn, b.href); tx(b.title); tx(b.place); tx(b.fee); break;
      case 'speaker': im(b.photo, b.name || '講師照片', '照片'); tx(b.name); tx(b.bio); break;
      case 'coupon': tx(b.title); tx(b.code); tx(b.note); break;
      case 'social': ['fb', 'ig', 'line', 'yt', 'web'].forEach(function(k){ if(str(b[k])) link(k.toUpperCase() + ' 連結', b[k]); }); break;
      case 'footer': tx(b.org); tx(b.reason); break;
    }
  });
  return {links:L, imgs:I, text:T.join('\n')};
}
function check(st){
  st = normalize(st);
  var out = [], m = st.meta, c = collect(st);
  function add(lvl, msg, bi, fix){ out.push({lvl:lvl, msg:msg, bi:bi == null ? -1 : bi, fix:fix || ''}); }
  var subj = str(m.subject);
  if(!subj) add('bad', '還沒寫主旨。', -1, 'meta');
  else {
    var sw = width(subj);
    if(sw > 40) add('warn', '主旨約 ' + Math.round(sw) + ' 字，手機收件匣大概只看得到前 20～25 字，重點放前面。', -1, 'meta');
    if((subj.match(/[!！]/g) || []).length >= 2) add('warn', '主旨有好幾個驚嘆號，容易被當成垃圾信。', -1, 'meta');
    if(/[A-Z]{6,}/.test(subj.replace(/[^A-Za-z]/g, '')) && subj.replace(/[^A-Za-z]/g, '') === subj.replace(/[^A-Za-z]/g, '').toUpperCase()) add('warn', '主旨英文全部大寫，容易被當成垃圾信。', -1, 'meta');
  }
  if(!str(m.pre)) add('warn', '沒寫「預覽文字」：收件匣主旨後面會顯示信件開頭的雜訊（例如「看不到圖片請點這裡」）。', -1, 'meta');
  else if(width(m.pre) > 90) add('info', '預覽文字超過 90 字，多數信箱只顯示前 40～90 字。', -1, 'meta');
  var all = subj + '\n' + str(m.pre) + '\n' + c.text, up = all.toUpperCase(), hit = SPAM_ZH.filter(function(w){ return all.indexOf(w) >= 0; }).concat(SPAM_EN.filter(function(w){ return up.indexOf(w) >= 0; }));
  if(hit.length) add('warn', '出現容易被擋或誇大的字詞：' + hit.slice(0, 6).join('、') + '。', -1);
  if(!st.blocks.length){ add('bad', '信件還沒有內容。'); return out; }
  var fi = -1; st.blocks.forEach(function(b, i){ if(b.t === 'footer') fi = i; });
  if(fi < 0) add(m.plat === 'personal' ? 'warn' : 'bad', '沒有「頁尾＋退訂」積木。行銷信要寫明寄件單位並提供退訂方式（個資法與各寄信平台都要求）。', -1, 'addFooter');
  else {
    var f = st.blocks[fi];
    if(m.plat === 'custom' && !linkOk(m.unsub)) add('bad', '選了「其他平台」但還沒填退訂網址（或網址格式不對）。', fi, 'meta');
    if(!str(f.org)) add('warn', '頁尾沒寫寄件單位名稱。', fi);
    if(!str(f.contact) && !str(f.addr)) add('warn', '頁尾沒有聯絡方式或地址。', fi);
    if(!str(f.reason)) add('info', '頁尾可以加一句「為什麼會收到這封信」，降低被檢舉成垃圾信。', fi);
  }
  c.imgs.forEach(function(im){
    var k = imgOk(im.u);
    if(k === 'data') add('bad', im.what + '是本機上傳的圖片（只能預覽）。多數信箱會擋，寄出前要換成圖片網址（先上傳到寄信平台或圖床）。', im.bi);
    else if(k === 'http') add('warn', im.what + '網址是 http://，部分信箱不顯示，請改 https://。', im.bi);
    else if(k === 'bad') add('bad', im.what + '網址格式不對：' + cut(im.u, 50), im.bi);
    if(!im.alt) add('warn', im.what + '沒有圖片說明（alt）。圖片被擋時收件人會看到一片空白。', im.bi);
  });
  st.blocks.forEach(function(b, i){ if(b.t === 'imgtext' && !str(b.img)) add('info', '「圖文左右」還沒放圖片，信裡會先顯示灰色方塊。', i); });
  var seenEx = false;
  c.links.forEach(function(l){
    if(!str(l.u) || l.u === '#') add('bad', '「' + cut(l.label, 20) + '」沒有填連結。', l.bi);
    else if(!linkOk(l.u)) add('bad', '「' + cut(l.label, 20) + '」連結格式不對（要 https:// 開頭）：' + cut(l.u, 50), l.bi);
    else if(/example\.(com|org|net)/i.test(l.u) && !seenEx){ seenEx = true; add('warn', '還有範例網址（example.com），記得換成你自己的網址。', l.bi); }
  });
  if(!c.links.some(function(l){ return str(l.u); }) && !st.blocks.some(function(b){ return b.t === 'button'; })) add('info', '整封信沒有按鈕或連結，收件人看完不知道下一步要做什麼。', -1);
  var txt = c.text.replace(/\s/g, '').length;
  if(c.imgs.length >= 3 && txt < 150) add('warn', '圖片多、文字少（約 ' + txt + ' 字）。整封信只有圖片容易進垃圾信匣，圖片被擋時也什麼都看不到。', -1);
  var size = bytes(render(st));
  if(size > 102 * 1024) add('bad', '信件 HTML 約 ' + Math.round(size / 1024) + ' KB，超過 102 KB 時 Gmail 會截斷，下半部要點「查看完整郵件」才看得到。', -1);
  else if(size > 85 * 1024) add('warn', '信件 HTML 約 ' + Math.round(size / 1024) + ' KB，接近 Gmail 102 KB 截斷上限。', -1);
  if(!m.utm.on && c.links.some(function(l){ return /^https?:/i.test(l.u); })) add('info', '沒開 UTM：Google Analytics 會看不出流量來自這封電子報。', -1, 'utm');
  if(m.plat === 'personal') add('info', '用 Gmail／Outlook 自己寄：一次請少量寄送並用「密件副本」，大量寄送請改用寄信平台。', -1);
  return out;
}
function score(list){ var s = 100; list.forEach(function(r){ s -= r.lvl === 'bad' ? 15 : r.lvl === 'warn' ? 5 : 0; }); return Math.max(0, s); }

/* ---------- 分享 ---------- */
function stripData(st){ var s = clone(st); s.blocks.forEach(function(b){ ['logo', 'img', 'photo'].forEach(function(k){ if(/^data:/.test(b[k] || '')) b[k] = ''; }); if(b.items) b.items.forEach(function(it){ if(/^data:/.test(it.img || '')) it.img = ''; }); }); return s; }
function encodeShare(st){
  var s = stripData(normalize(st));
  var o = {v:1, m:s.meta, l:s.look, b:s.blocks.map(function(b){ var d = BLOCKS[b.t].def, r = {t:b.t}; Object.keys(d).forEach(function(k){ if(k === 'items'){ var its = b.items.slice(0, b.cols).map(function(it){ var q = {}; Object.keys(it).forEach(function(f){ if(it[f]) q[f] = it[f]; }); return q; }); r.items = its; } else if(b[k] !== d[k]) r[k] = b[k]; }); return r; })};
  return b64e(JSON.stringify(o)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function decodeShare(s){
  try{
    var o = JSON.parse(b64d(String(s).replace(/-/g, '+').replace(/_/g, '/')));
    if(!o || o.v !== 1) return null;
    return normalize({meta:o.m, look:o.l, blocks:o.b});
  }catch(e){ return null; }
}

/* ---------- 起始版型（內容、單位、網址全部虛構） ---------- */
var ORG = {name:'青禾職訓學苑', tel:'02-2345-6789', mail:'service@example.com', addr:'台北市中正區範例路 100 號 5 樓'};
function foot(org, reason){ return newBlock('footer', {org:org || ORG.name, addr:ORG.addr, contact:'電話 ' + ORG.tel + '｜' + ORG.mail, reason:reason || '您會收到這封信，是因為曾報名本單位課程並同意收到課程資訊。'}); }
function head(name, tag){ return newBlock('header', {name:name || ORG.name, tagline:tag || '', align:'center'}); }
var TEMPLATES = [
  {id:'course', n:'課程招生', i:'🎓', d:'開新班、招生報名', pal:'forest', make:function(){ return {
    meta:{subject:'{名字}，12 月新班：AI 辦公室效率實戰班開放報名', pre:'6 週學會用 AI 寫報告、整理資料，在職者可申請補助。'},
    blocks:[head(ORG.name, '在職進修・職能提升'),
      newBlock('hero', {kicker:'12 月新班｜開放報名', title:'AI 辦公室效率實戰班', text:'每週六上午，6 週帶你把 AI 用在每天的報告、簡報和資料整理。', btn:'看課程介紹', bhref:'https://example.com/course/ai-office'}),
      newBlock('text', {body:'{名字} 您好：\n\n很多學員跟我們說：「AI 工具很多，但不知道怎麼用在自己的工作上。」這門課不談空泛的趨勢，**每堂課都用你手邊真實的工作當練習**，下課就能用。'}),
      newBlock('text', {title:'這門課會學到', body:'- 用 AI 寫會議紀錄、週報，時間省一半\n- 把雜亂的 Excel 整理成可以直接報告的表格\n- 10 分鐘做出一份有重點的簡報\n- 公司資料怎麼用 AI 才不會外洩'}),
      newBlock('event', {title:'AI 辦公室效率實戰班（第 3 期）', date:'2026-12-05', time:'09:00–12:00', place:'青禾職訓學苑 502 教室（捷運善導寺站）', fee:'4,800 元（符合資格者結訓後可申請補助，依計畫規定）', seats:'30 人', deadline:'2026-11-28', btn:'我要報名', href:'https://example.com/signup/ai-office-3', cal:true}),
      newBlock('speaker', {name:'林以安', title:'企業數位轉型顧問', bio:'協助 40 多家中小企業導入 AI 與自動化流程，擅長把複雜的工具講成大家都聽得懂的步驟。'}),
      newBlock('button', {label:'立即報名', href:'https://example.com/signup/ai-office-3', align:'center', note:'名額有限，額滿即止'}),
      foot()]}; }},
  {id:'monthly', n:'每月電子報', i:'📰', d:'月報、會員通訊', pal:'navy', make:function(){ return {
    meta:{subject:'青禾月報 11 月號：3 堂新課＋學員的轉職故事', pre:'這個月最受歡迎的課、學員分享，以及 12 月的活動行事曆。'},
    blocks:[head(ORG.name, '青禾月報｜2026 年 11 月號'),
      newBlock('text', {title:'{名字} 您好，這是本月的重點', body:'天氣轉涼，學苑的教室卻越來越熱鬧。這個月我們整理了 **3 堂新開的課**、一位學員的轉職故事，還有 12 月的免費講座，歡迎轉給需要的朋友。', big:true}),
      newBlock('divider', {kind:'line', h:16}),
      newBlock('imgtext', {title:'學員故事：從行政到數據分析', body:'做了 8 年行政的小芳，下班後花 3 個月學 Excel 與資料分析，今年順利轉職。她說最大的收穫是「終於敢在會議上用數字說話」。', btn:'讀完整故事', bhref:'https://example.com/story/1105', side:'left'}),
      newBlock('imgtext', {title:'講師專欄：會議紀錄的 3 個小技巧', body:'會議紀錄不是逐字稿。先寫決議、再寫待辦、最後才補討論過程，主管一眼就看得懂。', btn:'看專欄', bhref:'https://example.com/column/1105', side:'right'}),
      newBlock('cards', {title:'12 月新課', cols:3, items:[{title:'Excel 樞紐分析', text:'12/6 起每週六', btn:'看課程', href:'https://example.com/c/1'}, {title:'簡報設計入門', text:'12/9 起每週二晚上', btn:'看課程', href:'https://example.com/c/2'}, {title:'AI 寫作實務', text:'12/13 起每週六', btn:'看課程', href:'https://example.com/c/3'}]}),
      newBlock('social', {fb:'https://example.com/fb', line:'https://example.com/line', web:'https://example.com'}),
      foot(null, '您會收到這封信，是因為訂閱了青禾月報。')]}; }},
  {id:'product', n:'新品上市', i:'✨', d:'新產品、新服務介紹', pal:'amber', make:function(){ return {
    meta:{subject:'冬季新豆上架：衣索比亞日曬，帶著莓果香', pre:'兩款冬季限定咖啡豆，會員前三天 9 折。', plat:'brevo'},
    blocks:[head('小山丘咖啡', '自家烘焙・每週新鮮出爐'),
      newBlock('hero', {kicker:'冬季限定', title:'兩款新豆，陪你過冬', text:'這一季我們挑了兩支風味很不一樣的豆子：一支明亮、一支溫暖。', btn:'逛新品', bhref:'https://example.com/shop/winter'}),
      newBlock('cards', {cols:2, items:[{title:'衣索比亞 日曬 古吉', price:'NT$ 480／半磅', text:'莓果、紅酒的香氣，冷了更甜。適合手沖。', btn:'看看這支', href:'https://example.com/p/guji'}, {title:'冬季配方 暖冬', price:'NT$ 420／半磅', text:'可可、焦糖、堅果，加牛奶也好喝。', btn:'看看這支', href:'https://example.com/p/winter'}]}),
      newBlock('text', {body:'**會員限定**：12/1～12/3 結帳輸入會員帳號，新豆 9 折。', align:'center'}),
      newBlock('button', {label:'立即選購', href:'https://example.com/shop/winter', align:'center'}),
      newBlock('social', {fb:'https://example.com/fb', ig:'https://example.com/ig'}),
      foot('小山丘咖啡', '您會收到這封信，是因為加入了小山丘咖啡會員並訂閱新品通知。')]}; }},
  {id:'sale', n:'限時促銷', i:'⏰', d:'折扣、優惠碼', pal:'coral', make:function(){ return {
    meta:{subject:'雙 12 只有 48 小時：全館 85 折＋免運', pre:'12/12 00:00 到 12/13 23:59，輸入優惠碼就能用。', plat:'brevo'},
    blocks:[head('小山丘咖啡'),
      newBlock('hero', {kicker:'12/12–12/13 只有兩天', title:'雙 12 全館 85 折', text:'掛耳包、咖啡豆、器材全部適用，滿 800 元再免運。', btn:'馬上去逛', bhref:'https://example.com/sale/1212'}),
      newBlock('coupon', {title:'結帳輸入這組優惠碼', code:'HILL1212', note:'每個會員限用一次，不可與其他優惠合併。', expire:'2026-12-13'}),
      newBlock('cards', {title:'大家最常買', cols:3, items:[{title:'掛耳綜合 20 入', price:'NT$ 510', btn:'買這個', href:'https://example.com/p/drip'}, {title:'手沖入門組', price:'NT$ 1,190', btn:'買這個', href:'https://example.com/p/set'}, {title:'冬季配方豆', price:'NT$ 357', btn:'買這個', href:'https://example.com/p/winter'}]}),
      newBlock('button', {label:'逛全部優惠', href:'https://example.com/sale/1212', align:'center', full:true}),
      foot('小山丘咖啡', '您會收到這封信，是因為加入了小山丘咖啡會員並訂閱優惠通知。')]}; }},
  {id:'event', n:'活動邀請', i:'🎤', d:'講座、說明會、工作坊', pal:'violet', make:function(){ return {
    meta:{subject:'邀請您：12/18 免費講座「中年轉職，從盤點能力開始」', pre:'90 分鐘，帶你找出自己可以帶走的能力。線上同步。'},
    blocks:[head(),
      newBlock('hero', {kicker:'免費講座｜實體＋線上', title:'中年轉職，從盤點能力開始', text:'不是砍掉重練，而是把你已經會的事，換一個舞台用。'}),
      newBlock('text', {body:'{名字} 您好：\n\n想換工作卻不知道從哪裡開始？這場講座會帶你用一張表，**盤點自己真正帶得走的能力**，並看 3 個真實的轉職路線。'}),
      newBlock('event', {title:'中年轉職，從盤點能力開始', date:'2026-12-18', time:'19:00–20:30', place:'青禾職訓學苑 3 樓講堂／線上同步', fee:'免費（需報名）', seats:'現場 60 人', btn:'報名講座', href:'https://example.com/event/1218', cal:true}),
      newBlock('speaker', {name:'陳若喬', title:'職涯諮詢師', bio:'15 年人資經驗，陪伴超過 500 位上班族完成轉職。'}),
      newBlock('button', {label:'報名講座', href:'https://example.com/event/1218', align:'center'}),
      foot()]}; }},
  {id:'greeting', n:'節慶問候', i:'🎊', d:'新年、節日、會員禮', pal:'coral', make:function(){ return {
    meta:{subject:'新年快樂！送您一份 2027 開春小禮', pre:'謝謝這一年的陪伴，會員專屬折扣碼在信裡。', plat:'brevo'},
    blocks:[head('小山丘咖啡'),
      newBlock('hero', {kicker:'2027', title:'新年快樂', text:'謝謝你這一年來，每一杯咖啡的陪伴。'}),
      newBlock('text', {body:'{名字} 您好：\n\n這一年，小山丘烘了 3,200 多公斤的豆子，也認識了好多喜歡咖啡的朋友。新的一年，我們準備了一份小禮物給你。', align:'center'}),
      newBlock('coupon', {title:'開春禮：任選一包豆子折 100 元', code:'HELLO2027', note:'門市、網路商店都能用。', expire:'2027-01-31'}),
      newBlock('button', {label:'去網路商店逛逛', href:'https://example.com/shop', align:'center', outline:true}),
      foot('小山丘咖啡', '您會收到這封信，是因為加入了小山丘咖啡會員。')]}; }},
  {id:'thanks', n:'課後感謝＋問卷', i:'🙏', d:'結訓、活動後追蹤', pal:'forest', make:function(){ return {
    meta:{subject:'謝謝您參加「AI 辦公室效率實戰班」，講義與問卷在這裡', pre:'花 3 分鐘填問卷，幫我們把下一期開得更好。'},
    blocks:[head(),
      newBlock('text', {title:'{名字}，謝謝您這 6 週的參與', body:'恭喜完成課程！這封信整理了您會用到的資料：\n\n- [下載課程講義（PDF）](https://example.com/files/ai-office-handout)\n- [課堂練習範例檔](https://example.com/files/ai-office-practice)\n\n結訓證書會在兩週內寄出。', big:true}),
      newBlock('text', {title:'花 3 分鐘填課後問卷', body:'您的意見會直接用在下一期的課程調整。填完的學員，下期報名可享 **9 折**。'}),
      newBlock('button', {label:'填寫課後問卷', href:'https://example.com/survey/ai-office-3', align:'center'}),
      newBlock('divider', {kind:'dots', h:20}),
      newBlock('cards', {title:'接著可以學', cols:2, items:[{title:'Excel 樞紐分析', text:'把 AI 整理好的資料，進一步做成分析報表。', btn:'看課程', href:'https://example.com/c/1'}, {title:'簡報設計入門', text:'讓你的報告更有說服力。', btn:'看課程', href:'https://example.com/c/2'}]}),
      foot(null, '您會收到這封信，是因為參加了本單位的課程。')]}; }},
  {id:'opening', n:'店家開幕', i:'🎀', d:'新店開幕、搬遷通知', pal:'amber', make:function(){ return {
    meta:{subject:'小山丘咖啡 2 號店 12/20 開幕，前三天買一送一', pre:'新店在大安森林公園旁，開幕三天任選飲品買一送一。', plat:'brevo'},
    blocks:[head('小山丘咖啡'),
      newBlock('hero', {kicker:'GRAND OPENING', title:'2 號店開幕了', text:'這次搬到公園旁邊，窗外就是一整片綠。'}),
      newBlock('text', {body:'{名字} 您好：\n\n小山丘 2 號店有更大的烘豆區和 24 個座位，也有適合帶筆電的長桌。開幕這三天，想邀請你來坐坐。'}),
      newBlock('event', {title:'小山丘咖啡 2 號店 開幕', date:'2026-12-20', time:'08:00–19:00', place:'台北市大安區範例路 88 號', fee:'開幕三天任選飲品買一送一', btn:'看地圖', href:'https://example.com/map', cal:true}),
      newBlock('coupon', {title:'出示這封信，再送一份手工餅乾', code:'OPEN88', note:'每人限用一次，送完為止。', expire:'2026-12-22'}),
      newBlock('social', {fb:'https://example.com/fb', ig:'https://example.com/ig', line:'https://example.com/line'}),
      foot('小山丘咖啡', '您會收到這封信，是因為加入了小山丘咖啡會員。')]}; }}
];
function fromTemplate(id){
  var t = TEMPLATES.filter(function(x){ return x.id === id; })[0]; if(!t) return null;
  var r = t.make(), s = blank();
  Object.keys(r.meta).forEach(function(k){ s.meta[k] = r.meta[k]; });
  s.look.pal = t.pal; s.blocks = r.blocks;
  return normalize(s);
}

/* ---------- 帶入課程（課程專案 mk-course／招生海報 #p= 分享連結） ---------- */
function fromCourse(c){
  c = c || {};
  var title = str(c.title), s = fromTemplate('course'), url = str(c.url);
  var org = str(c.org) || ORG.name;
  s.meta.subject = '{名字}，' + (title || '新課程') + ' 開放報名';
  s.meta.pre = str(c.sub) || ((dateText(c.start) ? dateText(c.start) + ' 開課' : '') + (str(c.place) ? '，地點：' + str(c.place) : '')) || '課程資訊與報名方式在信裡。';
  var hours = str(c.hours) ? '共 ' + str(c.hours) + ' 小時' : '';
  s.blocks = s.blocks.map(function(b){
    if(b.t === 'header'){ b.name = org; b.tagline = ''; }
    if(b.t === 'hero'){ b.kicker = '開放報名'; b.title = title || '（課程名稱）'; b.text = str(c.sub) || [dateText(c.start) && '開課日 ' + dateText(c.start), hours].filter(Boolean).join('・') || '課程介紹請寫在這裡。'; b.btn = url ? '看課程介紹' : ''; b.bhref = url; }
    if(b.t === 'text' && !b.title){ b.body = '{名字} 您好：\n\n' + (title ? '「' + title + '」' : '新課程') + '開放報名了。' + (str(c.who) ? '適合' + str(c.who) + '。' : '') + '課程資訊整理在下方，歡迎報名或轉給需要的朋友。'; }
    if(b.t === 'text' && b.title === '這門課會學到'){ var pts = str(c.points || c.outline).split(/\n+/).map(function(l){ return l.replace(/^\s*[-•・*\d.、)）]+\s*/, '').trim(); }).filter(Boolean).slice(0, 8); b.body = pts.length ? pts.map(function(p){ return '- ' + p; }).join('\n') : '- （請填課程重點）'; b.title = pts.length && !c.points ? '課程大綱' : '這門課會學到'; }
    if(b.t === 'event'){ b.title = title || '（課程名稱）'; b.date = isoOk(c.start) ? c.start : ''; b.time = [str(c.time), hours].filter(Boolean).join('・'); b.place = str(c.place); b.fee = str(c.feeText || c.fee); b.seats = str(c.seats); b.deadline = isoOk(c.deadline) ? c.deadline : ''; b.href = url; }
    if(b.t === 'speaker'){ if(str(c.teacher)){ b.name = str(c.teacher); b.title = str(c.teacherTitle); b.bio = '（講師簡介）'; } else return null; }
    if(b.t === 'button'){ b.href = url; }
    if(b.t === 'footer'){ b.org = org; b.addr = ''; b.contact = str(c.contact); }
    return b;
  }).filter(Boolean);
  return normalize(s);
}
function moneyText(v){ var n = parseInt(String(v || '').replace(/[,，\s元]/g, '').replace(/[０-９]/g, function(d){ return String.fromCharCode(d.charCodeAt(0) - 0xFEE0); }), 10); return isNaN(n) ? str(v) : (n === 0 ? '免費' : n.toLocaleString('en-US') + ' 元'); }
function parsePosterLink(t){
  var m = /#p=([A-Za-z0-9_-]+)/.exec(String(t || '')); if(!m) return null;
  try{
    var o = JSON.parse(b64d(m[1].replace(/-/g, '+').replace(/_/g, '/'))); if(!o || o.v !== 1) return null;
    var c = o.c || {}, u = o.u || {};
    var fee = c.fee ? moneyText(c.fee) + (c.feeNote ? '（' + c.feeNote + (c.feeAfter ? '，自付 ' + moneyText(c.feeAfter) : '') + '）' : '') : '';
    return {title:c.title, sub:c.sub, start:c.dateStart, end:c.dateEnd, time:c.time, hours:c.hours, place:c.place, feeText:fee, seats:c.seats ? c.seats + ' 人' : '', deadline:c.deadline, url:c.url, points:c.points, outline:c.outline, who:c.who, teacher:c.spkName, teacherTitle:c.spkTitle, org:u.name, contact:[u.tel && '電話 ' + u.tel, u.email].filter(Boolean).join('｜')};
  }catch(e){ return null; }
}

/* ---------- AI 回傳清理 ---------- */
function clean(s, n){ return cut(String(s == null ? '' : s).replace(/[#`>~]+/g, '').replace(/^\s*[-•・]\s*/, '').replace(/\s+/g, ' ').trim(), n); }
function sanitizeAi(o){
  o = o && typeof o === 'object' ? o : {};
  var arr = Array.isArray(o.subjects) ? o.subjects : (typeof o.subjects === 'string' ? o.subjects.split(/\n/) : []);
  return {subjects:arr.map(function(s){ return clean(s, 60).replace(/\*\*/g, ''); }).filter(Boolean).slice(0, 5), pre:clean(o.pre, 100).replace(/\*\*/g, ''),
    body:cut(String(o.body == null ? '' : o.body).replace(/\r/g, '').replace(/^#+\s*/gm, '').replace(/\n{3,}/g, '\n\n').trim(), 1500)};
}
function newNumbers(src, out){ // AI 寫出了原文沒有的數字 → 提醒
  var have = {}; (String(src).match(/\d[\d,.]*/g) || []).forEach(function(n){ have[n.replace(/,/g, '')] = 1; });
  var r = []; (String(out).match(/\d[\d,.]*/g) || []).forEach(function(n){ var k = n.replace(/,/g, '').replace(/\.$/, ''); if(!have[k] && r.indexOf(n) < 0) r.push(n); });
  return r;
}

var API = {esc:esc, cut:cut, clone:clone, uid:uid, dateText:dateText, width:width, hexRgb:hexRgb, contrast:contrast, onColor:onColor, mix:mix, colors:colors,
  PALETTES:PALETTES, PAL_ORDER:PAL_ORDER, FONTS:FONTS, PLATS:PLATS, PLAT_ORDER:PLAT_ORDER, BLOCKS:BLOCKS, BLOCK_ORDER:BLOCK_ORDER, TEMPLATES:TEMPLATES,
  newBlock:newBlock, blank:blank, normalize:normalize, getPath:getPath, setPath:setPath, addUtm:addUtm, calUrl:calUrl, isMerge:isMerge, linkOk:linkOk, imgOk:imgOk,
  render:render, plainText:plainText, check:check, score:score, bytes:bytes, collect:collect, encodeShare:encodeShare, decodeShare:decodeShare, stripData:stripData,
  fromTemplate:fromTemplate, fromCourse:fromCourse, parsePosterLink:parsePosterLink, sanitizeAi:sanitizeAi, newNumbers:newNumbers};
if(typeof module !== 'undefined' && module.exports) module.exports = API; else root.EDM = API;
})(this);
