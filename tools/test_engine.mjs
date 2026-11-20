// node tools/test_engine.mjs —— 引擎（data.js）測試：HTML 相容寫法、版型、健檢規則、純文字、UTM、分享、帶入課程、AI 清理
import {createRequire} from 'module';
const require = createRequire(import.meta.url);
const E = require('../data.js');
let n = 0, bad = 0;
function ok(c, msg){ n++; if(!c){ bad++; console.log('✗ ' + msg); } }
function eq(a, b, msg){ ok(JSON.stringify(a) === JSON.stringify(b), msg + '：得到 ' + JSON.stringify(a) + '，應為 ' + JSON.stringify(b)); }
const has = (list, re) => list.some((r) => re.test(r.msg));
const lvl = (list, re) => (list.find((r) => re.test(r.msg)) || {}).lvl;

// 小工具
eq(E.dateText('2026-12-05'), '2026/12/5（六）', '日期星期');
eq(E.dateText('2026-02-30'), '2026-02-30', '不存在的日期原樣');
ok(E.contrast('#FFFFFF', '#000000') > 20, '對比度');
eq(E.onColor('#1F1F1F'), '#FFFFFF', '深底白字');
eq(E.onColor('#F2E36B'), '#1F1F1F', '淺底深字');
eq(E.colors({pal:'navy'}).c1, '#1F3F73', '配色');
eq(E.colors({pal:'navy', c1:'#123456'}).c1, '#123456', '自訂主色');

// UTM
const U = {on:true, src:'newsletter', med:'email', camp:'dec sale'};
eq(E.addUtm('https://a.tw/p', U), 'https://a.tw/p?utm_source=newsletter&utm_medium=email&utm_campaign=dec%20sale', '加 UTM');
eq(E.addUtm('https://a.tw/p?x=1#top', U), 'https://a.tw/p?x=1&utm_source=newsletter&utm_medium=email&utm_campaign=dec%20sale#top', '保留參數與錨點');
eq(E.addUtm('https://a.tw/p?utm_source=fb', U), 'https://a.tw/p?utm_source=fb', '已有 UTM 不重複');
eq(E.addUtm('mailto:a@b.tw', U), 'mailto:a@b.tw', 'mailto 不加');
eq(E.addUtm('https://a.tw/p', {on:false}), 'https://a.tw/p', '關閉不加');
ok(E.isMerge('*|UNSUB|*') && E.isMerge('{{ unsubscribe }}') && !E.isMerge('https://a'), '合併標籤判斷');

// 日曆
const cal = E.calUrl({title:'講座', date:'2026-12-18', time:'19:00–20:30', place:'台北'});
ok(/dates=20261218T190000\/20261218T203000/.test(cal) && /ctz=Asia%2FTaipei/.test(cal), '日曆連結含時間：' + cal);
ok(/dates=20261218\/20261219/.test(E.calUrl({title:'x', date:'2026-12-18'})), '沒時間＝整天');
eq(E.calUrl({title:'x', date:''}), '', '沒日期不給連結');

