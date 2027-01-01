// Check access to the last navigation action with an intentionally short viewport.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const screenshots=process.argv[2];
(async()=>{
    const browser=await chromium.launch({channel:'chrome'});
    try {
        const page=await browser.newPage({serviceWorkers:'block'});
        page.setDefaultTimeout(4500);
        await page.route('**/*',route=>{
            const url=new URL(route.request().url());
            const file=decodeURIComponent(url.pathname.slice(1));
            if(screenshots && ['fonts.googleapis.com','fonts.gstatic.com','cdnjs.cloudflare.com'].includes(url.host))return route.continue();
            if(url.host!=='school.invalid'||file.includes('..')||!fs.existsSync(file)||!/[.](js|html|css|png|jpe?g|svg|webp)$/i.test(file))return route.abort();
            return route.fulfill({path:file});
        });
        const failures=[];
        for (const width of [360,390,768,941,1141,1382,1728]) {
            await page.setViewportSize({width,height:width===390?790:650});
            await page.goto('https://school.invalid/admin.html?demo=1');
            await page.waitForSelector('body.workspace-active');
            await page.evaluate(()=>document.fonts.ready);
            for (const lang of ['fr','ar']) {
                await page.evaluate(lang=>schoolI18n.setLanguage(lang),lang);
                const mobile=width<=940;
                if(mobile)await page.locator('.work-menu').click();
                const last=page.locator('#workSidebar [data-tab-target=promotionTab]');
                await last.scrollIntoViewIfNeeded();
                await page.locator('#workSidebar').evaluate(el=>el.scrollTop=el.scrollHeight);
                await page.waitForTimeout(200);
                const covered=await last.evaluate(el=>{
                    const r=el.getBoundingClientRect();
                    for(const x of [.15,.5,.85]) for(const y of [.25,.55,.85]){
                        if(!el.contains(document.elementFromPoint(r.left+r.width*x,r.top+r.height*y)))return true;
                    }
                    return false;
                });
                if(covered)failures.push([width,lang,'last action obscured']);
                if(!covered)await last.click();
                if(mobile&&await page.isVisible('#workSidebar'))await page.keyboard.press('Escape');
                if(screenshots&&[390,1382].includes(width)&&lang==='ar'){
                    await page.waitForTimeout(240);
                    await page.screenshot({path:path.join(screenshots,'admin-'+width+'.png')});
                    if(mobile){
                        await page.locator('.work-menu').click();
                        await page.locator('#workSidebar').evaluate(el=>el.scrollTop=el.scrollHeight);
                        await page.screenshot({path:path.join(screenshots,'drawer.png')});
                        await page.keyboard.press('Escape');
                    }
                }
            }
        }
        console.log('14 sidebar checks',failures);
        assert.equal(failures.length,0);
    }finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1});
