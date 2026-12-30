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
const NOME_ABA_DESTINATARIOS = 'DestinatariosEmail';

function _obterAba() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let aba = ss.getSheetByName(NOME_ABA);
  if (!aba) {
    aba = ss.insertSheet(NOME_ABA);
    aba.getRange('A1:B1').setValues([['chave', 'json_estado']]);
  }
  return aba;
}

function _obterAbaDestinatarios() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let aba = ss.getSheetByName(NOME_ABA_DESTINATARIOS);
  if (!aba) {
    aba = ss.insertSheet(NOME_ABA_DESTINATARIOS);
    aba.getRange('A1:C1')
      .setValues([['E-mail', 'Nome / Área (opcional)', 'Ativo (SIM/NAO)']])
      .setBackground('#006CA8')
      .setFontColor('#FFFFFF')
      .setFontWeight('bold');
    aba.setFrozenRows(1);
    aba.setColumnWidth(1, 280);
    aba.setColumnWidth(2, 220);
    aba.setColumnWidth(3, 140);
  }
  return aba;
}

function configurarAbaDestinatarios() {
  _obterAbaDestinatarios();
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

  const totalCols = 12;
  const arrLinhas = Array.isArray(linhas) ? linhas : [];
  let qtdTriagem = 0, qtdArticulacao = 0, qtdRedacao = 0, qtdSubmetido = 0, qtdCritico = 0;
  for (let i = 0; i < arrLinhas.length; i++) {
    const et = String(arrLinhas[i][0] || '');
    const st = String(arrLinhas[i][1] || '');
    if (et.indexOf('4.') === 0) qtdSubmetido++;
    else if (et.indexOf('3.') === 0) qtdRedacao++;
    else if (et.indexOf('2.') === 0) qtdArticulacao++;
    else qtdTriagem++;
    if (st.indexOf('Crítico') !== -1) qtdCritico++;
  }

  const agoraFmt = Utilities.formatDate(new Date(), Session.getScriptTimeZone() || 'America/Fortaleza', 'dd/MM/yyyy HH:mm');
  aba.getRange(1, 1, 1, totalCols)
    .setValues([['📊 PIPELINE CAIS — Acompanhamento de Oportunidades', '', '', '', '', '', '', '', '', '', 'Atualizado:', agoraFmt]])
    .setBackground('#1B4366')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
  aba.getRange(1, 1, 1, 10).merge();
  aba.setRowHeight(1, 30);

  aba.getRange(2, 1, 1, totalCols)
    .setValues([[
      'Total no Funil: ' + arrLinhas.length,
      '⚠️ Críticos (≤7d): ' + qtdCritico,
      '1. Triagem: ' + qtdTriagem,
      '2. Articulação: ' + qtdArticulacao,
      '3. Redação: ' + qtdRedacao,
      '4. Submetidos: ' + qtdSubmetido,
      '', '', '', '', '', ''
    ]])
    .setBackground('#EBF3FC')
    .setFontColor('#0F172A')
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
  aba.setRowHeight(2, 26);

  const cabecalho = [[
    'Etapa do Funil', 'Status do Edital', 'Edital', 'Órgão', 'Nota CAIS',
    'Recurso / Valor', 'Prazo', 'Responsável', 'Checklist', 'Notas da Equipe', 'Favorito', 'Link Oficial'
  ]];
  aba.getRange(3, 1, 1, totalCols)
    .setValues(cabecalho)
    .setBackground('#006CA8')
    .setFontColor('#FFFFFF')
    .setFontWeight('bold')
    .setVerticalAlignment('middle');
  aba.setFrozenRows(3);
  aba.setRowHeight(3, 32);

  if (arrLinhas.length === 0) {
    aba.getRange(4, 1, 1, totalCols).setValues([[
      '1. Em Triagem / Radar', '🟢 Aberto', 'Nenhuma oportunidade movimentada ainda', '-', '-', '-', '-', '-', '0',
      'Edite notas, checklist, responsável ou etapa no Radar CAIS para preencher automaticamente.', 'Não', ''
    ]]);
    aba.getRange(4, 1, 1, totalCols).setBackground('#F5F9FE').setFontColor('#334155');
  } else {
    aba.getRange(4, 1, arrLinhas.length, totalCols).setValues(arrLinhas);
    for (let i = 0; i < arrLinhas.length; i++) {
      const rowNum = i + 4;
      const etapa = String(arrLinhas[i][0] || '');
      const status = String(arrLinhas[i][1] || '');
      const urlLink = String(arrLinhas[i][11] || '').trim();

      let corLinha = (i % 2 === 0) ? '#FFFFFF' : '#EBF3FC';
      if (etapa.indexOf('4.') === 0) corLinha = '#DCFCE7';
      else if (etapa.indexOf('3.') === 0) corLinha = '#E0F2FE';
      else if (etapa.indexOf('2.') === 0) corLinha = '#FEF3C7';

      aba.getRange(rowNum, 1, 1, totalCols)
        .setBackground(corLinha)
        .setFontColor('#0F172A')
        .setVerticalAlignment('middle')
        .setWrap(true);

      // Destaque visual na coluna Status do Edital
      const celStatus = aba.getRange(rowNum, 2);
      if (status.indexOf('Crítico') !== -1) {
        celStatus.setBackground('#FEE2E2').setFontColor('#B91C1C').setFontWeight('bold');
      } else if (status.indexOf('Encerrado') !== -1) {
        celStatus.setBackground('#F1F5F9').setFontColor('#64748B');
      } else if (status.indexOf('Atenção') !== -1) {
        celStatus.setBackground('#FEF3C7').setFontColor('#92400E').setFontWeight('bold');
      } else {
        celStatus.setBackground('#ECFDF5').setFontColor('#15803D').setFontWeight('bold');
      }

      // Hiperlink clicável compatível com qualquer idioma do Google Sheets
      if (/^https?:\/\//i.test(urlLink)) {
        const rich = SpreadsheetApp.newRichTextValue()
          .setText('Abrir Edital ↗')
          .setLinkUrl(urlLink)
          .build();
        aba.getRange(rowNum, 12).setRichTextValue(rich).setFontColor('#007BBC').setFontWeight('bold');
      }
    }
    aba.getRange(3, 1, arrLinhas.length + 1, totalCols).createFilter();
  }

  const larguras = [190, 145, 310, 135, 85, 145, 125, 145, 110, 290, 85, 130];
  for (let c = 0; c < larguras.length; c++) {
    aba.setColumnWidth(c + 1, larguras[c]);
  }
}

