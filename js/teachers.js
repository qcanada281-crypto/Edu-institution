let allTeachers = [];
let currentTeacherId = null;
let returnButton;
const grid = document.getElementById('teachersGrid');
const search = document.getElementById('teacherSearch');
const subject = document.getElementById('teacherSubject');
const clearFilters = document.getElementById('clearFilters');
const count = document.getElementById('teacherCount');
const template = document.getElementById('teacherTemplate');

document.addEventListener('DOMContentLoaded', () => {
    setupMobileMenu();
    search?.addEventListener('input', filterTeachers);
    subject?.addEventListener('change', filterTeachers);
    clearFilters?.addEventListener('click', () => {
        search.value = '';
        subject.value = '';
        filterTeachers();
        search.focus();
    });
    void loadTeachers();
});

async function loadTeachers() {
    grid.setAttribute('aria-busy', 'true');
    grid.replaceChildren();
    if (count) count.textContent = 'جارٍ تحميل الأساتذة…';
    try {
        const response = await fetch('backend/public_teachers.php?action=list');
        const data = await response.json();
        if (!data.success || !Array.isArray(data.data?.teachers)) throw new Error('Invalid teacher list');
        allTeachers = data.data.teachers;
        if (subject && search) {
            const subjects = new Set(allTeachers.map(t => t.subject_name?.trim()).filter(Boolean));
            [...subjects].sort((a, b) => a.localeCompare(b, 'ar')).forEach(name => {
                subject.add(new Option(name, name));
            });
            subject.disabled = !subjects.size;
            search.disabled = !allTeachers.length;
        }
        filterTeachers();
    } catch (error) {
        console.error('Error loading teachers:', error);
        if (count) count.textContent = '';
        const retry = document.createElement('button');
        retry.type = 'button';
        retry.textContent = 'إعادة المحاولة';
        retry.addEventListener('click', loadTeachers);
        grid.replaceChildren('تعذّر تحميل قائمة الأساتذة.', retry);
    } finally {
        grid.setAttribute('aria-busy', 'false');
    }
}

function normalizeSearch(value) {
    return value.trim().toLowerCase().normalize('NFD').replace(/[\p{M}ـ]/gu, '').replace(/\s+/g, ' ');
}

function filterTeachers() {
    const query = normalizeSearch(search?.value || '');
    const field = subject?.value || '';
    const teachers = allTeachers.filter(t =>
        (!field || t.subject_name?.trim() === field) &&
        (!query || normalizeSearch([t.full_name, t.subject_name, window.schoolI18n?.translate(t.subject_name)].join(' ')).includes(query))
    );
    if (clearFilters) clearFilters.hidden = !query && !field;
    if (count) count.textContent = 'عدد الأساتذة: ' + teachers.length;
    grid.replaceChildren(...teachers.map(teacherCard));
    if (!teachers.length) {
        const message = document.createElement('p');
        message.className = 'directory-empty';
        message.textContent = allTeachers.length
            ? 'لا توجد نتائج مطابقة. جرّب اسماً آخر أو اختر جميع المواد.'
            : 'لا يوجد أساتذة مسجلون حالياً.';
        grid.append(message);
    }
}

function renderAvatar(element, teacher) {
    const words = teacher.full_name.trim().replace(/^(?:الأستاذة?|أستاذة?|أ\.)\s+/, '').split(/\s+/);
    element.textContent = [words[0], ...words.slice(1).slice(-1)].map(word => word[0]).join(' ');
    if (teacher.avatar) {
        const photo = new Image();
        photo.alt = '';
        photo.loading = 'lazy';
        photo.addEventListener('error', () => photo.remove());
        photo.src = teacher.avatar;
        element.append(photo);
    }
}

function teacherCard(teacher) {
    // Cached pages from before the template was introduced still need profile access.
    const card = template?.content.firstElementChild.cloneNode(true) || document.createElement('button');
    const action = card.querySelector('.btn-view-profile') || card;
    if (template) {
        renderAvatar(card.querySelector('.teacher-avatar'), teacher);
        card.querySelector('.teacher-name').textContent = teacher.full_name;
        card.querySelector('.teacher-subject').textContent = teacher.subject_name?.trim() || '';
        const specialty = teacher.specialty?.replace(/^مؤسسة Kawkab Al Ouloum\s*-?\s*/i, '').trim();
        card.querySelector('.teacher-specialty').textContent = specialty || '';
        card.querySelector('.teacher-bio').textContent = teacher.bio?.trim() || '';
    } else {
        card.className = 'teacher-card';
        card.textContent = [teacher.full_name, teacher.subject_name].filter(Boolean).join(' – ');
    }
    action.setAttribute('aria-label', 'عرض الملف الشخصي: ' + teacher.full_name);
    action.addEventListener('click', () => {
        returnButton = action;
        showProfileView(teacher.id);
    });
    return card;
}

