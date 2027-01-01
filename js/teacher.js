document.addEventListener("DOMContentLoaded", () => {
    console.log("DEBUG: teacher.js loaded - DOMContentLoaded");
    
    // Utility functions
    async function postForm(url, formData) {
        console.log("DEBUG: postForm called, URL:", url);
        const response = await fetch(url, {
            method: "POST",
            body: formData,
            credentials: "same-origin",
            headers: {
                "X-Requested-With": "XMLHttpRequest",
                Accept: "application/json",
            },
        });
        console.log("DEBUG: fetch response status:", response.status);

        let payload = null;
        try {
            payload = await response.json();
        } catch (error) {
            console.error("DEBUG: JSON parse error:", error);
            throw new Error("Invalid JSON response");
        }

        return {
            status: response.status,
            payload,
        };
    }

    function showFeedback(element, message, type = "success") {
        if (!element) return;
        element.textContent = message;
        element.className = `feedback ${type}`;
        element.style.display = "block";
        setTimeout(() => {
            element.style.display = "none";
            element.textContent = "";
            element.className = "feedback";
        }, 5000);
    }

    // Panels
    const loginPanel = document.getElementById("teacherLoginPanel");
    const registerPanel = document.getElementById("teacherRegisterPanel");
    const dashboardPanel = document.getElementById("teacherDashboard");
    console.log("DEBUG: Panels found:", { loginPanel: !!loginPanel, registerPanel: !!registerPanel, dashboardPanel: !!dashboardPanel });

    // Toggles
    const showRegisterBtn = document.getElementById("showRegisterBtn");
    const showLoginBtn = document.getElementById("showLoginBtn");

    if (showRegisterBtn) {
        showRegisterBtn.addEventListener("click", () => {
            loginPanel.style.display = "none";
            registerPanel.style.display = "block";
            registerPanel.querySelector("h1").focus();
        });
    }

    if (showLoginBtn) {
        showLoginBtn.addEventListener("click", () => {
            registerPanel.style.display = "none";
            loginPanel.style.display = "block";
            loginPanel.querySelector("h1").focus();
        });
    }

    // Password visibility toggles
    document.querySelectorAll(".password-toggle").forEach((btn) => {
        btn.addEventListener("click", (e) => {
            const targetId = btn.getAttribute("data-toggle-target");
            const input = document.getElementById(targetId);
            if (input) {
                const isPassword = input.type === "password";
                input.type = isPassword ? "text" : "password";
                btn.classList.toggle("is-visible", isPassword);
                btn.setAttribute("aria-pressed", isPassword ? "true" : "false");
                btn.setAttribute("aria-label", isPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور");
            }
        });
    });

    // Login Form
    const loginForm = document.getElementById("teacherLoginForm");
    const loginFeedback = document.getElementById("teacherLoginFeedback");

    if (loginForm) {
        loginForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            const submitBtn = loginForm.querySelector('button[type="submit"]');
            submitBtn.disabled = true;

            try {
                const formData = new FormData(loginForm);
                console.log("DEBUG: Sending login request...");
                const { payload, status } = await postForm(loginForm.action, formData);
                console.log("DEBUG: Response status:", status);

                if (!payload || !payload.success) {
                    console.log("DEBUG: Login failed - success is false");
                    showFeedback(loginFeedback, (payload && payload.message) ? payload.message : "فشل تسجيل الدخول.", "error");
                    return;
                }

                const user = payload.data && payload.data.user ? payload.data.user : null;
                if (!user) {
                    console.log("DEBUG: No user data in response");
                    showFeedback(loginFeedback, "تعذر تحميل بيانات الأستاذ.", "error");
                    return;
                }

                console.log("DEBUG: Login successful, switching panels...");
                console.log("DEBUG: loginPanel:", loginPanel);
                console.log("DEBUG: dashboardPanel:", dashboardPanel);
                showFeedback(loginFeedback, payload.message || "تم تسجيل الدخول بنجاح.", "success");
                loginPanel.style.display = "none";
                registerPanel.style.display = "none";
                dashboardPanel.style.display = "grid";
                console.log("DEBUG: dashboardPanel display after change:", dashboardPanel.style.display);
                document.body.classList.add("faculty-active");
                showTeacherIdentity(user);
                window.scrollTo({ top: 0, behavior: "instant" });
                void loadTeacherData();
                if (typeof portalAlerts !== "undefined") void portalAlerts.connectTeacher(user.id);
            } catch (error) {
                console.error("DEBUG: Error during login:", error);
                showFeedback(loginFeedback, error.message, "error");
            } finally {
                submitBtn.disabled = false;
            }
        });
    }

    // Register Form
    const registerForm = document.getElementById("teacherRegisterForm");
    const registerFeedback = document.getElementById("teacherRegisterFeedback");

    if (registerForm) {
        registerForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            const code = document.getElementById("reg_code").value;
            const codeConfirm = document.getElementById("reg_code_confirm").value;
            
            if (code !== codeConfirm) {
                showFeedback(registerFeedback, "كلمتا السر غير متطابقتين.", "error");
                return;
            }

            const submitBtn = registerForm.querySelector('button[type="submit"]');
            submitBtn.disabled = true;

            try {
                const formData = new FormData(registerForm);
                const { payload } = await postForm(registerForm.action, formData);

                if (!payload || !payload.success) {
                    showFeedback(registerFeedback, (payload && payload.message) ? payload.message : "فشل إرسال الطلب.", "error");
                    return;
                }

                showFeedback(registerFeedback, payload.message || "تم إرسال الطلب بنجاح.", "success");
                    registerForm.reset();
                    setTimeout(() => {
                        registerPanel.style.display = "none";
                        loginPanel.style.display = "block";
                    }, 2000);
            } catch (error) {
                showFeedback(registerFeedback, error.message, "error");
            } finally {
                submitBtn.disabled = false;
            }
        });
    }

    // Logout
    const logoutBtn = document.getElementById("teacherLogoutBtn");
    if (logoutBtn) {
        logoutBtn.addEventListener("click", async () => {
            if (typeof portalAlerts !== "undefined" && await portalAlerts.stop()) {
                window.location.reload();
                return;
            }
            const formData = new FormData();
            formData.append("action", "logout");
            try {
                await postForm("backend/teacher_auth.php", formData);
            } catch(e) {}
            window.location.reload();
        });
    }

    // Tab switching
    const tabBtns = document.querySelectorAll(".tab-btn");
    const tabPanels = document.querySelectorAll(".tab-panel");

    tabBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            tabBtns.forEach(b => {
                b.classList.remove("is-active");
                b.setAttribute("aria-pressed", "false");
            });
            btn.setAttribute("aria-pressed", "true");
            tabPanels.forEach(p => {
                p.classList.remove("is-active");
                p.hidden = true;
            });

            btn.classList.add("is-active");
            const targetId = btn.getAttribute("data-tab-target");
            const targetPanel = document.getElementById(targetId);
            if (targetPanel) {
                targetPanel.classList.add("is-active");
                targetPanel.hidden = false;
            }
        });
    });

    // Profile update
    const profileForm = document.getElementById("teacherProfileForm");
    if (profileForm) {
        profileForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            const feedback = document.getElementById("teacherProfileFeedback");
            const formData = new FormData(profileForm);
            formData.append("action", "update");
            
            try {
                const { payload } = await postForm(profileForm.action, formData);
                if (payload?.success) showTeacherIdentity(payload.data?.teacher || Object.fromEntries(formData));
                showFeedback(feedback, (payload && payload.message) ? payload.message : "تعذر حفظ المعلومات.", payload && payload.success ? "success" : "error");
            } catch (error) {
                showFeedback(feedback, error.message, "error");
            }
        });
    }

    // Code update
    const codeForm = document.getElementById("teacherCodeForm");
    if (codeForm) {
        codeForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            const feedback = document.getElementById("teacherCodeFeedback");
            const formData = new FormData(codeForm);
            formData.append("action", "change_code");
            
            try {
                const { payload } = await postForm(codeForm.action, formData);
                const ok = payload && payload.success;
                showFeedback(feedback, (payload && payload.message) ? payload.message : "تعذر تغيير الكود.", ok ? "success" : "error");
                if (ok) codeForm.reset();
            } catch (error) {
                showFeedback(feedback, error.message, "error");
            }
        });
    }

    // Timetable additions
    const timetableForm = document.getElementById("teacherTimetableForm");
    if (timetableForm) {
        timetableForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            const feedback = document.getElementById("teacherTimetableFeedback");
            const formData = new FormData(timetableForm);
            formData.append("action", "save");
            
            try {
                const { payload } = await postForm(timetableForm.action, formData);
                const ok = payload && payload.success;
                showFeedback(feedback, (payload && payload.message) ? payload.message : "تعذر إضافة الحصة.", ok ? "success" : "error");
                if (ok) {
                    timetableForm.reset();
                    void loadTeacherTimetable();
                }
            } catch (error) {
                showFeedback(feedback, error.message, "error");
            }
        });
    }

    let currentTeacher = {};
    function showTeacherIdentity(changes) {
        currentTeacher = { ...currentTeacher, ...changes };
        const name = (currentTeacher.full_name || "").trim();
        document.querySelector("#teacherHeaderName bdi").textContent = name;
        const subject = (currentTeacher.subject_name || "").trim();
        const specialty = (currentTeacher.specialty || "").trim();
        const subjectLabel = document.getElementById("teacherHeaderSubject");
        const specialtyLabel = document.getElementById("teacherHeaderSpecialty");
        subjectLabel.textContent = subject;
        subjectLabel.hidden = !subject;
        specialtyLabel.textContent = specialty;
        specialtyLabel.hidden = !specialty || specialty === subject;

        const avatar = document.getElementById("teacherAvatarDisplay");
        const initials = name.split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join(" ").toUpperCase();
        avatar.textContent = initials;
        if (currentTeacher.avatar) {
            const image = new Image();
            image.alt = "";
            image.onerror = () => {
                if (avatar.contains(image)) avatar.textContent = initials;
            };
            image.src = currentTeacher.avatar;
            avatar.replaceChildren(image);
            return image;
        }
    }

    async function loadTeacherData() {
        const formData = new FormData();
        formData.append("action", "get");
        const feedback = document.getElementById("teacherProfileFeedback");
        try {
            const { payload } = await postForm("backend/teacher_profile.php", formData);
            const teacher = payload?.data?.teacher;
            if (!payload?.success || !teacher) throw new Error(payload?.message || "تعذر تحميل معلومات الأستاذ.");
            showTeacherIdentity(teacher);
            document.getElementById("teacher_full_name").value = teacher.full_name || "";
            document.getElementById("teacher_phone").value = teacher.phone || "";
            document.getElementById("teacher_bio").value = teacher.bio || "";
            const subject = document.getElementById("teacher_subject_name");
            if (teacher.subject_name && !Array.from(subject.options).some(o => o.value === teacher.subject_name)) {
                subject.add(new Option(teacher.subject_name, teacher.subject_name));
            }
            subject.value = teacher.subject_name || "";
        } catch (error) {
            showFeedback(feedback, error.message, "error");
        }
        void loadTeacherTimetable();
        void loadTeacherAbsences();
        void loadTeacherHomework();
        void loadTeacherLessons();
        void loadTeacherAnnouncements();
    }

    async function loadTeacherTimetable() {
        const formData = new FormData();
        formData.append("action", "list");
        const tbody = document.getElementById("teacherTimetableTableBody");
        
        try {
            const { payload } = await postForm("backend/teacher_timetable.php", formData);
            const items = payload && payload.data && Array.isArray(payload.data.items) ? payload.data.items : [];
            if (payload && payload.success) {
                renderTimetable(items);
            }
        } catch (e) {
            if(tbody) tbody.innerHTML = `<tr><td colspan="7">خطأ في جلب الجدول</td></tr>`;
        }
    }

    function getDayName(num) {
        const days = {
            1: "الإثنين", 2: "الثلاثاء", 3: "الأربعاء",
            4: "الخميس", 5: "الجمعة", 6: "السبت", 7: "الأحد"
        };
        return days[num] || String(num);
    }

    function renderTimetable(items) {
        const tbody = document.getElementById("teacherTimetableTableBody");
        if (!tbody) return;
        
        if (items.length === 0) {
            tbody.innerHTML = `<tr><td colspan="7" class="text-center">لا توجد حصص مسجلة حاليا.</td></tr>`;
            return;
        }

        tbody.innerHTML = "";
        items.forEach(item => {
            const tr = document.createElement("tr");
            tr.innerHTML = `
                <td><strong>${getDayName(item.day_of_week)}</strong></td>
                <td style="direction:ltr; text-align:right;">${item.start_time.substring(0,5)} - ${item.end_time.substring(0,5)}</td>
                <td><span class="chip">${item.class_name}</span></td>
                <td>${item.subject_name}</td>
                <td>${item.room || "-"}</td>
                <td translate="no">${item.notes || "-"}</td>
                <td>
                    <button class="btn btn-danger btn-small delete-tt-btn" data-id="${item.id}" title="حذف">
                        <i class="fa-solid fa-trash"></i>
                    </button>
                </td>
            `;
            tbody.appendChild(tr);
        });

        tbody.querySelectorAll(".delete-tt-btn").forEach(btn => {
            btn.addEventListener("click", async (e) => {
                if (!schoolI18n.confirm("هل أنت متأكد من حذف هذه الحصة؟")) return;
                const id = e.currentTarget.getAttribute("data-id");
                const formData = new FormData();
                formData.append("action", "delete");
                formData.append("id", id);
                
                try {
                    const { payload } = await postForm("backend/teacher_timetable.php", formData);
                    if (payload && payload.success) {
                        void loadTeacherTimetable();
                    } else {
                        schoolI18n.alert((payload && payload.message) ? payload.message : "تعذر حذف الحصة.");
                    }
                } catch(err) {
                    schoolI18n.alert(err.message);
                }
            });
        });
    }

    // Avatar Upload
    const avatarUpload = document.getElementById("avatarUpload");
    if (avatarUpload) {
        avatarUpload.addEventListener("change", async (e) => {
            const file = e.target.files[0];
            if (!file) return;
            
            const formData = new FormData();
            formData.append("action", "upload_avatar");
            formData.append("avatar", file);
            const status = document.getElementById("facultyAvatarStatus");
            avatarUpload.disabled = true;
            try {
                const { payload } = await postForm("backend/teacher_profile.php", formData);
                if (!payload?.success || !payload.data?.avatar_url) {
                    throw new Error(payload?.message || "تعذر رفع الصورة.");
                }
                const photo = showTeacherIdentity({ avatar: payload.data.avatar_url });
                try {
                    await photo.decode();
                } catch {
                    throw new Error("تم حفظ الصورة، لكن تعذّر عرضها. أعد تحميل الصفحة.");
                }
                showFeedback(status, "تم تحديث الصورة الشخصية.");
            } catch (error) {
                showFeedback(status, error.message, "error");
            } finally {
                avatarUpload.value = "";
                avatarUpload.disabled = false;
            }
        });
    }

    // Absence Form
    const absenceForm = document.getElementById("teacherAbsenceForm");
    if (absenceForm) {
        absenceForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            const feedback = document.getElementById("teacherAbsenceFeedback");
            const formData = new FormData(absenceForm);
            formData.append("action", "submit");
            
            try {
                const { payload } = await postForm("backend/teacher_absence.php", formData);
                const ok = payload && payload.success;
                showFeedback(feedback, (payload && payload.message) ? payload.message : "تعذر إرسال الإشعار.", ok ? "success" : "error");
                if (ok) {
                    absenceForm.reset();
                    void loadTeacherAbsences();
                }
            } catch (error) {
                showFeedback(feedback, error.message, "error");
            }
        });
    }

    // Load Teacher Absences
    async function loadTeacherAbsences() {
        const tbody = document.getElementById("teacherAbsenceTableBody");
        if (!tbody) return;
        
        const formData = new FormData();
        formData.append("action", "list");
        
        try {
            const { payload } = await postForm("backend/teacher_absence.php", formData);
            const absences = payload && payload.data && payload.data.absences ? payload.data.absences : [];
            
            if (absences.length === 0) {
                tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;">لا توجد غيابات مسجلة</td></tr>`;
                return;
            }
            
            const tabBadge = document.getElementById("teacherAbsenceTabBadge");
            const alertsContainer = document.getElementById("teacherAbsenceAlerts");
            let answeredUrgentAbsences = [];
            
            tbody.innerHTML = absences.map(a => {
                const isAnsweredUrgent = a.is_urgent && a.status !== 'قيد المراجعة';
                if (isAnsweredUrgent) {
                    answeredUrgentAbsences.push(a);
                }
                
                const highlightStyle = isAnsweredUrgent 
                    ? 'style="background: #fff8f8; border-right: 4px solid #dc2626;"' 
                    : '';
                
                const responseBadge = isAnsweredUrgent
                    ? '<span style="background:#fee2e2; color:#dc2626; padding:0.15rem 0.5rem; border-radius:10px; font-size:0.75rem; font-weight:bold; margin-right:0.3rem;">🚨 رد عاجل</span>'
                    : '';
                
                return `
                <tr ${highlightStyle}>
                    <td>${a.absence_date}</td>
                    <td>
                        <span class="chip chip-primary">${a.type}</span>
                        ${a.is_urgent ? '<span style="background:#fee2e2; color:#dc2626; padding:0.15rem 0.5rem; border-radius:10px; font-size:0.75rem; font-weight:bold; margin-right:0.3rem;">🚨 عاجل</span>' : ''}
                    </td>
                    <td translate="no">${a.reason}</td>
                    <td>
                        <span class="chip ${a.status === 'مقبول' ? 'chip-success' : (a.status === 'مرفوض' ? 'chip-danger' : 'chip-warning')}">${a.status}</span>
                        ${responseBadge}
                    </td>
                    <td translate="no">${a.admin_notes || '-'}</td>
                </tr>
            `}).join('');
            
            if (tabBadge) {
                if (answeredUrgentAbsences.length > 0) {
                    tabBadge.textContent = `رد جديد (${answeredUrgentAbsences.length})`;
                    tabBadge.style.display = 'inline-block';
                } else {
                    tabBadge.style.display = 'none';
                }
            }
            
            if (alertsContainer) {
                if (answeredUrgentAbsences.length > 0) {
                    alertsContainer.innerHTML = answeredUrgentAbsences.map(a => `
                        <div class="feedback error" style="background:#fff5f5; color:#c53030; border:1px solid #feb2b2; border-radius:12px; padding:1rem; margin-bottom:0.75rem; display:flex; justify-content:space-between; align-items:center;">
                            <div>
                                <strong style="font-size:1.05rem;"><i class="fa-solid fa-triangle-exclamation"></i> إشعار عاجل من الإدارة:</strong>
                                <p style="margin:0.25rem 0 0 0; font-size:0.92rem; text-align:right;">
                                    تم البت في طلب غيابك العاجل ليوم <strong>${a.absence_date}</strong>. القرار: 
                                    <strong style="color:${a.status === 'مقبول' ? '#2f855a' : '#c53030'}">${a.status}</strong>.
                                    ${a.admin_notes ? `<br><strong>رد المدير:</strong> "${a.admin_notes}"` : ''}
                                </p>
                            </div>
                            <button onclick="this.parentElement.remove()" style="background:none; border:none; color:#c53030; cursor:pointer; font-size:1.1rem; margin-right: 1rem;"><i class="fa-solid fa-xmark"></i></button>
                        </div>
                    `).join('');
                } else {
                    alertsContainer.innerHTML = '';
                }
            }
        } catch (e) {
            tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;">خطأ في جلب البيانات</td></tr>`;
        }
    }

    // Homework Form
    const homeworkForm = document.getElementById("teacherHomeworkForm");
    if (homeworkForm) {
        homeworkForm.addEventListener("submit", async (e) => {
            e.preventDefault();
            const feedback = document.getElementById("teacherHomeworkFeedback");
            const formData = new FormData(homeworkForm);
            formData.append("action", "create");
            
            try {
                const { payload } = await postForm("backend/teacher_homework.php", formData);
                const ok = payload && payload.success;
                showFeedback(feedback, (payload && payload.message) ? payload.message : "تعذر نشر الواجب.", ok ? "success" : "error");
                if (ok) {
                    homeworkForm.reset();
                    void loadTeacherHomework();
                }
            } catch (error) {
                showFeedback(feedback, error.message, "error");
            }
        });
    }

    // Load Teacher Homework
    async function loadTeacherHomework() {
        const container = document.getElementById("homeworkList");
        if (!container) return;
        
        const formData = new FormData();
        formData.append("action", "list");
        
        try {
            const { payload } = await postForm("backend/teacher_homework.php", formData);
            const homework = payload && payload.data && payload.data.homework ? payload.data.homework : [];
            
            if (homework.length === 0) {
                container.innerHTML = `
                    <div style="padding: 2rem; text-align: center; color: #666;">
                        <i class="fa-solid fa-book-open" style="font-size: 3rem; margin-bottom: 1rem;"></i>
                        <p>لم تقم بنشر أي واجب بعد</p>
                    </div>`;
                return;
            }
            
            container.innerHTML = homework.map(hw => `
                <div class="homework-card" style="background: #f8f9fa; border-radius: 12px; padding: 1rem; margin-bottom: 1rem;">
                    <div style="display: flex; justify-content: space-between; align-items: start;">
                        <div>
                            <h4 style="margin: 0; color: #667eea;"><i class="fa-solid fa-book"></i> ${hw.title}</h4>
                            <p style="margin: 0.5rem 0; color: #666;">
                                <i class="fa-solid fa-users"></i> ${hw.class_name} | 
                                <i class="fa-solid fa-book-open"></i> ${hw.subject}
                            </p>
                            <p style="margin: 0.5rem 0; font-size: 0.9rem;">${hw.description}</p>
                        </div>
                        <div style="text-align: center;">
                            <div style="background: #ffc107; color: #333; padding: 0.3rem 0.8rem; border-radius: 15px; font-size: 0.85rem; font-weight: 600;">
                                <i class="fa-solid fa-clock"></i> ${hw.due_date}
                            </div>
                            ${hw.has_file ? `<a href="${hw.file_path}" target="_blank" style="display: block; margin-top: 0.5rem; color: #667eea;"><i class="fa-solid fa-download"></i> الملف</a>` : ''}
                        </div>
                    </div>
                </div>
            `).join('');
        } catch (e) {
            container.innerHTML = `<div style="padding: 2rem; text-align: center; color: #c0392b;">خطأ في جلب الواجبات</div>`;
        }
    }

     // Lessons functionality
     const lessonForm = document.getElementById("teacherLessonForm");
     if (lessonForm) {
         lessonForm.addEventListener("submit", async (e) => {
             e.preventDefault();
             const feedback = document.getElementById("teacherLessonFeedback");
             const formData = new FormData(lessonForm);
             formData.append("action", "create");
             
             try {
                 const { payload } = await postForm(lessonForm.action, formData);
                 const ok = payload && payload.success;
                 showFeedback(feedback, (payload && payload.message) ? payload.message : "تعذر نشر الدرس.", ok ? "success" : "error");
                 if (ok) {
                     lessonForm.reset();
                     void loadTeacherLessons();
                 }
             } catch (error) {
                 showFeedback(feedback, error.message, "error");
             }
         });
     }
     
     async function loadTeacherLessons() {
         const tbody = document.getElementById("teacherLessonsTableBody");
         if (!tbody) return;
         
         const formData = new FormData();
         formData.append("action", "list");
         
         try {
             const { payload } = await postForm("backend/teacher_lessons.php", formData);
             const lessons = payload && payload.data && payload.data.lessons ? payload.data.lessons : [];
             
             if (lessons.length === 0) {
                 tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;">لم تُنشر أي دروس بعد. استخدم النموذج أعلاه لنشر درس.</td></tr>`;
                 return;
             }
             
             tbody.innerHTML = lessons.map(lesson => `
                 <tr>
                     <td><strong translate="no">${lesson.title}</strong></td>
                     <td><span class="chip ${lesson.lesson_type === 'video' ? 'chip-primary' : (lesson.lesson_type === 'pdf' ? 'chip-success' : 'chip-warning')}">${
                         lesson.lesson_type === 'video' ? 'فيديو' : (lesson.lesson_type === 'pdf' ? 'PDF' : 'صورة')
                     }</span></td>
                     <td>${lesson.level || '-'}</td>
                     <td>${lesson.subject_name || '-'}</td>
                     <td>${lesson.created_at ? new Date(lesson.created_at).toLocaleDateString(window.schoolI18n?.locale || 'ar-MA') : '-'}</td>
                     <td>
                         <a href="${lesson.content_url}" target="_blank" class="btn btn-small btn-primary" title="عرض">
                             <i class="fa-solid fa-eye"></i>
                         </a>
                         <button class="btn btn-danger btn-small delete-lesson-btn" data-id="${lesson.id}" title="حذف">
                             <i class="fa-solid fa-trash"></i>
                         </button>
                     </td>
                 </tr>
             `).join('');
             
             tbody.querySelectorAll(".delete-lesson-btn").forEach(btn => {
                 btn.addEventListener("click", async (e) => {
                     if (!schoolI18n.confirm("هل أنت متأكد من حذف هذا الدرس؟")) return;
                     const id = e.currentTarget.getAttribute("data-id");
                     const deleteData = new FormData();
                     deleteData.append("action", "delete");
                     deleteData.append("lesson_id", id);
                     
                     try {
                         const { payload } = await postForm("backend/teacher_lessons.php", deleteData);
                         if (payload && payload.success) {
                             void loadTeacherLessons();
                         } else {
                             schoolI18n.alert((payload && payload.message) ? payload.message : "تعذر حذف الدرس.");
                         }
                     } catch(err) {
                         schoolI18n.alert(err.message);
                     }
                 });
             });
         } catch (e) {
             tbody.innerHTML = `<tr><td colspan="6" style="text-align:center;">خطأ في جلب البيانات</td></tr>`;
         }
     }

     // Announcements Form
     const announcementForm = document.getElementById("teacherAnnouncementForm");
     if (announcementForm) {
         announcementForm.addEventListener("submit", async (e) => {
             e.preventDefault();
             const feedback = document.getElementById("teacherAnnouncementFeedback");
             const formData = new FormData(announcementForm);
             formData.append("action", "create");
             
             try {
                 const { payload } = await postForm(announcementForm.action, formData);
                 const ok = payload && payload.success;
                 showFeedback(feedback, (payload && payload.message) ? payload.message : "تعذر نشر الإعلان.", ok ? "success" : "error");
                 if (ok) {
                     announcementForm.reset();
                     void loadTeacherAnnouncements();
                 }
             } catch (error) {
                 showFeedback(feedback, error.message, "error");
             }
         });
     }

     async function loadTeacherAnnouncements() {
         const tbody = document.getElementById("teacherAnnouncementsTableBody");
         if (!tbody) return;
         
         const formData = new FormData();
         formData.append("action", "list");
         
         try {
             const { payload } = await postForm("backend/teacher_announcements.php", formData);
             const announcements = payload && payload.data && payload.data.announcements ? payload.data.announcements : [];
             
             if (announcements.length === 0) {
                 tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;">لا توجد إعلانات منشورة بعد.</td></tr>`;
                 return;
             }
             
             tbody.innerHTML = announcements.map(ann => `
                 <tr>
                     <td><strong translate="no">${ann.title}</strong></td>
                     <td><span class="chip ${ann.type === 'urgent' ? 'chip-danger' : 'chip-primary'}">${ann.type === 'urgent' ? 'عاجل' : 'عادي'}</span></td>
                     <td>${ann.class_name || 'الجميع'}</td>
                     <td>${ann.created_at ? new Date(ann.created_at).toLocaleDateString(window.schoolI18n?.locale || 'ar-MA') : '-'}</td>
                     <td>${ann.file_path ? `<a href="${ann.file_path}" target="_blank" style="color:#667eea;" title="تحميل المرفق"><i class="fa-solid fa-paperclip"></i> مرفق</a>` : '-'}</td>
                     <td>
                         <button class="btn btn-danger btn-small delete-announcement-btn" data-id="${ann.id}" title="حذف">
                             <i class="fa-solid fa-trash"></i>
                         </button>
                     </td>
                 </tr>
             `).join('');
             
             tbody.querySelectorAll(".delete-announcement-btn").forEach(btn => {
                 btn.addEventListener("click", async (e) => {
                     if (!schoolI18n.confirm("هل أنت متأكد من حذف هذا الإعلان؟")) return;
                     const id = e.currentTarget.getAttribute("data-id");
                     const deleteData = new FormData();
                     deleteData.append("action", "delete");
                     deleteData.append("announcement_id", id);
                     
                     try {
                         const { payload } = await postForm("backend/teacher_announcements.php", deleteData);
                         if (payload && payload.success) {
                             void loadTeacherAnnouncements();
                         } else {
                             schoolI18n.alert((payload && payload.message) ? payload.message : "تعذر حذف الإعلان.");
                         }
                     } catch(err) {
                         schoolI18n.alert(err.message);
                     }
                 });
             });
         } catch (e) {
             tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;">خطأ في جلب البيانات</td></tr>`;
         }
     }
 });
