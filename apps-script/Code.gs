/**
 * TRG LOG v2 — Bound Google Apps Script (Code.gs)
 * Paste into Extensions -> Apps Script in your TRG LOG v2 spreadsheet.
 * Deploy -> New deployment -> Web app (Execute as: Me, Who has access: Anyone).
 * Paste the /exec URL into CONFIG!B7, then open CONFIG!B9 on your iPhone.
 */

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu("TRG LOG")
    .addItem("Refresh Dashboard Timestamps", "refreshTimestamps")
    .addItem("Show iPhone Setup Instructions", "showSetupHelp")
    .addToUi();
}

function refreshTimestamps() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  setCfg_(ss, "LastSyncUTC", new Date().toISOString());
  SpreadsheetApp.flush();
}

function showSetupHelp() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var webUrl = getCfg_(ss, "WebAppURL");
  var pwaUrl = getCfg_(ss, "PWA_URL");
  var msg = webUrl
    ? "WebAppURL is set. Open CONFIG!B9 ('1-Tap iPhone PWA Setup') on your iPhone Safari, then Share -> Add to Home Screen."
    : "1. Deploy -> New deployment -> Web app (Execute as: Me, Access: Anyone).\n2. Copy the /exec URL into CONFIG!B7.\n3. Open CONFIG!B9 on your iPhone (" + pwaUrl + ").";
  SpreadsheetApp.getUi().alert("TRG LOG v2 Setup", msg, SpreadsheetApp.getUi().ButtonSet.OK);
}

function onFormSubmit(e) {
  if (!e || !e.namedValues) return;
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var logSheet = ss.getSheetByName("LOG");
  var nv = e.namedValues;
  var pick = function (name) {
    return nv[name] && nv[name][0] ? String(nv[name][0]).trim() : "";
  };
  var ex = pick("Exercise");
  if (!ex) return;

  var tsRaw = pick("Timestamp");
  var tsDate = tsRaw ? new Date(tsRaw) : new Date();
  var startRaw = pick("START TIME (min)");
  var startDate = startRaw ? new Date(startRaw) : "";
  var logId = "form-" + Utilities.getUuid().slice(0, 8);
  var nextRow = logSheet.getLastRow() + 1;

  // Write only columns A:K so ARRAYFORMULA (L) & BYROW (M) stay intact
  logSheet.getRange(nextRow, 1, 1, 11).setValues([[
    logId,
    tsDate,
    ex,
    pick("SET 1\uFE0F\u20E3 REP/ WT") || pick("SET 1 REP/ WT"),
    pick("SET 2\uFE0F\u20E3 REP/ WT") || pick("SET 2 REP/ WT"),
    pick("SET 3\uFE0F\u20E3 REP/ WT") || pick("SET 3 REP/ WT"),
    pick("SET 4\uFE0F\u20E3 REP/ WT") || pick("SET 4 REP/ WT"),
    pick("SET 5\uFE0F\u20E3 REP/ WT") || pick("SET 5 REP/ WT"),
    startDate,
    pick("WEIGHT"),
    pick("Comment")
  ]]);
  setCfg_(ss, "LastSyncUTC", new Date().toISOString());
}

function doGet(e) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var token = (e && e.parameter && e.parameter.token) ? String(e.parameter.token).trim() : "";
  if (!token || token !== getCfg_(ss, "SyncSecret")) {
    return jsonOut_({ ok: false, error: "Unauthorized token" });
  }
  return jsonOut_(buildState_(ss));
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var body = JSON.parse((e && e.postData && e.postData.contents) || "{}");
    var token = body.token ? String(body.token).trim() : "";
    if (!token || token !== getCfg_(ss, "SyncSecret")) {
      return jsonOut_({ ok: false, error: "Unauthorized token" });
    }

    var incoming = Array.isArray(body.logs) ? body.logs : [];
    var logSheet = ss.getSheetByName("LOG");
    var lastRow = logSheet.getLastRow();
    var existingIds = {};
    if (lastRow >= 2) {
      var idVals = logSheet.getRange(2, 1, lastRow - 1, 1).getValues();
      for (var i = 0; i < idVals.length; i++) {
        if (idVals[i][0]) existingIds[String(idVals[i][0])] = true;
      }
    }

    var toInsert = [];
    var skipped = 0;
    for (var j = 0; j < incoming.length; j++) {
      var item = incoming[j];
      var logId = String(item.logId || "").trim() || ("pwa-" + Utilities.getUuid().slice(0, 8));
      if (existingIds[logId]) {
        skipped++;
        continue;
      }
      existingIds[logId] = true;
      var sets = Array.isArray(item.sets) ? item.sets : [];
      var tsDate = item.timestampIso ? new Date(item.timestampIso) : new Date();
      var startDate = item.startTimeIso ? new Date(item.startTimeIso) : "";
      toInsert.push([
        logId,
        tsDate,
        String(item.exercise || "").trim(),
        sets[0] || "",
        sets[1] || "",
        sets[2] || "",
        sets[3] || "",
        sets[4] || "",
        startDate,
        String(item.weightType || "").trim(),
        String(item.notes || "").trim()
      ]);
    }

    if (toInsert.length > 0) {
      logSheet.getRange(lastRow + 1, 1, toInsert.length, 11).setValues(toInsert);
    }
    setCfg_(ss, "LastSyncUTC", new Date().toISOString());
    SpreadsheetApp.flush();

    return jsonOut_({
      ok: true,
      inserted: toInsert.length,
      skipped: skipped,
      state: buildState_(ss)
    });
  } finally {
    lock.releaseLock();
  }
}

