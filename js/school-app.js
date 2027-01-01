(() => {
    const base = new URL('./', location.href);
    const href = file => new URL(file, base).href;
    const button = document.getElementById('installSchool');
    const help = document.getElementById('installHelp');
    const standalone = matchMedia('(display-mode: standalone)');
    let installEvent;

    function syncButton() {
        button.hidden = standalone.matches || navigator.standalone === true || !isSecureContext;
        if (standalone.matches || navigator.standalone === true) {
            document.querySelectorAll('a[target="_blank"]').forEach(link => {
                if (link.origin === location.origin) link.target = '_self';
            });
        }
    }
    window.addEventListener('beforeinstallprompt', event => {
        event.preventDefault();
        installEvent = event;
        syncButton();
    });
    window.addEventListener('appinstalled', () => {
        installEvent = null;
        button.hidden = true;
        if (help.open) help.close();
    });
    standalone.addEventListener('change', syncButton);
    syncButton();
    button.addEventListener('click', async () => {
        if (installEvent) {
            const event = installEvent;
            installEvent = null;
            try {
                await event.prompt();
                await event.userChoice;
                return;
            } catch { /* Offer browser menu instructions below. */ }
        }
        const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
            (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
        document.getElementById('installSteps').textContent = apple
            ? 'افتح الصفحة في Safari، واضغط على مشاركة ثم «إضافة إلى الشاشة الرئيسية». فعّل «فتح كتطبيق ويب» إذا ظهر، ثم اضغط على إضافة.'
            : /Android/.test(navigator.userAgent)
                ? 'افتح الصفحة في Chrome، واضغط على قائمة ⋮ ثم «إضافة إلى الشاشة الرئيسية». اختر «تثبيت التطبيق» أو «إنشاء اختصار» حسب المتاح.'
                : 'في Chrome أو Edge، افتح قائمة المتصفح واختر تثبيت هذا الموقع كتطبيق إذا كان الخيار متاحاً. يمكنك أيضاً إنشاء اختصار للصفحة.';
        help.showModal();
    });

    // Keep manifest and icon data together on static hosts that challenge separate manifest requests.
    async function setManifest() {
        const logo = new Image();
        logo.src = href('images/kawkab_alouloum.jpeg');
        const icons = [];
        try {
            await logo.decode();
            for (const size of [192, 512]) {
                const canvas = document.createElement('canvas');
                canvas.width = canvas.height = size;
                const ctx = canvas.getContext('2d');
                ctx.imageSmoothingQuality = 'high';
                ctx.fillStyle = '#fff';
                ctx.fillRect(0, 0, size, size);
                const scale = size * .9 / Math.max(logo.naturalWidth, logo.naturalHeight);
                const w = logo.naturalWidth * scale, h = logo.naturalHeight * scale;
                ctx.drawImage(logo, (size - w) / 2, (size - h) / 2, w, h);
                icons.push({ src: canvas.toDataURL(), sizes: size + 'x' + size, type: 'image/png' });
            }
        } catch {
            icons.push({ src: logo.src, sizes: '160x143', type: 'image/jpeg' });
        }
        const manifest = {
            name: schoolI18n.translate('مؤسسة كوكب العلوم'), short_name: schoolI18n.translate('كوكب العلوم'),
            lang: document.documentElement.lang, dir: document.documentElement.dir, id: base.href, scope: base.href,
            start_url: href('index.html'), display: 'standalone',
            theme_color: '#172e59', background_color: '#ffffff', icons,
            shortcuts: [
                { name: schoolI18n.translate('بيان النقط'), url: href('les notes.html') },
                { name: schoolI18n.translate('تتبع الغياب'), url: href('programs.html') },
                { name: schoolI18n.translate('فضاء الأساتذة'), url: href('teacher.html') },
                { name: schoolI18n.translate('الإدارة'), url: href('admin.html') }
            ]
        };
        const link = document.querySelector('link[rel=manifest]') || document.createElement('link');
        link.rel = 'manifest';
        link.href = 'data:application/manifest+json;charset=utf-8,' + encodeURIComponent(JSON.stringify(manifest));
        document.head.append(link);
    }
    if (isSecureContext) {
        window.addEventListener('school:language', setManifest);
        void setManifest();
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.register(href('sw.js')).catch(() => {
                console.warn('Offline page unavailable.');
            });
        }
    }
})();
