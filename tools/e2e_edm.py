# 端對端測試：python tools/e2e_edm.py（需先開 8902；線上版設 EDM_BASE）
# 登入序號用 page.route 假造授權回應：FLf9M6zAX8pe／GOOD＝有效、OLD＝過期、FULL＝額滿、其他＝查無（不會碰到真的試算表）
# 套版型→改欄位→預覽更新→點預覽開積木→新增／刪除／復原→手機寬度→健檢→複製／下載 HTML→純文字→分享連結還原→課程專案與招生海報帶入→我的範本
import os, sys, io, json, base64, asyncio
sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', line_buffering=True)
from playwright.async_api import async_playwright

BASE = os.environ.get('EDM_BASE', 'http://localhost:8902/')
OUT = os.path.join(os.environ.get('TEMP', '.'), 'edm_e2e')
os.makedirs(OUT, exist_ok=True)
fails = []
def check(c, msg):
    print(('✓ ' if c else '✗ ') + msg)
    if not c: fails.append(msg)

LIC = 'https://script.google.com/macros/s/AKfycbw2qz-sTKRVkVHGQZLTj73xlJdDiaHG8eNexjAN9XWMrly5BnxVcP8dC0qE3kADHeIl/exec'
SHEET = '電子報 EDM 版型產生器'
LIC_REQ = []
async def fake_license(route):
    try: body = json.loads(route.request.post_data or '{}')
    except Exception: body = {}
    LIC_REQ.append(body)
    sn = body.get('serial', '')
    if body.get('release'): r = {'ok': True}
    elif sn in ('FLf9M6zAX8pe', 'GOOD'): r = {'valid': True, 'reason': 'ok', 'activatedAt': '2026-11-16T16:00:00.000Z', 'expiresAt': '2027-05-16T16:00:00.000Z', 'headcountLimit': 10, 'headcountUsed': 1, 'headcountRemaining': 9}
    elif sn == 'OLD': r = {'valid': False, 'reason': 'expired', 'expiresAt': '2026-01-01T16:00:00.000Z'}
    elif sn == 'FULL': r = {'valid': False, 'reason': 'headcount_exceeded', 'message': '已達上限', 'headcountLimit': 10, 'headcountUsed': 10, 'headcountRemaining': 0}
    else: r = {'valid': False, 'reason': 'serial_not_found'}
    await route.fulfill(status=200, content_type='application/json', body=json.dumps(r))

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1400, 'height': 950}, accept_downloads=True)
        await ctx.route(LIC + '*', fake_license)
        await ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin=BASE.rstrip('/'))
        pg = await ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'visitor-badge' not in m.text and 'script.google' not in m.text else None)
        await pg.goto(BASE)
        await pg.wait_for_function('window.__edm')

        # 登入序號閘門
        check(await pg.is_visible('#entryGate') and not await pg.evaluate('window.__edm.gateOpen'), '沒登入：閘門擋住整個工具')
        check(await pg.locator('#modal.show').count() == 0, '還沒登入不跳警語')
        check(await pg.text_content('#gateFreeCode') == 'FLf9M6zAX8pe', '登入頁顯示免費試用序號')
        check(await pg.get_attribute('#entryGateSerial', 'type') == 'password', '序號輸入框預設遮住')
        await pg.click('#btnEntryGateConfirm')
        check('請輸入登入序號' in await pg.text_content('#entryGateStatus'), '空白序號：提示要輸入')
        await pg.fill('#entryGateSerial', 'WRONG'); await pg.click('#btnEntryGateConfirm')
        await pg.wait_for_function('document.getElementById("entryGateStatus").textContent.includes("查無")')
        check(await pg.is_visible('#entryGate'), '錯的序號：顯示查無、仍擋住')
        await pg.fill('#entryGateSerial', 'OLD'); await pg.click('#btnEntryGateConfirm')
        await pg.wait_for_function('document.getElementById("entryGateStatus").textContent.includes("過期")')
        check(await pg.is_visible('#entryGate'), '過期序號：擋住')
        await pg.fill('#entryGateSerial', 'FULL'); await pg.click('#btnEntryGateConfirm')
        await pg.wait_for_function('document.getElementById("entryGateHeadcount").textContent.includes("上限")')
        check(await pg.is_visible('#entryGate'), '額滿：顯示人數上限、擋住')
        check(all(r.get('sheet') == SHEET for r in LIC_REQ if r.get('serial')), '驗證請求都帶分頁「%s」' % SHEET)
        await pg.click('#btnGateFreeCopy'); await pg.wait_for_timeout(300)
        check('已複製' in await pg.text_content('#btnGateFreeCopy'), '複製免費序號按鈕有回饋')
        await pg.click('#btnGateFree')
        await pg.wait_for_function('window.__edm.gateOpen')
        check(not await pg.is_visible('#entryGate') and await pg.evaluate('localStorage.getItem("edmEntrySerial")') == 'FLf9M6zAX8pe', '用免費序號登入：解鎖並記住序號')
        lt = await pg.text_content('#licTop')
        check(await pg.is_visible('#licTop') and '2027/5/17' in lt, '上方顯示序號到期日：' + lt)
        await pg.screenshot(path=os.path.join(OUT, 'after_login.png'))
        check(await pg.locator('#modal.show').count() == 1 and '使用警語' in await pg.inner_text('#modalBox'), '首訪跳出使用警語（登入後）')
        await pg.click('#modal [data-act=close]')
        fr = pg.frame_locator('#pvf')
        check('AI 辦公室效率實戰班' in await fr.locator('body').inner_text(), '第一次打開就有課程招生範例')
        check('王小明' in await fr.locator('body').inner_text(), '預覽用範例名字')

        # 套版型＋復原
        await pg.click('[data-tpl=sale]'); await pg.wait_for_timeout(400)
        check('HILL1212' in await fr.locator('body').inner_text(), '套用限時促銷版型')
        await pg.click('.toast button'); await pg.wait_for_timeout(400)
        check('AI 辦公室效率實戰班' in await fr.locator('body').inner_text(), '套版型可復原')

        # 改主旨→收件匣預覽、字數
        await pg.fill('[data-m=subject]', '{名字}，這是測試主旨')
        await pg.wait_for_timeout(400)
        check('王小明，這是測試主旨' in await pg.inner_text('#inbox'), '收件匣預覽跟著主旨')

        # 點預覽活動卡 → 打開左邊積木並改標題
        idx = await pg.evaluate("window.__edm.S.blocks.findIndex(b => b.t === 'event')")
        await fr.locator('[data-bi="%d"]' % idx).click(); await pg.wait_for_timeout(500)
        eid = await pg.evaluate("window.__edm.S.blocks[%d].id" % idx)
        check(await pg.locator('[data-blk="%s"][open]' % eid).count() == 1, '點預覽打開對應積木')
        await pg.fill('[data-b="%s"][data-f=title]' % eid, '改過的活動名稱')
        await pg.wait_for_timeout(500)
        check('改過的活動名稱' in await fr.locator('body').inner_text(), '改欄位預覽更新')

        # 新增積木（放在頁尾前）、刪除＋復原
        n0 = await pg.evaluate('window.__edm.S.blocks.length')
        await pg.select_option('#addType', 'coupon'); await pg.click('[data-act=add]'); await pg.wait_for_timeout(400)
        types = await pg.evaluate('window.__edm.S.blocks.map(b => b.t)')
        check(len(types) == n0 + 1 and types[-2] == 'coupon' and types[-1] == 'footer', '新增積木插在頁尾前')
        cid = await pg.evaluate("window.__edm.S.blocks[window.__edm.S.blocks.length-2].id")
        await pg.click('[data-del="%s"]' % cid); await pg.wait_for_timeout(300)
        check(await pg.evaluate('window.__edm.S.blocks.length') == n0, '刪除積木')
        await pg.click('.toast button'); await pg.wait_for_timeout(300)
        check(await pg.evaluate('window.__edm.S.blocks.length') == n0 + 1, '刪除可復原')
        # 上移
        await pg.click('[data-mv="-1"][data-id="%s"]' % cid); await pg.wait_for_timeout(300)
        check((await pg.evaluate('window.__edm.S.blocks.map(b => b.id)')).index(cid) == n0 - 2, '上移')

        # 手機預覽寬度
        await pg.click('[data-view=mob]'); await pg.wait_for_timeout(400)
        w = await pg.evaluate("document.getElementById('pvf').getBoundingClientRect().width")
        check(360 <= w <= 380, '手機預覽寬 %d' % w)
        stacked = await pg.evaluate("""(() => { const d = document.getElementById('pvf').contentDocument; const cols = [...d.querySelectorAll('.col')]; return cols.length > 1 && cols.every(c => c.getBoundingClientRect().width > 300); })()""")
        check(stacked, '手機寬度下多欄疊成單欄')
        await pg.screenshot(path=os.path.join(OUT, 'mobile.png'))
        await pg.click('[data-view=desk]')

        # 健檢：清空按鈕連結 → 需處理，點了開積木
        bid = await pg.evaluate("window.__edm.S.blocks.find(b => b.t === 'button').id")
        await pg.click('[data-blk="%s"] summary .bn' % bid)
        await pg.fill('[data-b="%s"][data-f=href]' % bid, '')
        await pg.wait_for_timeout(500)
        hi = pg.locator('.hi.bad', has_text='沒有填連結')
        check(await hi.count() >= 1, '健檢抓到空連結')
        await hi.first.click(); await pg.wait_for_timeout(300)
        check(await pg.locator('[data-blk="%s"].hl' % bid).count() == 1, '點健檢項目跳到積木')
        await pg.fill('[data-b="%s"][data-f=href]' % bid, 'https://a.example.tw/signup'); await pg.wait_for_timeout(400)

        # 複製 HTML、下載、純文字
        await pg.click('[data-act=copyHtml]'); await pg.wait_for_timeout(300)
        clip = await pg.evaluate('navigator.clipboard.readText()')
        check(clip.startswith('<!DOCTYPE html>') and 'data-bi' not in clip and '*|UNSUB|*' in clip, '複製的 HTML 是匯出版')
        async with pg.expect_download() as dl:
            await pg.click('[data-act=dlHtml]')
        f = os.path.join(OUT, 'mail.html'); await (await dl.value).save_as(f)
        norm = lambda s: s.replace(chr(13), '')
        check(norm(open(f, encoding='utf-8', newline='').read()) == norm(clip), '下載的 .html 與複製內容一致（換行統一後）')
        await pg.click('[data-act=plain]')
        txt = await pg.input_value('#plainTxt')
        check('改過的活動名稱' in txt and '<' not in txt, '純文字版')
        await pg.click('#modal [data-act=close]'); await pg.wait_for_timeout(200)

        # 沒金鑰：貼上 AI 回覆（主旨）→ 挑一個套用
        await pg.evaluate("document.querySelector('[data-card=ai]').open = true")
        await pg.click('[data-act=aiPaste][data-k=subj]'); await pg.wait_for_timeout(300)
        check(await pg.locator('#aiTxt').count() == 1, '「貼上 AI 回覆」按鈕會打開貼上視窗')
        await pg.fill('#aiTxt', json.dumps({'subjects': ['AI 主旨甲', 'AI 主旨乙'], 'pre': 'AI 預覽文字'}, ensure_ascii=False))
        await pg.click('#aiTxtGo'); await pg.wait_for_timeout(400)
        await pg.click('[data-subj="1"]'); await pg.wait_for_timeout(400)
        check(await pg.evaluate('window.__edm.S.meta.subject') == 'AI 主旨乙', '貼上的 AI 主旨可以套用')
        await pg.click('[data-act=aiPaste][data-k=body]'); await pg.wait_for_timeout(300)
        check(await pg.locator('#aiTxt').count() == 1, '改寫內文的「貼上 AI 回覆」也能打開')
        await pg.click('#modal [data-act=close]'); await pg.wait_for_timeout(200)
        await pg.fill('[data-m=subject]', '{名字}，這是測試主旨'); await pg.wait_for_timeout(400)
        await pg.click('[data-act=gmail]'); await pg.wait_for_timeout(500)
        check('已複製' in await pg.inner_text('#modalBox'), '複製到 Gmail 說明')
        await pg.click('#modal [data-act=close]')

        # 分享連結還原（新分頁，乾淨的 localStorage 也一樣）
        await pg.click('[data-act=share]'); await pg.wait_for_timeout(300)
        url = await pg.evaluate('navigator.clipboard.readText()')
        check('#e=' in url, '分享連結')
        ctx2 = await b.new_context(viewport={'width': 1200, 'height': 900})
        await ctx2.route(LIC + '*', fake_license)
        p2 = await ctx2.new_page()
        await p2.goto(url); await p2.wait_for_function('window.__edm')
        check(await p2.is_visible('#entryGate'), '分享連結的人也要登入')
        await p2.fill('#entryGateSerial', 'GOOD'); await p2.press('#entryGateSerial', 'Enter')
        await p2.wait_for_function('window.__edm.gateOpen')
        same = await p2.evaluate("window.__edm.S.meta.subject") == '{名字}，這是測試主旨' and await p2.evaluate("window.__edm.S.blocks.some(b => b.title === '改過的活動名稱')")
        check(same, '分享連結在別台打開內容一致')
        await ctx2.close()

        # 我的範本
        await pg.click('[data-act=tplSave]'); await pg.fill('#tplName', '測試範本'); await pg.click('#tplGo'); await pg.wait_for_timeout(300)
        check(await pg.locator('.tpl', has_text='測試範本').count() == 1, '存成我的範本')

        # 課程專案帶入
        await pg.evaluate("""MKCourse.store.save(null, {course:{title:'E2E 測試課', start:'2027-02-06', hours:'12', place:'線上 Google Meet', url:'https://a.example.tw/e2e', org:'測試協會', teacher:'測試老師'}}, null)""")
        await pg.click('[data-act=mkIn]'); await pg.wait_for_timeout(300)
        await pg.click('[data-mkin]'); await pg.wait_for_timeout(500)
        body = await fr.locator('body').inner_text()
        check('E2E 測試課' in body and '測試協會' in body and '線上 Google Meet' in body and '2027/2/6' in body, '課程專案帶入成招生信')

        # 招生海報連結帶入
        o = {'v': 1, 'u': {'name': '海報單位'}, 'c': {'title': '海報來的課', 'dateStart': '2027-03-01', 'url': 'https://a.example.tw/p'}}
        link = 'https://m255525.github.io/course-poster-maker/#p=' + base64.b64encode(json.dumps(o, ensure_ascii=False).encode()).decode().replace('+', '-').replace('/', '_').rstrip('=')
        await pg.click('[data-act=poster]'); await pg.fill('#posterLink', link); await pg.click('#posterGo'); await pg.wait_for_timeout(500)
        check('海報來的課' in await fr.locator('body').inner_text(), '招生海報連結帶入')

        # 重新整理保留
        await pg.reload(); await pg.wait_for_function('window.__edm && window.__edm.gateOpen')
        check(await pg.locator('#modal.show').count() == 0, '第二次不再跳警語')
        check('海報來的課' in await fr.locator('body').inner_text(), '重新整理後內容保留')

        # 窄螢幕不橫向捲動
        await pg.set_viewport_size({'width': 390, 'height': 840}); await pg.wait_for_timeout(400)
        check(await pg.evaluate('document.documentElement.scrollWidth <= 392'), '手機版面不橫向捲動')
        await pg.screenshot(path=os.path.join(OUT, 'phone.png'))

        # 點到期日開 ⚙ 登入序號區；清除全部資料不會登出；登出
        await pg.set_viewport_size({'width': 1400, 'height': 950}); await pg.wait_for_timeout(200)
        await pg.click('#licTop'); await pg.wait_for_timeout(200)
        secs = await pg.evaluate('[...document.querySelectorAll(".set-sec")].map(d=>d.dataset.sec)')
        check(secs == ['view', 'ai', 'tpl', 'lic', 'wipe', 'about'], '常用設定收合區塊 ' + str(secs))
        check('2027/5/17' in await pg.text_content('.set-sec[data-sec=lic] summary'), '⚙ 登入序號區顯示到期日')
        if not await pg.locator('.set-sec[data-sec=wipe][open]').count(): await pg.click('.set-sec[data-sec=wipe] summary')
        await pg.click('[data-act=wipeAll]'); await pg.wait_for_timeout(200)
        await pg.click('#cfOk'); await pg.wait_for_timeout(300)
        check(await pg.evaluate('window.__edm.gateOpen') and await pg.evaluate('localStorage.getItem("edmEntrySerial")') == 'FLf9M6zAX8pe', '清除全部資料不會登出')
        await pg.click('.top [data-act=settings][aria-label]'); await pg.wait_for_timeout(200)
        if not await pg.locator('.set-sec[data-sec=lic][open]').count(): await pg.click('.set-sec[data-sec=lic] summary')
        await pg.click('[data-act=logout]')
        check(await pg.is_visible('#entryGate') and not await pg.evaluate('window.__edm.gateOpen') and await pg.evaluate('localStorage.getItem("edmEntrySerial")') is None, '登出：回到閘門、序號清掉')
        check(any(r.get('release') and r.get('sheet') == SHEET for r in LIC_REQ), '登出時送出釋出名額（帶分頁）')
        await pg.set_viewport_size({'width': 375, 'height': 800}); await pg.wait_for_timeout(300)
        check(await pg.evaluate('document.documentElement.scrollWidth <= 376'), '375px 登入頁無橫捲')
        await pg.screenshot(path=os.path.join(OUT, 'gate_mobile.png'))

        check(not errs, '沒有 JS 錯誤' + ('：' + '｜'.join(errs[:3]) if errs else ''))
        await b.close()
    print('\n' + ('全部通過' if not fails else '失敗 %d 項' % len(fails)))
    sys.exit(1 if fails else 0)

asyncio.run(main())
