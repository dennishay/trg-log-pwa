/* TRG LOG - Offline-First Body-Map PWA (Zero external dependencies) */
(function () {
  "use strict";

  const DB_NAME = "trg_log_pwa_v1";
  const STORE_KV = "kv";
  const STORE_OUTBOX = "outbox";
  const WEIGHT_OPTIONS = [
    "DUMBELL ONE SIDE",
    "DUMBELL TOTAL",
    "BOWFLEX ONE SIDE",
    "BOWFLEX TOTAL"
  ];
  const CYCLE_TABS = ["ALL", "SUN", "TUE", "THU", "SAT", "BODYWEIGHT"];

  const DEMO_SEED = {
    schemaVersion: 2,
    config: { rampMultiplier: 0.60, defaultRecoveryHrs: 48, formBase: "" },
    exercises: [
      { name: "SQUAT", primaryMuscle: "quads", secondaryMuscles: ["glutes", "hamstrings", "lowerback"], equipment: "DUMBELL TOTAL", cycleDays: ["SUN"], recoveryHrs: 72, repMin: 6, repMax: 8, youtubeUrl: "", notes: "Fueled Sunday main lift" },
      { name: "LEG EXTENSION", primaryMuscle: "quads", secondaryMuscles: [], equipment: "DUMBELL ONE SIDE", cycleDays: ["SUN", "SAT"], recoveryHrs: 48, repMin: 10, repMax: 12, youtubeUrl: "", notes: "Slow eccentric" },
      { name: "SEATED LAT ROW", primaryMuscle: "back", secondaryMuscles: ["biceps", "trapezius"], equipment: "BOWFLEX ONE SIDE", cycleDays: ["SUN", "THU", "SAT"], recoveryHrs: 48, repMin: 8, repMax: 10, youtubeUrl: "", notes: "Full stretch" },
      { name: "WIDE PULLDOWNS W/BAR", primaryMuscle: "back", secondaryMuscles: ["biceps", "forearm"], equipment: "DUMBELL TOTAL", cycleDays: ["SUN", "THU"], recoveryHrs: 48, repMin: 8, repMax: 10, youtubeUrl: "", notes: "Shoulder-friendly bar pull" },
      { name: "CALF RAISE", primaryMuscle: "calves", secondaryMuscles: [], equipment: "DUMBELL ONE SIDE", cycleDays: ["SUN", "SAT"], recoveryHrs: 48, repMin: 12, repMax: 15, youtubeUrl: "", notes: "Pause at top" },
      { name: "STANDING LOW BACK EXTENSION", primaryMuscle: "lowerback", secondaryMuscles: ["glutes", "hamstrings"], equipment: "DUMBELL TOTAL", cycleDays: ["SUN"], recoveryHrs: 72, repMin: 10, repMax: 12, youtubeUrl: "", notes: "Protects squat lower back" },
      { name: "JACK KNIVES", primaryMuscle: "abdomen", secondaryMuscles: ["obliques"], equipment: "BOWFLEX TOTAL", cycleDays: ["SUN", "THU", "SAT"], recoveryHrs: 24, repMin: 10, repMax: 15, youtubeUrl: "", notes: "Core finisher" },
      { name: "BENCH PRESS", primaryMuscle: "chest", secondaryMuscles: ["triceps", "shoulders"], equipment: "DUMBELL ONE SIDE", cycleDays: ["TUE", "SAT"], recoveryHrs: 48, repMin: 8, repMax: 10, youtubeUrl: "", notes: "Controlled press" },
      { name: "SEATED FLY", primaryMuscle: "chest", secondaryMuscles: ["shoulders"], equipment: "DUMBELL ONE SIDE", cycleDays: ["TUE"], recoveryHrs: 48, repMin: 10, repMax: 12, youtubeUrl: "", notes: "Squeeze" },
      { name: "LATERAL SHOULDER RAISE", primaryMuscle: "shoulders", secondaryMuscles: ["trapezius"], equipment: "DUMBELL ONE SIDE", cycleDays: ["TUE"], recoveryHrs: 48, repMin: 12, repMax: 15, youtubeUrl: "", notes: "Light and strict" },
      { name: "TRICEP HAMMER PUSHDOWN", primaryMuscle: "triceps", secondaryMuscles: ["forearm"], equipment: "BOWFLEX TOTAL", cycleDays: ["TUE"], recoveryHrs: 48, repMin: 10, repMax: 12, youtubeUrl: "", notes: "Full lockout" },
      { name: "STANDING BICEPS CURL", primaryMuscle: "biceps", secondaryMuscles: ["forearm"], equipment: "BOWFLEX ONE SIDE", cycleDays: ["THU"], recoveryHrs: 48, repMin: 10, repMax: 12, youtubeUrl: "", notes: "Strict curl" },
      { name: "PUSHUP", primaryMuscle: "chest", secondaryMuscles: ["triceps", "shoulders", "abdomen"], equipment: "DUMBELL TOTAL", cycleDays: ["TUE", "BODYWEIGHT"], recoveryHrs: 48, repMin: 10, repMax: 20, youtubeUrl: "", notes: "Bodyweight push" },
      { name: "WALKING LUNGE", primaryMuscle: "quads", secondaryMuscles: ["glutes", "hamstrings"], equipment: "DUMBELL TOTAL", cycleDays: ["SAT", "BODYWEIGHT"], recoveryHrs: 48, repMin: 10, repMax: 12, youtubeUrl: "", notes: "Range over load" }
    ],
    latestByExercise: {},
    recentLogs: []
  };

  let dbPromise = null;
  const appState = {
    tab: "body",
    selectedMuscle: null,
    selectedCycleDay: "ALL",
    config: { webAppUrl: "", syncSecret: "", formBase: "", rampMultiplier: 0.60, defaultRecoveryHrs: 48, isConnected: false },
    exercises: DEMO_SEED.exercises,
    latestByExercise: {},
    recentLogs: [],
    outbox: [],
    activeExercise: null,
    modalStartTimeIso: "",
    modalWeightType: "DUMBELL TOTAL",
    timerInterval: null,
    timerRemaining: 0
  };

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_KV)) db.createObjectStore(STORE_KV);
        if (!db.objectStoreNames.contains(STORE_OUTBOX)) db.createObjectStore(STORE_OUTBOX, { keyPath: "logId" });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  async function idbGet(key) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_KV, "readonly");
      const req = tx.objectStore(STORE_KV).get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbSet(key, val) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_KV, "readwrite");
      tx.objectStore(STORE_KV).put(val, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function idbOutboxAll() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_OUTBOX, "readonly");
      const req = tx.objectStore(STORE_OUTBOX).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function idbOutboxPut(entry) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_OUTBOX, "readwrite");
      tx.objectStore(STORE_OUTBOX).put(entry);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  async function idbOutboxClearIds(ids) {
    if (!ids.length) return;
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_OUTBOX, "readwrite");
      const st = tx.objectStore(STORE_OUTBOX);
      ids.forEach((id) => st.delete(id));
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  }

  function toast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.add("hidden"), 2600);
  }

  function calc1Rm(reps, wt) {
    const r = Number(reps);
    const w = Number(wt);
    if (!r || !w || r <= 0 || w <= 0) return 0;
    return Math.round(((r / 30) + 1) * w * 10) / 10;
  }

  function calcTop1Rm(sets) {
    let best = 0;
    (sets || []).forEach((s) => {
      const m = String(s || "").trim().match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
      if (m) {
        const rm = calc1Rm(m[1], m[2]);
        if (rm > best) best = rm;
      }
    });
    return best || null;
  }

  function hoursSince(iso) {
    if (!iso) return null;
    const ms = Date.parse(iso);
    if (Number.isNaN(ms)) return null;
    return Math.max(0, Math.round(((Date.now() - ms) / 3600000) * 10) / 10);
  }

  function recoveryForExercise(ex) {
    const last = appState.latestByExercise[ex.name];
    if (!last || !last.timestampIso) return { status: "NEW", hrs: null };
    const hrs = hoursSince(last.timestampIso);
    const win = ex.recoveryHrs || appState.config.defaultRecoveryHrs || 48;
    if (hrs === null) return { status: "NEW", hrs: null };
    if (hrs < win) return { status: "RECOVERING", hrs };
    if (hrs < win * 2) return { status: "READY", hrs };
    return { status: "OVERDUE", hrs };
  }

  function muscleRecoveryMap() {
    const byMuscle = {};
    appState.exercises.forEach((ex) => {
      const rec = recoveryForExercise(ex);
      const muscles = [ex.primaryMuscle].concat(ex.secondaryMuscles || []).filter(Boolean);
      muscles.forEach((m, idx) => {
        // Primary muscle determines direct recovery; secondary still contributes if fresher
        if (!byMuscle[m]) byMuscle[m] = { hrs: null, status: "NEW", win: ex.recoveryHrs || 48 };
        if (rec.hrs !== null && (idx === 0 || byMuscle[m].hrs === null)) {
          if (byMuscle[m].hrs === null || rec.hrs < byMuscle[m].hrs) {
            byMuscle[m].hrs = rec.hrs;
            byMuscle[m].win = ex.recoveryHrs || 48;
          }
        }
      });
    });
    Object.keys(byMuscle).forEach((m) => {
      const item = byMuscle[m];
      if (item.hrs === null) item.status = "NEW";
      else if (item.hrs < item.win) item.status = "RECOVERING";
      else if (item.hrs < item.win * 2) item.status = "READY";
      else item.status = "OVERDUE";
    });
    return byMuscle;
  }

  function statusColor(status) {
    if (status === "RECOVERING") return "#ef4444";
    if (status === "READY") return "#22c55e";
    if (status === "OVERDUE") return "#f59e0b";
    return "#475569";
  }

  function rampTargetLabel(ex) {
    const last = appState.latestByExercise[ex.name];
    if (!last || !last.top1Rm) return "New / BW";
    if (last.top1Rm <= 5) return "BW";
    const tgt = Math.round((last.top1Rm * appState.config.rampMultiplier) / 5) * 5;
    return `${tgt} lb RM`;
  }

  function formatDateShort(iso) {
    if (!iso) return "New";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return String(iso).slice(0, 10);
    return d.toISOString().slice(0, 10);
  }

  function renderBodySvg() {
    const svg = document.getElementById("body-map-svg");
    const geom = window.BODY_SVG;
    if (!geom) return;
    const mMap = muscleRecoveryMap();
    const ns = "http://www.w3.org/2000/svg";
    svg.innerHTML = "";

    const gBase = document.createElementNS(ns, "g");
    geom.baseMain.forEach((d) => {
      const p = document.createElementNS(ns, "path");
      p.setAttribute("d", d);
      p.setAttribute("class", "body-outline");
      gBase.appendChild(p);
    });
    geom.baseLite.forEach((d) => {
      const p = document.createElementNS(ns, "path");
      p.setAttribute("d", d);
      p.setAttribute("class", "body-lite");
      gBase.appendChild(p);
    });
    svg.appendChild(gBase);

    const gFills = document.createElementNS(ns, "g");
    Object.keys(geom.fills).forEach((muscle) => {
      const st = (mMap[muscle] && mMap[muscle].status) || "NEW";
      const fillCol = statusColor(st);
      geom.fills[muscle].forEach((d) => {
        const p = document.createElementNS(ns, "path");
        p.setAttribute("d", d);
        p.setAttribute("fill", fillCol);
        p.setAttribute("class", "muscle-fill" + (appState.selectedMuscle === muscle ? " selected" : ""));
        gFills.appendChild(p);
      });
    });
    svg.appendChild(gFills);

    const gHits = document.createElementNS(ns, "g");
    Object.keys(geom.hits).forEach((muscle) => {
      geom.hits[muscle].forEach((d) => {
        const p = document.createElementNS(ns, "path");
        p.setAttribute("d", d);
        p.setAttribute("class", "muscle-hit");
        p.setAttribute("aria-label", muscle);
        p.addEventListener("click", () => {
          appState.selectedMuscle = appState.selectedMuscle === muscle ? null : muscle;
          renderBodyTab();
        });
        gHits.appendChild(p);
      });
    });
    svg.appendChild(gHits);
  }

  function makeExerciseCard(ex) {
    const rec = recoveryForExercise(ex);
    const last = appState.latestByExercise[ex.name];
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ex-card";
    btn.innerHTML =
      `<div>` +
      `<span class="ex-name">${escapeHtml(ex.name)}</span>` +
      `<span class="ex-sub">${escapeHtml(ex.primaryMuscle)} | ${escapeHtml((ex.cycleDays || []).join("/") || "FLEX")} | ${escapeHtml(ex.equipment)}</span>` +
      `<span class="ex-sub">${escapeHtml((last && last.sets ? last.sets.filter(Boolean).join(" ") : "No prior sets"))} (${formatDateShort(last && last.timestampIso)})</span>` +
      `</div>` +
      `<div class="ex-right">` +
      `<span class="status-pill st-${rec.status}">${rec.status}</span>` +
      `<span class="ex-rm">Ramp: ${escapeHtml(rampTargetLabel(ex))}</span>` +
      `</div>`;
    btn.addEventListener("click", () => openLoggerModal(ex));
    return btn;
  }

  function renderBodyTab() {
    renderBodySvg();
    const mMap = muscleRecoveryMap();
    const banner = document.getElementById("muscle-status-bar");
    const clearBtn = document.getElementById("clear-muscle-btn");
    const list = document.getElementById("body-exercise-list");
    list.innerHTML = "";

    let items = appState.exercises;
    if (appState.selectedMuscle) {
      const m = appState.selectedMuscle;
      const info = mMap[m] || { status: "NEW", hrs: null };
      const hrsText = info.hrs !== null ? `last trained ${info.hrs}h ago` : "no logged history";
      banner.textContent = `${m.toUpperCase()} - ${info.status} (${hrsText})`;
      clearBtn.classList.remove("hidden");
      items = items.filter(
        (ex) => ex.primaryMuscle === m || (ex.secondaryMuscles || []).includes(m)
      );
    } else {
      banner.textContent = "Tap any muscle on the body map to filter exercises";
      clearBtn.classList.add("hidden");
    }
    items.forEach((ex) => list.appendChild(makeExerciseCard(ex)));
  }

  function renderCycleTab() {
    const pills = document.getElementById("cycle-day-pills");
    const list = document.getElementById("cycle-exercise-list");
    pills.innerHTML = "";
    CYCLE_TABS.forEach((day) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "pill" + (appState.selectedCycleDay === day ? " active" : "");
      b.textContent = day === "SUN" ? "SUN Heavy" : day;
      b.addEventListener("click", () => {
        appState.selectedCycleDay = day;
        renderCycleTab();
      });
      pills.appendChild(b);
    });
    list.innerHTML = "";
    const filtered = appState.selectedCycleDay === "ALL"
      ? appState.exercises
      : appState.exercises.filter((ex) => (ex.cycleDays || []).includes(appState.selectedCycleDay));
    filtered.forEach((ex) => list.appendChild(makeExerciseCard(ex)));
  }

  function renderHistoryTab() {
    const list = document.getElementById("history-list");
    const q = (document.getElementById("history-filter").value || "").trim().toUpperCase();
    list.innerHTML = "";
    const combined = []
      .concat(appState.outbox.map((x) => ({ ...x, pending: true })))
      .concat(appState.recentLogs || []);
    combined.sort((a, b) => String(b.timestampIso || "").localeCompare(String(a.timestampIso || "")));
    const shown = combined
      .filter((r) => !q || String(r.exercise || "").toUpperCase().includes(q))
      .slice(0, 80);
    if (!shown.length) {
      list.innerHTML = '<div class="panel-card"><p class="muted">No matching workouts logged yet.</p></div>';
      return;
    }
    shown.forEach((r) => {
      const div = document.createElement("div");
      div.className = "ex-card";
      div.innerHTML =
        `<div>` +
        `<span class="ex-name">${escapeHtml(r.exercise)}</span>` +
        `<span class="ex-sub">${escapeHtml(formatDateShort(r.timestampIso))} | ${escapeHtml((r.sets || []).filter(Boolean).join(" "))}</span>` +
        `<span class="ex-sub">${escapeHtml(r.weightType || "")}${r.notes ? " | " + escapeHtml(r.notes) : ""}</span>` +
        `</div>` +
        `<div class="ex-right">` +
        `<span class="status-pill ${r.pending ? "st-OVERDUE" : "st-READY"}">${r.pending ? "QUEUED" : "SYNCED"}</span>` +
        `<span class="ex-rm">${r.top1Rm ? "1RM " + r.top1Rm : ""}</span>` +
        `</div>`;
      list.appendChild(div);
    });
  }

  function renderHeader() {
    const net = document.getElementById("net-badge");
    const online = navigator.onLine;
    net.textContent = online ? "Online" : "Offline";
    net.className = "badge " + (online ? "badge-online" : "badge-offline");

    document.getElementById("ramp-badge").textContent = `Ramp ${Math.round(appState.config.rampMultiplier * 100)}%`;

    const syncBtn = document.getElementById("sync-btn");
    const n = appState.outbox.length;
    syncBtn.textContent = n > 0 ? `Sync (${n})` : "Sync";
    syncBtn.className = "sync-pill" + (n > 0 ? " pending" : "");

    const sLine = document.getElementById("sync-status-line");
    sLine.textContent = appState.config.webAppUrl
      ? `Connected to Apps Script (${appState.exercises.length} exercises, ${n} queued offline).`
      : `Local offline mode (${appState.exercises.length} exercises, ${n} queued offline).`;
  }

  function renderAll() {
    renderHeader();
    renderBodyTab();
    renderCycleTab();
    renderHistoryTab();
  }

  function openLoggerModal(ex) {
    appState.activeExercise = ex;
    appState.modalStartTimeIso = new Date().toISOString();
    const last = appState.latestByExercise[ex.name];

    document.getElementById("modal-ex-name").textContent = ex.name;
    document.getElementById("modal-ex-meta").textContent =
      `${ex.primaryMuscle} | ${ex.equipment} | Target ${ex.repMin}-${ex.repMax} reps` + (ex.notes ? ` | ${ex.notes}` : "");
    document.getElementById("modal-last-1rm").textContent = last && last.top1Rm ? String(last.top1Rm) : "-";
    document.getElementById("modal-ramp-target").textContent = rampTargetLabel(ex);

    const cont = document.getElementById("sets-container");
    cont.innerHTML = "";
    const prevSets = (last && last.sets) || [];
    for (let i = 0; i < 5; i += 1) {
      const m = String(prevSets[i] || "").match(/^(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/);
      const reps = m ? m[1] : "";
      const wt = m ? m[2] : "";
      const row = document.createElement("div");
      row.className = "set-row";
      row.innerHTML =
        `<span class="set-lbl">Set ${i + 1}</span>` +
        `<input class="set-in set-reps" type="number" inputmode="decimal" placeholder="Reps" value="${escapeHtml(reps)}">` +
        `<input class="set-in set-wt" type="number" inputmode="decimal" placeholder="Wt" value="${escapeHtml(wt)}">` +
        `<span class="set-rm">-</span>`;
      row.querySelectorAll("input").forEach((inp) => inp.addEventListener("input", updateLiveModalStats));
      cont.appendChild(row);
    }

    const defaultWt = (last && WEIGHT_OPTIONS.includes(last.weightType) && last.weightType)
      || (WEIGHT_OPTIONS.includes(ex.equipment) ? ex.equipment : "DUMBELL TOTAL");
    appState.modalWeightType = defaultWt;
    renderWeightPills();
    document.getElementById("modal-notes").value = "";

    const yt = document.getElementById("modal-yt-link");
    if (ex.youtubeUrl) {
      yt.href = ex.youtubeUrl;
      yt.classList.remove("hidden");
    } else {
      yt.classList.add("hidden");
    }

    updateLiveModalStats();
    document.getElementById("logger-modal").classList.remove("hidden");
  }

  function renderWeightPills() {
    const wrap = document.getElementById("weight-pills");
    wrap.innerHTML = "";
    WEIGHT_OPTIONS.forEach((opt) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "pill" + (appState.modalWeightType === opt ? " active" : "");
      b.textContent = opt;
      b.addEventListener("click", () => {
        appState.modalWeightType = opt;
        renderWeightPills();
        updateLiveModalStats();
      });
      wrap.appendChild(b);
    });
  }

  function readModalSets() {
    const rows = document.querySelectorAll("#sets-container .set-row");
    const sets = [];
    rows.forEach((row) => {
      const r = row.querySelector(".set-reps").value.trim();
      const w = row.querySelector(".set-wt").value.trim();
      const rmCell = row.querySelector(".set-rm");
      if (r && w) {
        sets.push(`${r}/${w}`);
        const rm = calc1Rm(r, w);
        rmCell.textContent = rm ? `${rm}` : "-";
      } else {
        sets.push("");
        rmCell.textContent = "-";
      }
    });
    return sets;
  }

  function updateLiveModalStats() {
    const sets = readModalSets();
    const top = calcTop1Rm(sets);
    document.getElementById("modal-live-1rm").textContent = top ? String(top) : "-";

    const fb = document.getElementById("modal-form-link");
    if (appState.config.formBase && appState.activeExercise) {
      const u = new URL(appState.config.formBase);
      u.searchParams.set("entry.2955400", appState.activeExercise.name);
      const ids = ["entry.2998771", "entry.2789608", "entry.2135751", "entry.2814641", "entry.2049776"];
      sets.forEach((val, idx) => {
        if (val) u.searchParams.set(ids[idx], val);
      });
      const d = new Date();
      const stamp = `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
      u.searchParams.set("entry.2443894", stamp);
      u.searchParams.set("entry.2955764", appState.modalWeightType);
      const notes = document.getElementById("modal-notes").value.trim();
      if (notes) u.searchParams.set("entry.2264776", notes);
      fb.href = u.toString();
      fb.classList.remove("hidden");
    } else {
      fb.classList.add("hidden");
    }
  }

  async function saveModalWorkout() {
    const ex = appState.activeExercise;
    if (!ex) return;
    const sets = readModalSets();
    if (!sets.some(Boolean)) {
      toast("Enter at least 1 set (reps + weight)");
      return;
    }
    const nowIso = new Date().toISOString();
    const logId = (crypto && crypto.randomUUID)
      ? crypto.randomUUID()
      : `loc-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;

    const entry = {
      logId,
      timestampIso: nowIso,
      startTimeIso: appState.modalStartTimeIso || nowIso,
      exercise: ex.name,
      sets,
      weightType: appState.modalWeightType,
      top1Rm: calcTop1Rm(sets),
      notes: document.getElementById("modal-notes").value.trim()
    };

    await idbOutboxPut(entry);
    appState.outbox = await idbOutboxAll();
    appState.latestByExercise[ex.name] = entry;
    await persistCachedState();

    document.getElementById("logger-modal").classList.add("hidden");
    stopTimer();
    renderAll();

    if (navigator.onLine && appState.config.webAppUrl && appState.config.syncSecret) {
      await syncNow(true);
    } else {
      toast("Saved offline! Ready to sync when online.");
    }
  }

  function applyRemoteState(data) {
    if (!data || !Array.isArray(data.exercises)) return;
    appState.exercises = data.exercises;
    appState.latestByExercise = data.latestByExercise || {};
    appState.recentLogs = data.recentLogs || [];
    if (data.config) {
      if (data.config.rampMultiplier) appState.config.rampMultiplier = Number(data.config.rampMultiplier);
      if (data.config.defaultRecoveryHrs) appState.config.defaultRecoveryHrs = Number(data.config.defaultRecoveryHrs);
      if (data.config.formBase) appState.config.formBase = String(data.config.formBase);
    }
    // Re-apply any still-unsynced local outbox entries over remote snapshot
    appState.outbox.forEach((loc) => {
      const prev = appState.latestByExercise[loc.exercise];
      if (!prev || String(loc.timestampIso) >= String(prev.timestampIso || "")) {
        appState.latestByExercise[loc.exercise] = loc;
      }
    });
  }

  async function persistCachedState() {
    await idbSet("config", appState.config);
    await idbSet("snapshot", {
      exercises: appState.exercises,
      latestByExercise: appState.latestByExercise,
      recentLogs: appState.recentLogs
    });
    populateConfigInputs();
  }

  async function syncNow(silent) {
    if (!appState.config.webAppUrl || !appState.config.syncSecret) {
      if (!silent) toast("Set Web App URL + Sync Secret in Sync tab (or Import Seed JSON)");
      return;
    }
    if (!navigator.onLine) {
      if (!silent) toast("Offline - workouts remain safely queued");
      return;
    }
    try {
      let result;
      if (appState.outbox.length > 0) {
        const resp = await fetch(appState.config.webAppUrl, {
          method: "POST",
          headers: { "Content-Type": "text/plain;charset=utf-8" },
          body: JSON.stringify({
            token: appState.config.syncSecret,
            logs: appState.outbox
          })
        });
        result = await resp.json();
        if (!result.ok) throw new Error(result.error || "Sync POST failed");
        const syncedIds = appState.outbox.map((x) => x.logId);
        await idbOutboxClearIds(syncedIds);
        appState.outbox = await idbOutboxAll();
        if (result.state) applyRemoteState(result.state);
      } else {
        const u = new URL(appState.config.webAppUrl);
        u.searchParams.set("token", appState.config.syncSecret);
        const resp = await fetch(u.toString(), { method: "GET" });
        result = await resp.json();
        if (!result.ok) throw new Error(result.error || "Sync GET failed");
        applyRemoteState(result);
      }
      appState.config.isConnected = true;
      await persistCachedState();
      renderAll();
      toast("Synced with TRG LOG v2");
    } catch (err) {
      toast(`Sync error: ${err.message}`);
    }
  }

  function startTimer(sec) {
    stopTimer();
    appState.timerRemaining = sec;
    const el = document.getElementById("timer-display");
    const tick = () => {
      const m = Math.floor(appState.timerRemaining / 60);
      const s = String(appState.timerRemaining % 60).padStart(2, "0");
      el.textContent = `Rest: ${m}:${s}`;
      if (appState.timerRemaining <= 0) {
        stopTimer();
        el.textContent = "Rest done!";
        toast("Rest timer complete");
        return;
      }
      appState.timerRemaining -= 1;
    };
    tick();
    appState.timerInterval = setInterval(tick, 1000);
  }

  function stopTimer() {
    if (appState.timerInterval) {
      clearInterval(appState.timerInterval);
      appState.timerInterval = null;
    }
    document.getElementById("timer-display").textContent = "Rest: 0:00";
  }

  function populateConfigInputs() {
    document.getElementById("cfg-url").value = appState.config.webAppUrl || "";
    document.getElementById("cfg-secret").value = appState.config.syncSecret || "";
    document.getElementById("cfg-form-base").value = appState.config.formBase || "";
    document.getElementById("cfg-ramp").value = Number(appState.config.rampMultiplier || 0.60).toFixed(2);
  }

  function checkSetupHash() {
    const h = window.location.hash || "";
    if (!h.startsWith("#setup=")) return false;
    try {
      const raw = decodeURIComponent(h.slice(7));
      if (raw.includes("|")) {
        const parts = raw.split("|");
        if (parts[0]) appState.config.webAppUrl = parts[0].trim();
        if (parts[1]) appState.config.syncSecret = parts[1].trim();
        if (parts[2]) appState.config.formBase = parts[2].trim();
      } else {
        const parsed = JSON.parse(atob(raw));
        if (parsed.webAppUrl) appState.config.webAppUrl = parsed.webAppUrl;
        if (parsed.syncSecret) appState.config.syncSecret = parsed.syncSecret;
        if (parsed.formBase) appState.config.formBase = parsed.formBase;
      }
      history.replaceState(null, "", window.location.pathname + window.location.search);
      return true;
    } catch (_e) {
      return false;
    }
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function wireEvents() {
    document.querySelectorAll(".nav-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        appState.tab = btn.dataset.tab;
        document.querySelectorAll(".nav-btn").forEach((b) => b.classList.toggle("active", b === btn));
        document.querySelectorAll(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === `tab-${appState.tab}`));
      });
    });

    document.getElementById("clear-muscle-btn").addEventListener("click", () => {
      appState.selectedMuscle = null;
      renderBodyTab();
    });

    document.getElementById("history-filter").addEventListener("input", renderHistoryTab);
    document.getElementById("sync-btn").addEventListener("click", () => syncNow(false));

    document.getElementById("save-cfg-btn").addEventListener("click", async () => {
      appState.config.webAppUrl = document.getElementById("cfg-url").value.trim();
      appState.config.syncSecret = document.getElementById("cfg-secret").value.trim();
      appState.config.formBase = document.getElementById("cfg-form-base").value.trim();
      appState.config.rampMultiplier = Number(document.getElementById("cfg-ramp").value || 0.60);
      await persistCachedState();
      renderAll();
      await syncNow(false);
    });

    document.getElementById("export-json-btn").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify({
        exportedUtc: new Date().toISOString(),
        config: { rampMultiplier: appState.config.rampMultiplier, defaultRecoveryHrs: appState.config.defaultRecoveryHrs, formBase: appState.config.formBase },
        exercises: appState.exercises,
        latestByExercise: appState.latestByExercise,
        recentLogs: appState.recentLogs,
        outbox: appState.outbox
      }, null, 2)], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `trg_log_backup_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
    });

    document.getElementById("import-seed-file").addEventListener("change", async (ev) => {
      const f = ev.target.files && ev.target.files[0];
      if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        applyRemoteState(data);
        await persistCachedState();
        renderAll();
        toast(`Imported ${appState.exercises.length} exercises offline!`);
      } catch (err) {
        toast(`Invalid JSON seed: ${err.message}`);
      }
    });

    document.getElementById("modal-close-btn").addEventListener("click", () => {
      document.getElementById("logger-modal").classList.add("hidden");
      stopTimer();
    });
    document.getElementById("save-workout-btn").addEventListener("click", saveModalWorkout);
    document.getElementById("modal-notes").addEventListener("input", updateLiveModalStats);
    document.querySelectorAll(".mini-btn[data-sec]").forEach((b) => {
      b.addEventListener("click", () => startTimer(Number(b.dataset.sec)));
    });
    document.getElementById("timer-stop-btn").addEventListener("click", stopTimer);

    window.addEventListener("online", () => {
      renderHeader();
      if (appState.outbox.length > 0) syncNow(true);
    });
    window.addEventListener("offline", renderHeader);
  }

  async function init() {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("./sw.js").catch(() => {});
    }
    const savedCfg = await idbGet("config");
    if (savedCfg) Object.assign(appState.config, savedCfg);
    const savedSnap = await idbGet("snapshot");
    appState.outbox = await idbOutboxAll();
    if (savedSnap) applyRemoteState(savedSnap);

    const gotHashSetup = checkSetupHash();
    if (gotHashSetup) await persistCachedState();

    populateConfigInputs();
    wireEvents();
    renderAll();

    if (gotHashSetup || (navigator.onLine && appState.config.webAppUrl && appState.config.syncSecret)) {
      syncNow(true);
    }
  }

  init();
})();