// Mobile menu setup
function setupMobileMenu() {
    const menuToggle = document.getElementById('menuToggle');
    const navMenu = document.getElementById('navMenu');
    
    if (menuToggle && navMenu) {
        menuToggle.addEventListener('click', () => {
            navMenu.classList.toggle('active');
        });
    }
}

const tabs = [...document.querySelectorAll('.profile-tab-btn')];
const panels = [...document.querySelectorAll('.profile-content')];
let profileRequest;
let returnScroll;

function switchTab(tabName) {
    tabs.forEach((button, index) => {
        const panel = panels[index];
        const selected = panel.id === 'tab-' + tabName;
        panel.hidden = !selected;
        panel.classList.toggle('active', selected);
        button.classList.toggle('active', selected);
        button.setAttribute('aria-selected', selected);
        button.tabIndex = selected ? 0 : -1;
    });
}

tabs.forEach((button, index) => {
    // Older cached templates already bind switchTab inline.
    if (!button.hasAttribute('onclick')) {
        button.addEventListener('click', () => switchTab(panels[index].id.slice(4)));
    }
    button.addEventListener('keydown', event => {
        const target = {
            ArrowLeft: (index + 1) % tabs.length,
            ArrowRight: (index + tabs.length - 1) % tabs.length,
            Home: 0,
            End: tabs.length - 1
        }[event.key];
        if (target === undefined) return;
        event.preventDefault();
        tabs[target].click();
        tabs[target].focus();
    });
});

function formatDate(value) {
    const date = new Date(String(value || '').slice(0, 10) + 'T00:00:00');
    return Number.isNaN(date.valueOf()) ? '' : date.toLocaleDateString(window.schoolI18n?.locale || 'ar-MA', {
        day: 'numeric', month: 'long', year: 'numeric'
    });
}

function makeElement(tag, text, className) {
    const element = document.createElement(tag);
    if (text) element.textContent = text;
    if (className) element.className = className;
    return element;
}

function contactDetail(id, value, url) {
    const field = document.getElementById(id);
    if (!value || !url) {
        field.textContent = value || '—';
        return;
    }
    const link = makeElement('a', value);
    link.href = url;
    field.replaceChildren(link);
}

function showProfileView(teacherId) {
    const teacher = allTeachers.find(t => t.id === teacherId);
    if (!teacher) return;
    currentTeacherId = teacherId;
    returnScroll = window.scrollY;

    document.getElementById('profileName').textContent = teacher.full_name;
    document.getElementById('profileSubject').textContent = teacher.subject_name?.trim() || '';
    document.getElementById('profileSpecialty').textContent =
        teacher.specialty?.replace(/^مؤسسة Kawkab Al Ouloum\s*-?\s*/i, '').trim() || '';
    const bio = document.getElementById('profileBio');
    if (bio) bio.textContent = teacher.bio?.trim() || '';
    document.querySelector('.profile-rating-section')?.setAttribute('hidden', '');
    renderAvatar(document.getElementById('profileAvatar'), teacher);

    const phone = teacher.phone?.trim();
    const digits = phone?.replace(/\D/g, '').replace(/^00/, '').replace(/^0(\d{9})$/, '212$1');
    const tel = digits ? 'tel:' + (phone.startsWith('+') ? '+' : '') + phone.replace(/\D/g, '') : '';
    const email = teacher.email?.trim();
    const contact = document.getElementById('contactBtn');
    const whatsapp = document.getElementById('whatsappBtn');
    contact.href = tel;
    whatsapp.href = 'https://wa.me/' + digits;
    contact.parentElement.hidden = !digits;
    contactDetail('infoEmail', email, email ? 'mailto:' + encodeURIComponent(email).replace('%40', '@') : '');
    contactDetail('infoPhone', phone, tel);
    document.getElementById('infoSubject').textContent = teacher.subject_name || '—';
    document.getElementById('infoDate').textContent = formatDate(teacher.created_at) || '—';

    switchTab('info');
    document.getElementById('listView').style.display = 'none';
    document.getElementById('profileView').style.display = 'block';
    const back = document.getElementById('backToListBtn');
    back.classList.add('visible');
    window.scrollTo({top: 0, behavior: 'instant'});
    back.focus({preventScroll: true});

    profileRequest?.abort();
    profileRequest = new AbortController();
    Object.keys(profileSections).forEach(action => loadProfileSection(action, profileRequest.signal));
}

