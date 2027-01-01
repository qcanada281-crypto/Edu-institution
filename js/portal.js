/**
 * Student/Parent Portal - KAWKAB AL OULOU
 * DB-backed portal login and dashboard rendering.
 */

const PORTAL_SESSION_KEY = "portalSessionData";
const PORTAL_AUTH_ENDPOINT = "backend/portal_auth.php";

let currentSession = null;
let currentSemester = "S1";
let loadingRecords = null;

document.addEventListener("DOMContentLoaded", () => {
    setupLoginForm();
    document.getElementById("refreshRecords").onclick = refreshRecords;
    document.addEventListener("visibilitychange", () => {
        if (!document.hidden) void refreshRecords();
    });
    setInterval(() => {
        if (!document.hidden) void refreshRecords();
    }, 60000);
    void restoreSession();
});

function setupLoginForm() {
    const form = document.getElementById("loginForm");
    const reader = document.getElementById("portalReader");
    const roles = document.querySelectorAll("#loginForm [data-reader]");
    const phone = document.getElementById("guardianPhone");
    const syncReader = () => {
        phone.required = reader.value === "parent";
        phone.parentElement.hidden = !phone.required;
        roles.forEach(button => button.setAttribute("aria-pressed", String(button.dataset.reader === reader.value)));
    };
    roles.forEach(button => button.addEventListener("click", () => {
        reader.value = button.dataset.reader;
        syncReader();
        clearLoginFeedback();
    }));
    reader.addEventListener("change", syncReader);
    form.addEventListener("reset", () => queueMicrotask(syncReader));
    syncReader();
    if (!form) {
        return;
    }

    form.addEventListener("submit", async (event) => {
        event.preventDefault();

        const studentCodeInput = document.getElementById("studentCode");
        const birthDateInput = document.getElementById("birthDate");
        const submitButton = form.querySelector("button[type='submit']");

        const studentCode = String(studentCodeInput ? studentCodeInput.value : "").trim().toUpperCase();
        const birthDate = String(birthDateInput ? birthDateInput.value : "").trim();

        if (studentCode === "" || birthDate === "") {
            setLoginFeedback("مرجو إدخال كود الطالب وتاريخ الازدياد.", "error");
            return;
        }

        const initialButtonHtml = submitButton ? submitButton.innerHTML : "";
        if (submitButton) {
            submitButton.disabled = true;
            submitButton.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Chargement...';
        }

        clearLoginFeedback();

        const formData = new FormData();
        formData.append("student_code", studentCode);
        formData.append("birth_date", birthDate);
        formData.append("reader", reader.value);
        if (phone.required) formData.append("guardian_phone", phone.value);

        try {
            const response = await fetch(PORTAL_AUTH_ENDPOINT, {
                method: "POST",
                body: formData,
                headers: {
                    "X-Requested-With": "XMLHttpRequest",
                },
            });

            const payload = await response.json();
            if (!payload.success) {
                setLoginFeedback(payload.message || "Echec de connexion.", "error");
                return;
            }

            currentSession = payload.data || null;
            if (!currentSession || !currentSession.student) {
                setLoginFeedback("Reponse serveur invalide.", "error");
                return;
            }

            rememberPortalToken();
            setLoginFeedback("Connexion reussie.", "success");
            showDashboard();
        } catch (error) {
            console.error("Portal login error:", error);
            setLoginFeedback("Connexion indisponible. Veuillez réessayer.", "error");
        } finally {
            if (submitButton) {
                submitButton.disabled = false;
                submitButton.innerHTML = initialButtonHtml;
            }
        }
    });
}

function rememberPortalToken() {
    sessionStorage.setItem(PORTAL_SESSION_KEY, JSON.stringify({token: currentSession.token}));
}

async function fetchRecords(token) {
    const response = await fetch(PORTAL_AUTH_ENDPOINT, {
        method: "POST",
        cache: "no-store",
        headers: {"X-Portal-Token": token, "X-Requested-With": "XMLHttpRequest"},
        body: new URLSearchParams({action: "records"})
    });
    if (response.status === 401) return null;
    const {success, data} = await response.json();
    if (!success || !data?.student || data.token !== token || !Array.isArray(data.semesters)
        || !data.grades_by_semester || !Array.isArray(data.attendance?.records)) {
        throw new Error("Records unavailable");
    }
    return data;
}

