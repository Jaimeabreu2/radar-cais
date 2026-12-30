/**
 * Radar CAIS — Backend Leve (Opção 1: Google Sheets + Apps Script)
 * Como usar:
 * 1. Crie uma planilha no Google Sheets (Google Workspace do CAIS).
 * 2. Acesse Extensões -> Apps Script e cole este código.
 * 3. Clique em Implantar -> Nova implantação -> App da Web:
 *    - Executar como: Eu (sua conta)
 *    - Quem pode acessar: Qualquer pessoa (ou Qualquer pessoa em institutocais.org.br)
 * 4. Copie a URL gerada (/exec) e cole em URL_SYNC_SHEETS_PADRAO no frontend/app.js
 *    (ou abra https://jaimeabreu2.github.io/radar-cais/?sheets=SUA_URL_AQUI).
 *
 * Implantacao ativa (GitHub Pages):
 * - Codigo de implantacao: AKfycbx_TXWhKPjhwg7cULIp-H0afHxYWmqYRo3SXOnxG0deJS4LQxqgVw_y5okcfR9_cYFP
 * - App da Web (URL): https://script.google.com/macros/s/AKfycbx_TXWhKPjhwg7cULIp-H0afHxYWmqYRo3SXOnxG0deJS4LQxqgVw_y5okcfR9_cYFP/exec
 */

const NOME_ABA = 'GestaoEquipe';

function _obterAba() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let aba = ss.getSheetByName(NOME_ABA);
  if (!aba) {
    aba = ss.insertSheet(NOME_ABA);
    aba.getRange('A1:B1').setValues([['chave', 'json_estado']]);
  }
  return aba;
}

function doGet() {
  const aba = _obterAba();
  const val = String(aba.getRange('B2').getValue() || '{}');
  return ContentService.createTextOutput(val).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const aba = _obterAba();
  const payload = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
  JSON.parse(payload); // Valida JSON antes de gravar
  aba.getRange('A2:B2').setValues([['gestao_interna', payload]]);
  return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
}