function doGet(e) {
  const params = (e && e.parameter) ? e.parameter : {};
  if (params.acao === 'destinatarios') {
    const tokenConfig = PropertiesService.getScriptProperties().getProperty('TOKEN_DESTINATARIOS') || '';
    if (tokenConfig && params.token !== tokenConfig) {
      return ContentService.createTextOutput(JSON.stringify({ ok: false, erro: 'token_invalido' }))
        .setMimeType(ContentService.MimeType.JSON);
    }
    const abaDest = _obterAbaDestinatarios();
    const ultimaLinha = abaDest.getLastRow();
    const emails = [];
    if (ultimaLinha >= 2) {
      const valores = abaDest.getRange(2, 1, ultimaLinha - 1, 3).getValues();
      for (let i = 0; i < valores.length; i++) {
        const email = String(valores[i][0] || '').trim();
        const ativo = String(valores[i][2] || 'SIM').trim().toUpperCase();
        if (email.indexOf('@') !== -1 && ativo !== 'NAO' && ativo !== 'NÃO' && ativo !== 'FALSE') {
          emails.push(email);
        }
      }
    }
    return ContentService.createTextOutput(JSON.stringify({ ok: true, emails: emails }))
      .setMimeType(ContentService.MimeType.JSON);
  }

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

  // Mescla segura por edital para evitar perda de edições simultâneas da equipe
  let atual = {};
  try {
    const rawAtual = String(aba.getRange('B2').getValue() || '{}');
    const parsedAtual = JSON.parse(rawAtual);
    atual = (parsedAtual && parsedAtual.gestao && typeof parsedAtual.gestao === 'object')
      ? parsedAtual.gestao
      : (parsedAtual && typeof parsedAtual === 'object' ? parsedAtual : {});
  } catch (_) {
    atual = {};
  }

  const recebido = (parsed && parsed.gestao && typeof parsed.gestao === 'object') ? parsed.gestao : parsed;
  if (recebido && typeof recebido === 'object' && !Array.isArray(recebido)) {
    Object.keys(recebido).forEach(function (id) {
      atual[id] = recebido[id];
    });
  }

  aba.getRange('A2:B2').setValues([['gestao_interna', JSON.stringify(atual)]]);

  if (parsed && Array.isArray(parsed.pipelineVisual)) {
    _atualizarPipelineVisual(parsed.pipelineVisual);
  }
  const sheetUrl = SpreadsheetApp.getActiveSpreadsheet().getUrl();
  return ContentService.createTextOutput(JSON.stringify({ ok: true, sheetUrl: sheetUrl })).setMimeType(ContentService.MimeType.JSON);
}