function showSyncTime() {
    document.getElementById("recordStatus").textContent = "Mis à jour à " +
        new Date().toLocaleTimeString(window.schoolI18n?.locale || "fr-FR", {hour: "2-digit", minute: "2-digit"});
}

async function refreshRecords() {
    const session = currentSession;
    if (!session || loadingRecords === session) return;
    const button = document.getElementById("refreshRecords");
    loadingRecords = session;
    button.disabled = true;
    try {
        const data = await fetchRecords(session.token);
        if (session !== currentSession) return;
        if (!data) {
            logout();
            setLoginFeedback("Session expirée. Veuillez vous reconnecter.", "error");
            return;
        }
        const changed = JSON.stringify(session) !== JSON.stringify(data);
        if (changed) {
            Object.assign(session, data);
            fillStudentHeader();
            setupSemesterSelector(currentSemester);
            loadGrades();
            loadAttendance();
            loadStats();
        }
        showSyncTime();
    } catch {
        if (session === currentSession) {
            document.getElementById("recordStatus").textContent = "Actualisation impossible. Données précédentes affichées.";
        }
    } finally {
        if (loadingRecords === session) {
            loadingRecords = null;
            button.disabled = false;
        }
    }
}

async function restoreSession() {
    const serialized = sessionStorage.getItem(PORTAL_SESSION_KEY);
    if (!serialized) {
        return;
    }

    try {
        const parsed = JSON.parse(serialized);
        const data = parsed?.token && await fetchRecords(parsed.token);
        if (currentSession) return;
        if (!data) {
            sessionStorage.removeItem(PORTAL_SESSION_KEY);
            return;
        }

        currentSession = data;
        rememberPortalToken();
        showDashboard();
    } catch (error) {
        console.error("Restore session error:", error);
        if (!currentSession) setLoginFeedback("Données indisponibles. Actualisez la page ou reconnectez-vous.", "error");
    }
}

function showDashboard() {
    if (!currentSession || !currentSession.student) {
        return;
    }

    const loginSection = document.getElementById("loginSection");
    const dashboardSection = document.getElementById("dashboardSection");

    if (loginSection) {
        loginSection.style.display = "none";
    }

    if (dashboardSection) {
        dashboardSection.style.display = "block";
    }

    fillStudentHeader();
    portalAlerts.start(currentSession);
    showSyncTime();
    setupSemesterSelector();
    void loadGrades();
    void loadAttendance();
    void loadStats();
    void loadAnnouncements();
}

function fillStudentHeader() {
    const nameElement = document.getElementById("displayStudentName");
    const classElement = document.getElementById("displayStudentClass");
    const student = currentSession ? currentSession.student : null;

    if (nameElement) {
        nameElement.textContent = student && student.full_name ? student.full_name : "-";
    }

    if (classElement) {
        classElement.textContent = student && student.class_name ? student.class_name : "-";
    }
    const parent = currentSession.reader === "parent";
    const name = document.createElement("bdi");
    name.textContent = student.full_name || "—";
    document.getElementById("portalRole").textContent = parent ? "Espace parent" : "Espace élève";
    document.getElementById("greeting").replaceChildren(parent ? "Suivi de " : "Bonjour, ", name);
    document.getElementById("journalClass").textContent = "Classe " + (student.class_name || "—");
    const today = new Date();
    document.getElementById("journalDate").textContent = today.toLocaleDateString(window.schoolI18n?.locale || "fr-FR", {
        weekday: "long", day: "numeric", month: "long", year: "numeric"
    });
}

function setupSemesterSelector(preferred = "S1") {
    const select = document.getElementById("semesterSelect");
    if (!select) {
        return;
    }

    const semesters = Array.isArray(currentSession ? currentSession.semesters : null)
        ? currentSession.semesters
        : [];

    select.innerHTML = "";

    if (semesters.length === 0) {
        select.innerHTML = '<option value="S1">Semestre 1</option>';
        currentSemester = "S1";
        select.disabled = true;
        return;
    }

    const optionsHtml = semesters
        .map((semester) => `<option value="${escapeHtml(semester)}">${escapeHtml(semester).replace(/^S(\d+)$/, "Semestre $1")}</option>`)
        .join("");
    select.innerHTML = optionsHtml;
    select.disabled = false;

    currentSemester = semesters.includes(preferred) ? preferred : semesters[0];
    select.value = currentSemester;

    select.onchange = () => {
        currentSemester = select.value;
        loadGrades();
        loadStats();
    };
}

