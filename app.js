const classDefinitions = [
  ["CP1 A", "CP", "1re année"], ["CP1 B", "CP", "1re année"],
  ["CP2 A", "CP", "2e année"], ["CP2 B", "CP", "2e année"],
  ["CE1 A", "CE", "3e année"], ["CE1 B", "CE", "3e année"],
  ["CE2 A", "CE", "4e année"], ["CE2 B", "CE", "4e année"],
  ["CM1 A", "CM", "5e année"], ["CM1 B", "CM", "5e année"],
  ["CM2 A", "CM", "6e année"], ["CM2 B", "CM", "6e année"]
];
const CLOSED_CLASSES = new Set(["CP1 B", "CM2 B"]);
const STORAGE_KEY = "medersa-ousmane-toure-v1";

function initials(name = "") {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] || "").join("").toUpperCase() || "—";
}

function createInitialState() {
  const classes = classDefinitions.map(([id, level, year]) => ({
    id,
    level,
    year,
    teacher: CLOSED_CLASSES.has(id) ? "Aucun compte prévu" : ""
  }));
  return { classes, students: [], attendance: {} };
}

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed.classes) && Array.isArray(parsed.students)) {
        return { ...parsed, attendance: parsed.attendance || {} };
      }
    }
  } catch (error) {
    console.error("Impossible de charger les données enregistrées.", error);
  }
  return createInitialState();
}

let state = loadState();
let activeView = "dashboard";
let studentSearch = "";
let studentClassFilter = "all";
let studentPage = 1;
let attendanceClass = state.classes[0]?.id || "";
let attendanceDate = new Date().toISOString().slice(0, 10);
let feesClassFilter = "all";
let toastTimer;

const viewTitles = {
  dashboard: "Tableau de bord",
  students: "Élèves",
  classes: "Classes",
  attendance: "Présences",
  teachers: "Enseignants",
  fees: "Frais scolaires"
};
const icons = {
  students: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3.5 19.5v-1.2a5.5 5.5 0 0 1 11 0v1.2H3.5Z"/></svg>',
  classes: '<svg viewBox="0 0 24 24"><path d="M3.5 20.5h17M5 20V7l7-3 7 3v13M9 10h.01M15 10h.01M9 14h.01M15 14h.01M10 20v-3h4v3"/></svg>',
  attendance: '<svg viewBox="0 0 24 24"><rect x="4" y="5.5" width="16" height="15" rx="2"/><path d="M8 3.5v4m8-4v4M4 10h16m-11 5 2 2 4-4"/></svg>',
  fees: '<svg viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="14" rx="2"/><path d="M3.5 9.5h17M7.5 14.5h4"/></svg>'
};

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (error) {
    console.error("Impossible d’enregistrer les données.", error);
    showToast("Enregistrement impossible. Vérifiez l’espace de stockage du navigateur.");
  }
}

function numberFormat(value) {
  return new Intl.NumberFormat("fr-FR").format(value);
}

function studentCount(classId) {
  return state.students.filter((student) => student.classId === classId).length;
}

function currentAttendanceKey() {
  return `${attendanceDate}:${attendanceClass}`;
}

function attendanceFor(student) {
  const record = state.attendance[currentAttendanceKey()] || {};
  return record[student.id] || "present";
}

function pageHeading(title, subtitle, action = "") {
  return `<div class="page-heading"><div><h1>${title}</h1><p>${subtitle}</p></div><div class="heading-actions">${action}</div></div>`;
}

function statCard(label, value, note, icon, color, trend = "") {
  return `<article class="stat-card"><div class="stat-top"><span class="stat-label">${label}</span><span class="stat-icon ${color}">${icons[icon]}</span></div><div class="stat-value"><strong>${value}</strong><span>${note}</span></div>${trend ? `<div class="stat-foot"><span class="trend-up">${trend}</span><span>par rapport au mois dernier</span></div>` : ""}</article>`;
}

