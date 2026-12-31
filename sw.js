// Only provide a connection error page. Never store student data or intercept API calls.
self.addEventListener('fetch', event => {
    const request = event.request;
    const url = new URL(request.url);
    const scope = new URL(self.registration.scope);
    if (request.mode !== 'navigate' || request.method !== 'GET' ||
        url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return;
    const path = url.pathname.slice(scope.pathname.length);
    if (path && !/^[^/]+\.html$/.test(path)) return;
    event.respondWith(fetch(request).catch(() => new Response(
        '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">' +
        '<title>كوكب العلوم</title><style>body{font:1rem/1.8 system-ui;text-align:center;background:#f2f5fa;color:#172e59;margin:20vh 8vw}a{color:#204fce}</style>' +
        '<h1>تعذر الاتصال بالمنصة</h1><p>تحقق من اتصال الإنترنت ثم أعد المحاولة.</p><a href="">إعادة المحاولة</a></html>',
        { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } }
    )));
});
