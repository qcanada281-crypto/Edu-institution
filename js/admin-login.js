(() => {
    const panel = document.getElementById('adminLoginPanel');
    const form = document.getElementById('adminLoginForm');
    const roles = document.getElementById('loginRoles');
    const select = document.getElementById('admin_role');
    if (!panel || !form || !roles || !select) return;

    // The existing select is the only submitted role field. These buttons
    // follow the RTL radio keyboard pattern without adding a second form value.
    const buttons = [...roles.querySelectorAll('[data-login-role]')];
    const password = document.getElementById('admin_code');
    const eye = form.querySelector('[data-toggle-target="admin_code"]');
    const submit = form.querySelector('[type="submit"]');
    function syncRole() {
        buttons.forEach(button => {
            const checked = button.dataset.loginRole === select.value;
            button.setAttribute('aria-checked', String(checked));
            button.tabIndex = checked ? 0 : -1;
        });
    }
    function pick(button) {
        if (select.value === button.dataset.loginRole) return;
        select.value = button.dataset.loginRole;
        select.dispatchEvent(new Event('change', { bubbles: true }));
    }
    buttons.forEach((button, i) => {
        button.addEventListener('click', () => pick(button));
        button.addEventListener('keydown', event => {
            let target;
            switch (event.key) {
                case 'ArrowLeft':
                case 'ArrowDown': target = (i + 1) % buttons.length; break;
                case 'ArrowRight':
                case 'ArrowUp': target = (i + buttons.length - 1) % buttons.length; break;
                case 'Home': target = 0; break;
                case 'End': target = buttons.length - 1; break;
                default: return;
            }
            event.preventDefault();
            pick(buttons[target]);
            buttons[target].focus();
        });
    });
    select.addEventListener('change', syncRole);
    form.addEventListener('reset', () => queueMicrotask(syncRole));
    form.addEventListener('submit', syncRole);
    window.addEventListener('pageshow', syncRole);
    function resetVisibleForm() {
        if (panel.hidden) return;
        syncRole();
        submit.disabled = false;
        password.type = 'password';
        eye.setAttribute('aria-pressed', 'false');
        eye.setAttribute('aria-label', 'إظهار الكود الإداري');
        eye.classList.remove('is-visible');
        eye.querySelector('i').classList.replace('fa-eye-slash', 'fa-eye');
    }
    new MutationObserver(resetVisibleForm).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
    resetVisibleForm();
    select.hidden = true;
    document.getElementById('roleLabel').hidden = true;
    roles.hidden = false;
})();
