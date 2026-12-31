// Run with node --test tools/notices.test.cjs (jsdom 26 as a development dependency).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

const flush = () => new Promise(resolve => setImmediate(resolve));

test('teacher inbox connects to the teacher session and opens from the announcements tab', async t => {
    const window = page(t, 'teacher.html');
    const el = id => window.document.getElementById(id);
    const calls = [];
    window.fetch = async (url,{body}) => {
        calls.push(Object.fromEntries(body));
        const data = body.get('action') === 'connect' ? {token:'fixture'} :
            {unread:1,items:[{id:8,priority:'important',title:'School notice',body:'Message',created_at:'2026-12-31'}]};
        return {json:async()=>({success:true,data})};
    };
    window.eval(fs.readFileSync('js/portal-notices.js','utf8')+';portalAlerts.connectTeacher(7)');
    await flush();
    assert.equal(calls[0].teacher_id,'7');
    assert.equal(calls[1].token,'fixture');
    assert.equal(calls[1].portal,'teacher');
    assert.equal(el('noticeBell').querySelector('b').textContent,'1');
    el('teacherInboxTab').click();
    await flush();
    assert(el('noticeDialog').open);
    assert.match(el('noticeFeed').textContent,/School notice/);
});

test('teacher and school audiences require school-wide scope and reset safely', async t => {
    const window = page(t, 'admin.html');
    window.eval(fs.readFileSync('js/admin-notices.js','utf8'));
    const {audience,scope} = window.document.getElementById('noticeCompose').elements;
    for (const value of ['teacher','school']) {
        audience.value = value;
        audience.dispatchEvent(new window.Event('change'));
        assert.equal(scope.value,'all');
        assert(scope.querySelector('[value=class]').disabled);
        window.document.getElementById('noticeReset').click();
        assert.equal(audience.value,'both');
        assert.equal(scope.value,'class');
    }
});

function page(t, file) {
    const window = new JSDOM(fs.readFileSync(file, 'utf8'), {
        url: 'https://school.invalid/' + file, runScripts: 'outside-only'
    }).window;
    t.after(() => window.close());
    window.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    window.HTMLDialogElement.prototype.close = function () { this.open = false; };
    return window;
}

test('approved absence prepares a targeted draft and waits for confirmation', async t => {
    const window = page(t, 'admin.html');
    const document = window.document;
    const el = id => document.getElementById(id);
    document.querySelector('[data-tab-target="noticesTab"]').hidden = false;
    let published;
    const replies = {
        overview: {groups: [{class_name:'A',level:'L'}, {class_name:'B',level:'L'}],items:[],jobs:{}},
        absence: {classes:['A'],full_name:'Demo',subject_name:'Math',absence_date:'2027-01-04'},
        publish: {total:2},
        deliver: {more:false}
    };
    window.fetch = async (url,{body}) => {
        const action = body.get('action');
        if (action === 'publish') published = body;
        return {json: async () => ({success:true,data:replies[action]})};
    };
    window.eval(fs.readFileSync('js/admin-notices.js','utf8'));
    const button = document.createElement('button');
    button.dataset.absenceNotice = '7';
    document.body.append(button);
    button.click();
    await flush();
    const form = el('noticeCompose');
    assert.match(form.elements.body.value,/2027-01-04/);
    form.requestSubmit();
    assert(el('noticePreview').open);
    assert.equal(published,undefined);
    el('noticeSend').click();
    await flush();
    assert.deepEqual(Array.from(published.getAll('targets[]')),['A']);
    assert.equal(published.get('absence'),'7');
    assert.equal(published.get('priority'),'urgent');
    assert(!el('noticePreview').open);
});

test('portal renders text safely and marks the current inbox through its latest ID', async t => {
    const window = page(t, 'login.html');
    const el = id => window.document.getElementById('notice'+id);
    let readThrough;
    window.fetch = async (url,{body}) => {
        if (body.get('action') === 'read_all') readThrough = body.get('id');
        const item = {id:4,title:'<img>',body:'Message',priority:'urgent',created_at:'2027-01-04'};
        return {json:async()=>({success:true,data:{unread:readThrough?0:1,items:[item]}})};
    };
    window.eval(fs.readFileSync('js/portal-notices.js','utf8')+
        ';portalAlerts.start({token:"test",reader:"student"})');
    await flush();
    assert.equal(el('Bell').querySelector('b').textContent,'1');
    el('Bell').click();
    await flush();
    assert(el('Dialog').open);
    assert(!el('Feed').querySelector('img'));
    assert(el('Feed').querySelector('.urgent'));
    el('All').click();
    await flush();
    assert.equal(readThrough,'4');
    assert(el('Bell').querySelector('b').hidden);
});