function renderDashboard() {
  const total = state.students.length;
  const paid = state.students.filter((student) => student.feeStatus === "À jour").length;
  const openClasses = state.classes.filter((schoolClass) => !CLOSED_CLASSES.has(schoolClass.id));
  const classRows = state.classes.map((schoolClass) => {
    const count = studentCount(schoolClass.id);
    const closed = CLOSED_CLASSES.has(schoolClass.id);
    return `<div class="class-row"><span class="class-code">${escapeHTML(schoolClass.id)}</span><div class="class-info"><div class="class-info-top"><span>${escapeHTML(schoolClass.teacher || (closed ? "Classe fermée" : "Enseignant à nommer"))}</span><span>${count} élèves</span></div><div class="progress-track"><div class="progress-fill" style="width:${count ? Math.min(100, count) : 0}%"></div></div></div>${closed ? "" : `<button class="class-arrow" data-open-class="${escapeHTML(schoolClass.id)}" aria-label="Voir ${escapeHTML(schoolClass.id)}">→</button>`}</div>`;
  }).join("");
  const recent = [...state.students].sort((a, b) => b.id.localeCompare(a.id)).slice(0, 5).map((student) => studentRow(student)).join("") || '<tr><td colspan="5"><div class="empty-state">Aucun élève inscrit. Ajoutez vos élèves pour commencer.</div></td></tr>';
  const bars = [76, 84, 72, 92, 87, 94].map((height, index) => `<div class="chart-day"><div class="bar-wrap"><div class="bar" style="height:${height}%"></div></div><span>${["Lun.","Mar.","Mer.","Jeu.","Ven.","Sam."][index]}</span></div>`).join("");
  return `${pageHeading("Medersa primaire Ousmane Touré", "Année scolaire 2026–2027 · Bienvenue dans votre espace de gestion.", '<button class="primary-button" data-action="add-student"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>Ajouter un élève</button>')}
    <div class="stats-grid">
      ${statCard("Total des élèves", numberFormat(total), "inscrits", "students", "purple", "")}
      ${statCard("Classes ouvertes", openClasses.length, "sur 12 classes", "classes", "green", "")}
      ${statCard("Présence aujourd’hui", "—", "à renseigner", "attendance", "orange", "")}
      ${statCard("Frais à jour", `${total ? Math.round(paid / total * 100) : 0} %`, `${numberFormat(paid)} élèves`, "fees", "blue", "")}
    </div>
    <div class="dashboard-grid">
      <section class="panel"><div class="panel-header"><div><h2 class="panel-title">Assiduité des élèves</h2><p class="panel-subtitle">Saisissez les présences depuis le menu Présences.</p></div><select class="select-small" aria-label="Période" disabled><option>En attente de données</option></select></div><div class="attendance-overview"><div class="empty-state">Les statistiques de présence apparaîtront après la saisie des présences.</div></div></section>
      <section class="panel class-overview"><div class="panel-header"><div><h2 class="panel-title">Les 12 classes de l’école</h2><p class="panel-subtitle">10 ouvertes · CP1 B et CM2 B fermées</p></div><button class="icon-button" data-view="classes" aria-label="Voir toutes les classes">···</button></div><div class="class-list">${classRows}</div><button class="panel-link" data-view="classes">Voir les 12 classes <span>→</span></button></section>
    </div>
    <section class="panel table-panel"><div class="panel-header"><div><h2 class="panel-title">Derniers élèves inscrits</h2><p class="panel-subtitle">Les dernières fiches ajoutées à l’école</p></div><button class="panel-link" data-view="students">Tous les élèves <span>→</span></button></div><div class="table-wrap"><table><thead><tr><th>Élève</th><th>Matricule</th><th>Classe</th><th>Sexe</th><th>Frais scolaires</th></tr></thead><tbody>${recent}</tbody></table></div></section>`;
}

function studentRow(student, interactiveFees = false) {
  const color = Number(student.id.replace(/\D/g, "")) % 5;
  const statusClass = student.feeStatus === "À jour" ? "status-paid" : student.feeStatus === "Partiel" ? "status-partial" : "status-pending";
  const feeStatus = interactiveFees
    ? `<button class="status ${statusClass} fee-status-button" data-toggle-fee="${escapeHTML(student.id)}" aria-label="Modifier le statut de paiement de ${escapeHTML(student.name)}">${escapeHTML(student.feeStatus)}</button>`
    : `<span class="status ${statusClass}">${escapeHTML(student.feeStatus)}</span>`;
  return `<tr><td><div class="student-cell"><span class="student-avatar alt-${color}">${escapeHTML(initials(student.name))}</span><span><span class="student-name">${escapeHTML(student.name)}</span><span class="student-sub">${escapeHTML(student.guardian || "Parent non renseigné")}</span></span></div></td><td>${escapeHTML(student.id)}</td><td><span class="class-tag">${escapeHTML(student.classId)}</span></td><td>${escapeHTML(student.gender)}</td><td>${feeStatus}</td><td><button class="row-action" data-edit-student="${escapeHTML(student.id)}" aria-label="Modifier ${escapeHTML(student.name)}">···</button></td></tr>`;
}

