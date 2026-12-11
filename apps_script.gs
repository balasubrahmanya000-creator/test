// Paste into your Google Sheet: Extensions > Apps Script. Change SECRET first.
const SECRET = "change-this-to-a-long-random-text";
const HEAD = ["ID","Date","Trip Name","Start Odo","End Odo","Distance","Fuel (L)","Price/L",
  "Fuel Cost","Other Expenses","Total Amount","Mileage","Full Tank","Notes"];

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const d = JSON.parse(e.postData.contents);
  if (d.secret !== SECRET) return out({ error: "Unauthorized" });
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const s = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    if (s.getLastRow() === 0) s.appendRow(HEAD);
    if (d.action === "list") {
      return out({ rows: s.getDataRange().getDisplayValues().slice(1) });
    }
    if (d.action === "add") {
      s.appendRow(d.row);
      s.getRange(s.getLastRow(), 2).setNumberFormat("@").setValue(d.row[1]);
      return out({ ok: true });
    }
    const ids = s.getRange(1, 1, s.getLastRow(), 1).getValues().flat().map(String);
    const i = ids.indexOf(String(d.id));
    if (i < 1) return out({ error: "Trip not found" });
    if (d.action === "update") {
      s.getRange(i + 1, 1, 1, d.row.length).setValues([d.row]);
      s.getRange(i + 1, 2).setNumberFormat("@").setValue(d.row[1]);
      return out({ ok: true });
    }
    if (d.action === "delete") {
      s.deleteRow(i + 1);
      return out({ ok: true });
    }
    return out({ error: "Unknown action" });
  } finally {
    lock.releaseLock();
  }
}
