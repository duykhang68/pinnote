/**
 * HSBC Sao Kê — duplicate tx_id scanner (READ-ONLY, diagnostic only).
 *
 * Paste into the HSBC Balance Tracker Apps Script project next to Code.gs
 * and run `checkDuplicateTxIds_` once (Run > checkDuplicateTxIds_), then
 * read the result in View > Logs. It never writes to the sheet.
 *
 * It reports: total rows, unique tx_id count, and every tx_id that appears
 * more than once (with occurred_at / direction / amount of each copy) so
 * the owner can decide whether to clean the sheet or rely on the Worker
 * dedup (worker/index.ts keeps the first/newest row per tx_id).
 */
function checkDuplicateTxIds_() {
  var rows = readAllHsbcTransactions_();
  var byId = {};
  var order = [];
  for (var i = 0; i < rows.length; i++) {
    var id = rows[i].messageId;
    if (!byId[id]) {
      byId[id] = [];
      order.push(id);
    }
    byId[id].push(rows[i]);
  }
  var duplicates = order.filter(function (id) { return byId[id].length > 1; });
  Logger.log('Total rows: %s | Unique tx_id: %s | Duplicate tx_id: %s', rows.length, order.length, duplicates.length);
  for (var j = 0; j < duplicates.length; j++) {
    var copies = byId[duplicates[j]];
    for (var k = 0; k < copies.length; k++) {
      Logger.log(
        'DUP %s copy %s/%s occurred=%s direction=%s amountAbs=%s raw=%s',
        duplicates[j], k + 1, copies.length,
        copies[k].occurredIso, copies[k].direction, copies[k].amountAbs, copies[k].rawContent
      );
    }
  }
  if (duplicates.length === 0) Logger.log('OK: no duplicate tx_id in sheet.');
  return { totalRows: rows.length, uniqueTxIds: order.length, duplicateTxIds: duplicates };
}