function filteredStudents() {
  const search = studentSearch.trim().toLocaleLowerCase("fr");
  return state.students.filter((student) => {
    const matchesSearch = !search || [student.name, student.id, student.guardian, student.phone].some((value) => String(value || "").toLocaleLowerCase("fr").includes(search));
    return matchesSearch && (studentClassFilter === "all" || student.classId === studentClassFilter);
  });
}

function renderStudents() {
  const students = filteredStudents();
  const perPage = 10;
  const pages = Math.max(1, Math.ceil(students.length / perPage));
  studentPage = Math.min(studentPage, pages);
  const start = (studentPage - 1) * perPage;
  const rows = students.slice(start, start + perPage).map((student) => studentRow(student)).join("");
  const classOptions = state.classes.map((schoolClass) => `<option value="${escapeHTML(schoolClass.id)}" ${studentClassFilter === schoolClass.id ? "selected" : ""}>${escapeHTML(schoolClass.id)}</option>`).join("");
  const pageButtons = Array.from({ length: pages }, (_, index) => `<button class="page-button ${studentPage === index + 1 ? "active" : ""}" data-page="${index + 1}">${index + 1}</button>`).join("");
  return `${pageHeading("Gestion des élèves", `${numberFormat(state.students.length)} élèves inscrits dans les 12 classes.`, '<button class="secondary-button" data-action="export-students"><svg viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M4 20h16"/></svg>Exporter</button><button class="primary-button" data-action="add-student"><svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>Ajouter un élève</button>')}
    <section class="panel table-panel"><div class="table-toolbar"><label class="search-box"><svg viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/></svg><input id="studentSearch" type="search" placeholder="Rechercher un élève, matricule…" value="${escapeHTML(studentSearch)}" /></label><div class="toolbar-filters"><select class="select-small" id="classFilter" aria-label="Filtrer par classe"><option value="all">Toutes les classes</option>${classOptions}</select><select class="select-small" id="sortFilter" aria-label="Trier les élèves"><option value="name">Nom : A à Z</option><option value="recent">Plus récents</option></select></div></div><div class="table-wrap"><table><thead><tr><th>Élève</th><th>Matricule</th><th>Classe</th><th>Sexe</th><th>Frais scolaires</th><th></th></tr></thead><tbody>${rows || `<tr><td colspan="6"><div class="empty-state">Aucun élève ne correspond à votre recherche.</div></td></tr>`}</tbody></table></div><div class="table-footer"><span>Affichage de ${students.length ? start + 1 : 0} à ${Math.min(start + perPage, students.length)} sur ${numberFormat(students.length)} élèves</span><div class="pagination"><button class="page-button" data-page="${Math.max(1, studentPage - 1)}" ${studentPage === 1 ? "disabled" : ""}>‹</button>${pageButtons}<button class="page-button" data-page="${Math.min(pages, studentPage + 1)}" ${studentPage === pages ? "disabled" : ""}>›</button></div></div></section>`;
}

function renderClasses() {
  const cards = state.classes.map((schoolClass) => {
    const count = studentCount(schoolClass.id);
    const closed = CLOSED_CLASSES.has(schoolClass.id);
    const teacher = schoolClass.teacher || (closed ? "Aucun compte prévu" : "Enseignant à nommer");
    return `<article class="class-card"><div class="class-card-top"><div><h3>${escapeHTML(schoolClass.id)}</h3><p>${escapeHTML(schoolClass.year)}</p></div><span class="class-code">${escapeHTML(schoolClass.level)}</span></div><div class="teacher-chip"><span class="mini-avatar">${escapeHTML(initials(teacher))}</span>${escapeHTML(teacher)}</div><div class="class-card-stats"><span>État</span><strong>${closed ? "Fermée" : "Ouverte"}</strong></div><div class="class-card-stats" style="border-top:0;margin-top:0;padding-top:7px"><span>Effectif</span><strong>${count} élèves</strong></div>${closed ? "" : `<button class="panel-link" data-filter-class="${escapeHTML(schoolClass.id)}" style="margin-left:0">Voir les élèves <span>→</span></button>`}</article>`;
  }).join("");
  return `${pageHeading("Nos classes", "10 classes ouvertes et 2 classes fermées · année scolaire 2026–2027.", `<span class="year-pill"><span></span> 10 classes ouvertes</span>`)}<div class="class-cards">${cards}</div>`;
}

