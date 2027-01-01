// Run with jsdom installed in the development environment.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { JSDOM } = require('jsdom');

test('session restoration fetches fresh records, preserves semester and handles a failed refresh', async t => {
    const {window} = new JSDOM(fs.readFileSync('login.html','utf8'), {
        url: 'https://school.invalid/login.html', runScripts:'outside-only'
    });
    t.after(()=>window.close());
    const el = id => window.document.getElementById(id);
    const session = {
        token:'fixture', student:{full_name:'Demo',class_name:'A',level:'Lycée'},
        semesters:['S1','S2'], grades_by_semester:{S1:[], S2:[]},
        attendance:{stats:{total_absences:0},records:[]}
    };
    window.sessionStorage.setItem('portalSessionData', JSON.stringify(session));
    window.portalAlerts = {start(){},stop(){}};
    let fail = false;
    window.fetch = async (url,options) => {
        if (url.endsWith('portal_announcements.php')) {
            return {json:async()=>({success:true,data:{announcements:[]}})};
        }
        assert.equal(options.headers['X-Portal-Token'],'fixture');
        assert.equal(options.body.toString(),'action=records');
        if (fail) throw Error('offline');
        return {json:async()=>({success:true,data:structuredClone(session)})};
    };
    window.eval(fs.readFileSync('js/portal.js','utf8'));
    await new Promise(resolve=>setImmediate(resolve));
    assert.deepEqual(JSON.parse(window.sessionStorage.getItem('portalSessionData')),{token:'fixture'});
    el('semesterSelect').value='S2';
    el('semesterSelect').dispatchEvent(new window.Event('change'));
    session.grades_by_semester.S2.push({subject_name:'Calcul',average:'15.20'});
    session.attendance.records.push({session_label:'Matin',absence_subject:'Géographie'});
    session.attendance.stats.total_absences=1;
    await el('refreshRecords').onclick();
    assert.equal(el('semesterSelect').value,'S2');
    assert.match(el('gradesBody').textContent,/Calcul/);
    assert.match(el('attendanceBody').textContent,/Géographie/);
    assert.equal(el('totalAbsences').textContent,'1');
    fail=true;
    await el('refreshRecords').onclick();
    assert.match(el('recordStatus').textContent,/impossible/);
    assert.match(el('gradesBody').textContent,/Calcul/);
    window.fetch = async () => ({status:401});
    await el('refreshRecords').onclick();
    assert.equal(window.sessionStorage.getItem('portalSessionData'),null);
    assert.equal(el('dashboardSection').style.display,'none');
    for (const id of ['displayStudentName','displayStudentClass','greeting','gradesBody',
        'attendanceBody','announcementsList','semesterSelect','studentLevel','totalAbsences']) {
        assert.equal(el(id).textContent,'',id);
    }
    assert.match(el('loginFeedback').textContent,/expirée/);
});