// 8 組版型都能產出、相容寫法
eq(E.TEMPLATES.length, 8, '8 組版型');
for(const t of E.TEMPLATES){
  const s = E.fromTemplate(t.id), h = E.render(s);
  ok(s.blocks.length >= 4, t.id + ' 有內容');
  ok(s.blocks.some((b) => b.t === 'footer'), t.id + ' 有頁尾');
  ok(!/display\s*:\s*(flex|grid)/i.test(h), t.id + ' 不用 flex/grid');
  ok(!/<link\b/i.test(h) && !/<script\b/i.test(h), t.id + ' 沒有外部 CSS／script');
  const styleTag = h.match(/<style>([\s\S]*?)<\/style>/)[1];
  ok(/^body\{[^}]*\}table,td\{[^}]*\}img\{[^}]*\}@media screen and \(max-width:620px\)\{\.col\{[^}]*\}\.px\{[^}]*\}\}$/.test(styleTag), t.id + ' <style> 只有重設與手機 media query');
  ok(/<table role="presentation"/.test(h) && /max-width:600px/.test(h), t.id + ' table 排版 600px');
  ok(/<!--\[if mso\]>/.test(h), t.id + ' 有 Outlook 條件註解');
  ok(!/data-bi=/.test(h), t.id + ' 匯出版沒有預覽標記');
  ok(E.bytes(h) < 60 * 1024, t.id + ' 大小合理');
  const c = E.check(s);
  ok(!c.some((r) => r.lvl === 'bad'), t.id + ' 版型本身沒有「需處理」：' + c.filter((r) => r.lvl === 'bad').map((r) => r.msg).join('／'));
  ok(has(c, /example\.com/), t.id + ' 提醒換範例網址');
}
const course = E.fromTemplate('course');
ok(/data-bi="0"/.test(E.render(course, {preview:true})), '預覽版有區塊標記');
ok(/王小明/.test(E.render(course, {preview:true})) && !/王小明/.test(E.render(course)), '預覽才換範例名字');
ok(/v:roundrect/.test(E.render(course)), 'Outlook VML 按鈕');
ok(/\*\|UNSUB\|\*/.test(E.render(course)) && /\*\|FNAME\|\*/.test(E.render(course)), 'Mailchimp 標籤');
const brevo = E.clone(course); brevo.meta.plat = 'brevo';
ok(/\{\{ unsubscribe \}\}/.test(E.render(brevo)) && /\{\{ contact.FIRSTNAME \}\}/.test(E.render(brevo)), 'Brevo 標籤');
const per = E.clone(course); per.meta.plat = 'personal';
ok(!/\{名字\}/.test(E.render(per)) && /回覆這封信/.test(E.render(per)), '自己寄：拿掉名字、改回信退訂');
ok(/mso-hide:all">6 週學會/.test(E.render(course)), 'preheader 隱藏文字');

// 內文格式與跳脫
const t1 = E.blank(); t1.blocks = [E.newBlock('text', {body:'第一段 **粗** [連結](https://a.tw/x?a=1&b=2)\n第二行\n\n- 甲\n- 乙\n\n<script>alert(1)</script>'})];
const h1 = E.render(t1);
ok(/<strong>粗<\/strong>/.test(h1), '粗體');
ok(/href="https:\/\/a\.tw\/x\?a=1&amp;b=2"/.test(h1), '連結網址正確跳脫');
ok(/第一段[\s\S]*<br>第二行/.test(h1), '換行');
ok(/<ul[^>]*><li[^>]*>甲<\/li><li[^>]*>乙<\/li><\/ul>/.test(h1), '條列');
ok(!/<script>/.test(h1) && /&lt;script&gt;/.test(h1), 'HTML 跳脫');
t1.meta.utm = {on:true, src:'newsletter', med:'email', camp:'x'};
ok(/a=1&amp;b=2&amp;utm_source=newsletter/.test(E.render(t1)), '內文連結也加 UTM');
const xs = E.blank(); xs.blocks = [E.newBlock('button', {label:'x', href:'javascript:alert(1)'})];
ok(has(E.check(xs), /連結格式不對/), 'javascript: 連結被擋下提醒');
ok(!/javascript:/.test(E.render(xs)), 'javascript: 連結不進 HTML');

// 卡片欄數
const cd = E.blank(); cd.blocks = [E.newBlock('cards', {cols:3, items:[{title:'A'}, {title:'B'}, {title:'C'}]})];
eq((E.render(cd).match(/class="col"/g) || []).length, 3, '三欄');
cd.blocks[0].cols = 2; eq((E.render(cd).match(/class="col"/g) || []).length, 2, '兩欄');

// 純文字
const pt = E.plainText(course);
ok(/日期：2026\/12\/5（六）\n時間：09:00–12:00/.test(pt), '純文字活動資訊');
ok(/我要報名：https:\/\/example\.com\/signup/.test(pt), '純文字連結');
ok(/取消訂閱：\*\|UNSUB\|\*/.test(pt), '純文字退訂');
ok(!/<[a-z]/i.test(pt), '純文字沒有 HTML');

// 健檢規則：反例
const bx = E.blank();
ok(lvl(E.check(bx), /還沒寫主旨/) === 'bad' && has(E.check(bx), /還沒有內容/), '空信件');
const s2 = E.fromTemplate('course');
s2.meta.subject = '超級優惠！！免費賺錢 一夜致富 CLICK HERE 快來看看這個不能錯過的超級機會喔喔喔喔';
s2.meta.pre = '';
s2.blocks = s2.blocks.filter((b) => b.t !== 'footer');
s2.blocks.push(E.newBlock('hero', {img:'data:image/jpeg;base64,AAAA', title:'x'}));
s2.blocks.push(E.newBlock('imgtext', {img:'http://a.tw/x.jpg', alt:'x'}));
s2.blocks.push(E.newBlock('button', {label:'報名', href:''}));
s2.blocks.push(E.newBlock('button', {label:'看看', href:'www.abc'}));
const c2 = E.check(s2);
ok(lvl(c2, /主旨約/) === 'warn', '主旨太長');
ok(has(c2, /驚嘆號/), '驚嘆號');
ok(has(c2, /免費賺/) && has(c2, /CLICK HERE/), '垃圾字詞');
ok(lvl(c2, /預覽文字/) === 'warn', '沒有預覽文字');
ok(lvl(c2, /頁尾＋退訂/) === 'bad', '缺頁尾');
ok(lvl(c2, /本機上傳/) === 'bad', 'data 圖片');
ok(lvl(c2, /http:\/\//) === 'warn', 'http 圖片');
ok(has(c2, /沒有圖片說明/), '缺 alt');
ok(lvl(c2, /「報名」沒有填連結/) === 'bad', '空連結');
ok(lvl(c2, /「看看」連結格式不對/) === 'bad', '錯誤連結');
ok(E.score(c2) < 50, '分數下降');
const s3 = E.fromTemplate('course'); s3.meta.plat = 'custom';
ok(lvl(E.check(s3), /退訂網址/) === 'bad', '其他平台沒填退訂');
s3.meta.unsub = 'https://a.tw/unsub'; ok(!has(E.check(s3), /退訂網址/), '填了退訂網址');
ok(/href="https:\/\/a\.tw\/unsub"/.test(E.render(s3)), '自訂退訂網址進信件');
const big = E.fromTemplate('course'); for(let i = 0; i < 30; i++) big.blocks.push(E.newBlock('text', {body:'很長的內容'.repeat(400)}));
ok(lvl(E.check(big), /Gmail 會截斷/) === 'bad', '超過 102KB');
const imgs = E.blank(); imgs.meta.subject = '新品'; imgs.blocks = [1, 2, 3].map(() => E.newBlock('hero', {img:'https://a.tw/a.jpg', alt:'a'})).concat([E.newBlock('footer', {org:'A', contact:'B', reason:'C'})]);
ok(has(E.check(imgs), /圖片多、文字少/), '圖多字少');

// 分享
const enc = E.encodeShare(course), dec = E.decodeShare(enc);
eq(dec.blocks.map((b) => b.t), course.blocks.map((b) => b.t), '分享往返積木');
eq(dec.meta.subject, course.meta.subject, '分享往返主旨');
eq(E.render(dec), E.render(course), '分享往返 HTML 一致');
const wd = E.clone(course); wd.blocks[1].img = 'data:image/png;base64,AAAA';
eq(E.decodeShare(E.encodeShare(wd)).blocks[1].img, '', '分享不帶本機圖片');
eq(E.decodeShare('壞掉'), null, '壞連結');
eq(E.normalize({blocks:[{t:'evil', x:1}, {t:'text', body:'a', align:'right'}]}).blocks.map((b) => b.t + b.align), ['textleft'], 'normalize 過濾未知積木與值');

// 帶入課程
const fc = E.fromCourse({title:'Excel 樞紐分析', start:'2027-01-09', hours:'18', place:'線上', url:'https://a.tw/s', org:'某某協會', teacher:'王老師', outline:'1. 樞紐基礎\n2. 交叉分析'});
const ev = fc.blocks.find((b) => b.t === 'event');
eq([ev.title, ev.date, ev.place, ev.href], ['Excel 樞紐分析', '2027-01-09', '線上', 'https://a.tw/s'], '課程專案→活動卡');
ok(/共 18 小時/.test(ev.time), '時數');
eq(fc.blocks.find((b) => b.t === 'header').name, '某某協會', '主辦單位');
eq(fc.blocks.find((b) => b.t === 'speaker').name, '王老師', '講師');
ok(/- 樞紐基礎\n- 交叉分析/.test(fc.blocks.find((b) => b.title === '課程大綱').body), '大綱轉條列');
ok(!E.fromCourse({title:'x'}).blocks.some((b) => b.t === 'speaker'), '沒講師就不放講師積木');
const pl = 'https://m255525.github.io/course-poster-maker/#p=' + Buffer.from(JSON.stringify({v:1, u:{name:'海報單位', tel:'02-1'}, c:{title:'海報課', dateStart:'2026-12-05', fee:'8000', feeAfter:'1600', feeNote:'結訓補助 80%', seats:'30', url:'https://a.tw/r', spkName:'林老師'}})).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const pc = E.parsePosterLink(pl);
eq([pc.title, pc.org, pc.feeText, pc.seats], ['海報課', '海報單位', '8,000 元（結訓補助 80%，自付 1,600 元）', '30 人'], '解析招生海報連結');
eq(E.parsePosterLink('https://a.tw/#x=1'), null, '不是海報連結');

// AI 清理
const ai = E.sanitizeAi({subjects:['**好標題**', '  ', '# 第二個', 3], pre:'預覽 文字', body:'## 標題\n內文\n\n\n\n下一段'});
eq(ai.subjects, ['好標題', '第二個', '3'], 'AI 主旨清理');
eq(ai.body, '標題\n內文\n\n下一段', 'AI 內文清理');
eq(E.sanitizeAi(null).subjects, [], 'AI 空回傳');
eq(E.newNumbers('原價 4,800 元，30 人', '只要 4800 元，前 50 名再送 1 份'), ['50', '1'], 'AI 新數字提醒');

console.log((bad ? '✗ ' : '✓ ') + (n - bad) + '/' + n + ' 通過');
process.exit(bad ? 1 : 0);