function showListView() {
    profileRequest?.abort();
    currentTeacherId = null;
    document.getElementById('listView').style.display = 'block';
    document.getElementById('profileView').style.display = 'none';
    document.getElementById('backToListBtn').classList.remove('visible');
    window.scrollTo({top: returnScroll, behavior: 'instant'});
    returnButton?.focus({preventScroll: true});
}

function timetableRow(item) {
    const days = ['', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت', 'الأحد'];
    const row = makeElement('tr');
    const time = [item.start_time, item.end_time].map(v => v?.slice(0, 5) || '—').join(' – ');
    const fields = [days[item.day_of_week], time, item.class_name, item.subject_name, item.room];
    fields.forEach((value, index) => {
        const cell = makeElement('td', value || '—');
        cell.dataset.label = document.querySelectorAll('.timetable-table th')[index].textContent;
        const text = makeElement('bdi', cell.textContent);
        if (index === 1) text.dir = 'ltr';
        cell.replaceChildren(text);
        row.append(cell);
    });
    return row;
}

function postCard(post, action) {
    const homework = action === 'homework';
    const card = makeElement('article', '', homework ? 'homework-card' : 'announcement-card');
    const meta = homework
        ? [post.class_name, post.subject, post.due_date && 'آخر أجل للتسليم: ' + formatDate(post.due_date)]
        : [post.type === 'urgent' ? 'إعلان هام' : 'إعلان', formatDate(post.created_at)];
    if (post.type === 'urgent') card.classList.add('urgent');
    card.append(makeElement('p', meta.filter(Boolean).join('  ·  '), 'post-meta'),
        makeElement('h2', post.title), makeElement('p', homework ? post.description : post.content));
    const path = post.file_path || post.attachment_url;
    if (path) {
        try {
            const url = new URL(path, document.baseURI);
            if (['http:', 'https:'].includes(url.protocol)) {
                const link = makeElement('a', 'تحميل المرفق', 'homework-file');
                link.href = url.href;
                link.target = '_blank';
                link.rel = 'noopener noreferrer';
                card.append(link);
            }
        } catch {
            // Keep the post readable if the attachment URL is malformed.
        }
    }
    return card;
}

const profileSections = {
    timetable: {id: 'profileTimetableBody', empty: 'لا توجد حصص مسجلة', render: timetableRow},
    homework: {id: 'profileHomeworkList', empty: 'لا توجد واجبات منشورة حالياً', render: postCard},
    announcements: {id: 'profileAnnouncementsList', empty: 'لا توجد إعلانات حالياً', render: postCard}
};

async function loadProfileSection(action, signal) {
    const {id, empty, render} = profileSections[action];
    const list = document.getElementById(id);
    const message = makeElement('p', 'جارٍ التحميل…', 'profile-status');
    if (action === 'timetable') {
        const row = makeElement('tr');
        const cell = makeElement('td');
        cell.colSpan = 5;
        cell.append(message);
        row.append(cell);
        list.replaceChildren(row);
    } else {
        list.replaceChildren(message);
    }
    try {
        const params = new URLSearchParams({action, teacher_id: currentTeacherId});
        const response = await fetch('backend/public_teachers.php?' + params, {signal});
        const result = await response.json();
        if (signal.aborted) return;
        const items = result.data?.[action];
        if (!result.success || !Array.isArray(items)) throw new Error('Invalid profile data');
        if (items.length) list.replaceChildren(...items.map(item => render(item, action)));
        else message.textContent = empty;
    } catch {
        if (signal.aborted) return;
        message.textContent = 'تعذّر تحميل البيانات. ';
        const retry = makeElement('button', 'إعادة المحاولة');
        retry.type = 'button';
        retry.addEventListener('click', () => loadProfileSection(action, signal));
        message.append(retry);
    }
}
