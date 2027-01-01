(() => {
    const tr = value => window.schoolI18n?.translate(value) ?? value;
    const byId = id => document.getElementById(id);
    const tab = document.querySelector('[data-tab-target="noticesTab"]');
    const form = byId('noticeCompose'), fields = form.elements;
    const preview = byId('noticePreview'), status = byId('publishStatus');
    const targets = byId('noticeTargets'), history = byId('noticeHistory');
    const audiences = Object.fromEntries(Array.from(fields.audience.options, option => [option.value,option.textContent]));
    let groups = [], draft, delivering = false, key;

    async function api(action, data = new FormData()) {
        data.set('action',action);
        const response = await fetch('backend/admin_notices.php',{
            method:'POST',body:data,headers:{'X-Requested-With':'XMLHttpRequest'}
        });
        const result = await response.json().catch(()=>null);
        if (!result?.success) throw new Error(result?.message || 'تعذر الاتصال بالخادم. حدّث الصفحة.');
        return result.data;
    }
    function task(fn) {
        return async event => {
            try { await fn(event); }
            catch (error) { status.textContent = error.message; }
        };
    }
    function renderTargets(selected = []) {
        const schoolWide = ['school','teacher'].includes(fields.audience.value);
        for (const option of fields.scope.options) option.disabled = schoolWide && option.value !== 'all';
        if (schoolWide) fields.scope.value = 'all';
        const scope = fields.scope.value;
        targets.replaceChildren();
        if (scope === 'all') {
            targets.append('سيصل الإعلان إلى ', document.createTextNode(audiences[fields.audience.value]), ' على صعيد المؤسسة.');
            return;
        }
        if (scope === 'student') {
            const code = document.createElement('input');
            code.name = 'targets[]';
            code.required = true;
            code.placeholder = 'رمز التلميذ';
            code.setAttribute('aria-label',code.placeholder);
            targets.append(code);
            return;
        }
        const values = new Set(groups.map(g=>scope==='class'?g.class_name:g.level).filter(Boolean));
        if (!values.size) targets.textContent = 'لا توجد أقسام مسجلة حالياً.';
        for (const name of values) {
            const label = document.createElement('label');
            const input = document.createElement('input');
            input.type = 'checkbox';
            input.value = name;
            input.checked = selected.includes(name);
            input.name = 'targets[]';
            label.append(input,name);
            targets.append(label);
        }
    }
    function reset() {
        form.reset();
        fields.scope.value = 'class';
        fields.absence.value = '';
        key = null;
        draft = null;
        status.textContent = '';
        renderTargets();
    }
    function historyCard(item) {
        const card = document.createElement('div');
        const title = document.createElement('strong');
        title.translate = false;
        title.textContent = item.title;
        const meta = document.createElement('p');
        meta.append(item.created_at, ' · ', audiences[item.audience], ' · ', item.target);
        const stats = document.createElement('span');
        stats.textContent = 'المستفيدون '+item.total+'  ·  قرأوا '+item.seen+'  ·  أكّدوا '+item.confirmed;
        card.append(title,meta,stats);
        if (Number(item.withdrawn)) card.append(' · مسحوب');
        else {
            const button = document.createElement('button');
            button.textContent = 'سحب الإعلان';
            button.onclick = task(async()=>{
                if (!schoolI18n.confirm('سحب الإعلان من حسابات المستفيدين؟ لا يمكن استرجاع تنبيهات الأجهزة المرسلة.')) return;
                const data = new FormData();
                data.set('id',item.id);
                await api('withdraw',data);
                await overview();
            });
            card.append(button);
        }
        return card;
    }
    async function overview() {
        const data = await api('overview');
        if (tab.hidden) return;
        const selected = new FormData(form).getAll('targets[]');
        groups = data.groups;
        if (fields.scope.value !== 'student') renderTargets(selected);
        history.replaceChildren(...data.items.map(historyCard));
        if (!data.items.length) history.textContent = 'لم تنشر الإدارة أي إعلان بعد.';
        const jobs = data.jobs;
        byId('deliveryStatus').textContent = 'إشعارات الأجهزة خلال 24 ساعة · قبلتها خدمة الإرسال: '+
            (jobs.sent||0)+' · قيد الإرسال: '+(Number(jobs.waiting||0)+Number(jobs.sending||0))+' · تعذرت: '+(jobs.failed||0);
        byId('noticeRetry').hidden = !(jobs.failed || jobs.waiting || jobs.sending);
    }
    async function deliver(retry=false) {
        if (delivering) return;
        delivering = true;
        try {
            let result = await api(retry?'retry':'deliver');
            while (result.more && !tab.hidden) result = await api('deliver');
        } catch {
            status.textContent += ' تعذر إكمال إشعارات الأجهزة. أعد محاولة الإرسال.';
        } finally {
            delivering = false;
            if (!tab.hidden) await overview();
        }
    }
    tab.addEventListener('click',task(overview));
    byId('noticeRefresh').onclick = task(overview);
    byId('noticeRetry').onclick = task(()=>deliver(true));
    byId('noticeReset').onclick = reset;
    fields.scope.onchange = ()=>renderTargets();
    fields.audience.onchange = () => {
        const selected = new FormData(form).getAll('targets[]');
        if (fields.scope.value === 'student' && ['both','student','parent'].includes(fields.audience.value)) return;
        renderTargets(selected);
    };
    form.oninput = ()=>{ key = null; };
    form.onsubmit = event => {
        event.preventDefault();
        draft = new FormData(form);
        const selected = draft.getAll('targets[]').map(s=>s.trim()).filter(Boolean);
        draft.delete('targets[]');
        selected.forEach(value=>draft.append('targets[]',value));
        if (fields.scope.value !== 'all' && !selected.length) {
            status.textContent = 'حدّد المستفيدين قبل المعاينة.';
            return;
        }
        key ||= Array.from(crypto.getRandomValues(new Uint8Array(18)), b=>b.toString(16).padStart(2,'0')).join('');
        draft.set('key',key);
        preview.querySelector('p').translate = false;
        preview.querySelector('p').textContent = [
            fields.priority.selectedOptions[0].textContent+' · '+tr(audiences[fields.audience.value]),
            selected.join(document.documentElement.lang === 'fr' ? ', ' : '، ') || tr('كل المؤسسة'), '', draft.get('title'), draft.get('body')
        ].join('\n');
        preview.showModal();
    };
    byId('noticeEdit').onclick = ()=>preview.close();
    byId('noticeSend').onclick = task(async()=>{
        const send = byId('noticeSend');
        send.disabled = true;
        preview.oncancel = event => event.preventDefault();
        byId('noticeEdit').disabled = true;
        try {
            const result = await api('publish',draft);
            reset();
            status.textContent = 'تم النشر في '+result.total+' حسابات. يرجى إبقاء الصفحة مفتوحة حتى يكتمل إرسال التنبيهات.';
        } finally {
            preview.close();
            preview.oncancel = null;
            byId('noticeEdit').disabled = false;
            send.disabled = false;
        }
        await deliver();
        if (!status.textContent.includes(tr('تعذر إكمال إشعارات الأجهزة. أعد محاولة الإرسال.'))) status.textContent = 'تم نشر الإعلان. راجع حالة إشعارات الأجهزة أدناه.';
    });
    document.addEventListener('click',task(async event=>{
        const button = event.target.closest('[data-absence-notice]');
        if (!button || tab.hidden) return;
        if ((fields.namedItem('title').value || fields.body.value) && !schoolI18n.confirm('استبدال المسودة الحالية بإعلان الغياب؟')) return;
        const data = new FormData();
        data.set('id',button.dataset.absenceNotice);
        tab.click();
        reset();
        const absence = await api('absence',data);
        if (tab.hidden) return;
        fields.absence.value = button.dataset.absenceNotice;
        fields.priority.value = 'urgent';
        fields.namedItem('title').value = tr('غياب الأستاذ(ة)')+' '+absence.full_name;
        fields.body.value = tr('تخبركم الإدارة بتغيّر حصص مادة')+' '+tr(absence.subject_name)+' '+tr('بسبب غياب الأستاذ(ة)')+' '+absence.full_name+' '+tr('بتاريخ')+' '+absence.absence_date+'.';
        await overview();
        renderTargets(absence.classes);
        status.textContent = 'راجع التاريخ والأقسام المقترحة من استعمال الزمن قبل النشر. لا تدرج سبب الغياب الشخصي.';
    }));
    new MutationObserver(()=>{
        if (tab.hidden) {
            preview.close();
            groups = [];
            history.replaceChildren();
            reset();
        }
    }).observe(tab,{attributes:true,attributeFilter:['hidden']});
})();
