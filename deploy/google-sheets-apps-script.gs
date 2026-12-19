/** @OnlyCurrentDoc */
/* Google Sheets: RSVPs.
   Paste into the sheet's Extensions → Apps Script, then Deploy → New deployment → Web app
   (Execute as: Me, Who has access: Anyone). The website posts each new RSVP here; the web app's long private URL is what keeps it to the website. */
const HEADERS = ['Time (IST)', 'Name', 'Phone', 'Response', 'Guests', 'Functions', 'Arrival date', 'Arrival time', 'Arrival place', 'Notes', 'Reference'];

function doPost(e) {
  const d = JSON.parse(e.postData.contents || '{}');
  if (!d.name || !d.reference) return ContentService.createTextOutput('ignored');
  const lock = LockService.getScriptLock(); lock.waitLock(10000);
  try {
    const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    if (sheet.getLastRow() === 0) { sheet.appendRow(HEADERS); sheet.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold'); sheet.setFrozenRows(1); }
    const when = Utilities.formatDate(new Date(d.time || Date.now()), 'Asia/Kolkata', 'dd MMM yyyy, h:mm a');
    // phone numbers are written as text so Sheets keeps the + and leading zeros
    sheet.appendRow([when, d.name, d.phone ? "'" + d.phone : '', d.response, d.guests, d.functions, d.arrival_date, d.arrival_time, d.arrival_place, d.notes, d.reference]);
  } finally { lock.releaseLock(); }
  return ContentService.createTextOutput('ok');
}
