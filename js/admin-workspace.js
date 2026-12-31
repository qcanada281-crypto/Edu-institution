(() => {
    const dashboard = document.getElementById('adminDashboard');
    if (!dashboard) return;
    const find = selector => dashboard.querySelector(selector);
    const sidebar = find('#workSidebar');
    const nav = find('.admin-tabs');
    const menu = find('.work-menu');
    const backdrop = find('.work-backdrop');
    const title = find('#workTitle');
    const hint = find('#workHint');
    const toggle = find('#workToggle');
    const queue = find('#workQueue');
    const buttons = new Map([...nav.querySelectorAll('[data-tab-target]')].map(el => [el.dataset.tabTarget, el]));
    const groups = [
        ['شؤون التلاميذ', [
            ['studentsListTab', 'لائحة التلاميذ', 'ابحث عن تلميذ أو تابع طلبات التسجيل حسب حالتها.'],
            ['studentsTab', 'إضافة تلميذ', 'أدخل بيانات التلميذ ووليّ أمره، ثم احفظ التسجيل.'],
            ['gradesTab', 'إدخال النقط', 'حدّد التلميذ والمادة والدورة لتسجيل النقط.'],
            ['attendanceTab', 'تسجيل الغياب', 'حدّد تاريخ الغياب والحصة والمادة والتبرير.'],
            ['transcriptRequestsTab', 'طلبات بيان النقط', 'راجع طلبات سحب بيان النقط وحدّد مدة الترخيص.']
        ]],
        ['هيئة التدريس', [
            ['teachersTab', 'طلبات الأساتذة', 'راجع طلبات انضمام الأساتذة وتابع حساباتهم.'],
            ['teacherAbsencesTab', 'غيابات الأساتذة', 'تتبّع تصريحات الغياب حسب الحالة ودرجة الاستعجال.']
        ]],
        ['المحتوى الدراسي', [
            ['lessonsTab', 'الدروس', 'نظّم الدروس وملفاتها حسب المستوى والمادة.'],
            ['coursesTab', 'الشعب والبرامج', 'نظّم الشعب والبرامج المعروضة على موقع المؤسسة.'],
            ['galleryTab', 'معرض الصور', 'أضف الصور ونظّم ألبومات المؤسسة.']
        ]],
        ['الإدارة والتواصل', [
            ['noticesTab', 'الإعلانات والإشعارات', 'حدّد المستفيدين وراجع نص الإعلان قبل النشر.'],
            ['messagesTab', 'رسائل التواصل', 'تابع الرسائل الواردة وحالة معالجتها.'],
            ['reportsTab', 'التقارير', 'اختر تلميذاً للاطلاع على نقطه وسجل غيابه.'],
            ['promotionTab', 'الترحيل السنوي', 'راجع نتائج التلاميذ وتوزيع الأقسام قبل الترحيل.']
        ]]
    ];
    const labels = new Map();
    sidebar.append(nav);
    // Keep one table and one set of actions for all screen sizes. Use its own
    // headings as inline labels when each row stacks on a narrow screen.
    for (const table of dashboard.querySelectorAll(':is(#studentsListTab,#teacherAbsencesTab,#transcriptRequestsTab) table')) {
        const headings = [...table.querySelectorAll('thead th')].map(th => th.textContent.trim());
        const body = table.tBodies[0];
        table.classList.add('work-records');
        const labelRows = () => {
            for (const row of body.rows) {
                if (row.cells.length !== headings.length) continue;
                [...row.cells].forEach((cell, i) => { cell.dataset.label = headings[i]; });
            }
        };
        new MutationObserver(labelRows).observe(body, { childList: true });
        labelRows();
    }
    for (const [name, items] of groups) {
        const group = document.createElement('div');
        const caption = document.createElement('h2');
        caption.textContent = name;
        group.append(caption);
        for (const [id, label, description] of items) {
            const button = buttons.get(id);
            if (!button) continue;
            labels.set(id, [label, description]);
            const text = [...button.childNodes].find(node => node.nodeType === 3 && node.textContent.trim());
            if (text) text.textContent = label;
            button.setAttribute('aria-controls', id);
            group.append(button);
        }
        nav.append(group);
    }

    const mobile = matchMedia('(max-width: 940px)');
    function showMenu(open) {
        const drawer = mobile.matches && open;
        sidebar.classList.toggle('is-open', drawer);
        sidebar.inert = mobile.matches && !drawer;
        find('.work-main').inert = drawer;
        backdrop.hidden = !drawer;
        menu.setAttribute('aria-expanded', String(drawer));
        document.body.classList.toggle('work-locked', drawer);
        if (drawer) find('.work-close').focus();
    }
    function dismiss() {
        showMenu(false);
        menu.focus();
    }
    menu.addEventListener('click', () => showMenu(true));
    find('.work-close').addEventListener('click', dismiss);
    backdrop.addEventListener('click', dismiss);
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !backdrop.hidden) dismiss();
    });
    mobile.addEventListener('change', () => showMenu(false));
    showMenu(false);
    function syncSection() {
        if (dashboard.hidden) return;
        const current = find('.tab-btn.is-active:not([hidden])');
        if (!current) return;
        const [name, description] = labels.get(current.dataset.tabTarget) || [current.textContent.trim(), ''];
        title.textContent = current.dataset.tabTarget === 'studentsTab' && find('[name="student_id"]')?.value > 0
            ? 'تعديل بيانات التلميذ' : name;
        hint.textContent = description;
        for (const group of nav.children) group.hidden = !group.querySelector('.tab-btn:not([hidden])');
    }
    const sectionObserver = new MutationObserver(syncSection);
    buttons.forEach(el => sectionObserver.observe(el, { attributes: true, attributeFilter: ['class', 'hidden'] }));
    nav.addEventListener('click', event => {
        if (!event.target.closest('.tab-btn')) return;
        showMenu(false);
        title.focus({ preventScroll: true });
        window.scrollTo({ top: 0, behavior: 'instant' });
    });

    toggle.addEventListener('click', () => {
        queue.hidden = !queue.hidden;
        toggle.setAttribute('aria-expanded', String(!queue.hidden));
        toggle.setAttribute('aria-label', queue.hidden ? 'عرض الإشعارات' : 'طي الإشعارات');
    });
    const cards = [...queue.querySelectorAll('[data-queue]')];
    const filters = {
        teachersTab: [],
        studentsListTab: ['registrationFilter', 'studentsSearch', 'levelFilter'],
        teacherAbsencesTab: ['teacherAbsenceFilterStatus', 'teacherAbsenceFilterUrgent'],
        transcriptRequestsTab: ['transcriptFilterStatus', 'transcriptSearchCode']
    };
    for (const card of cards) {
        card.addEventListener('click', () => {
            const id = card.dataset.queue;
            const button = buttons.get(id);
            if (button.hidden || dashboard.hidden) return;
            filters[id].forEach((field, i) => { document.getElementById(field).value = i ? '' : 'pending'; });
            button.click();
            if (mobile.matches && !queue.hidden) toggle.click();
            const panel = document.getElementById(id);
            if (mobile.matches) panel.scrollIntoView({ block: 'start' });
        });
    }
    const counts = new Map();
    function renderNotifications() {
        let total = 0, errors = 0, loading = false;
        for (const card of cards) {
            if (card.hidden) continue;
            const data = counts.get(card.dataset.queue);
            if (!data) loading = true;
            const valid = Number.isInteger(data?.count) && data.count >= 0;
            const urgent = valid && data.urgent > 0;
            if (valid) total += data.count;
            else if (data) errors++;
            card.classList.toggle('has-pending', valid && data.count > 0);
            card.classList.toggle('is-urgent', urgent);
            card.querySelector('b').textContent = valid ? data.count : '–';
            card.querySelector('small').textContent = !data ? 'جارٍ التحميل…'
                : !valid ? 'تعذر التحديث' : urgent ? 'منها ' + data.urgent + ' عاجلة'
                : data.count ? 'في انتظار المراجعة' : 'لا طلبات معلقة';
        }
        const summary = find('#workSummary');
        summary.classList.toggle('has-pending', total > 0);
        summary.textContent = total ? 'في الانتظار · ' + total + (errors || loading ? '+' : '')
            : loading ? 'جارٍ التحميل…' : errors ? 'بعض الأعداد غير متاحة' : 'لا طلبات معلقة';
    }
    dashboard.addEventListener('admin:queue', ({ detail }) => {
        counts.set(detail.tab, detail);
        renderNotifications();
    });
    function syncSession() {
        document.body.classList.toggle('workspace-active', !dashboard.hidden);
        if (dashboard.hidden) {
            showMenu(false);
            if (queue.hidden) toggle.click();
            counts.clear();
            find('#registrationFilter').value = '';
            renderNotifications();
        } else {
            syncSection();
            renderNotifications();
        }
    }
    new MutationObserver(syncSession).observe(dashboard, { attributes: true, attributeFilter: ['hidden'] });
    syncSession();
})();
