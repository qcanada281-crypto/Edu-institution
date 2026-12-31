const portalAlerts = (() => {
    const el = id => document.getElementById('notice' + id);
    const teacherState = document.getElementById('teacherInboxState');
    const teacher = Boolean(teacherState);
    let teacherId;
    const bell = el('Bell'), dialog = el('Dialog'), feed = el('Feed'), push = el('Push');
    let token, timer, registration, subscription, latest = 0, before = 0, version = 0;
    const supported = window.isSecureContext && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

    async function request(action, fields = {}, session = token) {
        const response = await fetch('backend/portal_notices.php', {
            method: 'POST', headers: {'X-Requested-With':'XMLHttpRequest'},
            body: new URLSearchParams({action, token:session, portal:teacher?'teacher':'student', ...fields}),
            keepalive: action === 'logout'
        });
        if (teacher && action === 'logout' && response.status === 401) return;
        if (response.status === 401 && session && session === token && action !== 'logout') {
            if (teacher) {
                window.location.reload();
                throw new Error('انتهت جلسة الأستاذ.');
            }
            logout();
            setLoginFeedback('Session expirée. Veuillez vous reconnecter.', 'error');
        }
        const result = await response.json();
        if (!result.success) throw new Error(result.message);
        return result.data;
    }

    function node(tag, text) {
        const element = document.createElement(tag);
        element.textContent = text;
        element.dir = 'auto';
        return element;
    }

    function count(value) {
        if (teacher) teacherState.textContent = value ? 'غير مقروءة: ' + value : 'لا إشعارات جديدة';
        const badge = bell.querySelector('b');
        badge.textContent = value > 99 ? '99+' : value;
        badge.hidden = !value;
        bell.setAttribute('aria-label', 'الإشعارات غير المقروءة: ' + value);
        el('All').disabled = !value;
        if (navigator.setAppBadge && navigator.clearAppBadge) {
            (value ? navigator.setAppBadge(value) : navigator.clearAppBadge()).catch(() => {});
        }
    }

    function entry(item) {
        const card = document.createElement('details');
        card.className = item.priority;
        card.classList.toggle('unread', !item.read_at);
        const summary = document.createElement('summary');
        const label = {urgent:'عاجل',important:'مهم',normal:'إعلان'}[item.priority];
        summary.append(node('small', label + ' · ' + item.created_at), node('strong', item.title));
        card.append(summary,node('p',item.body));
        const confirm = node('button',item.confirmed_at ? 'تم تأكيد الاطلاع' : 'اطلعت على الإعلان');
        confirm.disabled = !!item.confirmed_at;
        if (item.priority !== 'normal') card.append(confirm);
        async function mark(action) {
            const session = token;
            const seq = ++version;
            try {
                const data = await request(action,{id:item.id});
                if (session !== token) return;
                card.classList.remove('unread');
                if (action === 'confirm') {
                    confirm.textContent = 'تم تأكيد الاطلاع';
                    confirm.disabled = true;
                }
                if (version === seq) count(data.unread);
            } catch { el('Status').textContent = 'تعذر حفظ القراءة. أعد المحاولة.'; }
        }
        card.addEventListener('toggle', () => {
            if (card.open && card.classList.contains('unread')) void mark('read');
        });
        confirm.onclick = () => mark('confirm');
        return card;
    }

    async function refresh(action = 'list', more = false) {
        if (!token) return;
        const seq = ++version;
        try {
            const data = await request(action,{id:latest,before:more ? before : 0});
            if (seq !== version) return;
            count(data.unread);
            if (!more) {
                latest = data.items[0]?.id || 0;
                const strip = el('Strip');
                strip.hidden = !data.items.length;
                strip.textContent = data.items.length ? '📢  ' + data.items[0].title + '  ←' : '';
                feed.replaceChildren();
                if (!latest) feed.append(node('p','لا توجد إعلانات من الإدارة حالياً.'));
            }
            feed.append(...data.items.map(entry));
            before = data.items.at(-1)?.id || 0;
            el('More').hidden = !data.more;
        } catch {
            if (seq === version) {
                el('Status').textContent = 'تعذر تحديث الإشعارات. حاول مجدداً.';
                if (teacher) teacherState.textContent = 'تعذر التحديث. اضغط على الجرس للمحاولة.';
            }
        }
    }

    function pushLabel() {
        push.textContent = subscription ? 'إيقاف إشعارات الجهاز' : 'تفعيل إشعارات الجهاز';
    }
    // Store only the destination for this browser's subscription, never account data.
    async function saveDestination() {
        if (!('caches' in window)) return;
        const cache = await caches.open('school-push-route');
        await cache.put('notice-destination', new Response(teacher ? 'teacher' : 'student'));
    }
    async function setupPush(session) {
        if (!supported) return;
        try {
            registration = await navigator.serviceWorker.register('sw.js');
            const existing = await registration.pushManager.getSubscription();
            if (session !== token) return;
            subscription = existing;
            if (existing) {
                const state = await request('device',{endpoint:existing.endpoint},session);
                if (session !== token) return;
                if (!state.enabled) {
                    subscription = null;
                } else await saveDestination();
            }
            push.hidden = false;
            pushLabel();
        } catch { el('Status').textContent = 'إشعارات الجهاز غير متاحة حالياً.'; }
    }
    push.onclick = async () => {
        const session = token;
        push.disabled = true;
        try {
            if (subscription) {
                await request('unsubscribe',{endpoint:subscription.endpoint},session);
                await subscription.unsubscribe();
                subscription = null;
            } else {
                if (await Notification.requestPermission() !== 'granted') throw new Error('اسمح بالإشعارات من إعدادات المتصفح.');
                const {key} = await request('key',{},session);
                const bytes = Uint8Array.from(atob(key.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
                const sub = await registration.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
                try { await request('subscribe',{endpoint:sub.endpoint},session); }
                catch (e) { await sub.unsubscribe(); throw e; }
                subscription = sub;
                await saveDestination();
            }
            pushLabel();
            el('Status').textContent = subscription ? 'تم تفعيل الإشعارات على هذا الجهاز.' : 'تم إيقاف إشعارات الجهاز.';
        } catch (e) { el('Status').textContent = e.message || 'تعذر تفعيل الإشعارات.'; }
        finally { push.disabled = false; }
    };

    function openFeed() {
        if (teacher && !token) {
            if (teacherId) void portalAlerts.connectTeacher(teacherId, true);
            return;
        }
        el('Status').textContent = supported ? '' : 'لإشعارات الجهاز، جرّب تثبيت التطبيق على الشاشة الرئيسية.';
        if (!dialog.open) dialog.showModal();
        void refresh();
    }
    bell.onclick = el('Strip').onclick = openFeed;
    if (teacher) {
        document.getElementById('teacherInboxOpen').onclick = openFeed;
        document.getElementById('teacherInboxTab').onclick = openFeed;
    }
    el('Close').onclick = () => dialog.close();
    el('More').onclick = () => refresh('list', true);
    el('All').onclick = () => refresh('read_all');
    dialog.onclose = () => { if (token) void refresh(); };
    function poll() {
        if (token && !document.hidden && !dialog.open) void refresh();
    }
    document.addEventListener('visibilitychange',poll);
    navigator.serviceWorker?.addEventListener('message', e => {
        if (e.data === 'school-notice') poll();
        if (e.data === 'open-notices') {
            if (token) openFeed();
            else location.hash = 'notifications';
        }
    });
    return {
        async connectTeacher(id, open = false) {
            teacherId = id;
            teacherState.textContent = 'جارٍ التحديث…';
            try {
                const data = await request('connect',{teacher_id:id});
                if (teacherId !== id) return;
                this.start({reader:'teacher',token:data.token});
                if (open && !dialog.open) openFeed();
            } catch {
                teacherState.textContent = 'تعذر الاتصال. اضغط على الجرس للمحاولة.';
            }
        },
        valid: session => request('session',{},session).then(()=>true),
        start(session) {
            token = session.token;
            el('Heading').textContent = teacher ? 'إشعارات الإدارة' :
                session.reader === 'parent' ? 'إشعارات ولي الأمر' : 'إشعارات التلميذ';
            clearInterval(timer);
            timer = setInterval(poll,30000);
            void setupPush(token);
            if (location.hash === '#notifications') openFeed();
            else void refresh();
        },
        stop() {
            teacherId = null;
            const done = token ? request('logout').then(()=>true,()=>false) : Promise.resolve(false);
            token = null;
            version++;
            clearInterval(timer);
            dialog.close();
            feed.replaceChildren();
            el('Strip').hidden = push.hidden = true;
            subscription = null;
            count(0);
            return done;
        }
    };
})();
