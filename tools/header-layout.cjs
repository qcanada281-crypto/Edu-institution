// Preview the workspace CSS on public markup, or verify the deployed copy with --live.
const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
    const browser=await chromium.launch({channel:'chrome'});
    try {
        const page=await browser.newPage({serviceWorkers:'block'});
        const live=process.argv.includes('--live');
        const failures=[];
        if(process.argv.includes('--fallback'))await page.route('**/*',route=>{
            const url=new URL(route.request().url());
            if(url.host!=='school.invalid')return route.abort();
            const path=decodeURIComponent(url.pathname.slice(1));
            if(path.includes('..')||!/[.](html|js|css)$/.test(path))return route.abort();
            return route.fulfill({path});
        });
        if(!live)for(const path of ['css/mobile-public.css','css/i18n.css','js/i18n.js']){
            await page.route('**/'+path+'*',route=>route.fulfill({path}));
        }
        for(const file of ['index','courses']){
            const origin=process.argv.includes('--fallback')?'https://school.invalid':'https://kawkab-alouloum.site.je';
            await page.goto(origin+'/'+file+'.html',{waitUntil:'domcontentloaded'});
            await page.waitForSelector('#school-language',{timeout:15000});
            if(file==='index')assert.equal(await page.locator('#navMenu a[href="index.html"]').count(),0);
            for(const lang of ['ar','fr']){
                await page.evaluate(lang=>window.schoolI18n.setLanguage(lang),lang);
                await page.evaluate(()=>document.fonts.ready);
                for(const width of [360,390,768,1140,1141,1190,1240,1280,1366,1382,1440,1728,1920]){
                    await page.setViewportSize({width,height:820});
                    const result=await page.evaluate(()=>{
                        const rect=el=>el.getBoundingClientRect();
                        const nav=document.querySelector('.nav-container');
                        const brand=rect(nav.querySelector('.logo'));
                        const links=[...nav.querySelectorAll('#navMenu a')].filter(a=>a.offsetWidth);
                        const menu=rect(document.querySelector('#navMenu'));
                        const language=rect(document.querySelector('#school-language'));
                        const centers=links.map(a=>rect(a).top+rect(a).height/2);
                        return {height:rect(nav).height,rows:Math.max(...centers)-Math.min(...centers),
                            overlap:Math.min(brand.right,menu.right)-Math.max(brand.left,menu.left),
                            edge:Math.min(menu.left,innerWidth-menu.right,language.left,innerWidth-language.right),
                            clipped:links.some(a=>a.scrollWidth>a.clientWidth+1||a.scrollHeight>a.clientHeight+1),
                            compact:!!document.querySelector('#menuToggle').offsetWidth,links:links.length};
                    });
                    if(width>1140 ? result.compact||!result.links||result.rows>2||result.overlap>0||result.edge<10||result.clipped||result.height>80
                        : !result.compact||result.links) failures.push({file,lang,width,result});
                    if(width===1728&&file==='index'&&lang==='fr')await page.screenshot({path:'node_modules/header-check.png',clip:{x:0,y:0,width,height:100}});
                }
                console.log(file,lang,'13 widths');
            }
        }
        console.log(JSON.stringify(failures).slice(0,1400));
        assert.equal(failures.length,0);
    }finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1});
