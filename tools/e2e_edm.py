# 端對端測試：python tools/e2e_edm.py（需先開 8902；線上版設 EDM_BASE）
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

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch()
        ctx = await b.new_context(viewport={'width': 1400, 'height': 950}, accept_downloads=True)
        await ctx.grant_permissions(['clipboard-read', 'clipboard-write'], origin=BASE.rstrip('/'))
        pg = await ctx.new_page()
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'visitor-badge' not in m.text and 'script.google' not in m.text else None)
        await pg.goto(BASE)
        await pg.wait_for_function('window.__edm')
        check(await pg.locator('#modal.show').count() == 1 and '使用警語' in await pg.inner_text('#modalBox'), '首訪跳出使用警語')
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
        await pg.click('#modal [data-act=close]')
        await pg.click('[data-act=gmail]'); await pg.wait_for_timeout(500)
        check('已複製' in await pg.inner_text('#modalBox'), '複製到 Gmail 說明')
        await pg.click('#modal [data-act=close]')

        # 分享連結還原（新分頁，乾淨的 localStorage 也一樣）
        await pg.click('[data-act=share]'); await pg.wait_for_timeout(300)
        url = await pg.evaluate('navigator.clipboard.readText()')
        check('#e=' in url, '分享連結')
        ctx2 = await b.new_context(viewport={'width': 1200, 'height': 900})
        p2 = await ctx2.new_page()
        await p2.goto(url); await p2.wait_for_function('window.__edm')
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
        await pg.reload(); await pg.wait_for_function('window.__edm')
        check(await pg.locator('#modal.show').count() == 0, '第二次不再跳警語')
        check('海報來的課' in await fr.locator('body').inner_text(), '重新整理後內容保留')

        # 窄螢幕不橫向捲動
        await pg.set_viewport_size({'width': 390, 'height': 840}); await pg.wait_for_timeout(400)
        check(await pg.evaluate('document.documentElement.scrollWidth <= 392'), '手機版面不橫向捲動')
        await pg.screenshot(path=os.path.join(OUT, 'phone.png'))

        check(not errs, '沒有 JS 錯誤' + ('：' + '｜'.join(errs[:3]) if errs else ''))
        await b.close()
    print('\n' + ('全部通過' if not fails else '失敗 %d 項' % len(fails)))
    sys.exit(1 if fails else 0)

asyncio.run(main())
