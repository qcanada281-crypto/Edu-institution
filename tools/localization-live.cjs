// Public, read-only check. Use a fresh browser context and no production credentials.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const files=['index','login','admin','teacher','teachers','inscription','lessons','courses',
    'gallery','contact','programs','les notes','reset_password','reset_password_form'];
(async()=>{
    const browser=await chromium.launch({channel:'chrome',headless:true});
    try {
        const page=await browser.newPage({serviceWorkers:'block'});
        const origin='https://kawkab-alouloum.site.je';
        await page.route('**/*',route=>{
            const request=route.request();
            if(request.method()!=='GET'||new URL(request.url()).origin!==origin||
                ['image','font','media'].includes(request.resourceType()))return route.abort();
            return route.continue();
        });
        let next='ar';
        for(const file of files){
            await page.goto(origin+'/'+encodeURIComponent(file)+'.html',{waitUntil:'domcontentloaded',timeout:30000});
            await page.waitForSelector('#school-language',{timeout:15000});
            const position=await page.locator('#school-language').evaluate(el=>getComputedStyle(el).position);
            assert.ok(['static','relative'].includes(position),file+' language control outside normal flow');
            assert.equal(await page.locator('html').getAttribute('lang'),next,file);
            assert.equal(await page.locator('script[src*="-demo.js"]').count(),0,file);
            for(let i=0;i<2;i++){
                next=next==='fr'?'ar':'fr';
                await page.locator('#school-language').click({timeout:4500});
                assert.equal(await page.locator('html').getAttribute('dir'),next==='fr'?'ltr':'rtl');
                const title=await page.title();
                assert.ok(next==='fr'?!/[ء-ي]/.test(title):/[ء-ي]/.test(title),file);
                if(file==='gallery'){
                    const label=page.locator('[data-i18n=gallery_students]');
                    assert.equal(await label.innerText(),next==='fr'?'Élèves de Kawkab Al Ouloum':'تلاميذ مؤسسة كوكب العلوم');
                    assert.equal(await label.evaluate(el=>el.previousElementSibling.textContent.trim()),'500+');
                }
            }
            await page.locator('#school-language').click();
            next=next==='fr'?'ar':'fr';
            console.log('Verified',file);
        }
    } finally {await browser.close();}
})().catch(error=>{console.error(error.message);process.exitCode=1});
