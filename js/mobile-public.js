// The page scripts own the active class. Keep keyboard and touch dismissal in sync.
(() => {
    const menu = document.getElementById('navMenu');
    const toggle = document.getElementById('menuToggle');
    if (!menu || !toggle) return;

    const isOpen = () => menu.classList.contains('active');
    const close = () => menu.classList.remove('active');
    const sync = () => {
        toggle.setAttribute('aria-expanded', String(isOpen()));
        toggle.setAttribute('aria-label', isOpen() ? 'إغلاق القائمة' : 'فتح القائمة');
    };

    new MutationObserver(sync).observe(menu, { attributes: true, attributeFilter: ['class'] });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && isOpen()) {
            close();
            toggle.focus();
        }
    });
    const dismissOutside = ({ target }) => {
        if (isOpen() && !menu.contains(target) && !toggle.contains(target)) close();
    };
    document.addEventListener('click', dismissOutside);
    document.addEventListener('focusin', dismissOutside);
    menu.addEventListener('click', event => {
        if (event.target.closest('a')) close();
    });
    window.matchMedia('(max-width: 1140px)').addEventListener('change', close);
})();