function renderAttendance() {
  const students = state.students.filter((student) => student.classId === attendanceClass);
  const present = students.filter((student) => attendanceFor(student) === "present").length;
  const absent = students.length - present;
  const rows = students.slice(0, 12).map((student) => {
    const status = attendanceFor(student);
    return `<tr><td><div class="student-cell"><span class="student-avatar alt-${Number(student.id.replace(/\D/g, "")) % 5}">${escapeHTML(initials(student.name))}</span><span><span class="student-name">${escapeHTML(student.name)}</span><span class="student-sub">${escapeHTML(student.id)}</span></span></div></td><td>${escapeHTML(student.classId)}</td><td>${escapeHTML(student.gender)}</td><td><span class="status ${status === "present" ? "status-present" : "status-absent"}">${status === "present" ? "Présent" : "Absent"}</span></td><td><button class="attendance-toggle ${status}" data-toggle-attendance="${escapeHTML(student.id)}">${status === "present" ? "Marquer absent" : "Marquer présent"}</button></td></tr>`;
  }).join("");
  const options = state.classes.map((schoolClass) => `<option value="${escapeHTML(schoolClass.id)}" ${attendanceClass === schoolClass.id ? "selected" : ""}>${escapeHTML(schoolClass.id)}</option>`).join("");
  return `${pageHeading("Suivi des présences", "Enregistrez les présences de vos élèves pour la journée.", `<div class="attendance-controls"><select class="select-small" id="attendanceClass" aria-label="Choisir une classe">${options}</select><input class="attendance-date" id="attendanceDate" type="date" value="${escapeHTML(attendanceDate)}" /></div>`)}
    <div class="attendance-summary"><article class="stat-card"><span class="stat-label">Effectif de la classe</span><div class="stat-value"><strong>${students.length}</strong><span>élèves</span></div></article><article class="stat-card"><span class="stat-label">Présents</span><div class="stat-value"><strong>${present}</strong><span>élèves</span></div></article><article class="stat-card"><span class="stat-label">Absents</span><div class="stat-value"><strong>${absent}</strong><span>élèves</span></div></article></div>
    <section class="panel table-panel"><div class="panel-header"><div><h2 class="panel-title">Registre — ${escapeHTML(attendanceClass)}</h2><p class="panel-subtitle">Les 12 premiers élèves de la classe. Les modifications sont enregistrées automatiquement.</p></div><span class="status status-present">${students.length ? Math.round(present / students.length * 100) : 0} % présents</span></div><div class="table-wrap"><table><thead><tr><th>Élève</th><th>Classe</th><th>Sexe</th><th>Statut</th><th>Action</th></tr></thead><tbody>${rows}</tbody></table></div><div class="table-footer"><span>Affichage de 1 à ${Math.min(12, students.length)} sur ${students.length} élèves de la classe</span><span>Les modifications sont sauvegardées dans ce navigateur</span></div></section>`;
}

function renderTeachers() {
  const classes = state.classes.filter((schoolClass) => !CLOSED_CLASSES.has(schoolClass.id));
  const cards = classes.map((schoolClass) => {
    const name = schoolClass.teacher || "";
    return `<article class="teacher-card"><div class="teacher-card-head"><span class="teacher-avatar">${escapeHTML(initials(name))}</span><div><h3>${escapeHTML(name || "Enseignant à nommer")}</h3><p>Titulaire · classe ${escapeHTML(schoolClass.id)}</p></div></div><div class="teacher-details"><span>Effectif <strong>${studentCount(schoolClass.id)} élèves</strong></span><span>Année scolaire <strong>2026 – 2027</strong></span></div><label class="teacher-name-field">Nom de l’enseignant<input type="text" data-teacher-name="${escapeHTML(schoolClass.id)}" value="${escapeHTML(name)}" placeholder="Saisir le nom" /></label><button class="secondary-button save-teacher" data-save-teacher="${escapeHTML(schoolClass.id)}">Enregistrer</button></article>`;
  }).join("");
  return `${pageHeading("Équipe enseignante", "Nommez les enseignants des 10 classes ouvertes.", `<span class="year-pill"><span></span> ${classes.length} classes ouvertes</span>`)}<div class="teacher-grid">${cards}</div>`;
}

