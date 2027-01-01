// node --test tools/localization.test.cjs (jsdom)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {JSDOM} = require('jsdom');
const read = name => fs.readFileSync(name, 'utf8');
const pages = fs.readdirSync('.').filter(name => name.endsWith('.html'));
const allowed = new Set(['Kawkab Al Ouloum','MASAR','PDF','STU2026004','3AC-2','data-map-query',
    'د. أحمد محمد','أ. سارة أحمد','م. خالد العلي','أ. نورة سعد','أحمد سالم','فاطمة الزهراء']);
const tokens = text => (text.match(/\{(?:\$\w+)?\}/g) || []).sort();

test('catalogue parity, unique keys and interpolation', () => {
    const source = read('js/messages.js');
    const catalog = JSON.parse(source.slice(source.indexOf('{'), source.lastIndexOf('}')+1));
    assert.equal(Object.keys(catalog).length, (source.match(/^  "/gm)||[]).length);
    for (const [key,{ar,fr}] of Object.entries(catalog)) {
        assert.ok(ar?.trim() && fr?.trim(), key);
        assert.deepEqual(tokens(ar), tokens(fr), key);
        assert.doesNotMatch(fr, /[ء-ي]/, key);
    }
});

for (const file of pages) test(file + ' · labels, direction, state and dynamic messages', async t => {
    const {window:w} = new JSDOM(read(file), {url:'https://school.invalid/'+file,runScripts:'outside-only'});
    t.after(()=>w.close());
    const d = w.document;
    const fields = () => [...d.querySelectorAll('input,textarea,select,option')].map(n=>n.value);
    const values = fields();
    w.eval(read('js/messages.js'));
    w.eval(read('js/i18n.js'));
    await new Promise(resolve=>w.addEventListener('load',resolve));
    for (const el of d.querySelectorAll('[data-i18n]')) assert.ok(w.schoolMessages[el.dataset.i18n],el.dataset.i18n);
    const msg = d.createElement('p');
    d.body.append(msg);
    msg.textContent='تم حفظ الطالب بنجاح.';
    await Promise.resolve();
    for(const lang of ['fr','ar']) {
        d.querySelector('#school-language').click();
        assert.equal(d.documentElement.lang,lang);
        if (file==='gallery.html') {
            const card = d.querySelector('[data-i18n="gallery_students"]');
            assert.equal(card.previousElementSibling.textContent.trim(),'500+');
            assert.equal(card.textContent.trim(),lang==='fr'?'Élèves de Kawkab Al Ouloum':'تلاميذ مؤسسة كوكب العلوم');
        }
        assert.equal(w.schoolI18n.translate('رد جديد (3)'),lang==='fr'?'Nouvelle réponse (3)':'رد جديد (3)');
        if (lang==='fr' && file==='admin.html') {
            assert.equal(d.querySelector('label[for=student_code]').textContent.trim(),'Code élève *');
            assert.equal(d.querySelector('option[value=male]').textContent.trim(),'Masculin');
            assert.equal(d.querySelector('option[value=female]').textContent.trim(),'Féminin');
        }
        assert.equal(d.documentElement.dir,lang==='ar'?'rtl':'ltr');
        assert.match(d.cookie,new RegExp('school_lang='+lang));
        assert.deepEqual(fields(),values);
        assert.equal(msg.textContent,lang==='fr'?'Élève enregistré.':'تم حفظ الطالب بنجاح.');
        const missing = new Set();
        function check(value){
            const s=value.trim().replace(/\s+/g,' ').replace('courses.html','');
            if (!s || allowed.has(s) || /@|^https?:|^0[56]x+$/i.test(s)) return;
            if (lang==='fr' ? /[ء-ي]/.test(s) : /[a-zÀ-ÿ]{3}/i.test(s.replace(/Kawkab Al Ouloum|INJAZ College|PDF|WhatsApp|Google Maps|YouTube|Vimeo|mp4|png|jpg|webp|Gmail|Excel|Word|PHP|MySQL|STU\d+|Vercel|config\.php|[A-Z_]{5,}/gi,'').replace(/[ء-ي].*/g,''))) missing.add(s);
        }
        for(const el of d.querySelectorAll('*:not(script,style,svg,#school-language)')){
            for(const n of el.childNodes) if(n.nodeType===3) check(n.data);
            for(const a of ['title','placeholder','alt','aria-label']) check(el.getAttribute(a)||'');
        }
        assert.deepEqual([...missing],[],lang+' missing '+JSON.stringify([...missing]));
    }
});
