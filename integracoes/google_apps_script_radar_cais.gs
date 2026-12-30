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
 * - Planilha (Pipeline CAIS): https://docs.google.com/spreadsheets/d/1BSA1kKkHa4MfEsXtZcbGBF6etgiHot0YxXfUFRu4GnM/edit?usp=sharing
 */

const NOME_ABA = 'GestaoEquipe';
const NOME_ABA_VISUAL = 'Pipeline CAIS';

function _obterAba() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let aba = ss.getSheetByName(NOME_ABA);
  if (!aba) {
    aba = ss.insertSheet(NOME_ABA);
    aba.getRange('A1:B1').setValues([['chave', 'json_estado']]);
  }
  return aba;
}

function _obterAbaVisual() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let aba = ss.getSheetByName(NOME_ABA_VISUAL);
  if (!aba) {
    aba = ss.insertSheet(NOME_ABA_VISUAL, 0);
  }
  return aba;
}

function _atualizarPipelineVisual(linhas) {
  const aba = _obterAbaVisual();
  const filtroAntigo = aba.getFilter();
  if (filtroAntigo) filtroAntigo.remove();
  aba.clear();

  const cabecalho = [[
    'Etapa do Funil', 'Edital', 'Órgão', 'Nota CAIS',
    'Prazo', 'Responsável', 'Checklist', 'Notas da Equipe', 'Favorito', 'Link Oficial'
  ]];
  aba.getRange(1, 1, 1, 10)
    .setValues(cabecalho)
    .setBackground('#006CA8')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
  aba.setFrozenRows(1);
  aba.setRowHeight(1, 32);

  if (!Array.isArray(linhas) || linhas.length === 0) {
    aba.getRange(2, 1, 1, 10).setValues([[
      '1. Em Triagem / Radar', 'Nenhuma oportunidade movimentada ainda', '-', '-', '-', '-', '0',
      'Edite notas, checklist, responsável ou etapa no Radar CAIS para preencher automaticamente.', 'Não', ''
    ]]);
    aba.getRange(2, 1, 1, 10).setBackground('#F5F9FE').setFontColor('#334155');
  } else {
    aba.getRange(2, 1, linhas.length, 10).setValues(linhas);
    for (let i = 0; i < linhas.length; i++) {
      const etapa = String(linhas[i][0] || '');
      let corLinha = (i % 2 === 0) ? '#FFFFFF' : '#EBF3FC';
      if (etapa.indexOf('4.') === 0) corLinha = '#DCFCE7';
      else if (etapa.indexOf('3.') === 0) corLinha = '#E0F2FE';
      else if (etapa.indexOf('2.') === 0) corLinha = '#FEF3C7';

      aba.getRange(i + 2, 1, 1, 10)
        .setBackground(corLinha)
        .setFontColor('#0F172A')
        .setVerticalAlignment('middle')
        .setWrap(true);
    }
    aba.getRange(1, 1, linhas.length + 1, 10).createFilter();
  }

  const larguras = [195, 320, 140, 85, 130, 150, 85, 300, 90, 220];
  for (let c = 0; c < larguras.length; c++) {
    aba.setColumnWidth(c + 1, larguras[c]);
  }
}

function doGet() {
  const aba = _obterAba();
  let val = String(aba.getRange('B2').getValue() || '{}');
  try {
    const parsed = JSON.parse(val);
    if (parsed && parsed.gestao && typeof parsed.gestao === 'object') {
      val = JSON.stringify(parsed.gestao);
    }
  } catch (_) {}
  return ContentService.createTextOutput(val).setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  const aba = _obterAba();
  const payload = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
  const parsed = JSON.parse(payload); // Valida JSON antes de gravar
  const gestaoJson = (parsed && parsed.gestao && typeof parsed.gestao === 'object')
    ? JSON.stringify(parsed.gestao)
    : payload;
  aba.getRange('A2:B2').setValues([['gestao_interna', gestaoJson]]);

  if (parsed && Array.isArray(parsed.pipelineVisual)) {
    _atualizarPipelineVisual(parsed.pipelineVisual);
  }
  const sheetUrl = SpreadsheetApp.getActiveSpreadsheet().getUrl();
  return ContentService.createTextOutput(JSON.stringify({ ok: true, sheetUrl: sheetUrl })).setMimeType(ContentService.MimeType.JSON);
}