function renderFees() {
  const paid = state.students.filter((student) => student.feeStatus === "À jour").length;
  const pending = state.students.filter((student) => student.feeStatus === "En attente").length;
  const partial = state.students.filter((student) => student.feeStatus === "Partiel").length;
  const filtered = state.students.filter((student) => feesClassFilter === "all" || student.classId === feesClassFilter);
  const rows = filtered.slice(0, 15).map((student) => studentRow(student, true)).join("");
  return `${pageHeading("Suivi des frais scolaires", "Consultez les statuts de paiement des élèves.", '<button class="secondary-button" data-action="export-students"><svg viewBox="0 0 24 24"><path d="M12 3v12m-5-5 5 5 5-5M4 20h16"/></svg>Exporter</button>')}
    <div class="attendance-summary"><article class="stat-card"><span class="stat-label">À jour</span><div class="stat-value"><strong>${numberFormat(paid)}</strong><span>élèves</span></div></article><article class="stat-card"><span class="stat-label">En attente</span><div class="stat-value"><strong>${numberFormat(pending)}</strong><span>élèves</span></div></article><article class="stat-card"><span class="stat-label">Paiement partiel</span><div class="stat-value"><strong>${numberFormat(partial)}</strong><span>élèves</span></div></article></div>
    <section class="panel table-panel"><div class="panel-header"><div><h2 class="panel-title">Registre des frais</h2><p class="panel-subtitle">Cliquez sur le statut pour enregistrer le prochain état de paiement.</p></div><select class="select-small" id="feesClassFilter"><option value="all" ${feesClassFilter === "all" ? "selected" : ""}>Toutes les classes</option>${state.classes.map((schoolClass) => `<option value="${escapeHTML(schoolClass.id)}" ${feesClassFilter === schoolClass.id ? "selected" : ""}>${escapeHTML(schoolClass.id)}</option>`).join("")}</select></div><div class="table-wrap"><table><thead><tr><th>Élève</th><th>Matricule</th><th>Classe</th><th>Sexe</th><th>Frais scolaires</th><th></th></tr></thead><tbody>${rows}</tbody></table></div><div class="table-footer"><span>Affichage de ${Math.min(15, filtered.length)} sur ${numberFormat(filtered.length)} élèves${feesClassFilter === "all" ? "" : ` de la classe ${escapeHTML(feesClassFilter)}`}</span><span>Statuts conservés localement</span></div></section>`;
}

function render() {
  document.querySelectorAll(".nav-item").forEach((item) => item.classList.toggle("active", item.dataset.view === activeView));
  document.querySelector("#breadcrumbCurrent").textContent = viewTitles[activeView];
  document.querySelector("#studentCountNav").textContent = numberFormat(state.students.length);
  const renderers = { dashboard: renderDashboard, students: renderStudents, classes: renderClasses, attendance: renderAttendance, teachers: renderTeachers, fees: renderFees };
  document.querySelector("#mainContent").innerHTML = renderers[activeView]();
}

function showToast(message) {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2800);
}

function showModal(content) {
  document.querySelector("#modalRoot").innerHTML = `<div class="modal-backdrop" data-close-modal><section class="modal" role="dialog" aria-modal="true">${content}</section></div>`;
  document.querySelector(".modal-close")?.focus();
}

function closeModal() {
  document.querySelector("#modalRoot").innerHTML = "";
}