function loadGrades() {
    const tbody = document.getElementById("gradesBody");
    if (!tbody || !currentSession) {
        return;
    }

    const gradesBySemester = currentSession.grades_by_semester || {};
    const grades = Array.isArray(gradesBySemester[currentSemester])
        ? gradesBySemester[currentSemester]
        : [];

    if (grades.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="text-center">
            <div class="empty-symbol"><svg class="portal-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H5V3Zm8 0v5h5M9 12h6m-6 4h4"/></svg></div>
            Aucune note pour ce semestre
        </td></tr>`;
        return;
    }

    const html = grades
        .map((grade) => {
            const avg = Number.parseFloat(String(grade.average || 0));
            let averageClass = "grade-good";
            if (avg < 10) {
                averageClass = "grade-bad";
            } else if (avg < 12) {
                averageClass = "grade-medium";
            }

            return `
                <tr>
                    <td>${escapeHtml(grade.subject_name || "-")}</td>
                    <td>${escapeHtml(String(grade.continuous_score ?? "-"))}</td>
                    <td>${escapeHtml(String(grade.exam_score ?? "-"))}</td>
                    <td>${escapeHtml(String(grade.coefficient ?? "-"))}</td>
                    <td><span class="${averageClass}">${escapeHtml(String(grade.average ?? "-"))}</span></td>
                </tr>
            `;
        })
        .join("");

    tbody.innerHTML = html;
}

function loadAttendance() {
    const tbody = document.getElementById("attendanceBody");
    if (!tbody || !currentSession) {
        return;
    }

    const attendance = currentSession.attendance || {};
    const records = Array.isArray(attendance.records) ? attendance.records : [];

    if (records.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" class="text-center">
            <div class="empty-symbol"><svg class="portal-icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM8 12l3 3 5-6"/></svg></div>
            Aucune absence enregistrée
        </td></tr>`;
        return;
    }

    const html = records
        .map((record) => {
            const justified = Boolean(record.justified);

            return `
                <tr>
                    <td>${escapeHtml(formatDate(record.absence_date || ""))}</td>
                    <td>${escapeHtml(record.session_label || "-")}${record.absence_subject ? `<br><small dir="auto">${escapeHtml(record.absence_subject)}</small>` : ""}</td>
                    <td>${justified ? '<span class="badge-success">Oui</span>' : '<span class="badge-danger">Non</span>'}</td>
                    <td translate="no">${escapeHtml(record.notes || "-")}</td>
                </tr>
            `;
        })
        .join("");

    tbody.innerHTML = html;
}

function loadStats() {
    if (!currentSession) {
        return;
    }

    const gradeValue = document.getElementById("averageGrade");
    const attendanceRateValue = document.getElementById("attendanceRate");
    const totalAbsencesValue = document.getElementById("totalAbsences");
    const levelValue = document.getElementById("studentLevel");

    const semesterGrades = Array.isArray((currentSession.grades_by_semester || {})[currentSemester])
        ? (currentSession.grades_by_semester || {})[currentSemester]
        : [];

    let semesterAverage = "—";
    if (semesterGrades.length > 0) {
        let weighted = 0;
        let coefficients = 0;

        semesterGrades.forEach((grade) => {
            const avg = Number.parseFloat(String(grade.average || 0));
            const coef = Number.parseFloat(String(grade.coefficient || 1));
            weighted += (avg * coef);
            coefficients += coef;
        });

        if (coefficients > 0) {
            semesterAverage = window.schoolI18n?.number(weighted / coefficients, {
                minimumFractionDigits: 2, maximumFractionDigits: 2
            }) ?? (weighted / coefficients).toFixed(2);
        }
    }

    const attendanceStats = currentSession.attendance && currentSession.attendance.stats
        ? currentSession.attendance.stats
        : {};

    const attendanceRate = Number(attendanceStats.attendance_rate || 0);
    const totalAbsences = Number(attendanceStats.total_absences || 0);
    const level = currentSession.student && currentSession.student.level ? currentSession.student.level : "--";

    if (gradeValue) {
        gradeValue.textContent = semesterAverage;
    }
    if (attendanceRateValue) {
        attendanceRateValue.textContent = window.schoolI18n?.number(attendanceRate / 100, {style:"percent",maximumFractionDigits:2}) ?? `${attendanceRate}%`;
        document.getElementById("presenceRing").style.setProperty("--presence", `${Math.min(100,Math.max(0,attendanceRate))}%`);
    }
    if (totalAbsencesValue) {
        totalAbsencesValue.textContent = window.schoolI18n?.number(totalAbsences) ?? String(totalAbsences);
    }
    if (levelValue) {
        levelValue.textContent = level;
    }
}

