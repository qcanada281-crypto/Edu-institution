async function preferredLanguage() {
    const response = await caches.match(new URL('school-language', self.registration.scope)).catch(() => null);
    return response && await response.text() === 'fr' ? 'fr' : 'ar';
}

// Only provide a connection error page. Never store student data or intercept API calls.
self.addEventListener('fetch', event => {
    const request = event.request;
    const url = new URL(request.url);
    const scope = new URL(self.registration.scope);
    if (request.mode !== 'navigate' || request.method !== 'GET' ||
        url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
    const path = url.pathname.slice(scope.pathname.length);
    if (path && !/^[^/]+\.html$/.test(path)) return;
    event.respondWith(fetch(request).catch(async () => {
        const fr = await preferredLanguage() === 'fr';
        return new Response(fr ?
        '<!doctype html><html lang="fr" dir="ltr"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
        '<title>Kawkab Al Ouloum</title><style>body{font:1rem/1.8 system-ui;text-align:center;background:#f2f5fa;color:#172e59;margin:20vh 8vw}a{color:#204fce}</style>' +
        '<h1>Connexion à la plateforme impossible</h1><p>Vérifiez votre connexion Internet puis réessayez.</p><a href="">Réessayer</a></html>' :
        '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
        '<title>كوكب العلوم</title><style>body{font:1rem/1.8 system-ui;text-align:center;background:#f2f5fa;color:#172e59;margin:20vh 8vw}a{color:#204fce}</style>' +
        '<h1>تعذر الاتصال بالمنصة</h1><p>تحقق من اتصال الإنترنت ثم أعد المحاولة.</p><a href="">إعادة المحاولة</a></html>',
        { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
        );
    }));
});
self.addEventListener('push', event => {
    event.waitUntil(Promise.all([
        preferredLanguage().then(lang => self.registration.showNotification(lang === 'fr' ? 'Établissement Kawkab Al Ouloum' : 'مؤسسة كوكب العلوم', {
            body: lang === 'fr' ? 'Nouvelle annonce de l’administration. Connectez-vous pour la consulter.' : 'إعلان جديد من الإدارة. افتح حسابك للاطلاع عليه.',
            icon: 'images/school-app.png', tag: 'school-notices', dir: lang === 'fr' ? 'ltr' : 'rtl', lang
        })),
        self.clients.matchAll({type:'window', includeUncontrolled:true}).then(clients => {
            for (const client of clients) client.postMessage('school-notice');
        }),
        self.navigator.setAppBadge?.().catch(()=>{})
    ]));
});
self.addEventListener('notificationclick', event => {
    event.notification.close();
    event.waitUntil(self.clients.matchAll({type:'window',includeUncontrolled:true}).then(async clients => {
        const route = await caches.match(new URL('notice-destination',self.registration.scope)).catch(()=>null);
        const page = route && await route.text() === 'teacher' ? 'teacher.html' : 'login.html';
        const url = new URL(page+'#notifications', self.registration.scope);
        const portal = clients.find(client => new URL(client.url).pathname === url.pathname);
        if (!portal) return self.clients.openWindow(url.href);
        await portal.focus();
        portal.postMessage('open-notices');
    }));
});