function openStudentModal(student = null) {
  const editing = Boolean(student);
  const classOptions = state.classes.map((schoolClass) => `<option value="${escapeHTML(schoolClass.id)}" ${student?.classId === schoolClass.id ? "selected" : ""}>${escapeHTML(schoolClass.id)}</option>`).join("");
  showModal(`<header class="modal-header"><div><h2>${editing ? "Modifier la fiche élève" : "Inscrire un nouvel élève"}</h2><p>${editing ? "Mettez à jour les informations de l’élève." : "Complétez les informations pour créer une fiche."}</p></div><button class="modal-close" type="button" aria-label="Fermer">×</button></header>
    <form class="modal-form" id="studentForm" data-student-id="${editing ? escapeHTML(student.id) : ""}"><div class="form-grid">
      <div class="form-field"><label for="studentName">Nom complet *</label><input id="studentName" name="name" required value="${escapeHTML(student?.name || "")}" placeholder="Ex. Awa Traoré" /></div>
      <div class="form-field"><label for="studentClass">Classe *</label><select id="studentClass" name="classId" required>${classOptions}</select></div>
      <div class="form-field"><label for="studentGender">Sexe</label><select id="studentGender" name="gender"><option ${student?.gender === "Fille" ? "selected" : ""}>Fille</option><option ${student?.gender === "Garçon" ? "selected" : ""}>Garçon</option></select></div>
      <div class="form-field"><label for="studentBirth">Date de naissance</label><input id="studentBirth" name="birthDate" value="${escapeHTML(student?.birthDate || "")}" placeholder="JJ/MM/AAAA" /></div>
      <div class="form-field"><label for="studentGuardian">Nom du parent / tuteur</label><input id="studentGuardian" name="guardian" value="${escapeHTML(student?.guardian || "")}" placeholder="Nom du responsable" /></div>
      <div class="form-field"><label for="studentPhone">Téléphone du parent</label><input id="studentPhone" name="phone" value="${escapeHTML(student?.phone || "")}" placeholder="07 00 00 00 00" /></div>
      <div class="form-field full"><label for="studentFees">Statut des frais scolaires</label><select id="studentFees" name="feeStatus"><option ${student?.feeStatus === "À jour" ? "selected" : ""}>À jour</option><option ${student?.feeStatus === "En attente" ? "selected" : ""}>En attente</option><option ${student?.feeStatus === "Partiel" ? "selected" : ""}>Partiel</option></select></div>
    </div><div class="form-actions"><button class="secondary-button" type="button" data-cancel-modal>Annuler</button><button class="primary-button" type="submit">${editing ? "Enregistrer" : "Créer la fiche"}</button></div></form>`);
}

function openStudentActions(student) {
  showModal(`<header class="modal-header"><div><h2>${escapeHTML(student.name)}</h2><p>${escapeHTML(student.id)} · classe ${escapeHTML(student.classId)}</p></div><button class="modal-close" type="button" aria-label="Fermer">×</button></header><div class="modal-form"><div class="form-actions" style="justify-content:space-between;margin-top:0"><button class="secondary-button" type="button" data-delete-student="${escapeHTML(student.id)}">Supprimer la fiche</button><button class="primary-button" type="button" data-edit-in-modal="${escapeHTML(student.id)}">Modifier la fiche</button></div></div>`);
}