function logout() {
    void portalAlerts.stop();
    loadingRecords = null;
    document.getElementById("refreshRecords").disabled = false;
    currentSession = null;
    currentSemester = "S1";
    sessionStorage.removeItem(PORTAL_SESSION_KEY);

    const loginSection = document.getElementById("loginSection");
    const dashboardSection = document.getElementById("dashboardSection");
    const form = document.getElementById("loginForm");

    if (loginSection) {
        loginSection.style.display = "flex";
    }
    if (dashboardSection) {
        dashboardSection.style.display = "none";
        for (const id of [
            "displayStudentName", "displayStudentClass", "portalRole", "greeting",
            "journalClass", "journalDate", "averageGrade", "attendanceRate", "totalAbsences",
            "studentLevel", "recordStatus", "semesterSelect", "gradesBody", "attendanceBody",
            "announcementsList", "noticeStrip", "noticeStatus", "noticeFeed"
        ]) {
            document.getElementById(id)?.replaceChildren();
        }
        document.getElementById("presenceRing")?.style.removeProperty("--presence");
    }
    if (form) {
        form.reset();
    }

    clearLoginFeedback();
}

function setLoginFeedback(message, type) {
    const feedback = document.getElementById("loginFeedback");
    if (!feedback) {
        return;
    }

    feedback.className = `login-feedback ${type}`;
    feedback.textContent = message;
}

function clearLoginFeedback() {
    const feedback = document.getElementById("loginFeedback");
    if (!feedback) {
        return;
    }

    feedback.className = "login-feedback";
    feedback.textContent = "";
}

function formatDate(dateString) {
    if (!dateString) {
        return "-";
    }

    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) {
        return dateString;
    }

    return date.toLocaleDateString(window.schoolI18n?.locale || "fr-FR", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    });
}

function escapeHtml(value) {
    const safeValue = value === null || value === undefined ? "" : value;
    return String(safeValue)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#39;");
}

async function loadAnnouncements() {
    const container = document.getElementById("announcementsList");
    const session = currentSession;
    if (!container || !session) return;
    container.innerHTML = '<p class="text-center">Chargement des annonces…</p>';
    try {
        const response = await fetch("backend/portal_announcements.php", {
            headers: { "X-Portal-Token": session.token }
        });
        if (session !== currentSession) return;
        if (response.status === 401) {
            logout();
            setLoginFeedback("Session expirée. Veuillez vous reconnecter.", "error");
            return;
        }
        const result = await response.json();
        if (session !== currentSession) return;
        if (!result.success) throw new Error("Announcements unavailable");
        const announcements = result.data.announcements;
        container.innerHTML = announcements.length
            ? announcements.map(renderAnnouncement).join("")
            : '<p class="text-center">Aucune annonce pour le moment.</p>';
    } catch {
        if (session !== currentSession) return;
        container.innerHTML = '<p class="text-center">Annonces indisponibles. <button type="button">Réessayer</button></p>';
        container.querySelector("button").onclick = loadAnnouncements;
    }
}

function renderAnnouncement(announcement) {
    const urgent = announcement.type === "urgent";
    const path = announcement.file_path || announcement.attachment_url || "";
    const attachmentUrl = /^(?:\.\.\/)?uploads\/[\w./-]+$/.test(path) ? escapeHtml(path) : "";
    const links = attachmentUrl ? `
        <a href="${attachmentUrl}" target="_blank" rel="noopener noreferrer">Voir la pièce jointe</a>
        <a href="${attachmentUrl}" download>Télécharger</a>` : "";
    return `
        <article class="announcement-item ${urgent ? "urgent" : ""}">
            <header>
                <strong>${urgent ? "Urgent · " : ""}<bdi>${escapeHtml(announcement.title)}</bdi></strong>
                <time>${escapeHtml(formatDate(announcement.created_at))}</time>
            </header>
            <p translate="no" dir="auto">${escapeHtml(announcement.content)}</p>
            <footer><small><bdi>${escapeHtml(announcement.teacher_name)}</bdi></small>${links}</footer>
        </article>`;
}

window.addEventListener('school:language', () => {
    if (!currentSession?.student) return;
    fillStudentHeader();
    loadAttendance();
    loadStats();
});