function buildState_(ss) {
  var exSheet = ss.getSheetByName("EXERCISES");
  var logSheet = ss.getSheetByName("LOG");

  var exRows = exSheet.getDataRange().getValues();
  var exercises = [];
  for (var i = 1; i < exRows.length; i++) {
    var r = exRows[i];
    if (!r[0] || r[9] === false || String(r[9]).toUpperCase() === "FALSE") continue;
    exercises.push({
      name: String(r[0]).trim(),
      primaryMuscle: String(r[1] || "").trim(),
      secondaryMuscles: String(r[2] || "").split(",").map(function (s) { return s.trim(); }).filter(Boolean),
      equipment: String(r[3] || "").trim(),
      cycleDays: String(r[4] || "").split(",").map(function (s) { return s.trim(); }).filter(Boolean),
      recoveryHrs: Number(r[5] || 48),
      repMin: Number(r[6] || 8),
      repMax: Number(r[7] || 12),
      youtubeUrl: String(r[8] || "").trim(),
      notes: String(r[10] || "").trim()
    });
  }

  var lastLogRow = logSheet.getLastRow();
  var logRows = lastLogRow >= 2 ? logSheet.getRange(2, 1, lastLogRow - 1, 13).getValues() : [];
  var latestByExercise = {};
  var recent = [];

  for (var k = 0; k < logRows.length; k++) {
    var lr = logRows[k];
    var exName = String(lr[2] || "").trim();
    if (!exName) continue;
    var tsIso = (lr[1] instanceof Date) ? lr[1].toISOString() : String(lr[1] || "");
    var obj = {
      logId: String(lr[0] || ""),
      timestampIso: tsIso,
      exercise: exName,
      sets: [lr[3], lr[4], lr[5], lr[6], lr[7]].map(function (v) { return String(v || ""); }),
      weightType: String(lr[9] || ""),
      notes: String(lr[10] || ""),
      top1Rm: (typeof lr[12] === "number" && lr[12] > 0) ? Math.round(lr[12] * 10) / 10 : null
    };
    recent.push(obj);
    var prev = latestByExercise[exName];
    if (!prev || tsIso >= prev.timestampIso) {
      latestByExercise[exName] = obj;
    }
  }

  recent.sort(function (a, b) { return String(b.timestampIso).localeCompare(String(a.timestampIso)); });

  return {
    ok: true,
    schemaVersion: 2,
    generatedUtc: new Date().toISOString(),
    config: {
      rampMultiplier: Number(getCfg_(ss, "RampMultiplier") || 0.60),
      defaultRecoveryHrs: Number(getCfg_(ss, "DefaultRecoveryHrs") || 48),
      formBase: String(getCfg_(ss, "FormBaseURL") || "")
    },
    exercises: exercises,
    latestByExercise: latestByExercise,
    recentLogs: recent.slice(0, 120)
  };
}

function getCfg_(ss, key) {
  var rows = ss.getSheetByName("CONFIG").getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).trim() === key) return String(rows[i][1] || "").trim();
  }
  return "";
}

function setCfg_(ss, key, val) {
  var sh = ss.getSheetByName("CONFIG");
  var rows = sh.getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][0]).trim() === key) {
      sh.getRange(i + 1, 2).setValue(val);
      return;
    }
  }
}

function jsonOut_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