function downloadCSV() {
  const header = ["Matricule", "Nom complet", "Classe", "Sexe", "Date de naissance", "Parent / tuteur", "Téléphone", "Frais scolaires"];
  const rows = state.students.map((student) => [student.id, student.name, student.classId, student.gender, student.birthDate, student.guardian, student.phone, student.feeStatus]);
  const csv = [header, ...rows].map((row) => row.map((field) => `"${String(field ?? "").replaceAll('"', '""')}"`).join(";")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "eleves-ecole-les-palmiers.csv";
  link.click();
  URL.revokeObjectURL(url);
  showToast("Export des élèves téléchargé.");
}

document.addEventListener("click", (event) => {
  const target = event.target.closest("button");
  if (!target) {
    if (event.target.matches("[data-close-modal]")) closeModal();
    return;
  }
  if (target.dataset.view) {
    activeView = target.dataset.view;
    studentPage = 1;
    document.querySelector("#sidebar").classList.remove("open");
    render();
  }
  if (target.dataset.action === "add-student") openStudentModal();
  if (target.dataset.action === "export-students") downloadCSV();
  if (target.dataset.page) {
    studentPage = Number(target.dataset.page);
    render();
  }
  if (target.dataset.editStudent) {
    const student = state.students.find((item) => item.id === target.dataset.editStudent);
    if (student) openStudentActions(student);
  }
  if (target.dataset.editInModal) {
    const student = state.students.find((item) => item.id === target.dataset.editInModal);
    if (student) openStudentModal(student);
  }
  if (target.dataset.deleteStudent) {
    const student = state.students.find((item) => item.id === target.dataset.deleteStudent);
    if (!student || !window.confirm(`Supprimer définitivement la fiche de ${student.name} ?`)) return;
    state.students = state.students.filter((item) => item.id !== student.id);
    Object.values(state.attendance).forEach((record) => delete record[student.id]);
    saveState();
    closeModal();
    render();
    showToast("Fiche élève supprimée.");
  }
  if (target.dataset.filterClass) {
    studentClassFilter = target.dataset.filterClass;
    studentSearch = "";
    studentPage = 1;
    activeView = "students";
    render();
  }
  if (target.dataset.openClass) {
    studentClassFilter = target.dataset.openClass;
    studentPage = 1;
    activeView = "students";
    render();
  }
  if (target.dataset.toggleAttendance) {
    const key = currentAttendanceKey();
    state.attendance[key] = state.attendance[key] || {};
    state.attendance[key][target.dataset.toggleAttendance] = attendanceFor({ id: target.dataset.toggleAttendance }) === "present" ? "absent" : "present";
    saveState();
    render();
  }
  if (target.dataset.toggleFee) {
    const student = state.students.find((item) => item.id === target.dataset.toggleFee);
    if (!student) return;
    student.feeStatus = student.feeStatus === "À jour" ? "En attente" : student.feeStatus === "En attente" ? "Partiel" : "À jour";
    saveState();
    render();
    showToast("Statut de paiement mis à jour.");
  }
  if (target.dataset.saveTeacher) {
    const schoolClass = state.classes.find((item) => item.id === target.dataset.saveTeacher);
    const input = document.querySelector(`[data-teacher-name="${CSS.escape(target.dataset.saveTeacher)}"]`);
    if (!schoolClass || !input) return;
    schoolClass.teacher = input.value.trim();
    saveState();
    render();
    showToast("Nom de l’enseignant enregistré.");
  }
  if (target.matches(".modal-close,[data-cancel-modal]")) closeModal();
  if (target.id === "helpButton") showModal(`<header class="modal-header"><div><h2>Guide de prise en main</h2><p>Les premiers pas dans votre espace scolaire.</p></div><button class="modal-close" type="button" aria-label="Fermer">×</button></header><div class="help-modal-content"><p><strong>Élèves :</strong> recherchez, filtrez, ajoutez ou modifiez les fiches. Vous pouvez aussi exporter la liste au format CSV.</p><p><strong>Classes :</strong> consultez les effectifs et les enseignants des 12 classes.</p><p><strong>Présences :</strong> choisissez une classe et une date, puis utilisez le bouton pour signaler une absence ou un retour en classe.</p><p><strong>Frais scolaires :</strong> consultez et mettez à jour les statuts depuis la fiche de chaque élève.</p><p>Les changements sont enregistrés dans le stockage local de ce navigateur.</p></div>`);
});

document.addEventListener("input", (event) => {
  if (event.target.id === "studentSearch") {
    studentSearch = event.target.value;
    studentPage = 1;
    const cursor = event.target.selectionStart;
    render();
    const input = document.querySelector("#studentSearch");
    input.focus();
    input.setSelectionRange(cursor, cursor);
  }
});

document.addEventListener("change", (event) => {
  if (event.target.id === "classFilter") {
    studentClassFilter = event.target.value;
    studentPage = 1;
    render();
  }
  if (event.target.id === "sortFilter") {
    state.students.sort((a, b) => event.target.value === "recent" ? b.id.localeCompare(a.id) : a.name.localeCompare(b.name, "fr"));
    render();
  }
  if (event.target.id === "attendanceClass") {
    attendanceClass = event.target.value;
    render();
  }
  if (event.target.id === "attendanceDate") {
    attendanceDate = event.target.value || new Date().toISOString().slice(0, 10);
    render();
  }
  if (event.target.id === "feesClassFilter") {
    feesClassFilter = event.target.value;
    render();
  }
});

document.addEventListener("submit", (event) => {
  if (event.target.id !== "studentForm") return;
  event.preventDefault();
  const formData = new FormData(event.target);
  const values = Object.fromEntries(formData.entries());
  const existingId = event.target.dataset.studentId;
  if (existingId) {
    const student = state.students.find((item) => item.id === existingId);
    if (student) Object.assign(student, values);
    showToast("Fiche élève mise à jour.");
  } else {
    const nextNumber = state.students.reduce((max, student) => Math.max(max, Number(student.id.replace(/\D/g, "")) || 0), 0) + 1;
    state.students.unshift({ ...values, id: `LP-${String(nextNumber).padStart(4, "0")}` });
    showToast("Nouvel élève inscrit.");
  }
  saveState();
  closeModal();
  render();
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape") closeModal();
});

document.querySelector("#mobileMenu").addEventListener("click", () => document.querySelector("#sidebar").classList.toggle("open"));
render();
