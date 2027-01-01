// Run with Playwright and a locally installed Chrome. No requests leave the fixture.
const {chromium}=require('playwright');
const fs=require('node:fs');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try {
 const pages=fs.readdirSync('.').filter(x=>x.endsWith('.html'));
 const errors=[];
 for(const width of [390,768,1440]){
    const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'});
    page.on('pageerror',e=>errors.push([page.url(),e.message]));
    await page.route('**/*',route=>{
        const url=new URL(route.request().url());
        const path=decodeURIComponent(url.pathname.slice(1));
        if(path==='backend/portal_auth.php'){
            const reader=route.request().postData()?.includes('parent')?'parent':'student';
            return route.fulfill({json:{success:true,data:{reader,token:'fixture',
                student:{full_name:'Parent',class_name:'3AC',level:'Collège'},
                semesters:['S1','S2'],grades_by_semester:{S1:[{subject_name:'الرياضيات',average:'15.50',coefficient:1}],S2:[]},
                attendance:{stats:{total_absences:0},records:[]}}}});
        }
        if(url.host!=='school.invalid'||path.includes('..')||!/\.(html|js|css|jpe?g|png|webp|svg)$/i.test(path)||!fs.existsSync(path))return route.abort();
        return route.fulfill({path});
    });
    for(const file of pages){
        await page.goto('https://school.invalid/'+file+'?demo=1');
        if(file==='index.html')await page.waitForTimeout(900);
        for(const lang of ['fr','ar']){
            await page.locator('#school-language').click({timeout:2500});
            const obscured=await page.locator('#school-language').evaluate(button=>{
                const rect=button.getBoundingClientRect();
                const blockers=[...document.querySelectorAll('a,button,input,select,textarea')].filter(node=>{
                    if(node===button||node.contains(button)||button.contains(node)||!node.checkVisibility())return false;
                    const r=node.getBoundingClientRect();
                    return Math.min(rect.right,r.right)-Math.max(rect.left,r.left)>1 &&
                        Math.min(rect.bottom,r.bottom)-Math.max(rect.top,r.top)>1;
                });
                return blockers.map(node=>node.id||node.className||node.tagName);
            });
            if(obscured.length)errors.push([width,file,lang,'language overlap',obscured]);
            const result=await page.evaluate(()=>({
                lang:document.documentElement.lang,dir:getComputedStyle(document.body).direction,
                overflow:document.documentElement.scrollWidth-innerWidth,
                leaked:document.body.innerText.split('\n').filter(s=>/[ء-ي]/.test(s)&&!['العربية','أحمد سالم','فاطمة الزهراء','د. أحمد محمد','أ. سارة أحمد','م. خالد العلي','أ. نورة سعد'].includes(s))
            }));
            if(result.lang!==lang||result.dir!==(lang==='fr'?'ltr':'rtl')||result.overflow>1) errors.push([width,file,lang,result.dir,result.overflow]);
            if(lang==='fr' && !['admin.html','teachers.html'].includes(file) && result.leaked.length)errors.push([width,file,result.leaked]);
            if(result.overflow>1)console.log(width,lang,await page.evaluate(()=>[...document.querySelectorAll('body *')].filter(el=>{
                const r=el.getBoundingClientRect();return r.width && (r.right>innerWidth+1||r.left< -1);
            }).slice(0,8).map(n=>n.tagName+'.'+n.className)));
        }
        if(file==='login.html'){
            for(const reader of ['student','parent']){
                await page.goto('https://school.invalid/login.html?demo=1');
                await page.click('[data-reader='+reader+']');
                await page.fill('#studentCode','STU2026001');
                await page.fill('#birthDate','2008-04-16');
                if(reader==='parent') await page.fill('#guardianPhone','0661234567');
                await page.click('#school-language');
                assert.equal(await page.inputValue('#studentCode'),'STU2026001');
                await page.click('#loginForm [type=submit]');
                await page.waitForSelector('#dashboardSection',{timeout:3500});
                assert.equal(await page.textContent('#portalRole'),reader==='parent'?'Espace parent':'Espace élève');
                await page.selectOption('#semesterSelect','S2');
                await page.click('#school-language');
                assert.equal(await page.inputValue('#semesterSelect'),'S2');
                assert.equal(await page.textContent('#displayStudentName'),'Parent');
                assert.ok(await page.isVisible('#dashboardSection'));
                await page.evaluate(()=>sessionStorage.clear());
            }
        }
        if(file==='teacher.html'){
            await page.locator('#teacherDemoQuickLogin button').click({timeout:3000});
            await page.waitForSelector('#teacherDashboard',{timeout:3500});
            for(const tab of await page.locator('#teacherDashboard [data-tab-target]').all()){
                await tab.evaluate(el=>el.click());
                await page.click('#school-language');
                assert.doesNotMatch(await tab.innerText(),/[ء-ي]/);
                await page.click('#school-language');
            }
        }
        if(file==='admin.html'){
            for (const role of ['director','secretary']) {
                await page.evaluate(role=>sessionStorage.setItem('kawkab_demo_admin_user',
                    JSON.stringify({role,full_name:'Demo',email:'demo@example.test'})),role);
                await page.reload();
                await page.waitForSelector('#adminDashboard',{timeout:4000});
                const tabs=page.locator('#adminDashboard .admin-tabs [data-tab-target]');
                assert.ok(await tabs.count());
                for (const tab of await tabs.all()){
                    if(await tab.evaluate(el=>el.disabled || el.hidden || el.style.display==='none'))continue;
                    await tab.evaluate(el=>el.click());
                    await page.evaluate(()=>schoolI18n.setLanguage('fr'));
                    assert.doesNotMatch(await tab.textContent(),/[ء-ي]/);
                    await page.evaluate(()=>schoolI18n.setLanguage('ar'));
                }
                console.log(width,role,await tabs.count(),'navigation items');
            }
        }
    }
    await page.close();
    console.log(width,pages.length*2,'checks');
 }
 console.log(JSON.stringify(errors).slice(0,2500));
 assert.equal(errors.length,0);
 } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
