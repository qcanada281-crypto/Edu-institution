(() => {
    'use strict';
    const root = document.documentElement;
    const appBase = new URL('../', document.currentScript?.src || new URL('js/i18n.js', location.href));
    const storageKey = 'school.language';
    const lookup = new Map(), patterns = [], originals = new WeakMap();
    const attrs = ['placeholder', 'aria-label', 'title', 'alt', 'data-label', 'data-title'];
    const skip = 'script,style,code,pre,svg,bdi,[translate=no],[contenteditable],#displayStudentName,#displayStudentClass,#profileBio,#profileName,.teacher-name,.announcement-item p,#noticeStrip,#noticeDialog details strong,#noticeDialog details p';
    let language, switcher;

    // Legacy templates and API messages can arrive in either language.
    for (const entry of Object.values(window.schoolMessages)) {
        for (const key of [entry.ar, entry.fr, entry.alias]) {
            if (!key) continue;
            if (!key.includes('{}')) {
                if (!lookup.has(key)) lookup.set(key, entry);
                continue;
            }
            const parts = key.split('{}').map(s => s.replace(/[.*+?^$()|[\]\\]/g, '\\$&'));
            patterns.push([new RegExp('^' + parts.join('(.+?)') + '$'), entry]);
        }
    }

    function translate(value, key) {
        if (typeof value !== 'string' || !value.trim()) return value;
        const source = value.replace(/\s+/g, ' ').trim();
        let entry = key && window.schoolMessages[key];
        if (!entry || ![entry.ar, entry.fr, entry.alias].includes(source)) entry = lookup.get(source);
        let args = [];
        if (!entry && source.length < 1500) {
            for (const [regex, candidate] of patterns) {
                const match = regex.exec(source);
                if (!match) continue;
                entry = candidate;
                args = match.slice(1);
                break;
            }
        }
        if (!entry) return value;
        if (args.length && /^(?:خطأ:|تم تسجيل الدخول بنجاح كـ)/.test(source)) args[0] = lookup.get(args[0])?.[language] || args[0];
        const output = entry[language] || entry.ar || source;
        if (output === source) return value;
        let i = 0;
        return value.replace(value.trim(), () => output.replace(/\{\}/g, () => args[i++] ?? ''));
    }

    function render(node, attr) {
        const current = attr ? node.getAttribute(attr) : node.data;
        if (!current?.trim()) return;
        const state = originals.get(node) || {};
        const previous = state[attr];
        const source = previous?.output === current ? previous.source : current;
        const parent = attr ? node : node.parentElement;
        const output = translate(source, attr ? null : parent.dataset.i18n);
        if (current === output && !previous) return;
        state[attr] = {source, output};
        originals.set(node, state);
        if (current === output) return;
        if (attr) node.setAttribute(attr, output);
        else {
            // Options without explicit values would otherwise submit translated labels.
            if (parent.tagName === 'OPTION' && !parent.hasAttribute('value')) parent.setAttribute('value', parent.value);
            node.data = output;
        }
    }

    function localize(node) {
        if (node.nodeType === 3) {
            if (node.parentElement && !node.parentElement.closest(skip + ',textarea')) render(node);
            return;
        }
        if (node.nodeType !== 1 || node.closest(skip)) return;
        if (node.matches('meta[name=description],meta[name=keywords],meta[property^="og:"]')) render(node, 'content');
        for (const attr of attrs) if (node.hasAttribute(attr)) render(node, attr);
        for (const child of node.childNodes) localize(child);
    }

    const observer = new MutationObserver(records => {
        for (const record of records) {
            if (record.type === 'childList') record.addedNodes.forEach(localize);
            else if (record.type === 'attributes') {
                if (!record.target.closest(skip)) render(record.target, record.attributeName);
            } else localize(record.target);
        }
    });

    function setLanguage(next) {
        language = next === 'fr' ? 'fr' : 'ar';
        root.lang = language;
        root.dir = language === 'ar' ? 'rtl' : 'ltr';
        try {
            localStorage.setItem(storageKey, language);
            const path = appBase.pathname;
            document.cookie = 'school_lang=' + language + '; Path=' + path + '; Max-Age=31536000; SameSite=Lax';
        } catch { /* Storage may be disabled. */ }
        if (!switcher) return;
        if ('caches' in window && window.isSecureContext) {
            const target = new URL('school-language', appBase);
            caches.open('school-preferences').then(cache =>
                cache.put(target, new Response(language))).catch(() => {});
        }
        switcher.lang = language === 'ar' ? 'fr' : 'ar';
        switcher.textContent = language === 'ar' ? 'Français' : 'العربية';
        switcher.dataset.short = language === 'ar' ? 'FR' : 'ع';
        switcher.title = language === 'ar' ? 'Afficher en français' : 'عرض بالعربية';
        switcher.setAttribute('aria-label', switcher.title);
        observer.disconnect();
        localize(root);
        observer.observe(root, {subtree:true, childList:true, characterData:true, attributeFilter:attrs});
        window.dispatchEvent(new CustomEvent('school:language', {detail:language}));
    }

    window.schoolI18n = {
        get locale() { return language === 'ar' ? 'ar-MA' : 'fr-MA'; },
        setLanguage, translate, localize,
        number(value, options) { return new Intl.NumberFormat(this.locale, options).format(value); },
        plural(count, forms) {
            const category = new Intl.PluralRules(this.locale).select(count);
            return (forms[category] || forms.other).replace('{count}', this.number(count));
        },
        alert: message => window.alert(translate(message)),
        confirm: message => window.confirm(translate(message)),
        prompt: (message, initial = '') => window.prompt(translate(message), translate(initial))
    };
    let saved;
    try { saved = localStorage.getItem(storageKey) || document.cookie.match(/(?:^|; )school_lang=(ar|fr)\b/)?.[1]; } catch {}
    setLanguage(saved);
    // Leave constraints and application-defined errors intact. Release the translated
    // tooltip after native validation so a programmatic edit cannot leave stale errors.
    document.addEventListener('invalid', event => {
        const field = event.target;
        const state = field.validity;
        if (!state || state.customError) return;
        const label = state.valueMissing ? 'Ce champ est obligatoire.'
            : state.typeMismatch && field.type === 'email' ? 'Saisissez une adresse e-mail valide.'
            : state.typeMismatch && field.type === 'url' ? 'Saisissez une adresse web valide.'
            : state.tooShort ? 'Cette valeur est trop courte.'
            : state.tooLong ? 'Cette valeur est trop longue.'
            : state.rangeOverflow || state.rangeUnderflow ? 'Cette valeur est hors des limites autorisées.'
            : 'Vérifiez le format de ce champ.';
        const message = translate(label);
        field.setCustomValidity(message);
        setTimeout(() => {
            if (field.validationMessage === message) field.setCustomValidity('');
        }, 0);
    }, true);
    window.addEventListener('storage', e => {
        if (e.key === storageKey && e.newValue !== language) setLanguage(e.newValue);
    });
    // Each authenticated view replaces its sign-in header. Move the same control
    // into the visible toolbar so it never floats over forms or sidebar links.
    function placeSwitcher() {
        const portal = document.getElementById('dashboardSection');
        const portalOpen = portal && !portal.hidden && portal.style.display !== 'none';
        const slot = (portalOpen && portal.querySelector('.student-info')) || document.querySelector(
            '.workspace-active #adminDashboard .dashboard-head-actions, ' +
            '.teacher-page:not(.faculty-active) .section-panel'
        ) || document.querySelector('.access-stage, .navbar .nav-container, .navbar .nav-inner')
          || document.body;
        if (switcher.parentElement === slot) return;
        if (slot.matches('.nav-container, .nav-inner')) slot.append(switcher);
        else slot.prepend(switcher);
    }

    document.addEventListener('DOMContentLoaded', () => {
        switcher = document.createElement('button');
        switcher.type = 'button';
        switcher.id = 'school-language';
        switcher.translate = false;
        switcher.addEventListener('click', () => setLanguage(language === 'ar' ? 'fr' : 'ar'));
        placeSwitcher();
        const view = document.getElementById('dashboardSection');
        if (view || document.body.classList.contains('admin-page')) {
            new MutationObserver(placeSwitcher).observe(view || document.body, {
                attributeFilter: view ? ['style', 'hidden'] : ['class']
            });
        }
        setLanguage(language);
    });
})();
