(() => {
    const toolbar = document.querySelector('.subject-toolbar');
    const buttons = toolbar.querySelectorAll('button');
    const items = document.querySelectorAll('.subject-list [data-field]');
    const status = toolbar.querySelector('[role="status"]');

    function selectField(selected) {
        const filter = selected.dataset.filter;
        let count = 0;
        buttons.forEach(button => button.setAttribute('aria-pressed', button === selected));
        items.forEach(item => {
            item.hidden = filter !== 'all' && item.dataset.field !== filter;
            if (!item.hidden) count++;
        });
        status.textContent = `${count} من ${items.length} مادة`;
    }

    buttons.forEach(button => button.addEventListener('click', () => selectField(button)));
    selectField(buttons[0]);
    toolbar.hidden = false;
})();
