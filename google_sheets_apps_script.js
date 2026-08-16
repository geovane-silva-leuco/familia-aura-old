/**
 * Google Apps Script for Google Sheets
 * To be pasted in Extensions > Apps Script
 */

const WEBHOOK_URL = "YOUR_SUPABASE_URL/functions/v1/sheets-sync";
const SECRET = "YOUR_CRON_SECRET"; // Shared secret

function onEdit(e) {
  const sheet = e.source.getActiveSheet();
  const range = e.range;
  
  // Watch the "Comandos" tab
  if (sheet.getName() !== "Comandos") return;
  
  // Watch column C (Mensagem)
  if (range.getColumn() !== 3) return;

  
  const rowIndex = range.getRow();
  if (rowIndex === 1) return; // Header
  
  const phoneNumber = sheet.getRange(rowIndex, 2).getValue(); // Column B
  const instruction = sheet.getRange(rowIndex, 3).getValue(); // Column C

  
  if (!phoneNumber || !instruction) return;
  
  // Check if already processed (column D "Status")
  const currentStatus = sheet.getRange(rowIndex, 4).getValue();
  if (currentStatus && currentStatus.includes("✅")) return;
  
  sheet.getRange(rowIndex, 4).setValue("⏳ Processando...");

  
  try {
    const payload = {
      action: "webhook",
      phoneNumber: phoneNumber.toString(),
      instruction: instruction,
      spreadsheetId: e.source.getId(),
      rowIndex: rowIndex
    };
    
    const options = {
      method: 'post',
      contentType: 'application/json',
      headers: {
        'x-webhook-secret': SECRET
      },
      payload: JSON.stringify(payload)
    };
    
    UrlFetchApp.fetch(WEBHOOK_URL, options);
  } catch (error) {
    sheet.getRange(rowIndex, 4).setValue("❌ Erro: " + error.toString());
  }
}
