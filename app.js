/**
 * RADAR CAIS — CONTROLLER JAVASCRIPT ULTRA DIDÁTICO & INTUITIVO (10/10)
 * Instituto CAIS (Centro Ágil de Inovação e Saber)
 * Interface limpa: Cards escaneáveis na tela inicial e Master Pop-up com detalhes completos.
 */

document.addEventListener('DOMContentLoaded', () => {
  // Estado global da aplicação
  let editais = [];
  let editaisFiltrados = [];
  let editalSelecionado = null;
  let modoVisualizacao = 'cards'; // 'cards', 'tabela', 'cronograma' ou 'pipeline'
  let varreduraEmProgresso = false;
  let filtrarApenasFavoritos = false;
  let filtrarApenasNovos7d = false;
  let filtroTrilhaFomento = '';
  let limiteCardsVisiveis = 24;
  let idsComparacao = [];
  const paginacaoCards = document.getElementById('paginacaoCards');
  const barraComparador = document.getElementById('barraComparador');
  const fundoModalComparador = document.getElementById('fundoModalComparador');
  const conteudoComparadorModal = document.getElementById('conteudoComparadorModal');
  const btnFecharComparador = document.getElementById('btnFecharComparador');
  const tituloModalComparador = document.getElementById('tituloModalComparador');
  const subtituloModalComparador = document.getElementById('subtituloModalComparador');
  const isServidorLocal = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  const isGitHubPages = window.location.hostname.endsWith('github.io');
  const CHAVE_STORAGE_GESTAO = 'radar_cais_gestao_v1';
  const CHAVE_URL_SHEETS_GITHUB = 'radar_cais_sheets_url_v1';
  const URL_SYNC_SHEETS_PADRAO = 'https://script.google.com/macros/s/AKfycbx_TXWhKPjhwg7cULIp-H0afHxYWmqYRo3SXOnxG0deJS4LQxqgVw_y5okcfR9_cYFP/exec'; // Ativo somente quando isGitHubPages === true
  const URL_PLANILHA_SHEETS_PADRAO = 'https://docs.google.com/spreadsheets/d/1BSA1kKkHa4MfEsXtZcbGBF6etgiHot0YxXfUFRu4GnM/edit?usp=sharing';
  const CHAVE_URL_PLANILHA_SHEETS = 'radar_cais_url_planilha_sheets_v1';
  let gestaoInterna = carregarGestaoLocal();
  let _timerSyncSheets = null;

  /* ============================================================================
     LEMBRETE DE ALINHAMENTO COM LUCAS COSTA / BRUNO (CLOUD) — MODELO DE BACKEND DEFINITIVO
     Enquanto aguardamos retorno do Cloud, a Opção 1 (Google Sheets + Pipeline CAIS) roda apenas no GitHub Pages.
     Se o site oficial (via Bitbucket) usar hospedagem estática, liberar o domínio oficial em obterUrlSheetsGitHub().
     Opções pendentes de aprovação do Cloud para o Bitbucket / domínio oficial:
       - Opção 2: Supabase (PostgreSQL + Auth @institutocais.org.br + API REST automática)
       - Opção 3: Container/VM com o próprio agente_editais_cais.py --web (SQLite + API já prontos)
       - Opção 4: Cloudflare Workers + D1 (SQLite na borda integrado ao domínio institutocais.org.br)
     ============================================================================ */
  function obterUrlSheetsGitHub() {
    if (!isGitHubPages) return '';
    try {
      const params = new URLSearchParams(window.location.search);
      const paramUrl = (params.get('sheets') || '').trim();
      if (paramUrl && paramUrl.startsWith('https://script.google.com/')) {
        localStorage.setItem(CHAVE_URL_SHEETS_GITHUB, paramUrl);
      }
      return (localStorage.getItem(CHAVE_URL_SHEETS_GITHUB) || URL_SYNC_SHEETS_PADRAO || '').trim();
    } catch (_) {
      return URL_SYNC_SHEETS_PADRAO;
    }
  }

  async function carregarGestaoSheets() {
    const url = obterUrlSheetsGitHub();
    if (!url) return false;
    try {
      const resp = await fetch(url, { method: 'GET', cache: 'no-store' });
      if (!resp.ok) return false;
      let remoto = await resp.json();
      if (remoto && typeof remoto === 'object' && !Array.isArray(remoto)) {
        if (remoto.gestao && typeof remoto.gestao === 'object' && !Array.isArray(remoto.gestao)) {
          remoto = remoto.gestao;
        }
        gestaoInterna = { ...gestaoInterna, ...remoto };
        try { localStorage.setItem(CHAVE_STORAGE_GESTAO, JSON.stringify(gestaoInterna)); } catch (_) {}
        return true;
      }
    } catch (_) {}
    return false;
  }

  function montarPipelineVisualSheets(gestaoObj) {
    const mapaEtapas = {
      triagem: '1. Em Triagem / Radar',
      articulacao: '2. Articulação de Parceiros',
      redacao: '3. Redigindo Proposta',
      submetido: '4. Proposta Submetida',
    };
    const ordemEtapa = { submetido: 4, redacao: 3, articulacao: 2, triagem: 1 };
    const lista = [];
    const baseEditais = (typeof editais !== 'undefined' && Array.isArray(editais)) ? editais : [];

    Object.entries(gestaoObj || {}).forEach(([id, info]) => {
      if (!info || typeof info !== 'object') return;
      const etapa = info.etapa || 'triagem';
      const responsavel = String(info.responsavel || '').trim();
      const notas = String(info.notas || '').trim();
      const fav = Boolean(info.favorito);
      const checksObj = (info.checks && typeof info.checks === 'object') ? info.checks : {};
      const checksMarcados = Object.values(checksObj).filter(Boolean).length;
      const temInteracao = etapa !== 'triagem' || responsavel || notas || fav || checksMarcados > 0;
      if (!temInteracao) return;

      const ed = baseEditais.find(item => item.id_edital === id) || {};
      const notaNum = Number(ed.score_ponderado || 0);
      const dias = (typeof calcularDiasRestantes === 'function') ? calcularDiasRestantes(ed.prazo_submissao) : null;
      let statusEdital = '🟢 Fluxo Contínuo';
      if (dias !== null) {
        if (dias < 0) statusEdital = '⚫ Encerrado';
        else if (dias <= 7) statusEdital = `🔴 Crítico (${dias}d)`;
        else if (dias <= 20) statusEdital = `🟡 Atenção (${dias}d)`;
        else statusEdital = `🟢 Aberto (${dias}d)`;
      }
      const valorTexto = (typeof resumirValorCard === 'function' && ed.valor_financiado)
        ? resumirValorCard(ed.valor_financiado)
        : (ed.valor_financiado || 'Consultar edital');

      lista.push({
        _ordem: ordemEtapa[etapa] || 1,
        _nota: notaNum,
        linha: [
          mapaEtapas[etapa] || etapa,
          statusEdital,
          ed.titulo || id,
          ed.orgao || '-',
          notaNum ? notaNum.toFixed(1) : '-',
          valorTexto,
          ed.prazo_submissao || 'Consultar edital',
          responsavel || '-',
          checksMarcados > 0 ? `${checksMarcados} marcado(s)` : '0',
          notas || '-',
          fav ? '⭐ Sim' : 'Não',
          ed.link || '',
        ],
      });
    });

    lista.sort((a, b) => (b._ordem - a._ordem) || (b._nota - a._nota));
    return lista.map(item => item.linha);
  }

  function sincronizarGestaoSheets(payload) {
    const url = obterUrlSheetsGitHub();
    if (!url) return;
    clearTimeout(_timerSyncSheets);
    _timerSyncSheets = setTimeout(() => {
      const dadosGestao = payload || gestaoInterna;
      fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          gestao: dadosGestao,
          pipelineVisual: montarPipelineVisualSheets(dadosGestao),
        }),
      })
        .then(r => (r && r.ok ? r.json() : null))
        .then(res => {
          if (res && res.sheetUrl) {
            try { localStorage.setItem(CHAVE_URL_PLANILHA_SHEETS, String(res.sheetUrl).trim()); } catch (_) {}
          }
        })
        .catch(() => {});
    }, 800);
  }

  function abrirPlanilhaPipelineSheets() {
    let urlPlanilha = '';
    try {
      urlPlanilha = (localStorage.getItem(CHAVE_URL_PLANILHA_SHEETS) || URL_PLANILHA_SHEETS_PADRAO || '').trim();
    } catch (_) {
      urlPlanilha = URL_PLANILHA_SHEETS_PADRAO;
    }
    if (!urlPlanilha) {
      const informada = window.prompt('Cole o link da planilha Google Sheets (Pipeline CAIS) para abrir com 1 clique:', '');
      if (!informada) return;
      const limpa = informada.trim();
      if (!/^https:\/\/docs\.google\.com\/spreadsheets\//i.test(limpa)) {
        mostrarToast('Informe um link válido do Google Sheets (https://docs.google.com/spreadsheets/...).', 'aviso');
        return;
      }
      urlPlanilha = limpa;
      try { localStorage.setItem(CHAVE_URL_PLANILHA_SHEETS, urlPlanilha); } catch (_) {}
    }
    window.open(urlPlanilha, '_blank', 'noopener,noreferrer');
  }

  // Elementos da Interface
  const painelInicialLimpo = document.getElementById('painelInicialLimpo');
  const painelFiltros = document.getElementById('painelFiltros');
  const areaResultados = document.getElementById('areaResultados');
  const gridCartoes = document.getElementById('gridCartoes');
  const wrapperTabela = document.getElementById('wrapperTabela');
  const corpoTabela = document.getElementById('corpoTabela');
  const wrapperCronograma = document.getElementById('wrapperCronograma');
  const wrapperPipeline = document.getElementById('wrapperPipeline');
  const estadoVazio = document.getElementById('estadoVazio');
  const contadorResultados = document.getElementById('contadorResultados');

  // Guia 1, 2, 3 retrátil
  const btnToggleGuia = document.getElementById('btnToggleGuia');
  const gridPassos = document.getElementById('gridPassos');
  const textoToggleGuia = document.getElementById('textoToggleGuia');

  // Filtros e busca
  const campoBusca = document.getElementById('campoBusca');
  const btnLimparBusca = document.getElementById('btnLimparBusca');
  const dicaAtalhoBusca = document.getElementById('dicaAtalhoBusca');
  const chipsContainer = document.getElementById('chipsContainer');
  const filtroDecisao = document.getElementById('filtroDecisao');
  const filtroOrgao = document.getElementById('filtroOrgao');
  const filtroPrazo = document.getElementById('filtroPrazo');
  const filtroLaboratorio = document.getElementById('filtroLaboratorio');
  const filtroProtagonismo = document.getElementById('filtroProtagonismo');
  const selectOrdenacao = document.getElementById('selectOrdenacao');
  const barraTrilhasFomento = document.getElementById('barraTrilhasFomento');
  const chkOcultarEncerrados = document.getElementById('chkOcultarEncerrados');
  const btnResetarFiltros = document.getElementById('btnResetarFiltros');
  const btnLimparFiltrosTopo = document.getElementById('btnLimparFiltrosTopo');
  const btnToggleFiltros = document.getElementById('btnToggleFiltros');
  const textoToggleFiltros = document.getElementById('textoToggleFiltros');
  const corpoPainelFiltros = document.getElementById('corpoPainelFiltros');

  // Cards KPI Clicáveis
  const cardKpiTotal = document.getElementById('cardKpiTotal');
  const cardKpiGo = document.getElementById('cardKpiGo');
  const cardKpiUrgentes = document.getElementById('cardKpiUrgentes');

  // Alternadores e botões de ação
  const btnModoCards = document.getElementById('btnModoCards');
  const btnModoTabela = document.getElementById('btnModoTabela');
  const btnModoCronograma = document.getElementById('btnModoCronograma');
  const btnModoPipeline = document.getElementById('btnModoPipeline');
  const btnVarreduraTopo = document.getElementById('btnVarreduraTopo');
  const btnIniciarVarreduraCentral = document.getElementById('btnIniciarVarreduraCentral');
  const btnExportarCsv = document.getElementById('btnExportarCsv');
  const btnRelatorioExecutivo = document.getElementById('btnRelatorioExecutivo');
  const btnMapaBolso = document.getElementById('btnMapaBolso');

  // Cards de Métricas (KPIs)
  const kpiTotal = document.getElementById('kpiTotal');
  const kpiGo = document.getElementById('kpiGo');
  const kpiUrgentes = document.getElementById('kpiUrgentes');
  const kpiMediaScore = document.getElementById('kpiMediaScore');
  const kpiOrgaos = document.getElementById('kpiOrgaos');

  // Status de conexão / varredura
  const textoStatus = document.getElementById('textoStatus');
  const pontoStatus = document.getElementById('pontoStatus');

  // Master Pop-up Modal (Visualização rica e didática)
  const fundoModal = document.getElementById('fundoModal');
  const btnFecharModal = document.getElementById('btnFecharModal');
  const btnFavoritoModal = document.getElementById('btnFavoritoModal');
  const btnEditalAnterior = document.getElementById('btnEditalAnterior');
  const btnEditalProximo = document.getElementById('btnEditalProximo');
  const indiceNavModal = document.getElementById('indiceNavModal');
  const btnLinkOficial = document.getElementById('btnLinkOficial');
  const btnPortalOrgao = document.getElementById('btnPortalOrgao');
  const btnCopiarLinkEdital = document.getElementById('btnCopiarLinkEdital');
  const btnCopiarResumo = document.getElementById('btnCopiarResumo');
  const btnGerarMinuta = document.getElementById('btnGerarMinuta');
  const btnTogglePreviaConvite = document.getElementById('btnTogglePreviaConvite');
  const btnCopiarConviteParceiro = document.getElementById('btnCopiarConviteParceiro');
  const boxPreviaConviteParceiro = document.getElementById('boxPreviaConviteParceiro');
  const textareaConviteParceiro = document.getElementById('textareaConviteParceiro');
  const abaBtnEstrategia = document.getElementById('abaBtnEstrategia');
  const abaBtnSubmissao = document.getElementById('abaBtnSubmissao');
  const abaBtnNotas = document.getElementById('abaBtnNotas');
  const abaBtnChecklist = document.getElementById('abaBtnChecklist');
  const abaBtnResumo = document.getElementById('abaBtnResumo');
  const painelAbaEstrategia = document.getElementById('painelAbaEstrategia');
  const painelAbaSubmissao = document.getElementById('painelAbaSubmissao');
  const painelAbaNotas = document.getElementById('painelAbaNotas');
  const painelAbaChecklist = document.getElementById('painelAbaChecklist');
  const painelAbaResumo = document.getElementById('painelAbaResumo');
  const resumoVisualCardModal = document.getElementById('resumoVisualCardModal');
  const textareaResumoTelegram = document.getElementById('textareaResumoTelegram');
  const btnCopiarTelegramModal = document.getElementById('btnCopiarTelegramModal');
  const btnCopiarTelegramRodape = document.getElementById('btnCopiarTelegramRodape');
  const btnCopiarResumoModalAba = document.getElementById('btnCopiarResumoModalAba');
  const conteudoComoSubmeterModal = document.getElementById('conteudoComoSubmeterModal');
  const btnAbrirPortalSubmissao = document.getElementById('btnAbrirPortalSubmissao');

  // Elementos da Aba 3 (Checklist & Gestão Interna)
  const selectEtapaFunilModal = document.getElementById('selectEtapaFunilModal');
  const inputResponsavelModal = document.getElementById('inputResponsavelModal');
  const inputNotasInternasModal = document.getElementById('inputNotasInternasModal');
  const btnSalvarGestaoModal = document.getElementById('btnSalvarGestaoModal');
  const btnAdicionarAgendaModal = document.getElementById('btnAdicionarAgendaModal');
  const listaItensChecklist = document.getElementById('listaItensChecklist');
  const badgeProgressoChecklist = document.getElementById('badgeProgressoChecklist');
  const labelChecklistOrgao = document.getElementById('labelChecklistOrgao');

  // Notificações Toast
  const containerToasts = document.getElementById('containerToasts');

  // Elementos do Copiloto IA (RAG + LLM) & Motor Preditivo (Machine Learning)
  const btnAbrirCopilotoTopo = document.getElementById('btnAbrirCopilotoTopo');
  const painelCopilotoRagMl = document.getElementById('painelCopilotoRagMl');
  const btnToggleCorpoCopiloto = document.getElementById('btnToggleCorpoCopiloto');
  const btnMinimizarCopiloto = document.getElementById('btnMinimizarCopiloto');
  const textoToggleCopiloto = document.getElementById('textoToggleCopiloto');
  const corpoCopilotoRagMl = document.getElementById('corpoCopilotoRagMl');
  const btnConfigGeminiKey = document.getElementById('btnConfigGeminiKey');
  const labelStatusGemini = document.getElementById('labelStatusGemini');
  const boxConfigGemini = document.getElementById('boxConfigGemini');
  const inputChaveGeminiUser = document.getElementById('inputChaveGeminiUser');
  const btnSalvarChaveGemini = document.getElementById('btnSalvarChaveGemini');
  const btnRemoverChaveGemini = document.getElementById('btnRemoverChaveGemini');
  const btnAbaAssistenteBusca = document.getElementById('btnAbaAssistenteBusca');
  const btnAbaAssistentePrioridades = document.getElementById('btnAbaAssistentePrioridades');
  const abaAssistenteBusca = document.getElementById('abaAssistenteBusca');
  const abaAssistentePrioridades = document.getElementById('abaAssistentePrioridades');
  const chipsPromptsRag = document.getElementById('chipsPromptsRag');
  const inputPerguntaRag = document.getElementById('inputPerguntaRag');
  const btnExecutarRag = document.getElementById('btnExecutarRag');
  const resultadoRagContainer = document.getElementById('resultadoRagContainer');
  const listaTopRoiMl = document.getElementById('listaTopRoiMl');
  const resumoGargalosMl = document.getElementById('resumoGargalosMl');
  const boxPredicaoMlModal = document.getElementById('boxPredicaoMlModal');
  const CHAVE_STORAGE_GEMINI = 'radar_cais_gemini_api_key_v1';
  let indiceVetorialRag = null;
  let noticiasFomento = [];
  let abaAtivaNotificacoes = 'alertas';
  const CHAVE_NOTIF_LIDAS = 'radar_cais_alertas_lidos_v1';

  function obterAlertasLidosSet() {
    try {
      const arr = JSON.parse(localStorage.getItem(CHAVE_NOTIF_LIDAS) || '[]');
      return new Set(Array.isArray(arr) ? arr : []);
    } catch (_) {
      return new Set();
    }
  }

  function gerarAlertasRadar() {
    const alertas = [];
    const vistos = new Set();
    const vigentes = (editais || []).filter(ed => {
      const d = calcularDiasRestantes(ed.prazo_submissao);
      return d === null || d >= 0;
    });

    vigentes.forEach(ed => {
      const dias = calcularDiasRestantes(ed.prazo_submissao);
      const isUrg = dias !== null && dias >= 0 && dias <= 7;
      const isNovo = ehDescobertoUltimos7Dias(ed);
      if (!isUrg && !isNovo) return;
      const idKey = ed.id_edital || ed.titulo;
      if (vistos.has(idKey)) return;
      vistos.add(idKey);
      alertas.push({
        chave: `${idKey}::${isUrg ? 'urg' : 'novo'}`,
        edital: ed,
        isUrgente: isUrg,
        isNovo: isNovo,
        diasRestantes: dias,
        score: Number(ed.score_ponderado) || 0,
      });
    });

    alertas.sort((a, b) => {
      if (a.isUrgente !== b.isUrgente) return a.isUrgente ? -1 : 1;
      if (a.isUrgente && b.isUrgente && a.diasRestantes !== b.diasRestantes) {
        return a.diasRestantes - b.diasRestantes;
      }
      return b.score - a.score;
    });
    return alertas.slice(0, 7);
  }

  function atualizarContadorSinoAlertas() {
    const contadorSino = document.getElementById('contadorNoticiasSino');
    if (!contadorSino) return;
    const alertas = gerarAlertasRadar();
    const lidos = obterAlertasLidosSet();
    const naoLidos = alertas.filter(a => !lidos.has(a.chave)).length;
    contadorSino.textContent = String(naoLidos);
    contadorSino.style.display = naoLidos > 0 ? 'inline-flex' : 'none';
  }

  // Inicialização
  inicializar();

  function inicializar() {
    configurarEventos();
    carregarDados();
    if (isGitHubPages) {
      carregarGestaoSheets().then(atualizado => {
        if (atualizado) aplicarFiltros();
      });
    }
  }

  function configurarEventos() {
    // Busca em tempo real
    campoBusca.addEventListener('input', () => {
      const temTexto = Boolean(campoBusca.value);
      btnLimparBusca.style.display = temTexto ? 'block' : 'none';
      if (dicaAtalhoBusca) dicaAtalhoBusca.style.display = temTexto ? 'none' : 'inline-block';
      aplicarFiltros();
    });

    btnLimparBusca.addEventListener('click', () => {
      campoBusca.value = '';
      btnLimparBusca.style.display = 'none';
      if (dicaAtalhoBusca) dicaAtalhoBusca.style.display = 'inline-block';
      aplicarFiltros();
      campoBusca.focus();
    });

    // Atalhos silenciosos de teclado fora de campos de texto:
    // "/" busca | "A" Assistente IA | "T" Mapa Top 5
    document.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (document.activeElement && document.activeElement.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (fundoModal.classList.contains('aberto')) return;

      if (e.key === '/' && document.activeElement !== campoBusca) {
        e.preventDefault();
        if (corpoPainelFiltros && corpoPainelFiltros.style.display === 'none' && btnToggleFiltros) {
          btnToggleFiltros.click();
        }
        campoBusca.focus();
      } else if ((e.key === 'a' || e.key === 'A') && btnAbrirCopilotoTopo) {
        e.preventDefault();
        btnAbrirCopilotoTopo.click();
      } else if ((e.key === 't' || e.key === 'T') && btnMapaBolso) {
        e.preventDefault();
        btnMapaBolso.click();
      }
    });

    // Alternador discreto de densidade (Normal / Compacto)
    const btnDensidadeCompacta = document.getElementById('btnDensidadeCompacta');
    const CHAVE_DENSIDADE = 'radar_cais_densidade_compacta_v1';
    if (btnDensidadeCompacta && gridCartoes) {
      const aplicarDensidade = (compacto) => {
        gridCartoes.classList.toggle('densidade-compacta', compacto);
        btnDensidadeCompacta.classList.toggle('ativo', compacto);
        btnDensidadeCompacta.setAttribute('aria-pressed', compacto ? 'true' : 'false');
        btnDensidadeCompacta.innerHTML = compacto ? '<span>✓ Compacto</span>' : '<span>Compacto</span>';
      };
      if (localStorage.getItem(CHAVE_DENSIDADE) === '1') {
        aplicarDensidade(true);
      }
      btnDensidadeCompacta.addEventListener('click', () => {
        const proximo = !gridCartoes.classList.contains('densidade-compacta');
        aplicarDensidade(proximo);
        try { localStorage.setItem(CHAVE_DENSIDADE, proximo ? '1' : '0'); } catch (_) { }
      });
    }

    // Filtros dropdown padrão
    filtroDecisao.addEventListener('change', () => {
      filtrarApenasFavoritos = false;
      if (filtroDecisao.value === 'NO-GO' && chkOcultarEncerrados) {
        chkOcultarEncerrados.checked = false;
      }
      sincronizarChipsComSelects();
      aplicarFiltros();
    });
    filtroOrgao.addEventListener('change', () => {
      filtrarApenasFavoritos = false;
      const valorOrg = filtroOrgao.value;
      if (chkOcultarEncerrados && chkOcultarEncerrados.checked && valorOrg) {
        const abertosDoOrgao = editais.filter(ed => {
          if (ed.orgao !== valorOrg) return false;
          const d = calcularDiasRestantes(ed.prazo_submissao);
          const dec = (ed.decisao_recomendada || '').toUpperCase();
          return !((d !== null && d < 0) || dec.includes('ENCERRADO'));
        });
        const totalDoOrgao = editais.filter(ed => ed.orgao === valorOrg).length;
        if (abertosDoOrgao.length === 0 && totalDoOrgao > 0) {
          chkOcultarEncerrados.checked = false;
          exibirToast(`Exibindo histórico de ${totalDoOrgao} chamadas mapeadas de ${valorOrg}.`, 'info');
        }
      }
      sincronizarChipsComSelects();
      aplicarFiltros();
    });
    filtroPrazo.addEventListener('change', () => {
      filtrarApenasFavoritos = false;
      sincronizarChipsComSelects();
      aplicarFiltros();
    });
    if (filtroLaboratorio) {
      filtroLaboratorio.addEventListener('change', () => {
        sincronizarChipsComSelects();
        aplicarFiltros();
      });
    }
    if (filtroProtagonismo) {
      filtroProtagonismo.addEventListener('change', () => {
        sincronizarChipsComSelects();
        aplicarFiltros();
      });
    }
    selectOrdenacao.addEventListener('change', aplicarFiltros);
    if (chkOcultarEncerrados) {
      chkOcultarEncerrados.addEventListener('change', aplicarFiltros);
    }

    if (btnResetarFiltros) {
      btnResetarFiltros.addEventListener('click', resetarFiltros);
    }
    if (btnLimparFiltrosTopo) {
      btnLimparFiltrosTopo.addEventListener('click', resetarFiltros);
    }
    const badgeFiltroAtivoTopo = document.getElementById('badgeFiltroAtivoTopo');
    if (badgeFiltroAtivoTopo) {
      badgeFiltroAtivoTopo.addEventListener('click', resetarFiltros);
    }
    const btnAbrirNoticias = document.getElementById('btnAbrirNoticias');
    const popoverNoticias = document.getElementById('popoverNoticias');
    const btnFecharPopoverNoticias = document.getElementById('btnFecharPopoverNoticias');
    const btnVerTodasNoticias = document.getElementById('btnVerTodasNoticias');
    const wrapperSinoNoticias = document.getElementById('wrapperSinoNoticias');
    const fecharPopoverNoticias = () => {
      if (popoverNoticias) popoverNoticias.style.display = 'none';
      if (btnAbrirNoticias) btnAbrirNoticias.setAttribute('aria-expanded', 'false');
    };
    if (btnAbrirNoticias && popoverNoticias) {
      btnAbrirNoticias.addEventListener('click', (e) => {
        e.stopPropagation();
        const abrir = popoverNoticias.style.display === 'none';
        if (abrir) renderizarPopoverNoticias();
        popoverNoticias.style.display = abrir ? 'block' : 'none';
        btnAbrirNoticias.setAttribute('aria-expanded', abrir ? 'true' : 'false');
      });
    }
    if (btnFecharPopoverNoticias) {
      btnFecharPopoverNoticias.addEventListener('click', fecharPopoverNoticias);
    }
    if (btnVerTodasNoticias) {
      btnVerTodasNoticias.addEventListener('click', () => {
        fecharPopoverNoticias();
        abrirTelaNoticias(-1);
      });
    }
    document.addEventListener('click', (e) => {
      if (popoverNoticias && popoverNoticias.style.display !== 'none' && wrapperSinoNoticias && !wrapperSinoNoticias.contains(e.target)) {
        fecharPopoverNoticias();
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && popoverNoticias && popoverNoticias.style.display !== 'none') {
        fecharPopoverNoticias();
      }
    });

    // Popover / Hover Card da Nota CAIS (hover mostra cálculo objetivo; clique expande detalhes inline no mesmo popover)
    const popoverNotaFlutuante = document.getElementById('popoverNotaFlutuante');
    const popoverNotaTitulo = document.getElementById('popoverNotaTitulo');
    const popoverNotaBadge = document.getElementById('popoverNotaBadge');
    const popoverNotaSub = document.getElementById('popoverNotaSub');
    const popoverNotaPilares = document.getElementById('popoverNotaPilares');
    const popoverNotaContaAberta = document.getElementById('popoverNotaContaAberta');
    const secaoDetalhesPopoverNota = document.getElementById('secaoDetalhesPopoverNota');
    const btnExpandirPopoverNota = document.getElementById('btnExpandirPopoverNota');
    const textoExpandirPopoverNota = document.getElementById('textoExpandirPopoverNota');
    const btnFecharPopoverNota = document.getElementById('btnFecharPopoverNota');
    let timerFecharPopoverNota = null;
    let popoverNotaFixado = false;
    let ancoraAtualPopoverNota = null;
    let ultimoFechamentoPopoverNota = 0;

    const atualizarBotaoExpandirNota = (expandido) => {
      if (secaoDetalhesPopoverNota) {
        secaoDetalhesPopoverNota.style.display = expandido ? 'flex' : 'none';
      }
      if (btnExpandirPopoverNota) {
        btnExpandirPopoverNota.setAttribute('aria-expanded', expandido ? 'true' : 'false');
      }
      if (textoExpandirPopoverNota) {
        textoExpandirPopoverNota.textContent = expandido
          ? 'Ocultar critérios e régua ↑'
          : 'Clique na nota para ver critérios e régua ↓';
      }
    };

    const posicionarPopoverNota = (ancoraEl) => {
      if (!popoverNotaFlutuante || !ancoraEl) return;
      const rect = ancoraEl.getBoundingClientRect();
      const kpiPai = ancoraEl.closest ? ancoraEl.closest('.card-kpi') : null;
      const isModalScore = ancoraEl.classList && ancoraEl.classList.contains('score-modal-interativo');
      const margem = 12;
      const popW = popoverNotaFlutuante.offsetWidth || 328;
      const popH = popoverNotaFlutuante.offsetHeight || 220;

      let left;
      if (kpiPai) {
        left = kpiPai.getBoundingClientRect().right - popW;
      } else if (isModalScore) {
        left = rect.left;
      } else {
        left = rect.right - popW;
      }
      if (left < margem) left = margem;
      if (left + popW > window.innerWidth - margem) {
        left = Math.max(margem, window.innerWidth - popW - margem);
      }

      const baseTopRect = kpiPai ? kpiPai.getBoundingClientRect() : rect;
      let top = baseTopRect.bottom + 8;
      if (top + popH > window.innerHeight - margem) {
        const acima = baseTopRect.top - popH - 8;
        top = acima >= margem ? acima : Math.max(margem, window.innerHeight - popH - margem);
      }
      popoverNotaFlutuante.style.left = `${Math.round(left)}px`;
      popoverNotaFlutuante.style.top = `${Math.round(top)}px`;
    };

    const fecharPopoverNota = () => {
      clearTimeout(timerFecharPopoverNota);
      ultimoFechamentoPopoverNota = Date.now();
      popoverNotaFixado = false;
      ancoraAtualPopoverNota = null;
      atualizarBotaoExpandirNota(false);
      if (popoverNotaFlutuante) popoverNotaFlutuante.style.display = 'none';
    };

    const agendarFecharPopoverNota = () => {
      if (popoverNotaFixado) return;
      clearTimeout(timerFecharPopoverNota);
      timerFecharPopoverNota = setTimeout(() => {
        if (!popoverNotaFixado) fecharPopoverNota();
      }, 180);
    };

    window._abrirPopoverNotaCais = (ancoraEl, ed, expandirDetalhes = false) => {
      if (!popoverNotaFlutuante || !ancoraEl) return;
      if (!expandirDetalhes && Date.now() - ultimoFechamentoPopoverNota < 120) return;
      clearTimeout(timerFecharPopoverNota);
      ancoraAtualPopoverNota = ancoraEl;

      if (ed && ed._tipo === 'composicao_base') {
        if (popoverNotaTitulo) popoverNotaTitulo.textContent = 'Composição da Base';
        if (popoverNotaBadge) popoverNotaBadge.textContent = `${ed.total} editais`;
        if (popoverNotaSub) popoverNotaSub.textContent = 'Por que aparecem menos cartões que o total?';
        if (popoverNotaPilares) {
          popoverNotaPilares.innerHTML = `
            <div class="linha-pilar-popover"><span><span class="peso-tag">ABERTOS</span>Vigentes hoje (na tela)</span><span class="valor-pilar-pop">${ed.vigentes}</span></div>
            <div class="linha-pilar-popover"><span><span class="peso-tag">HISTÓRICO</span>Encerrados (Preditivo Top 5)</span><span class="valor-pilar-pop">${ed.encerrados}</span></div>
            <div style="font-size:11px; color:#475569; line-height:1.4; padding-top:2px;">Os ${ed.encerrados} encerrados ficam ocultos por padrão para manter o foco nos editais abertos e alimentam o <strong>Calendário Preditivo</strong>.</div>
          `;
        }
        if (btnExpandirPopoverNota) btnExpandirPopoverNota.style.display = 'none';
      } else if (ed) {
        const ad = Number(ed.nota_aderencia || 0);
        const ch = Number(ed.nota_chance_aprovacao || 0);
        const fi = Number(ed.nota_financeira || 0);
        const comp = Number(ed.nota_complexidade || 5);
        const vi = Math.max(0, Number((10 - comp).toFixed(1)));
        const sf = Number(ed.score_ponderado || 0).toFixed(1);

        if (popoverNotaTitulo) popoverNotaTitulo.textContent = `Nota CAIS — ${ed.orgao || 'Edital'}`;
        if (popoverNotaBadge) popoverNotaBadge.textContent = `${sf}/10`;
        if (popoverNotaSub) popoverNotaSub.textContent = 'Cálculo ponderado deste edital (4 critérios):';
        if (popoverNotaPilares) {
          popoverNotaPilares.innerHTML = `
            <div class="linha-pilar-popover"><span><span class="peso-tag">40%</span>Aderência ao CAIS</span><span class="valor-pilar-pop">${ad.toFixed(1)}/10</span></div>
            <div class="linha-pilar-popover"><span><span class="peso-tag">25%</span>Chance de Aprovação</span><span class="valor-pilar-pop">${ch.toFixed(1)}/10</span></div>
            <div class="linha-pilar-popover"><span><span class="peso-tag">20%</span>Atratividade Financeira</span><span class="valor-pilar-pop">${fi.toFixed(1)}/10</span></div>
            <div class="linha-pilar-popover"><span><span class="peso-tag">15%</span>Facilidade Operacional</span><span class="valor-pilar-pop">${vi.toFixed(1)}/10</span></div>
          `;
        }
        if (popoverNotaContaAberta) {
          popoverNotaContaAberta.textContent = `(${ad.toFixed(1)}×40%) + (${ch.toFixed(1)}×25%) + (${fi.toFixed(1)}×20%) + (${vi.toFixed(1)}×15%) = ${sf}/10`;
        }
      } else {
        const mediaTxt = kpiMediaScore ? kpiMediaScore.textContent.trim() : '0.0/10';
        if (popoverNotaTitulo) popoverNotaTitulo.textContent = 'Cálculo da Nota CAIS';
        if (popoverNotaBadge) popoverNotaBadge.textContent = mediaTxt;
        if (popoverNotaSub) popoverNotaSub.textContent = 'Cada edital recebe uma nota de 0 a 10 pela média ponderada:';
        if (popoverNotaPilares) {
          popoverNotaPilares.innerHTML = `
            <div class="linha-pilar-popover"><span><span class="peso-tag">40%</span>Aderência ao CAIS</span><span class="valor-pilar-pop">Peso 0,40</span></div>
            <div class="linha-pilar-popover"><span><span class="peso-tag">25%</span>Chance de Aprovação</span><span class="valor-pilar-pop">Peso 0,25</span></div>
            <div class="linha-pilar-popover"><span><span class="peso-tag">20%</span>Atratividade Financeira</span><span class="valor-pilar-pop">Peso 0,20</span></div>
            <div class="linha-pilar-popover"><span><span class="peso-tag">15%</span>Facilidade Operacional</span><span class="valor-pilar-pop">Peso 0,15</span></div>
          `;
        }
        if (popoverNotaContaAberta) {
          popoverNotaContaAberta.textContent = 'Nota = (Aderência×40%) + (Aprovação×25%) + (Financeiro×20%) + (Operacional×15%)';
        }
      }

      if (expandirDetalhes) {
        popoverNotaFixado = true;
      }
      if (btnExpandirPopoverNota && !(ed && ed._tipo === 'composicao_base')) {
        btnExpandirPopoverNota.style.display = '';
      }
      atualizarBotaoExpandirNota(expandirDetalhes && !(ed && ed._tipo === 'composicao_base'));
      popoverNotaFlutuante.style.display = 'block';
      posicionarPopoverNota(ancoraEl);
      requestAnimationFrame(() => posicionarPopoverNota(ancoraEl));
    };

    window._agendarFecharPopoverNota = agendarFecharPopoverNota;
    window._fecharPopoverNota = fecharPopoverNota;
    window._isPopoverNotaFixado = () => popoverNotaFixado;

    if (popoverNotaFlutuante) {
      popoverNotaFlutuante.addEventListener('mouseenter', () => clearTimeout(timerFecharPopoverNota));
      popoverNotaFlutuante.addEventListener('mouseleave', agendarFecharPopoverNota);
      popoverNotaFlutuante.addEventListener('click', (e) => e.stopPropagation());
    }
    if (btnFecharPopoverNota) {
      btnFecharPopoverNota.addEventListener('click', (e) => {
        e.stopPropagation();
        fecharPopoverNota();
      });
    }
    if (btnExpandirPopoverNota) {
      btnExpandirPopoverNota.addEventListener('click', (e) => {
        e.stopPropagation();
        const abertoAgora = secaoDetalhesPopoverNota && secaoDetalhesPopoverNota.style.display !== 'none';
        popoverNotaFixado = true;
        atualizarBotaoExpandirNota(!abertoAgora);
        if (ancoraAtualPopoverNota) {
          posicionarPopoverNota(ancoraAtualPopoverNota);
          requestAnimationFrame(() => posicionarPopoverNota(ancoraAtualPopoverNota));
        }
      });
    }
    document.addEventListener('click', (e) => {
      if (
        popoverNotaFlutuante &&
        popoverNotaFlutuante.style.display !== 'none' &&
        !popoverNotaFlutuante.contains(e.target) &&
        !(ancoraAtualPopoverNota && ancoraAtualPopoverNota.contains(e.target))
      ) {
        fecharPopoverNota();
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && popoverNotaFlutuante && popoverNotaFlutuante.style.display !== 'none') {
        e.stopImmediatePropagation();
        fecharPopoverNota();
      }
    });
    window.addEventListener('scroll', () => {
      if (popoverNotaFlutuante && popoverNotaFlutuante.style.display !== 'none' && !popoverNotaFixado) {
        fecharPopoverNota();
      }
    }, { passive: true });

    // KPI "Total de Editais" (hover discreto no número 70 explicando Vigentes + Histórico)
    if (kpiTotal) {
      kpiTotal.addEventListener('mouseenter', () => {
        if (popoverNotaFixado || editais.length === 0) return;
        const encCount = editais.filter(e => {
          const d = calcularDiasRestantes(e.prazo_submissao);
          const dec = (e.decisao_recomendada || '').toUpperCase();
          return (d !== null && d < 0) || dec.includes('ENCERRADO');
        }).length;
        const vigCount = Math.max(0, editais.length - encCount);
        window._abrirPopoverNotaCais(kpiTotal, {
          _tipo: 'composicao_base',
          total: editais.length,
          vigentes: vigCount,
          encerrados: encCount
        }, false);
      });
      kpiTotal.addEventListener('mouseleave', agendarFecharPopoverNota);
    }

    // KPI "Nota Média CAIS" + botão discreto "Como é calculada?": usa o mesmo Popover (hover + clique expande inline)
    const btnComoCalculada = document.getElementById('btnComoCalculada');
    [btnComoCalculada, kpiMediaScore].forEach(el => {
      if (!el) return;
      el.addEventListener('mouseenter', () => {
        if (!popoverNotaFixado) window._abrirPopoverNotaCais(el, null, false);
      });
      el.addEventListener('mouseleave', agendarFecharPopoverNota);
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        window._abrirPopoverNotaCais(el, null, true);
      });
    });

    // Mantém fechamento seguro do modal de metodologia caso referenciado
    const fundoModalMetodologia = document.getElementById('fundoModalMetodologia');
    const btnFecharModalMetodologia = document.getElementById('btnFecharModalMetodologia');
    if (btnFecharModalMetodologia && fundoModalMetodologia) {
      btnFecharModalMetodologia.addEventListener('click', () => fundoModalMetodologia.classList.remove('aberto'));
    }

    if (barraTrilhasFomento) {
      barraTrilhasFomento.querySelectorAll('.btn-trilha-fomento').forEach(btn => {
        btn.addEventListener('click', () => {
          filtroTrilhaFomento = btn.getAttribute('data-trilha') || '';
          barraTrilhasFomento.querySelectorAll('.btn-trilha-fomento').forEach(b => {
            const ativo = b === btn;
            b.classList.toggle('ativo', ativo);
            b.setAttribute('aria-selected', ativo ? 'true' : 'false');
          });
          aplicarFiltros();
        });
      });
    }

    // Logo clicável volta ao início limpo (padrão Home)
    const btnLogoHome = document.getElementById('btnLogoHome');
    if (btnLogoHome) {
      const irParaInicio = () => {
        fecharPopoverNoticias();
        if (painelCopilotoRagMl) painelCopilotoRagMl.style.display = 'none';
        if (corpoCopilotoRagMl) corpoCopilotoRagMl.style.display = 'none';
        resetarFiltros();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      };
      btnLogoHome.addEventListener('click', irParaInicio);
      btnLogoHome.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          irParaInicio();
        }
      });
    }

    // Encolher / Expandir painel de filtros para visual ainda mais limpo
    if (btnToggleFiltros && corpoPainelFiltros) {
      btnToggleFiltros.addEventListener('click', () => {
        const estavaOculto = corpoPainelFiltros.style.display === 'none';
        corpoPainelFiltros.style.display = estavaOculto ? 'flex' : 'none';
        painelFiltros.classList.toggle('recolhido', !estavaOculto);
        btnToggleFiltros.setAttribute('aria-expanded', estavaOculto ? 'true' : 'false');
        if (textoToggleFiltros) {
          textoToggleFiltros.textContent = estavaOculto ? '▲ Encolher filtros' : '▼ Mostrar filtros';
        }
      });
    }

    // Suporte a Deep Link (#edital=ID) ao mudar a URL
    window.addEventListener('hashchange', abrirEditalPorHashUrl);

    // Botão discreto "Voltar ao topo" ao rolar a página
    const btnVoltarTopo = document.getElementById('btnVoltarTopo');
    if (btnVoltarTopo) {
      window.addEventListener('scroll', () => {
        btnVoltarTopo.classList.toggle('visivel', window.scrollY > 480);
      }, { passive: true });
      btnVoltarTopo.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
    }

    // Clique e Teclado (Enter/Espaço) nos KPIs Superiores para Filtragem Rápida
    const vincularKpiAtalho = (el, tipo) => {
      if (!el) return;
      el.addEventListener('click', () => acionarChipAtalho(tipo));
      el.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          acionarChipAtalho(tipo);
        }
      });
    };
    vincularKpiAtalho(cardKpiTotal, 'todos');
    vincularKpiAtalho(cardKpiGo, 'go');
    vincularKpiAtalho(cardKpiUrgentes, 'urgente');

    // Toggle do Guia Metodológico ("Como Funciona" inicia encolhido e abre ao clicar)
    const conteudoGuiaExpandido = document.getElementById('conteudoGuiaExpandido');
    const caixaGuiaMetodologia = document.getElementById('caixaGuiaMetodologia');
    if (btnToggleGuia && gridPassos) {
      btnToggleGuia.addEventListener('click', () => {
        const estaOculto = conteudoGuiaExpandido
          ? conteudoGuiaExpandido.style.display === 'none'
          : gridPassos.style.display === 'none';
        if (conteudoGuiaExpandido) {
          conteudoGuiaExpandido.style.display = estaOculto ? 'block' : 'none';
        }
        gridPassos.style.display = estaOculto ? 'grid' : 'none';
        if (caixaGuiaMetodologia) {
          caixaGuiaMetodologia.classList.toggle('recolhida', !estaOculto);
        }
        btnToggleGuia.setAttribute('aria-expanded', estaOculto ? 'true' : 'false');
        if (textoToggleGuia) {
          textoToggleGuia.textContent = estaOculto ? '▲ Recolher guia' : '▼ Expandir guia';
        }
      });
    }

    // Chips de Filtro Rápido (1 clique)
    if (chipsContainer) {
      chipsContainer.addEventListener('click', (e) => {
        const chip = e.target.closest('.chip-filtro');
        if (!chip) return;

        // Atualiza estado visual dos chips
        chipsContainer.querySelectorAll('.chip-filtro').forEach(c => c.classList.remove('ativo'));
        chip.classList.add('ativo');

        const tipo = chip.dataset.tipo;
        const valor = chip.dataset.valor;

        if (tipo === 'todos') {
          filtrarApenasFavoritos = false;
          filtrarApenasNovos7d = false;
          filtroDecisao.value = '';
          filtroOrgao.value = '';
          filtroPrazo.value = '';
          if (filtroLaboratorio) filtroLaboratorio.value = '';
    if (filtroProtagonismo) filtroProtagonismo.value = '';
        } else if (tipo === 'go') {
          filtrarApenasFavoritos = false;
          filtrarApenasNovos7d = false;
          filtroDecisao.value = 'GO';
          filtroOrgao.value = '';
          filtroPrazo.value = '';
        } else if (tipo === 'novos') {
          filtrarApenasFavoritos = false;
          filtrarApenasNovos7d = true;
          filtroDecisao.value = '';
          filtroOrgao.value = '';
          filtroPrazo.value = '';
        } else if (tipo === 'urgente') {
          filtrarApenasFavoritos = false;
          filtrarApenasNovos7d = false;
          filtroPrazo.value = 'urgente';
          filtroDecisao.value = '';
          filtroOrgao.value = '';
        } else if (tipo === 'favoritos') {
          filtrarApenasFavoritos = true;
          filtrarApenasNovos7d = false;
          filtroDecisao.value = '';
          filtroOrgao.value = '';
          filtroPrazo.value = '';
          if (chkOcultarEncerrados && chkOcultarEncerrados.checked) {
            const favsTotal = editais.filter(e => Boolean(obterGestaoEdital(e.id_edital).favorito)).length;
            if (favsTotal === 0) {
              exibirToast('Clique na estrela (☆) em qualquer edital para adicioná-lo aos Favoritos da equipe CAIS!', 'info');
            }
          }
        } else if (tipo === 'orgao') {
          filtrarApenasFavoritos = false;
          filtrarApenasNovos7d = false;
          filtroOrgao.value = valor || '';
          filtroDecisao.value = '';
          filtroPrazo.value = '';
          // Se o órgão selecionado possui editais na base, mas todos estão encerrados e "Ocultar encerrados" está marcado, desmarca automaticamente
          if (chkOcultarEncerrados && chkOcultarEncerrados.checked && valor) {
            const abertosDoOrgao = editais.filter(ed => {
              if (ed.orgao !== valor) return false;
              const d = calcularDiasRestantes(ed.prazo_submissao);
              const dec = (ed.decisao_recomendada || '').toUpperCase();
              return !((d !== null && d < 0) || dec.includes('ENCERRADO'));
            });
            const totalDoOrgao = editais.filter(ed => ed.orgao === valor).length;
            if (abertosDoOrgao.length === 0 && totalDoOrgao > 0) {
              chkOcultarEncerrados.checked = false;
              exibirToast(`Exibindo histórico de ${totalDoOrgao} chamadas mapeadas de ${valor}.`, 'info');
            }
          }
        }

        aplicarFiltros();
      });
    }

    // Alternar Visualização Cards vs Planilha vs Cronograma vs Pipeline
    btnModoCards.addEventListener('click', () => alternarModo('cards'));
    btnModoTabela.addEventListener('click', () => alternarModo('tabela'));
    if (btnModoCronograma) {
      btnModoCronograma.addEventListener('click', () => alternarModo('cronograma'));
    }
    if (btnModoPipeline) {
      btnModoPipeline.addEventListener('click', () => alternarModo('pipeline'));
    }

    // Relatório Executivo para Reunião (Impressão / PDF) e Mapa de Bolso Top 5
    if (btnRelatorioExecutivo) {
      btnRelatorioExecutivo.addEventListener('click', gerarRelatorioExecutivoImpressao);
    }
    if (btnMapaBolso) {
      btnMapaBolso.addEventListener('click', abrirMapaBolsoTop5);
    }

    // Botões de Varredura Web Oficial / Sincronização Online
    if (!isServidorLocal) {
      const lblV = document.getElementById('labelVarredura');
      if (lblV) lblV.textContent = 'Sincronizar';
      btnVarreduraTopo.title = 'Recarregar base sincronizada pelo GitHub Actions';
    }
    btnVarreduraTopo.addEventListener('click', executarVarreduraAoVivo);
    if (btnIniciarVarreduraCentral) {
      btnIniciarVarreduraCentral.addEventListener('click', executarVarreduraAoVivo);
    }

    if (btnFecharComparador && fundoModalComparador) {
      btnFecharComparador.addEventListener('click', () => fundoModalComparador.classList.remove('aberto'));
      fundoModalComparador.addEventListener('click', (e) => {
        if (e.target === fundoModalComparador) fundoModalComparador.classList.remove('aberto');
      });
    }

    // Exportação CSV (respeita filtros ativos na tela; sem filtros, usa API local ou gera CSV client-side)
    btnExportarCsv.addEventListener('click', async () => {
      if (editais.length === 0) {
        exibirToast('Nenhum edital disponível para exportar.', 'info');
        return;
      }
      if (!isServidorLocal || (editaisFiltrados.length > 0 && editaisFiltrados.length < editais.length)) {
        exportarCsvClientSide();
        return;
      }
      try {
        const checkApi = await fetch('/api/download/csv', { method: 'HEAD' });
        if (checkApi.ok) {
          window.location.href = '/api/download/csv';
          return;
        }
      } catch (e) {
        // Fallback client-side abaixo (GitHub Pages / Hospedagem Estática)
      }
      exportarCsvClientSide();
    });

    // Fechamento do Master Modal
    btnFecharModal.addEventListener('click', fecharModal);
    fundoModal.addEventListener('click', (e) => {
      if (e.target === fundoModal) fecharModal();
    });

    document.addEventListener('keydown', (e) => {
      if (!fundoModal.classList.contains('aberto') || e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (document.activeElement && document.activeElement.tagName) || '';
      if (e.key === 'Escape') {
        fecharModal();
      } else if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
        if (e.key === 'ArrowLeft') {
          navegarEditalModal(-1);
        } else if (e.key === 'ArrowRight') {
          navegarEditalModal(1);
        } else if ((e.key === 'f' || e.key === 'F') && btnFavoritoModal) {
          e.preventDefault();
          btnFavoritoModal.click();
        } else if ((e.key === 'c' || e.key === 'C') && btnCopiarLinkEdital) {
          e.preventDefault();
          btnCopiarLinkEdital.click();
        }
      }
    });

    if (btnEditalAnterior) {
      btnEditalAnterior.addEventListener('click', () => navegarEditalModal(-1));
    }
    if (btnEditalProximo) {
      btnEditalProximo.addEventListener('click', () => navegarEditalModal(1));
    }
    if (btnFavoritoModal) {
      btnFavoritoModal.addEventListener('click', () => {
        if (editalSelecionado) {
          alternarFavoritoEdital(editalSelecionado);
          atualizarEstadoBotaoFavoritoModal(editalSelecionado);
        }
      });
    }

    // Abas do Master Modal
    if (abaBtnEstrategia && abaBtnNotas) {
      abaBtnEstrategia.addEventListener('click', () => alternarAbaModal('estrategia'));
      abaBtnNotas.addEventListener('click', () => alternarAbaModal('notas'));
    }
    if (abaBtnChecklist) {
      abaBtnChecklist.addEventListener('click', () => alternarAbaModal('checklist'));
    }
    if (abaBtnSubmissao) {
      abaBtnSubmissao.addEventListener('click', () => alternarAbaModal('submissao'));
    }
    if (abaBtnResumo) {
      abaBtnResumo.addEventListener('click', () => alternarAbaModal('resumo'));
    }
    if (btnCopiarTelegramModal) {
      btnCopiarTelegramModal.addEventListener('click', () => {
        if (!editalSelecionado) return;
        const txt = (textareaResumoTelegram && textareaResumoTelegram.value.trim()) || montarTextoTelegram(editalSelecionado);
        copiarParaAreaDeTransferencia(txt, 'Mensagem formatada para Telegram copiada!');
      });
    }
    if (btnCopiarTelegramRodape) {
      btnCopiarTelegramRodape.addEventListener('click', () => {
        if (editalSelecionado) copiarResumoTelegram(editalSelecionado);
      });
    }
    if (btnCopiarResumoModalAba) {
      btnCopiarResumoModalAba.addEventListener('click', copiarResumoDidatico);
    }

    // Ações da Aba 3 (Salvar Gestão Interna + Auto-save imediato + Abrir Planilha Pipeline + Exportar Agenda .ics)
    if (btnSalvarGestaoModal) {
      btnSalvarGestaoModal.addEventListener('click', () => salvarGestaoDoModal(true));
    }
    const btnAbrirPlanilhaPipeline = document.getElementById('btnAbrirPlanilhaPipeline');
    if (btnAbrirPlanilhaPipeline) {
      btnAbrirPlanilhaPipeline.addEventListener('click', abrirPlanilhaPipelineSheets);
    }
    if (selectEtapaFunilModal) {
      selectEtapaFunilModal.addEventListener('change', () => salvarGestaoDoModal(true));
    }
    if (inputResponsavelModal) {
      inputResponsavelModal.addEventListener('input', () => salvarGestaoDoModal(false));
      inputResponsavelModal.addEventListener('change', () => salvarGestaoDoModal(false));
    }
    if (inputNotasInternasModal) {
      inputNotasInternasModal.addEventListener('input', () => salvarGestaoDoModal(false));
      inputNotasInternasModal.addEventListener('change', () => salvarGestaoDoModal(false));
    }
    if (btnAdicionarAgendaModal) {
      btnAdicionarAgendaModal.addEventListener('click', () => {
        if (editalSelecionado) exportarEventoCalendarioIcs(editalSelecionado);
      });
    }

    // Copiar Resumo Executivo, Minuta Técnica 1-Page e Convite para Parceiro
    btnCopiarResumo.addEventListener('click', copiarResumoDidatico);
    if (btnGerarMinuta) {
      btnGerarMinuta.addEventListener('click', () => {
        if (editalSelecionado) gerarMinutaTecnicaProjeto(editalSelecionado);
      });
    }
    if (btnTogglePreviaConvite && boxPreviaConviteParceiro) {
      btnTogglePreviaConvite.addEventListener('click', () => {
        const estavaOculto = boxPreviaConviteParceiro.style.display === 'none';
        boxPreviaConviteParceiro.style.display = estavaOculto ? 'block' : 'none';
        btnTogglePreviaConvite.setAttribute('aria-expanded', estavaOculto ? 'true' : 'false');
        btnTogglePreviaConvite.textContent = estavaOculto ? 'Ocultar' : 'Prévia';
        if (estavaOculto && textareaConviteParceiro && editalSelecionado && !textareaConviteParceiro.value.trim()) {
          textareaConviteParceiro.value = montarTextoConviteParceiro(editalSelecionado);
        }
      });
    }
    if (btnCopiarConviteParceiro) {
      btnCopiarConviteParceiro.addEventListener('click', () => {
        if (editalSelecionado) copiarConviteParceiro(editalSelecionado);
      });
    }
    if (btnCopiarLinkEdital) {
      btnCopiarLinkEdital.addEventListener('click', () => {
        if (!editalSelecionado) return;
        const linkDireto = obterLinkDiretoEdital(editalSelecionado);
        copiarParaAreaDeTransferencia(
          linkDireto,
          '🔗 Link direto deste edital copiado! Quem abrir vai direto para esta janela.'
        );
      });
    }

    // Eventos do Copiloto CAIS (RAG + LLM) & Motor Preditivo (Machine Learning)
    configurarEventosCopilotoRagMl();
  }

  function alternarAbaModal(aba) {
    const corpoModalEl = document.getElementById('corpoModal') || document.querySelector('.corpo-modal');
    const todasAbas = [
      { btn: abaBtnEstrategia, painel: painelAbaEstrategia, id: 'estrategia' },
      { btn: abaBtnSubmissao, painel: painelAbaSubmissao, id: 'submissao' },
      { btn: abaBtnResumo, painel: painelAbaResumo, id: 'resumo' },
      { btn: abaBtnNotas, painel: painelAbaNotas, id: 'notas' },
      { btn: abaBtnChecklist, painel: painelAbaChecklist, id: 'checklist' },
    ];
    todasAbas.forEach(({ btn, painel, id }) => {
      if (!btn || !painel) return;
      const ativo = id === aba;
      btn.classList.toggle('ativa', ativo);
      painel.classList.toggle('ativo', ativo);
      painel.style.display = ativo ? 'block' : 'none';
    });
    if (corpoModalEl) {
      corpoModalEl.scrollTop = 0;
    }
  }

  function acionarChipAtalho(tipo) {
    if (!chipsContainer) return;
    const chipAlvo = chipsContainer.querySelector(`[data-tipo="${tipo}"]`);
    if (chipAlvo) {
      chipAlvo.click();
      painelFiltros.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  function sincronizarChipsComSelects() {
    if (!chipsContainer) return;
    const chips = chipsContainer.querySelectorAll('.chip-filtro');
    chips.forEach(c => c.classList.remove('ativo'));

    const dec = filtroDecisao.value;
    const org = filtroOrgao.value;
    const prz = filtroPrazo.value;
    const lab = filtroLaboratorio ? filtroLaboratorio.value : '';

    if (cardKpiTotal) cardKpiTotal.classList.remove('kpi-ativo');
    if (cardKpiGo) cardKpiGo.classList.remove('kpi-ativo');
    if (cardKpiUrgentes) cardKpiUrgentes.classList.remove('kpi-ativo');

    if (filtrarApenasFavoritos) {
      const chipFav = chipsContainer.querySelector('[data-tipo="favoritos"]');
      if (chipFav) chipFav.classList.add('ativo');
    } else if (filtrarApenasNovos7d) {
      const chipNovos = chipsContainer.querySelector('[data-tipo="novos"]');
      if (chipNovos) chipNovos.classList.add('ativo');
    } else if (!dec && !org && !prz && !lab) {
      const chipTodos = chipsContainer.querySelector('[data-tipo="todos"]');
      if (chipTodos) chipTodos.classList.add('ativo');
    } else if (dec === 'GO' && !org && !prz) {
      const chipGo = chipsContainer.querySelector('[data-tipo="go"]');
      if (chipGo) chipGo.classList.add('ativo');
      if (cardKpiGo) cardKpiGo.classList.add('kpi-ativo');
    } else if (prz === 'urgente' && !dec && !org) {
      const chipUrg = chipsContainer.querySelector('[data-tipo="urgente"]');
      if (chipUrg) chipUrg.classList.add('ativo');
      if (cardKpiUrgentes) cardKpiUrgentes.classList.add('kpi-ativo');
    } else if (org && !dec && !prz) {
      const chipOrg = chipsContainer.querySelector(`[data-tipo="orgao"][data-valor="${org}"]`);
      if (chipOrg) chipOrg.classList.add('ativo');
    }
  }

  function obterDataHojeBR() {
    const agora = new Date();
    const d = String(agora.getDate()).padStart(2, '0');
    const m = String(agora.getMonth() + 1).padStart(2, '0');
    const y = agora.getFullYear();
    return `${d}/${m}/${y}`;
  }

  async function carregarDados() {
    const ts = Date.now();
    if (isServidorLocal) {
      try {
        const res = await fetch(`/api/editais?t=${ts}`, { cache: 'no-store' });
        if (res.ok) {
          const dados = await res.json();
          processarDados(dados);
          return;
        }
      } catch (e) {
        console.log('API local indisponível, tentando historico_editais.json...');
      }
    }

    try {
      const resJson = await fetch(`historico_editais.json?t=${ts}`, { cache: 'no-store' });
      if (resJson.ok) {
        const dados = await resJson.json();
        processarDados(dados);
        return;
      }
    } catch (e) {
      console.log('Sem JSON relativo direto, tentando no nível superior...');
    }

    try {
      const resJsonPai = await fetch(`../historico_editais.json?t=${ts}`, { cache: 'no-store' });
      if (resJsonPai.ok) {
        const dados = await resJsonPai.json();
        processarDados(dados);
        return;
      }
    } catch (e) {
      console.log('Sem JSON no nível pai.');
    }

    // Inicia limpo se não houver dados
    processarDados({ editais: {}, ultima_execucao: new Date().toISOString() });
  }

  function processarDados(dados) {
    noticiasFomento = Array.isArray(dados && dados.noticias) ? dados.noticias : [];
    if (dados && dados.gestao_interna && typeof dados.gestao_interna === 'object') {
      gestaoInterna = { ...dados.gestao_interna, ...gestaoInterna };
      salvarGestaoLocal(false);
    }
    const hojeBR = obterDataHojeBR();
    const editaisObj = dados.editais || {};
    editais = Object.values(editaisObj).map((ed) => {
      const copia = { ...ed };
      copia.data_descoberta = copia.data_descoberta || hojeBR;
      copia.data_atualizacao = copia.data_atualizacao || copia.data_descoberta;

      const prazoStr = String(copia.prazo_submissao || '').trim();
      if (!prazoStr) {
        copia.prazo_submissao = 'Consultar cronograma no edital';
      }
      const diasAtuais = calcularDiasRestantes(copia.prazo_submissao);
      if (diasAtuais !== null && diasAtuais < 0) {
        copia.decisao_recomendada = 'NO-GO (Prazo Encerrado)';
      }
      return copia;
    });

    if (editais.length === 0) {
      painelInicialLimpo.style.display = 'block';
      painelFiltros.style.display = 'none';
      if (painelCopilotoRagMl) painelCopilotoRagMl.style.display = 'none';
      areaResultados.style.display = 'none';
      textoStatus.textContent = `Pronto (${hojeBR}) — Aguardando Varredura`;
      pontoStatus.className = 'ponto-status amarelo';
      btnExportarCsv.style.opacity = '0.6';
    } else {
      painelInicialLimpo.style.display = 'none';
      painelFiltros.style.display = 'block';
      // Mantém o Assistente IA oculto até o usuário clicar em "Assistente IA" no topo (evita redundância visual na 1ª dobra)
      if (painelCopilotoRagMl && (!corpoCopilotoRagMl || corpoCopilotoRagMl.style.display === 'none')) {
        painelCopilotoRagMl.style.display = 'none';
      }
      areaResultados.style.display = 'block';
      btnExportarCsv.style.opacity = '1';
    }

    atualizarKpis(dados);
    popularFiltroOrgaos();
    atualizarContadoresTrilhas();
    construirIndiceVetorialRag();
    renderizarPainelPreditivoMl();
    executarConsultaRag(
      (inputPerguntaRag && inputPerguntaRag.value) ||
      'Quais editais abertos financiam Inteligência Artificial, Ciência de Dados ou Semicondutores sem exigir contrapartida financeira?',
      false
    );
    aplicarFiltros();
    atualizarContadorSinoAlertas();
    abrirEditalPorHashUrl();
  }

  function obterLinkDiretoEdital(ed) {
    if (!ed || !ed.id_edital) return 'https://jaimeabreu2.github.io/radar-cais/';
    const base = window.location.protocol.startsWith('http')
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://jaimeabreu2.github.io/radar-cais/';
    return `${base}#edital=${encodeURIComponent(ed.id_edital)}`;
  }

  function abrirEditalPorHashUrl() {
    const hash = String(window.location.hash || '');
    const m = hash.match(/#edital=([a-zA-Z0-9_\-]+)/);
    if (!m || editais.length === 0) return;
    const idAlvo = decodeURIComponent(m[1]);
    const edAlvo = editais.find(e => e.id_edital === idAlvo);
    if (edAlvo) {
      abrirModal(edAlvo);
    }
  }

  function ehDescobertoUltimos7Dias(ed) {
    if (!ed || !ed.data_descoberta) return false;
    const dias = calcularDiasRestantes(ed.data_descoberta);
    return dias !== null && dias <= 0 && dias >= -7;
  }

  function popularFiltroOrgaos() {
    const orgaos = [...new Set(editais.map(e => e.orgao).filter(Boolean))].sort();
    const atual = filtroOrgao.value;
    filtroOrgao.innerHTML = '<option value="">Todos os Órgãos</option>';
    orgaos.forEach(org => {
      const opt = document.createElement('option');
      opt.value = org;
      opt.textContent = org;
      filtroOrgao.appendChild(opt);
    });
    filtroOrgao.value = atual;
  }

  function calcularDiasRestantes(prazoStr) {
    if (!prazoStr) return null;
    const match = String(prazoStr).match(/(\d{2})\/(\d{2})\/(\d{4})/);
    if (match) {
      const [_, dia, mes, ano] = match;
      const dataPrazo = new Date(Number(ano), Number(mes) - 1, Number(dia), 0, 0, 0, 0);
      const hoje = new Date();
      hoje.setHours(0, 0, 0, 0);
      const diffTime = dataPrazo.getTime() - hoje.getTime();
      return Math.round(diffTime / (1000 * 60 * 60 * 24));
    }
    return null;
  }

  function formatarPrazoDidatico(prazoStr, dias) {
    if (!prazoStr) return 'Consultar cronograma no edital';
    if (dias === null) return prazoStr;
    if (dias < 0) return `${prazoStr} (Encerrado há ${Math.abs(dias)}d)`;
    if (dias === 0) return `${prazoStr} (Encerra Hoje!)`;
    if (dias === 1) return `${prazoStr} (Falta 1 dia)`;
    return `${prazoStr} (Faltam ${dias}d)`;
  }

  function atualizarKpis(dados) {
    const total = editais.length;
    const gos = editais.filter(e => {
      const dec = (e.decisao_recomendada || '').toUpperCase();
      return dec.includes('GO') && !dec.includes('NO-GO');
    }).length;

    let urgentes = 0;
    let somaScore = 0;
    const orgaosSet = new Set();

    editais.forEach(e => {
      const dias = calcularDiasRestantes(e.prazo_submissao);
      if (dias !== null && dias >= 0 && dias <= 7) {
        urgentes++;
      }
      somaScore += Number(e.score_ponderado || 0);
      if (e.orgao) orgaosSet.add(e.orgao);
    });

    const media = total > 0 ? (somaScore / total).toFixed(1) : '0.0';

    const vigentesCount = editais.filter(e => {
      const d = calcularDiasRestantes(e.prazo_submissao);
      const dec = (e.decisao_recomendada || '').toUpperCase();
      return !((d !== null && d < 0) || dec.includes('ENCERRADO'));
    }).length;

    kpiTotal.textContent = vigentesCount;
    kpiGo.textContent = gos;
    kpiUrgentes.textContent = urgentes;
    kpiMediaScore.innerHTML = `${media}<span class="kpi-max">/10</span>`;

    atualizarContadoresChips(total, gos, urgentes);

    const refData = (editais[0] && (editais[0].data_atualizacao || editais[0].data_descoberta)) || obterDataHojeBR();
    if (total === 0) {
      kpiOrgaos.textContent = 'Clique para puxar oportunidades oficiais';
    } else {
      const histCount = total - vigentesCount;
      kpiOrgaos.textContent = `${total} monitorados (${histCount} encerrados) • ${orgaosSet.size} órgãos`;
    }

    if (dados && dados.ultima_execucao) {
      try {
        const dtExec = new Date(dados.ultima_execucao);
        if (!isNaN(dtExec.getTime())) {
          const dataFmt = dtExec.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
          const horaFmt = dtExec.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' });
          textoStatus.textContent = `Última varredura: ${dataFmt} às ${horaFmt}`;
          pontoStatus.className = 'ponto-status verde';
          return;
        }
      } catch (err) {
        // Fallback abaixo
      }
    }
    textoStatus.textContent = `Base sincronizada (${refData})`;
    pontoStatus.className = 'ponto-status verde';
  }

  function editalEnvolvePetrobras(ed) {
    if (!ed) return false;
    const texto = `${ed.orgao || ''} ${ed.titulo || ''} ${ed.resumo_objetivo || ''} ${ed.parceiros_sugeridos || ''} ${ed.justificativa_cais || ''}`.toLowerCase();
    return texto.includes('petrobras') || texto.includes('cenpes');
  }

  function atualizarContadoresChips(total, gos, urgentes) {
    if (!chipsContainer) return;
    chipsContainer.querySelectorAll('.chip-filtro').forEach(chip => {
      if (!chip.dataset.rotuloBase) {
        chip.dataset.rotuloBase = chip.textContent.trim();
      }
      const base = chip.dataset.rotuloBase;
      const tipo = chip.dataset.tipo;
      const valor = chip.dataset.valor;
      let qtd = 0;

      if (tipo === 'todos') qtd = total;
      else if (tipo === 'go') qtd = gos;
      else if (tipo === 'novos') {
        qtd = editais.filter(e => ehDescobertoUltimos7Dias(e)).length;
      } else if (tipo === 'urgente') qtd = urgentes;
      else if (tipo === 'favoritos') {
        qtd = editais.filter(e => Boolean(obterGestaoEdital(e.id_edital).favorito)).length;
      } else if (tipo === 'orgao' && valor) {
        if (valor.toLowerCase() === 'petrobras') {
          qtd = editais.filter(e => editalEnvolvePetrobras(e)).length;
        } else {
          qtd = editais.filter(e => e.orgao === valor).length;
        }
      }

      chip.innerHTML = `${escapeHtml(base)}<span class="chip-contador">${qtd}</span>`;
    });
  }

  function obterCategoriaFomento(ed) {
    if (ed && ed.categoria_fomento) return ed.categoria_fomento;
    const org = ((ed && ed.orgao) || '').toLowerCase();
    if (org.includes('pncp') || org.includes('compras públicas')) return 'compras_publicas';
    if (org.includes('transferegov') || org.includes('emenda')) return 'emendas';
    if (org.includes('petrobras') || org.includes('anp') || org.includes('mme')) return 'petroleo_gas';
    return 'editais_pdi';
  }

  function atualizarContadoresTrilhas() {
    if (!barraTrilhasFomento) return;
    const contagens = { '': 0, editais_pdi: 0, petroleo_gas: 0, compras_publicas: 0, emendas: 0 };
    editais.forEach(ed => {
      const cat = obterCategoriaFomento(ed);
      contagens[''] += 1;
      if (contagens[cat] !== undefined) contagens[cat] += 1;
    });
    barraTrilhasFomento.querySelectorAll('[data-trilha-count]').forEach(el => {
      const chave = el.getAttribute('data-trilha-count') || '';
      el.textContent = String(contagens[chave] || 0);
    });
  }

  function obterProtagonismoEdital(ed) {
    const pub = String(ed.publico_elegivel || '').toLowerCase();
    const org = String(ed.orgao || '').toLowerCase();
    const tit = String(ed.titulo || '').toLowerCase();
    const texto = `${pub} ${org} ${tit}`;
    if (
      org.includes('horizon') ||
      org.includes('confap') ||
      texto.includes('consórcio internacional') ||
      texto.includes('francesa') ||
      texto.includes('países europeus')
    ) {
      return 'internacional';
    }
    if (
      texto.includes('empresa líder') ||
      texto.includes('proponente líder') ||
      texto.includes('startups formalmente constituídas') ||
      texto.includes('empresas brasileiras') && !texto.includes('exclusivamente ict')
    ) {
      return 'empresa';
    }
    return 'ict_direto';
  }

  function aplicarFiltros() {
    if (editais.length === 0) return;

    const termo = (campoBusca.value || '').toLowerCase().trim();
    const decisao = filtroDecisao.value;
    const orgao = filtroOrgao.value;
    const prazo = filtroPrazo.value;
    const laboratorio = filtroLaboratorio ? filtroLaboratorio.value : '';
    const protagonismo = filtroProtagonismo ? filtroProtagonismo.value : '';
    const ordenacao = selectOrdenacao.value;

    editaisFiltrados = editais.filter(ed => {
      // Filtro de Trilha de Fomento (Editais PD&I, Petróleo & Gás, Compras Públicas, Emendas)
      if (filtroTrilhaFomento && obterCategoriaFomento(ed) !== filtroTrilhaFomento) {
        return false;
      }

      // Filtro de Favoritos da equipe CAIS
      if (filtrarApenasFavoritos) {
        const infoFav = obterGestaoEdital(ed.id_edital);
        if (!infoFav.favorito) return false;
      }

      // Filtro de Novos desta semana (últimos 7 dias)
      if (filtrarApenasNovos7d && !ehDescobertoUltimos7Dias(ed)) {
        return false;
      }

      // Filtro por Laboratório / Núcleo CAIS recomendado
      if (laboratorio && obterLaboratorioCais(ed) !== laboratorio) {
        return false;
      }

      // Filtro por Protagonismo na Submissão (ICT Direto vs Empresa Líder vs Internacional)
      if (protagonismo && obterProtagonismoEdital(ed) !== protagonismo) {
        return false;
      }

      // Busca por palavras-chave
      if (termo) {
        const textoGeral = [
          ed.titulo,
          ed.orgao,
          ed.resumo_objetivo,
          ed.ideia_projeto_cais,
          ed.parceiros_sugeridos,
          ed.publico_elegivel,
          ed.valor_financiado,
          ed.prazo_submissao
        ].join(' ').toLowerCase();

        if (!textoGeral.includes(termo)) return false;
      }

      // Decisão Semáforo
      if (decisao) {
        const dec = (ed.decisao_recomendada || '').toUpperCase();
        if (decisao === 'GO' && (!dec.includes('GO') || dec.includes('NO-GO'))) return false;
        if (decisao === 'AVALIAR' && !dec.includes('AVALIAR')) return false;
        if (decisao === 'NO-GO' && !dec.includes('NO-GO')) return false;
      }

      // Órgão (para Petrobras, inclui também editais em parceria/colaboração com FINEP, CNPq, Sebrae etc.)
      if (orgao) {
        if (orgao.toLowerCase() === 'petrobras') {
          if (!editalEnvolvePetrobras(ed)) return false;
        } else if (ed.orgao !== orgao) {
          return false;
        }
      }

      // Prazo / Urgência
      if (prazo) {
        const dias = calcularDiasRestantes(ed.prazo_submissao);
        if (dias === null || dias < 0) return false;
        if (prazo === 'urgente' && dias > 7) return false;
        if (prazo === 'quinzena' && dias > 15) return false;
        if (prazo === 'mes' && dias > 30) return false;
      }

      // Ocultar encerrados quando marcado
      if (chkOcultarEncerrados && chkOcultarEncerrados.checked) {
        const dias = calcularDiasRestantes(ed.prazo_submissao);
        const dec = (ed.decisao_recomendada || '').toUpperCase();
        if ((dias !== null && dias < 0) || dec.includes('ENCERRADO')) return false;
      }

      return true;
    });

    // Ordenação (sempre priorizando editais abertos antes dos encerrados por padrão)
    editaisFiltrados.sort((a, b) => {
      const diasA = calcularDiasRestantes(a.prazo_submissao);
      const diasB = calcularDiasRestantes(b.prazo_submissao);
      const encA = diasA !== null && diasA < 0 ? 1 : 0;
      const encB = diasB !== null && diasB < 0 ? 1 : 0;
      if (encA !== encB) return encA - encB;

      if (ordenacao === 'prioridade_pratica') {
        const decA = String(a.decisao_recomendada || '').toUpperCase();
        const decB = String(b.decisao_recomendada || '').toUpperCase();
        const goA = (decA.includes('GO') && !decA.includes('NO-GO')) ? 1 : 0;
        const goB = (decB.includes('GO') && !decB.includes('NO-GO')) ? 1 : 0;
        if (goA !== goB) return goB - goA;

        const temPrazoA = (diasA !== null && diasA >= 0) ? 1 : 0;
        const temPrazoB = (diasB !== null && diasB >= 0) ? 1 : 0;
        if (temPrazoA !== temPrazoB) return temPrazoB - temPrazoA;

        return (Number(b.score_ponderado) || 0) - (Number(a.score_ponderado) || 0);
      }
      if (ordenacao === 'score_desc') {
        const decA = String(a.decisao_recomendada || '').toUpperCase();
        const decB = String(b.decisao_recomendada || '').toUpperCase();
        const goA = (decA.includes('GO') && !decA.includes('NO-GO')) ? 1 : 0;
        const goB = (decB.includes('GO') && !decB.includes('NO-GO')) ? 1 : 0;
        if (goA !== goB) return goB - goA;

        const scA = Number(a.score_ponderado) || 0;
        const scB = Number(b.score_ponderado) || 0;
        const urgA = (diasA !== null && diasA >= 0 && diasA <= 15 && scA >= 7.0) ? 1 : 0;
        const urgB = (diasB !== null && diasB >= 0 && diasB <= 15 && scB >= 7.0) ? 1 : 0;
        if (urgA !== urgB) return urgB - urgA;
        return scB - scA;
      }
      if (ordenacao === 'orgao_asc') {
        return (a.orgao || '').localeCompare(b.orgao || '');
      }
      if (ordenacao === 'prazo_asc') {
        const pesoA = (diasA === null || diasA < 0) ? 9999 : diasA;
        const pesoB = (diasB === null || diasB < 0) ? 9999 : diasB;
        return pesoA - pesoB;
      }
      return 0;
    });

    const temFiltroAtivo = Boolean(termo || decisao || orgao || prazo || laboratorio || protagonismo || filtrarApenasFavoritos || filtrarApenasNovos7d || (chkOcultarEncerrados && !chkOcultarEncerrados.checked));
    if (btnLimparFiltrosTopo) {
      btnLimparFiltrosTopo.style.display = temFiltroAtivo ? 'inline-flex' : 'none';
    }
    const badgeFiltroAtivoEl = document.getElementById('badgeFiltroAtivoTopo');
    if (badgeFiltroAtivoEl) {
      if (temFiltroAtivo) {
        const qtdAtivos = [termo, decisao, orgao, prazo, laboratorio, protagonismo, filtrarApenasFavoritos, filtrarApenasNovos7d, (chkOcultarEncerrados && !chkOcultarEncerrados.checked)].filter(Boolean).length;
        badgeFiltroAtivoEl.textContent = `${qtdAtivos} filtro${qtdAtivos > 1 ? 's' : ''} ativo${qtdAtivos > 1 ? 's' : ''} • Limpar ✕`;
        badgeFiltroAtivoEl.style.display = 'inline-flex';
      } else {
        badgeFiltroAtivoEl.style.display = 'none';
      }
    }
    limiteCardsVisiveis = 24;
    sincronizarChipsComSelects();
    renderizarResultados();
  }

  function renderizarResultados() {
    const totalEncerrados = editais.filter(e => {
      const d = calcularDiasRestantes(e.prazo_submissao);
      const dec = (e.decisao_recomendada || '').toUpperCase();
      return (d !== null && d < 0) || dec.includes('ENCERRADO');
    }).length;
    const labelOcultar = document.getElementById('labelOcultarEncerrados');
    if (labelOcultar) {
      labelOcultar.textContent = totalEncerrados > 0 ? `Ocultar encerrados (${totalEncerrados})` : 'Ocultar encerrados';
    }

    const sufixoVigentes = (chkOcultarEncerrados && chkOcultarEncerrados.checked && totalEncerrados > 0)
      ? ` • ${totalEncerrados} encerrados ocultos`
      : '';
    contadorResultados.textContent = `Mostrando ${editaisFiltrados.length} de ${editais.length} oportunidades oficiais${sufixoVigentes}`;

    if (editaisFiltrados.length === 0) {
      gridCartoes.style.display = 'none';
      wrapperTabela.style.display = 'none';
      if (wrapperCronograma) wrapperCronograma.style.display = 'none';
      if (wrapperPipeline) wrapperPipeline.style.display = 'none';
      estadoVazio.style.display = 'block';
      return;
    }

    estadoVazio.style.display = 'none';
    gridCartoes.style.display = modoVisualizacao === 'cards' ? 'grid' : 'none';
    wrapperTabela.style.display = modoVisualizacao === 'tabela' ? 'block' : 'none';
    if (wrapperCronograma) wrapperCronograma.style.display = modoVisualizacao === 'cronograma' ? 'flex' : 'none';
    if (wrapperPipeline) wrapperPipeline.style.display = modoVisualizacao === 'pipeline' ? 'grid' : 'none';

    if (modoVisualizacao === 'cards') {
      renderizarCartoes();
    } else if (modoVisualizacao === 'tabela') {
      renderizarTabela();
    } else if (modoVisualizacao === 'cronograma') {
      renderizarCronograma();
    } else if (modoVisualizacao === 'pipeline') {
      renderizarPipeline();
    }
  }

  function resumirValorCard(valorStr) {
    if (!valorStr) return 'Consultar edital';
    const semParenteses = String(valorStr).replace(/\s*\([^)]*\)/g, '').trim();
    if (semParenteses.length > 36) {
      return semParenteses.substring(0, 34) + '…';
    }
    return semParenteses || valorStr;
  }

  function resumirPrazoCard(prazoStr, dias) {
    if (!prazoStr) return 'Consultar edital';
    const str = String(prazoStr);
    if (str.toLowerCase().includes('fluxo contínuo') || str.toLowerCase().includes('fluxo continuo')) {
      return 'Fluxo Contínuo';
    }
    const match = str.match(/(\d{2}\/\d{2}\/\d{4})/);
    const dataCurta = match ? match[1] : str;
    if (dias === null) return dataCurta;
    if (dias < 0) return `${dataCurta} (Encerrado)`;
    if (dias === 0) return `${dataCurta} (Hoje!)`;
    return `${dataCurta} (${dias}d)`;
  }

  /**
   * Renderiza os cartões limpos e minimalistas na tela principal:
   * Informações essenciais (Órgão, Semáforo, Nota, Título, Valor e Prazo),
   * botão rápido de cópia de resumo e botão "Ver Detalhes".
   */
  function obterEnquadramentoCurto(ed) {
    const pub = ((ed && ed.publico_elegivel) || '').toLowerCase();
    const con = ((ed && ed.contrapartida) || '').toLowerCase();
    if (
      (pub.includes('empresa') || pub.includes('startup') || pub.includes('consórcio') || pub.includes('consorcio')) &&
      !pub.includes('proponente principal') &&
      !pub.includes('credenciamento')
    ) {
      return 'Via Empresa / UECE';
    }
    if (con.includes('parceira') && !con.includes('isenta') && !con.includes('não exigida')) {
      return 'Via Empresa / UECE';
    }
    return 'Direto ICT';
  }

  function atualizarBarraComparador() {
    if (!barraComparador) return;
    if (idsComparacao.length === 0) {
      barraComparador.style.display = 'none';
      barraComparador.innerHTML = '';
      return;
    }
    barraComparador.style.display = 'flex';
    barraComparador.innerHTML = `
      <span>⚖️ <strong>${idsComparacao.length}/3</strong> selecionado${idsComparacao.length > 1 ? 's' : ''}</span>
      <button type="button" class="botao botao-primario btn-abrir-comparador" ${idsComparacao.length < 2 ? 'disabled' : ''}>Comparar</button>
      <button type="button" class="botao botao-secundario btn-limpar-comparador">Limpar</button>
    `;
    const btnAbrir = barraComparador.querySelector('.btn-abrir-comparador');
    const btnLimpar = barraComparador.querySelector('.btn-limpar-comparador');
    if (btnAbrir) btnAbrir.addEventListener('click', abrirModalComparador);
    if (btnLimpar) btnLimpar.addEventListener('click', () => {
      idsComparacao = [];
      atualizarBarraComparador();
      renderizarCartoes();
    });
  }

  function abrirModalComparador() {
    if (!fundoModalComparador || !conteudoComparadorModal) return;
    const itens = idsComparacao.map(id => editais.find(e => e.id_edital === id)).filter(Boolean);
    if (itens.length < 2) {
      exibirToast('Selecione pelo menos 2 editais para comparar.', 'info');
      return;
    }
    if (tituloModalComparador) tituloModalComparador.textContent = '⚖️ Comparador de Editais CAIS';
    if (subtituloModalComparador) subtituloModalComparador.textContent = `${itens.length} oportunidades lado a lado`;
    const linhas = [
      ['Órgão', ed => escapeHtml(ed.orgao || '—')],
      ['Nota CAIS', ed => `<strong>${Number(ed.score_ponderado || 0).toFixed(1)}/10</strong>`],
      ['Decisão', ed => escapeHtml(ed.decisao_recomendada || '—')],
      ['Recurso / Valor', ed => escapeHtml(ed.valor_financiado || '—')],
      ['Prazo Final', ed => escapeHtml(ed.prazo_submissao || '—')],
      ['Contrapartida', ed => escapeHtml(ed.contrapartida || 'Não exigida')],
      ['Protagonismo', ed => escapeHtml(obterEnquadramentoCurto(ed))],
      ['Elegibilidade', ed => escapeHtml(ed.publico_elegivel || '—')],
      ['Ideia CAIS', ed => escapeHtml(ed.ideia_projeto_cais || '—')]
    ];
    conteudoComparadorModal.innerHTML = `
      <div class="wrapper-tabela-comparador">
        <table class="tabela-comparador">
          <thead>
            <tr>
              <th>Critério</th>
              ${itens.map(ed => `<th>${escapeHtml(ed.titulo || '')}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${linhas.map(([rotulo, fn]) => `<tr><th>${rotulo}</th>${itens.map(ed => `<td>${fn(ed)}</td>`).join('')}</tr>`).join('')}
          </tbody>
        </table>
      </div>
    `;
    fundoModalComparador.classList.add('aberto');
  }

  function renderizarCartoes() {
    gridCartoes.innerHTML = '';
    const visiveis = editaisFiltrados.slice(0, limiteCardsVisiveis);
    visiveis.forEach(ed => {
      const card = document.createElement('article');
      card.className = 'cartao-edital';

      const dias = calcularDiasRestantes(ed.prazo_submissao);
      const isUrgente = dias !== null && dias >= 0 && dias <= 7;
      const isEncerrado = dias !== null && dias < 0;
      const dec = (ed.decisao_recomendada || '').toUpperCase();
      const isGo = dec.includes('GO') && !dec.includes('NO-GO') && !isEncerrado;
      const isAvaliar = dec.includes('AVALIAR') && !isEncerrado;

      if (isEncerrado) card.classList.add('cartao-encerrado');
      else if (isGo) card.classList.add('cartao-go');
      else if (isAvaliar) card.classList.add('cartao-avaliar');
      else card.classList.add('cartao-encerrado');

      if (isUrgente) card.classList.add('cartao-urgente');

      // Tag Semáforo Executiva
      let badgeSemaforo = '';
      if (isEncerrado) {
        badgeSemaforo = '<span class="badge-tag badge-encerrado">● ENCERRADO</span>';
      } else if (isGo) {
        badgeSemaforo = '<span class="badge-tag badge-go">● GO!</span>';
      } else if (isAvaliar) {
        badgeSemaforo = '<span class="badge-tag badge-avaliar">● AVALIAR</span>';
      } else {
        badgeSemaforo = '<span class="badge-tag badge-encerrado">● NO-GO</span>';
      }

      // Tag Prazo Crítico e Retificação Recente
      let badgeUrgente = '';
      if (isUrgente) {
        badgeUrgente = `<span class="badge-tag badge-urgente">${dias === 0 ? 'Vence hoje' : `Prazo: ${dias}d`}</span>`;
      }
      const retCard = ed.retificacao_recente;
      const badgeRetificacao = (retCard && retCard.de && retCard.para)
        ? `<span class="badge-tag badge-retificacao" title="Retificação detectada em ${escapeHtml(retCard.data || '')}: de ${escapeHtml(retCard.de)} para ${escapeHtml(retCard.para)}">⚠️ Prazo alterado: ${escapeHtml(retCard.para)}</span>`
        : '';

      const valorCurto = resumirValorCard(ed.valor_financiado);
      const prazoCurto = resumirPrazoCard(ed.prazo_submissao, dias);
      const prazoVerificado = Boolean(
        ed.prazo_verificado_fonte ||
        (ed.prazo_submissao && !String(ed.prazo_submissao).toLowerCase().includes('consultar'))
      );
      const valorVerificado = Boolean(
        ed.valor_verificado_fonte ||
        (ed.valor_financiado && !String(ed.valor_financiado).toLowerCase().includes('consultar') && !String(ed.valor_financiado).toLowerCase().includes('ver pdf') && !String(ed.valor_financiado).toLowerCase().includes('ver tópico'))
      );

      const sinteseCurta = ed.justificativa_cais || ed.resumo_objetivo || ed.ideia_projeto_cais || '';
      const infoGestao = obterGestaoEdital(ed.id_edital);
      const isFavorito = Boolean(infoGestao.favorito);
      const badgeEtapaInterna = infoGestao.etapa && infoGestao.etapa !== 'triagem'
        ? `<span class="badge-etapa-card" title="Status interno no Funil CAIS">${escapeHtml(rotuloEtapaFunil(infoGestao.etapa))}</span>`
        : '';
      const labCais = obterLaboratorioCais(ed);
      const enquadramentoCurto = obterEnquadramentoCurto(ed);
      const termoAtivo = (campoBusca.value || '').trim();
      const tituloFormatado = destacarTermoBusca(ed.titulo, termoAtivo);
      const sinteseFormatada = destacarTermoBusca(sinteseCurta, termoAtivo);

      const scoreNum = Number(ed.score_ponderado || 0);
      const pctNota = Math.min(100, Math.round(scoreNum * 10));
      let vistoHoje = false;
      try {
        const vistosArr = JSON.parse(localStorage.getItem('radar_cais_vistos_sessao_v1') || '[]');
        vistoHoje = Array.isArray(vistosArr) && vistosArr.includes(ed.id_edital);
      } catch (_) { }
      const badgeVisto = vistoHoje
        ? '<span class="meta-visto-discreto" title="Edital já visualizado anteriormente">✓ Visto</span>'
        : '';
      if (vistoHoje) card.classList.add('card-visto-hoje');

      card.innerHTML = `
        <div class="corpo-card-minimal">
          <div class="topo-cartao">
            <div class="grupo-badges">
              <button type="button" class="btn-favorito-card ${isFavorito ? 'ativo' : ''}" title="${isFavorito ? 'Remover dos Favoritos da equipe CAIS' : 'Marcar como Favorito / Priorizado pela equipe CAIS'}">${isFavorito ? '★' : '☆'}</button>
              <span class="badge-tag badge-orgao">${escapeHtml(ed.orgao)}</span>
              ${badgeSemaforo}
              ${badgeUrgente}
              ${badgeRetificacao}
              ${badgeEtapaInterna}
            </div>
            <div class="nota-circulo nota-circulo-didatica" role="button" tabindex="0" aria-haspopup="dialog" title="Passe o mouse para ver o cálculo ou clique para expandir os critérios">
              <span>Nota ${scoreNum.toFixed(1)}/10</span>
              <div class="mini-trilho-nota"><div class="mini-preenchimento-nota" style="width:${pctNota}%"></div></div>
            </div>
          </div>

          <h3 class="titulo-edital" title="${escapeHtml(ed.titulo)}">${tituloFormatado}</h3>
          <div class="meta-enquadramento-card">
            <span>${escapeHtml(enquadramentoCurto)}</span>
            ${badgeVisto}
          </div>
          <p class="resumo-curto-card" title="${escapeHtml(sinteseCurta)}"><span class="prefixo-didatico-card">Foco CAIS:</span> ${sinteseFormatada}</p>

          <div class="pilares-card">
            <div class="pilar-item" title="${escapeHtml(ed.valor_financiado || '')} ${valorVerificado ? '(Extraído da página oficial)' : '(Consultar PDF oficial)'}">
              <span class="pilar-label">Recurso ${valorVerificado ? '• Verificado' : '• Ver PDF'}</span>
              <span class="pilar-valor valor-grana font-mono">${escapeHtml(valorCurto)}</span>
            </div>
            <div class="pilar-item" title="${escapeHtml(ed.prazo_submissao || '')} ${prazoVerificado ? '(Extraído da página oficial)' : '(Consultar cronograma no PDF oficial)'}">
              <span class="pilar-label">Prazo Final ${prazoVerificado ? '• Verificado' : '• Ver PDF'}</span>
              <span class="pilar-valor font-mono ${isEncerrado ? 'prazo-encerrado-txt' : ''}">${escapeHtml(prazoCurto)}</span>
            </div>
          </div>
        </div>

        <div class="rodape-acao-card">
          <span class="badge-lab-cais" title="Laboratório / Núcleo CAIS com maior aderência técnica">${escapeHtml(labCais)}</span>
          <div style="display:flex; gap:6px; align-items:center;">
            <button type="button" class="btn-comparar-card ${idsComparacao.includes(ed.id_edital) ? 'ativo' : ''}" title="Selecionar para comparar lado a lado (até 3)">⚖️</button>
            <a href="${escapeHtml(sanitizarUrlSegura(ed.link))}" target="_blank" rel="noopener noreferrer" class="btn-link-direto-card" title="Abrir página oficial do órgão em nova aba">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
            </a>
            <button type="button" class="btn-ver-resumo-card" title="Visualizar resumo rápido e formato para Telegram">
              Resumo
            </button>
            <button type="button" class="btn-telegram-card" title="Copiar resumo adaptado para compartilhar no Telegram" aria-label="Copiar resumo para Telegram">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
            </button>
            <button type="button" class="btn-ver-detalhes-card">
              <span>Plano CAIS</span>
              <span class="seta-acao">&rarr;</span>
            </button>
          </div>
        </div>
      `;

      const notaCardEl = card.querySelector('.nota-circulo-didatica');
      if (notaCardEl) {
        notaCardEl.addEventListener('mouseenter', () => {
          if (window._abrirPopoverNotaCais && !(window._isPopoverNotaFixado && window._isPopoverNotaFixado())) {
            window._abrirPopoverNotaCais(notaCardEl, ed, false);
          }
        });
        notaCardEl.addEventListener('mouseleave', () => {
          if (window._agendarFecharPopoverNota) window._agendarFecharPopoverNota();
        });
        notaCardEl.addEventListener('click', (e) => {
          e.stopPropagation();
          if (window._abrirPopoverNotaCais) window._abrirPopoverNotaCais(notaCardEl, ed, true);
        });
        notaCardEl.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            if (window._abrirPopoverNotaCais) window._abrirPopoverNotaCais(notaCardEl, ed, true);
          }
        });
      }

      const btnFavCard = card.querySelector('.btn-favorito-card');
      if (btnFavCard) {
        btnFavCard.addEventListener('click', (e) => {
          e.stopPropagation();
          alternarFavoritoEdital(ed);
        });
      }

      const btnLinkDireto = card.querySelector('.btn-link-direto-card');
      if (btnLinkDireto) {
        btnLinkDireto.addEventListener('click', (e) => {
          e.stopPropagation();
        });
      }

      const btnVerResumoCard = card.querySelector('.btn-ver-resumo-card');
      if (btnVerResumoCard) {
        btnVerResumoCard.addEventListener('click', (e) => {
          e.stopPropagation();
          abrirModal(ed, false, 'resumo');
        });
      }

      const btnTelegramCard = card.querySelector('.btn-telegram-card');
      if (btnTelegramCard) {
        btnTelegramCard.addEventListener('click', (e) => {
          e.stopPropagation();
          copiarResumoTelegram(ed);
        });
      }

      const btnCompararCard = card.querySelector('.btn-comparar-card');
      if (btnCompararCard) {
        btnCompararCard.addEventListener('click', (e) => {
          e.stopPropagation();
          const idx = idsComparacao.indexOf(ed.id_edital);
          if (idx >= 0) {
            idsComparacao.splice(idx, 1);
          } else {
            if (idsComparacao.length >= 3) {
              exibirToast('Limite de 3 editais no comparador.', 'info');
              return;
            }
            idsComparacao.push(ed.id_edital);
          }
          btnCompararCard.classList.toggle('ativo', idsComparacao.includes(ed.id_edital));
          atualizarBarraComparador();
        });
      }

      card.addEventListener('click', () => abrirModal(ed));
      gridCartoes.appendChild(card);
    });

    if (paginacaoCards) {
      const restantes = editaisFiltrados.length - visiveis.length;
      if (restantes > 0) {
        paginacaoCards.style.display = 'flex';
        paginacaoCards.innerHTML = `<button type="button" class="botao botao-secundario btn-mostrar-mais-cards">Mostrar mais editais (${restantes} restantes)</button>`;
        const btnMais = paginacaoCards.querySelector('.btn-mostrar-mais-cards');
        if (btnMais) {
          btnMais.addEventListener('click', () => {
            limiteCardsVisiveis += 24;
            renderizarCartoes();
          });
        }
      } else {
        paginacaoCards.style.display = 'none';
        paginacaoCards.innerHTML = '';
      }
    }
  }

  /**
   * Renderiza a visualização em tabela / planilha
   */
  function renderizarTabela() {
    corpoTabela.innerHTML = '';
    editaisFiltrados.forEach(ed => {
      const tr = document.createElement('tr');
      const dias = calcularDiasRestantes(ed.prazo_submissao);
      const isUrgente = dias !== null && dias >= 0 && dias <= 7;
      const isEncerrado = dias !== null && dias < 0;
      const dec = (ed.decisao_recomendada || '').toUpperCase();
      const isGo = dec.includes('GO') && !dec.includes('NO-GO') && !isEncerrado;
      const isAvaliar = dec.includes('AVALIAR') && !isEncerrado;

      let badgeStatusTabela = '<span class="badge-tag badge-encerrado">● NO-GO</span>';
      if (isEncerrado) badgeStatusTabela = '<span class="badge-tag badge-encerrado">● ENCERRADO</span>';
      else if (isGo) badgeStatusTabela = '<span class="badge-tag badge-go">● GO!</span>';
      else if (isAvaliar) badgeStatusTabela = '<span class="badge-tag badge-avaliar">● AVALIAR</span>';

      if (isGo) tr.classList.add('linha-go');
      else if (isAvaliar) tr.classList.add('linha-avaliar');
      else tr.classList.add('linha-encerrado');

      const infoGTabela = obterGestaoEdital(ed.id_edital);
      const isFavTabela = Boolean(infoGTabela.favorito);

      tr.innerHTML = `
        <td>
          <div style="display:flex; align-items:center; gap:6px;">
            <button type="button" class="btn-favorito-card ${isFavTabela ? 'ativo' : ''}" title="${isFavTabela ? 'Remover dos Favoritos' : 'Marcar como Favorito'}">${isFavTabela ? '★' : '☆'}</button>
            ${badgeStatusTabela}
          </div>
        </td>
        <td><span class="badge-tag badge-orgao">${escapeHtml(ed.orgao)}</span></td>
        <td>
          <div style="font-weight:600; color:var(--cais-slate-dark); cursor:pointer;">${escapeHtml(ed.titulo)}</div>
          <div style="display:flex; gap:6px; align-items:center; margin-top:4px; flex-wrap:wrap;">
            <span class="badge-lab-cais">${escapeHtml(obterLaboratorioCais(ed))}</span>
            ${isUrgente ? `<span class="badge-tag badge-urgente">${dias === 0 ? 'Vence hoje' : `Vence em ${dias} dias`}</span>` : ''}
          </div>
        </td>
        <td class="font-mono ${isEncerrado ? 'prazo-encerrado-txt' : ''}">${escapeHtml(formatarPrazoDidatico(ed.prazo_submissao, dias))}</td>
        <td class="font-mono" style="font-weight:600; color:#0369A1;">${escapeHtml(ed.valor_financiado || '—')}</td>
        <td><span class="nota-circulo">${Number(ed.score_ponderado || 0).toFixed(1)}/10</span></td>
        <td>
          <div style="display:flex; gap:6px; align-items:center;">
            <button class="botao botao-secundario btn-tabela-resumo" type="button" title="Copiar sumário executivo" style="padding: 5px 10px; font-size:12px;">
              Sumário
            </button>
            <button class="botao botao-primario btn-tabela-detalhes" type="button" style="padding: 5px 12px; font-size:12px;">
              Análise
            </button>
          </div>
        </td>
      `;

      const btnFavTab = tr.querySelector('.btn-favorito-card');
      if (btnFavTab) {
        btnFavTab.addEventListener('click', (e) => {
          e.stopPropagation();
          alternarFavoritoEdital(ed);
        });
      }

      const btnResumo = tr.querySelector('.btn-tabela-resumo');
      if (btnResumo) {
        btnResumo.addEventListener('click', (e) => {
          e.stopPropagation();
          copiarResumoDeEdital(ed);
        });
      }

      const btnDetalhes = tr.querySelector('.btn-tabela-detalhes');
      if (btnDetalhes) {
        btnDetalhes.addEventListener('click', (e) => {
          e.stopPropagation();
          abrirModal(ed);
        });
      }

      tr.addEventListener('click', () => abrirModal(ed));
      corpoTabela.appendChild(tr);
    });
  }

  function alternarModo(modo) {
    modoVisualizacao = modo;
    if (paginacaoCards && modo !== 'cards') {
      paginacaoCards.style.display = 'none';
    }
    [
      { btn: btnModoCards, id: 'cards' },
      { btn: btnModoTabela, id: 'tabela' },
      { btn: btnModoCronograma, id: 'cronograma' },
      { btn: btnModoPipeline, id: 'pipeline' },
    ].forEach(({ btn, id }) => {
      if (btn) btn.classList.toggle('ativo', id === modo);
    });
    renderizarResultados();
  }

  /**
   * Renderiza a visão Cronograma de Prazos com exportação direta para Agenda (.ics)
   */
  function renderizarCronograma() {
    if (!wrapperCronograma) return;
    wrapperCronograma.innerHTML = '';

    const grupos = [
      { id: 'critico', titulo: 'Ação Imediata / Curto Prazo (Até 15 dias)', classe: 'crono-critico', itens: [] },
      { id: 'proximo', titulo: 'Janela de Médio Prazo (16 a 60 dias)', classe: 'crono-proximo', itens: [] },
      { id: 'planejado', titulo: 'Planejamento & Cooperação Internacional (> 60 dias / 2027)', classe: 'crono-planejado', itens: [] },
      { id: 'continuo', titulo: 'Fluxo Contínuo & Credenciamento Permanente (Abertos o Ano Todo)', classe: 'crono-continuo', itens: [] },
    ];

    editaisFiltrados.forEach(ed => {
      const dias = calcularDiasRestantes(ed.prazo_submissao);
      if (dias !== null && dias < 0) return; // Oculta encerrados no cronograma futuro
      if (dias !== null && dias <= 15) {
        grupos[0].itens.push({ ed, dias });
      } else if (dias !== null && dias <= 60) {
        grupos[1].itens.push({ ed, dias });
      } else if (dias !== null && dias > 60) {
        grupos[2].itens.push({ ed, dias });
      } else {
        grupos[3].itens.push({ ed, dias });
      }
    });

    grupos.forEach(g => {
      g.itens.sort((a, b) => {
        if (a.dias !== null && b.dias !== null) return a.dias - b.dias;
        return (Number(b.ed.score_ponderado) || 0) - (Number(a.ed.score_ponderado) || 0);
      });
    });

    let algumGrupoRenderizado = false;
    grupos.forEach(g => {
      if (g.itens.length === 0) return;
      algumGrupoRenderizado = true;

      const sec = document.createElement('div');
      sec.className = 'grupo-cronograma';
      sec.innerHTML = `
        <div class="cabecalho-grupo-crono ${g.classe}">
          <div class="titulo-grupo-crono">${escapeHtml(g.titulo)}</div>
          <span class="contador-grupo-crono">${g.itens.length} ${g.itens.length === 1 ? 'edital' : 'editais'}</span>
        </div>
        <div class="lista-itens-crono"></div>
      `;

      const listaEl = sec.querySelector('.lista-itens-crono');
      g.itens.forEach(({ ed, dias }) => {
        const row = document.createElement('div');
        row.className = 'linha-crono';
        const infoG = obterGestaoEdital(ed.id_edital);
        const prazoPrincipal = dias !== null ? ed.prazo_submissao : (ed.prazo_submissao || 'Fluxo Contínuo');
        const subPrazo = dias !== null
          ? (dias === 0 ? 'Vence hoje!' : `Faltam ${dias} dias`)
          : 'Submissão aberta';

        row.innerHTML = `
          <div class="coluna-data-crono">
            <span class="data-principal-crono font-mono">${escapeHtml(prazoPrincipal)}</span>
            <span class="contagem-dias-crono ${dias !== null && dias <= 7 ? 'urgente' : 'continuo'}">${escapeHtml(subPrazo)}</span>
          </div>
          <div class="coluna-info-crono">
            <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
              <span class="badge-tag badge-orgao">${escapeHtml(ed.orgao)}</span>
              <span class="nota-circulo">Nota ${Number(ed.score_ponderado || 0).toFixed(1)}</span>
              ${infoG.etapa && infoG.etapa !== 'triagem' ? `<span class="badge-etapa-card">${escapeHtml(rotuloEtapaFunil(infoG.etapa))}</span>` : ''}
              ${infoG.responsavel ? `<span class="card-pipeline-responsavel" style="margin:0;">Líder: ${escapeHtml(infoG.responsavel)}</span>` : ''}
            </div>
            <div class="titulo-linha-crono" title="${escapeHtml(ed.titulo)}">${escapeHtml(ed.titulo)}</div>
            <div class="sub-linha-crono">
              <span><strong>Recurso:</strong> ${escapeHtml(resumirValorCard(ed.valor_financiado))}</span>
              <span>•</span>
              <span><strong>Proposta CAIS:</strong> ${escapeHtml(truncarTexto(ed.ideia_projeto_cais || ed.justificativa_cais, 95))}</span>
            </div>
          </div>
          <div class="coluna-acoes-crono">
            <button type="button" class="btn-resumo-rapido-card btn-ics-crono" title="Salvar lembrete no Outlook / Google Agenda (.ics)">
              + Agenda (.ics)
            </button>
            <button type="button" class="btn-ver-detalhes-card">
              <span>Plano CAIS</span>
              <span class="seta-acao">&rarr;</span>
            </button>
          </div>
        `;

        const btnIcs = row.querySelector('.btn-ics-crono');
        if (btnIcs) {
          btnIcs.addEventListener('click', (e) => {
            e.stopPropagation();
            exportarEventoCalendarioIcs(ed);
          });
        }
        row.addEventListener('click', () => abrirModal(ed));
        listaEl.appendChild(row);
      });

      wrapperCronograma.appendChild(sec);
    });

    if (!algumGrupoRenderizado) {
      wrapperCronograma.innerHTML = `
        <div class="estado-vazio" style="margin-top:0;">
          <h3>Nenhum edital com prazo aberto nos filtros atuais</h3>
          <p>Altere o filtro de recomendação para visualizar o cronograma de oportunidades vigentes.</p>
        </div>
      `;
    }
  }

  /**
   * Renderiza o Funil de Submissão CAIS (Kanban Executivo de 4 colunas)
   */
  function renderizarPipeline() {
    if (!wrapperPipeline) return;
    wrapperPipeline.innerHTML = '';

    const colunas = [
      { id: 'triagem', titulo: '1. Em Triagem / Radar', classe: 'etapa-triagem', itens: [] },
      { id: 'articulacao', titulo: '2. Articulação de Parceiros', classe: 'etapa-articulacao', itens: [] },
      { id: 'redacao', titulo: '3. Redigindo Proposta', classe: 'etapa-redacao', itens: [] },
      { id: 'submetido', titulo: '4. Proposta Submetida', classe: 'etapa-submetido', itens: [] },
    ];

    editaisFiltrados.forEach(ed => {
      const dias = calcularDiasRestantes(ed.prazo_submissao);
      const infoG = obterGestaoEdital(ed.id_edital);
      const etapa = infoG.etapa || 'triagem';
      // Em Triagem mostra prioritariamente os editais vigentes; nas demais colunas mostra todos os alocados
      if (etapa === 'triagem' && dias !== null && dias < 0) return;
      const col = colunas.find(c => c.id === etapa) || colunas[0];
      col.itens.push({ ed, dias, infoG });
    });

    colunas.forEach(col => {
      const colEl = document.createElement('div');
      colEl.className = 'coluna-pipeline';
      colEl.innerHTML = `
        <div class="topo-coluna-pipeline ${col.classe}">
          <span class="titulo-coluna-pipeline">${escapeHtml(col.titulo)}</span>
          <span class="contador-grupo-crono">${col.itens.length}</span>
        </div>
        <div class="corpo-coluna-pipeline"></div>
      `;

      const corpoCol = colEl.querySelector('.corpo-coluna-pipeline');
      if (col.itens.length === 0) {
        corpoCol.innerHTML = `<div style="font-size:12px; color:#64748B; text-align:center; padding:22px 10px;">Nenhum edital nesta etapa. Mova um edital pelo seletor abaixo de qualquer cartão.</div>`;
      } else {
        col.itens.forEach(({ ed, dias, infoG }) => {
          const cardP = document.createElement('div');
          const dec = (ed.decisao_recomendada || '').toUpperCase();
          const isGo = dec.includes('GO') && !dec.includes('NO-GO');
          cardP.className = `card-pipeline ${isGo ? 'pipe-go' : 'pipe-avaliar'}`;

          cardP.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
              <span class="badge-tag badge-orgao" style="font-size:10px; padding:2px 6px;">${escapeHtml(ed.orgao)}</span>
              <span class="nota-circulo" style="font-size:11px; padding:2px 7px;">Nota ${Number(ed.score_ponderado || 0).toFixed(1)}</span>
            </div>
            <div class="card-pipeline-titulo" title="${escapeHtml(ed.titulo)}">${escapeHtml(ed.titulo)}</div>
            ${infoG.responsavel ? `<div class="card-pipeline-responsavel">👤 ${escapeHtml(infoG.responsavel)}</div>` : ''}
            <div class="card-pipeline-meta">
              <span class="font-mono">${escapeHtml(resumirPrazoCard(ed.prazo_submissao, dias))}</span>
              <span class="font-mono" style="color:#0369A1; font-weight:600;">${escapeHtml(resumirValorCard(ed.valor_financiado))}</span>
            </div>
            <select class="select-rapido-pipeline" title="Mover edital de etapa no Funil CAIS">
              <option value="triagem" ${col.id === 'triagem' ? 'selected' : ''}>Etapa: 1. Em Triagem</option>
              <option value="articulacao" ${col.id === 'articulacao' ? 'selected' : ''}>Etapa: 2. Articulação</option>
              <option value="redacao" ${col.id === 'redacao' ? 'selected' : ''}>Etapa: 3. Redigindo Proposta</option>
              <option value="submetido" ${col.id === 'submetido' ? 'selected' : ''}>Etapa: 4. Submetido</option>
            </select>
          `;

          const selectEtapa = cardP.querySelector('.select-rapido-pipeline');
          if (selectEtapa) {
            selectEtapa.addEventListener('click', (e) => e.stopPropagation());
            selectEtapa.addEventListener('change', (e) => {
              e.stopPropagation();
              atualizarGestaoEdital(ed.id_edital, { etapa: e.target.value });
              renderizarPipeline();
              exibirToast(`Edital movido para "${rotuloEtapaFunil(e.target.value)}"!`, 'success');
            });
          }

          cardP.addEventListener('click', () => abrirModal(ed));
          corpoCol.appendChild(cardP);
        });
      }

      wrapperPipeline.appendChild(colEl);
    });
  }

  function sanitizarUrlSegura(url) {
    const raw = String(url || '').trim();
    if (!raw) return '#';
    const normalizada = raw
      .replace('http://legacy.finep.gov.br', 'https://www.finep.gov.br')
      .replace('https://legacy.finep.gov.br', 'https://www.finep.gov.br');
    try {
      const parsed = new URL(normalizada, window.location.origin);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        return parsed.href;
      }
    } catch (e) {
      return '#';
    }
    return '#';
  }

  function obterPortalOficialOrgao(orgao, linkFallback) {
    const o = String(orgao || '').toLowerCase();
    if (o.includes('finep')) return 'https://www.finep.gov.br/chamadas-publicas/';
    if (o.includes('petrobras')) return 'https://conexoes-inovacao.petrobras.com.br/s/?language=pt_BR';
    if (o.includes('funcap')) return 'https://montenegro.funcap.ce.gov.br/sugba/script/id_solicitacao.php?cnpj=00078007000126';
    if (o.includes('etice')) return 'https://www.ce.gov.br/etice/';
    if (o.includes('cnpq')) return 'https://www.gov.br/cnpq/pt-br/chamadas/Busca_abertas';
    if (o.includes('embrapii')) return 'https://embrapii.org.br/chamadas-publicas/';
    if (o.includes('capes')) return 'https://www.gov.br/capes/pt-br/acesso-a-informacao/acoes-e-programas/editais-e-resultados';
    if (o.includes('sebrae') || o.includes('catalisa')) return 'https://sebrae.com.br/subsites/catalisa-ict';
    if (o.includes('senai') || o.includes('mover')) return 'https://www.portaldaindustria.com.br/canais/plataforma-inovacao-para-industria/';
    if (o.includes('bndes')) return 'https://www.bndes.gov.br/wps/portal/site/home/financiamento/produto/bndes-funtec';
    if (o.includes('nordeste') || o.includes('fundeci')) return 'https://www.bnb.gov.br/fundeci/editais';
    if (o.includes('confap')) return 'https://confap.org.br/';
    if (o.includes('horizon')) return 'https://ec.europa.eu/info/funding-tenders/opportunities/portal/screen/opportunities/calls-for-proposals';
    if (o.includes('mcti')) return 'https://www.gov.br/mcti/pt-br';
    if (o.includes('abdi')) return 'https://www.abdi.com.br/';
    try {
      const u = new URL(linkFallback);
      return u.origin;
    } catch (e) {
      return linkFallback || '#';
    }
  }

  /**
   * Abre o Master Pop-up Modal unificado
   */
  function abrirModal(ed, preservarAba = false, abaInicial = 'estrategia') {
    if (window._fecharPopoverNota) window._fecharPopoverNota();
    editalSelecionado = ed;
    // Marca silenciosamente o edital como "Visto" no navegador (persiste entre sessões)
    try {
      const vistosArr = JSON.parse(localStorage.getItem('radar_cais_vistos_sessao_v1') || '[]');
      if (Array.isArray(vistosArr) && !vistosArr.includes(ed.id_edital)) {
        vistosArr.push(ed.id_edital);
        localStorage.setItem('radar_cais_vistos_sessao_v1', JSON.stringify(vistosArr.slice(-120)));
        if (modoAtual === 'cards') renderizarCards();
      }
    } catch (_) { }

    const modalTitulo = document.getElementById('modalTitulo');
    const tagsModal = document.getElementById('tagsModal');
    const modalSubtitulo = document.getElementById('modalSubtitulo');

    const dias = calcularDiasRestantes(ed.prazo_submissao);
    const isUrgente = dias !== null && dias >= 0 && dias <= 7;
    const isEncerrado = dias !== null && dias < 0;
    const dec = (ed.decisao_recomendada || '').toUpperCase();
    const isGo = dec.includes('GO') && !dec.includes('NO-GO') && !isEncerrado;
    const isAvaliar = dec.includes('AVALIAR') && !isEncerrado;

    const dataRef = ed.data_atualizacao || ed.data_descoberta || obterDataHojeBR();
    const dataDesc = ed.data_descoberta || dataRef;

    let tagDecisaoModal = '<span class="badge-tag badge-encerrado">● NO-GO (Monitorar)</span>';
    if (isEncerrado) {
      tagDecisaoModal = '<span class="badge-tag badge-encerrado">● PRAZO ENCERRADO</span>';
    } else if (isGo) {
      tagDecisaoModal = '<span class="badge-tag badge-go">● GO! — SUBMETER PROPOSTA</span>';
    } else if (isAvaliar) {
      tagDecisaoModal = '<span class="badge-tag badge-avaliar">● AVALIAR COM PARCEIROS</span>';
    }

    const prazoVerificado = Boolean(
      ed.prazo_verificado_fonte ||
      (ed.prazo_submissao && !String(ed.prazo_submissao).toLowerCase().includes('consultar'))
    );
    const valorVerificado = Boolean(
      ed.valor_verificado_fonte ||
      (ed.valor_financiado && !String(ed.valor_financiado).toLowerCase().includes('consultar') && !String(ed.valor_financiado).toLowerCase().includes('ver pdf') && !String(ed.valor_financiado).toLowerCase().includes('ver tópico'))
    );
    const badgeProveniencia = (prazoVerificado && valorVerificado)
      ? '<span class="badge-tag badge-origem-real" title="Prazo e valor extraídos diretamente do portal ou PDF oficial">Prazo e Valor Verificados</span>'
      : (prazoVerificado
        ? '<span class="badge-tag badge-origem-real" title="Prazo extraído do edital oficial; valor detalhado por faixa no PDF">Prazo Verificado • Teto no Edital</span>'
        : '<span class="badge-tag badge-origem-real" title="Consulte o anexo PDF oficial na página do órgão">Conferir Anexo Oficial</span>');

    const labCaisModal = obterLaboratorioCais(ed);
    const retModal = ed.retificacao_recente;
    const badgeRetModal = (retModal && retModal.de && retModal.para)
      ? `<span class="badge-tag badge-retificacao">⚠️ Prazo alterado: de ${escapeHtml(retModal.de)} para ${escapeHtml(retModal.para)}</span>`
      : '';
    tagsModal.innerHTML = `
      <span class="badge-tag badge-orgao">${escapeHtml(ed.orgao)}</span>
      ${tagDecisaoModal}
      <span class="badge-tag font-mono score-modal-interativo" id="scoreModalInterativo" role="button" tabindex="0" aria-haspopup="dialog" title="Passe o mouse para ver o cálculo ou clique para expandir os critérios">Score: ${Number(ed.score_ponderado || 0).toFixed(1)}/10</span>
      ${isUrgente ? `<span class="badge-tag badge-urgente">${dias === 0 ? 'Encerra Hoje' : `Restam ${dias} dias`}</span>` : ''}
      ${badgeRetModal}
      <span class="badge-lab-cais">${escapeHtml(labCaisModal)}</span>
      ${badgeProveniencia}
    `;

    const scoreModalEl = tagsModal.querySelector('#scoreModalInterativo');
    if (scoreModalEl) {
      scoreModalEl.addEventListener('mouseenter', () => {
        if (window._abrirPopoverNotaCais && !(window._isPopoverNotaFixado && window._isPopoverNotaFixado())) {
          window._abrirPopoverNotaCais(scoreModalEl, ed, false);
        }
      });
      scoreModalEl.addEventListener('mouseleave', () => {
        if (window._agendarFecharPopoverNota) window._agendarFecharPopoverNota();
      });
      scoreModalEl.addEventListener('click', (e) => {
        e.stopPropagation();
        if (window._abrirPopoverNotaCais) window._abrirPopoverNotaCais(scoreModalEl, ed, true);
      });
      scoreModalEl.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          if (window._abrirPopoverNotaCais) window._abrirPopoverNotaCais(scoreModalEl, ed, true);
        }
      });
    }

    // Atualiza estado das setas Anterior / Próximo do Modal
    const idxAtual = editaisFiltrados.findIndex(item => item.id_edital === ed.id_edital);
    const totalLista = editaisFiltrados.length;
    if (indiceNavModal) {
      indiceNavModal.textContent = idxAtual >= 0 ? `${idxAtual + 1}/${totalLista}` : 'Histórico';
    }
    if (btnEditalAnterior) {
      btnEditalAnterior.disabled = idxAtual <= 0;
    }
    if (btnEditalProximo) {
      btnEditalProximo.disabled = idxAtual < 0 || idxAtual >= totalLista - 1;
    }

    modalTitulo.textContent = ed.titulo;
    modalSubtitulo.textContent = `ID: ${ed.id_edital || 'CAIS-ID'} • Capturado em: ${dataDesc} • Auditado em: ${dataRef} • Escopo e Consórcio: Parecer Consultivo CAIS`;

    // Faixa de Métricas Didáticas e Plano de Ação CAIS
    const publicoTexto = ed.publico_elegivel || 'ICTs sem fins lucrativos (como o Instituto CAIS/UECE) e empresas parceiras';
    const elValor = document.getElementById('modalValor');
    const elPrazo = document.getElementById('modalPrazo');
    const elPublico = document.getElementById('modalPublico');
    const elContrapartida = document.getElementById('modalContrapartida');
    const elPublicoDetalhado = document.getElementById('modalPublicoDetalhado');

    if (elValor) elValor.textContent = ed.valor_financiado || 'Consultar termo oficial';
    if (elPrazo) elPrazo.textContent = formatarPrazoDidatico(ed.prazo_submissao, dias);
    if (elPublico) elPublico.textContent = publicoTexto;
    if (elContrapartida) elContrapartida.textContent = ed.contrapartida || 'Não exigida';
    if (elPublicoDetalhado) elPublicoDetalhado.textContent = publicoTexto;

    const elCronogramaEtapas = document.getElementById('modalCronogramaEtapas');
    const boxCronogramaModal = document.getElementById('boxCronogramaModal');
    if (elCronogramaEtapas && boxCronogramaModal) {
      const textoCrono = ed.cronograma_etapas ||
        (ed.prazo_submissao === 'Fluxo Contínuo'
          ? `Recebimento contínuo de propostas em fluxo permanente no portal oficial (${ed.orgao}).`
          : `Submissão de propostas até ${ed.prazo_submissao} no portal oficial (${ed.orgao}).`);
      elCronogramaEtapas.textContent = textoCrono;
    }

    const faixaSinteseModal = document.getElementById('faixaSinteseModal');
    if (faixaSinteseModal) {
      const enqModal = obterEnquadramentoCurto(ed);
      const diasModal = calcularDiasRestantes(ed.prazo_submissao);
      const prazoBadgeTxt = diasModal === null
        ? (ed.prazo_submissao || 'Consultar edital')
        : (diasModal < 0 ? 'Prazo encerrado' : (diasModal === 0 ? 'Encerra hoje' : `${diasModal} ${diasModal === 1 ? 'dia restante' : 'dias restantes'}`));
      const passosModal = obterPassosSubmissao(ed);
      const passo1Titulo = (passosModal[0] && passosModal[0].t.replace(/^\d+\.\s*/, '')) || 'Conferir edital oficial';
      const proximoPassoTxt = isEncerrado
        ? 'Monitorar próxima edição e usar este edital como referência.'
        : (enqModal === 'Via Empresa / UECE'
          ? `Articular parceria (${truncarTexto(ed.parceiros_sugeridos || 'UECE / empresa parceira', 68)}) — ${passo1Titulo}.`
          : `${passo1Titulo}${ed.parceiros_sugeridos ? ` (${truncarTexto(ed.parceiros_sugeridos, 60)})` : ''}.`);
      const gestaoAtual = obterGestaoEdital(ed.id_edital);
      const mapaEtapa = { triagem: 'Triagem', articulacao: 'Articulação', redacao: 'Redação', submetido: 'Submetido' };
      const etapaTxt = gestaoAtual && gestaoAtual.etapa && gestaoAtual.etapa !== 'triagem'
        ? `<span>📌 Funil: ${escapeHtml(mapaEtapa[gestaoAtual.etapa] || gestaoAtual.etapa)}</span>`
        : '';

      let statusSelo = 'AVALIAR';
      let statusClasse = 'pill-avaliar';
      faixaSinteseModal.className = 'faixa-sintese-decisao sintese-avaliar';
      if (isEncerrado) {
        statusSelo = 'NO-GO (Encerrado)';
        statusClasse = 'pill-nogo';
        faixaSinteseModal.className = 'faixa-sintese-decisao sintese-encerrado';
      } else if (isGo) {
        statusSelo = 'GO';
        statusClasse = 'pill-go';
        faixaSinteseModal.className = 'faixa-sintese-decisao';
      }

      let prazoPillClasse = 'prazo-normal';
      if (isEncerrado || (diasModal !== null && diasModal < 0)) {
        prazoPillClasse = 'prazo-encerrado';
      } else if (diasModal !== null && diasModal <= 7) {
        prazoPillClasse = 'prazo-urgente';
      } else if (diasModal !== null && diasModal <= 15) {
        prazoPillClasse = 'prazo-atencao';
      }

      faixaSinteseModal.innerHTML = `
        <div class="sintese-decisao-topo">
          <span class="sintese-status-pill ${statusClasse}">${statusSelo}</span>
          <span>🔵 ${escapeHtml(enqModal)}</span>
          <span class="sintese-prazo-pill ${prazoPillClasse}">⏰ ${escapeHtml(prazoBadgeTxt)}</span>
          ${etapaTxt}
        </div>
        <div class="sintese-proximo-passo">
          <span class="sintese-pp-label">PRÓXIMO PASSO:</span> ${escapeHtml(proximoPassoTxt)}
        </div>
      `;
    }

    document.getElementById('modalIdeiaProjeto').textContent = ed.ideia_projeto_cais || 'Ideia de projeto em elaboração pela equipe CAIS.';
    document.getElementById('modalParceiros').textContent = ed.parceiros_sugeridos || 'UECE, Laboratórios do LDI e indústrias associadas.';
    document.getElementById('modalResumo').textContent = ed.resumo_objetivo || 'Sem resumo disponível.';
    document.getElementById('modalJustificativa').textContent = ed.justificativa_cais || 'Oportunidade oficial qualificada pelo Radar CAIS.';

    // Atualiza o convite personalizado para parceiro na caixa 3
    if (textareaConviteParceiro) {
      textareaConviteParceiro.value = montarTextoConviteParceiro(ed);
    }
    if (!preservarAba && boxPreviaConviteParceiro && btnTogglePreviaConvite) {
      boxPreviaConviteParceiro.style.display = 'none';
      btnTogglePreviaConvite.setAttribute('aria-expanded', 'false');
      btnTogglePreviaConvite.textContent = 'Prévia';
    }

    // Aba 2: Termômetro de Notas 5 Etapas
    const aderencia = Number(ed.nota_aderencia || 0);
    const chance = Number(ed.nota_chance_aprovacao || 0);
    const financeira = Number(ed.nota_financeira || 0);
    const complexidade = Number(ed.nota_complexidade || 5);
    const viabilidade = Math.max(0, Number((10 - complexidade).toFixed(1)));
    const scoreFinal = Number(ed.score_ponderado || 0).toFixed(1);

    document.getElementById('notaAderencia').textContent = `${aderencia}/10`;
    document.getElementById('barraAderencia').style.width = `${Math.min(100, aderencia * 10)}%`;

    document.getElementById('notaChance').textContent = `${chance}/10`;
    document.getElementById('barraChance').style.width = `${Math.min(100, chance * 10)}%`;

    document.getElementById('notaFinanceira').textContent = `${financeira}/10`;
    document.getElementById('barraFinanceira').style.width = `${Math.min(100, financeira * 10)}%`;

    document.getElementById('notaViabilidade').textContent = `${viabilidade}/10`;
    document.getElementById('barraViabilidade').style.width = `${Math.min(100, viabilidade * 10)}%`;

    document.getElementById('modalScoreFinal').innerHTML = `${scoreFinal} <span class="max-nota">/ 10</span>`;

    const badgeDecisao = document.getElementById('modalDecisaoFinal');
    if (isEncerrado) {
      badgeDecisao.textContent = '● PRAZO DE SUBMISSÃO ENCERRADO';
      badgeDecisao.style.background = 'var(--semaforo-vermelho-bg)';
      badgeDecisao.style.color = 'var(--semaforo-vermelho-txt)';
      badgeDecisao.style.borderColor = 'var(--semaforo-vermelho-border)';
    } else if (isGo) {
      badgeDecisao.textContent = '● DIRETRIZ: SUBMETER PROPOSTA (GO!)';
      badgeDecisao.style.background = 'var(--semaforo-verde-bg)';
      badgeDecisao.style.color = 'var(--semaforo-verde-txt)';
      badgeDecisao.style.borderColor = 'var(--semaforo-verde-border)';
    } else if (isAvaliar) {
      badgeDecisao.textContent = '● DIRETRIZ: AVALIAR COM PARCEIROS';
      badgeDecisao.style.background = 'var(--semaforo-amarelo-bg)';
      badgeDecisao.style.color = 'var(--semaforo-amarelo-txt)';
      badgeDecisao.style.borderColor = 'var(--semaforo-amarelo-border)';
    } else {
      badgeDecisao.textContent = '● DIRETRIZ: NO-GO (APENAS MONITORAR)';
      badgeDecisao.style.background = 'var(--semaforo-vermelho-bg)';
      badgeDecisao.style.color = 'var(--semaforo-vermelho-txt)';
      badgeDecisao.style.borderColor = 'var(--semaforo-vermelho-border)';
    }

    // Link oficial da oportunidade + Portal oficial do órgão (sanitizados contra protocolos inseguros)
    const linkOficialLimpo = sanitizarUrlSegura(ed.link);
    btnLinkOficial.href = linkOficialLimpo;
    if (btnPortalOrgao) {
      btnPortalOrgao.href = sanitizarUrlSegura(obterPortalOficialOrgao(ed.orgao, linkOficialLimpo));
    }

    // Atualiza botão Favoritar do Topo do Modal
    atualizarEstadoBotaoFavoritoModal(ed);

    // Popula Aba 3: Checklist de Documentos & Gestão Interna CAIS
    popularAbaChecklistModal(ed);

    // Popula Diagnóstico Preditivo ML + Cluster de Similaridade na Aba 2
    renderizarPredicaoMlNoModal(ed);

    // Popula Aba 4: Resumo Estruturado & Mensagem Telegram
    popularAbaResumoModal(ed);

    // Popula Aba 5: Como Submeter / Como se Inscrever
    popularAbaSubmissaoModal(ed);

    // Abre por padrão na Aba solicitada (Estratégia ou Resumo), preservando a aba ativa ao navegar com ← / →
    if (!preservarAba || !fundoModal.classList.contains('aberto')) {
      alternarAbaModal(abaInicial || 'estrategia');
    }

    fundoModal.classList.add('aberto');
    document.body.style.overflow = 'hidden';
    if (ed.id_edital && window.history && typeof window.history.replaceState === 'function') {
      try {
        window.history.replaceState(null, '', `#edital=${encodeURIComponent(ed.id_edital)}`);
      } catch (e) { }
    }
  }

  function atualizarEstadoBotaoFavoritoModal(ed) {
    if (!btnFavoritoModal || !ed) return;
    const isFav = Boolean(obterGestaoEdital(ed.id_edital).favorito);
    btnFavoritoModal.classList.toggle('ativo', isFav);
    btnFavoritoModal.textContent = isFav ? '★' : '☆';
    btnFavoritoModal.setAttribute('aria-pressed', isFav ? 'true' : 'false');
  }

  function fecharModal() {
    if (window._fecharPopoverNota) window._fecharPopoverNota();
    if (editalSelecionado) {
      salvarGestaoDoModal(false);
    }
    fundoModal.classList.remove('aberto');
    document.body.style.overflow = '';
    if (window.location.hash.startsWith('#edital=') && window.history && typeof window.history.replaceState === 'function') {
      try {
        window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}`);
      } catch (e) { }
    }
  }

  function copiarParaAreaDeTransferencia(texto, msgSucesso) {
    const usarFallback = () => {
      try {
        const areaTemp = document.createElement('textarea');
        areaTemp.value = texto;
        areaTemp.setAttribute('readonly', '');
        areaTemp.style.position = 'fixed';
        areaTemp.style.opacity = '0';
        areaTemp.style.left = '-9999px';
        document.body.appendChild(areaTemp);
        areaTemp.select();
        const ok = document.execCommand('copy');
        areaTemp.remove();
        if (ok) {
          exibirToast(msgSucesso, 'success');
        } else {
          exibirToast('Não foi possível copiar automaticamente. Use "Ver texto" para copiar manualmente.', 'error');
        }
      } catch (e) {
        exibirToast('Não foi possível copiar automaticamente.', 'error');
      }
    };

    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard.writeText(texto).then(() => {
        exibirToast(msgSucesso, 'success');
      }).catch(() => {
        usarFallback();
      });
    } else {
      usarFallback();
    }
  }

  function identificarPerfilParceiroConvite(ed) {
    const texto = `${ed.parceiros_sugeridos || ''} ${ed.publico_elegivel || ''} ${ed.orgao || ''} ${ed.titulo || ''}`.toLowerCase();

    if (texto.includes('startup') || texto.includes('catalisa') || texto.includes('centelha') || texto.includes('sebrae')) {
      return {
        rotulo: 'Startup / Empresa de Base Tecnológica',
        ganhoParceiro: 'acelerar o desenvolvimento tecnológico com recurso de fomento (sem abrir mão de participação societária) e apoio de pesquisadores especializados.',
        papelCais: 'pesquisa aplicada e engenharia (IA, software, dados ou hardware), coordenação técnica de P&D e escrita completa do projeto para o edital.',
        papelParceiro: 'liderar a validação de mercado, o modelo de negócio e a aplicação prática da solução junto aos clientes.'
      };
    }

    if (
      texto.includes('indústria') || texto.includes('industria') || texto.includes('fiec') ||
      texto.includes('empresa') || texto.includes('embrapii') || texto.includes('senai') ||
      texto.includes('mover') || texto.includes('bndes') || texto.includes('finep')
    ) {
      return {
        rotulo: 'Indústria / Empresa Parceira',
        ganhoParceiro: 'desenvolver uma solução sob medida para a operação de vocês compartilhando custos e riscos técnicos com recursos do edital.',
        papelCais: 'pesquisa e desenvolvimento (IA, ciência de dados, software ou sistemas embarcados), equipe de especialistas e redação técnica da proposta.',
        papelParceiro: 'apresentar o desafio real da operação, apoiar a validação prática em campo e compor a contrapartida prevista no edital.'
      };
    }

    if (
      texto.includes('governo') || texto.includes('secretaria') || texto.includes('etice') ||
      texto.includes('funceme') || texto.includes('sema') || texto.includes('municíp') ||
      texto.includes('municip') || texto.includes('defesa civil') || texto.includes('cientista chefe') ||
      texto.includes('público') || texto.includes('publico')
    ) {
      return {
        rotulo: 'Órgão Público / Governo',
        ganhoParceiro: 'resolver um desafio prioritário da gestão pública com tecnologia aplicada e financiamento dedicado à inovação.',
        papelCais: 'desenvolvimento técnico da solução (IA, sistemas, nuvem ou sensores), coordenação dos pesquisadores e elaboração integral do projeto.',
        papelParceiro: 'indicar a demanda prioritária do órgão, viabilizar o acesso técnico para teste piloto e emitir a anuência institucional.'
      };
    }

    return {
      rotulo: 'Universidade / Laboratório de Pesquisa',
      ganhoParceiro: 'unir a excelência científica do laboratório à engenharia aplicada do CAIS, fortalecendo a nota da proposta para captar bolsas e custeio.',
      papelCais: 'engenharia de software, IA e prototipagem, além do apoio direto na estruturação executiva e escrita do plano de trabalho.',
      papelParceiro: 'somar na coordenação científica, na indicação de pesquisadores/bolsistas e no enquadramento acadêmico exigido pela chamada.'
    };
  }

  function montarTextoConviteParceiro(ed) {
    if (!ed) return '';
    const perfil = identificarPerfilParceiroConvite(ed);
    const dias = calcularDiasRestantes(ed.prazo_submissao);
    const prazoBruto = String(ed.prazo_submissao || '').trim();

    let prazoNatural = prazoBruto || 'conforme cronograma oficial';
    if (prazoBruto.toLowerCase().includes('fluxo contínuo') || prazoBruto.toLowerCase().includes('fluxo continuo')) {
      prazoNatural = 'Fluxo Contínuo (inscrições abertas)';
    } else if (dias !== null && dias > 1) {
      prazoNatural = `até ${prazoBruto} (faltam ${dias} dias)`;
    } else if (dias === 1) {
      prazoNatural = `até ${prazoBruto} (falta 1 dia)`;
    } else if (dias === 0) {
      prazoNatural = `até hoje (${prazoBruto})`;
    }

    const ideiaLimpa = String(ed.ideia_projeto_cais || ed.resumo_objetivo || 'Desenvolvimento conjunto de solução tecnológica aplicada.')
      .replace(/\s+/g, ' ')
      .trim();

    const contrapartidaLimpa = String(ed.contrapartida || 'Não exigida').trim();
    const valorLimpo = String(ed.valor_financiado || 'Conforme edital oficial').trim();

    return [
      'Olá! Tudo bem?',
      '',
      `Aqui é da equipe do Instituto CAIS. Identificamos um edital aberto da ${ed.orgao} com ótima aderência para construirmos um projeto em parceria:`,
      '',
      `• Edital: ${ed.titulo}`,
      `• Recurso disponível: ${valorLimpo}`,
      `• Prazo de submissão: ${prazoNatural}`,
      `• Contrapartida: ${contrapartidaLimpa}`,
      '',
      `A ideia inicial é: ${ideiaLimpa}`,
      '',
      'Como funcionaria na prática:',
      `• Ganho para vocês: ${perfil.ganhoParceiro}`,
      `• O que o Instituto CAIS entrega: ${perfil.papelCais}`,
      `• O que caberia a vocês: ${perfil.papelParceiro}`,
      '',
      `• Página oficial do edital: ${ed.link || ''}`,
      `• Resumo e plano no Radar CAIS: ${obterLinkDiretoEdital(ed)}`,
      '',
      'Faz sentido conversarmos 15 minutos esta semana para avaliarmos se vale seguirmos juntos nessa oportunidade?',
      '',
      'Um abraço,',
      'Equipe Instituto CAIS'
    ].join('\n');
  }

  function copiarConviteParceiro(ed) {
    if (!ed) return;
    const perfil = identificarPerfilParceiroConvite(ed);
    const textoFinal = (
      textareaConviteParceiro &&
      boxPreviaConviteParceiro &&
      boxPreviaConviteParceiro.style.display !== 'none' &&
      textareaConviteParceiro.value.trim()
    )
      ? textareaConviteParceiro.value.trim()
      : montarTextoConviteParceiro(ed);

    if (textareaConviteParceiro) {
      textareaConviteParceiro.value = textoFinal;
    }

    copiarParaAreaDeTransferencia(
      textoFinal,
      `🤝 Convite personalizado (${perfil.rotulo}) copiado! Pronto para colar no WhatsApp ou E-mail.`
    );
  }

  function montarTextoTelegram(ed) {
    if (!ed) return '';
    const dias = calcularDiasRestantes(ed.prazo_submissao);
    const prazoFormatado = formatarPrazoDidatico(ed.prazo_submissao, dias);
    const nota = Number(ed.score_ponderado || 0).toFixed(1);
    const linkOficial = ed.link || 'https://jaimeabreu2.github.io/radar-cais/';
    const resumo = (ed.resumo_objetivo || '').trim();
    return [
      `📌 *RADAR CAIS — ${ed.orgao || 'Oportunidade'}*`,
      `📄 *Chamada:* ${ed.titulo || ''}`,
      '',
      `🎯 *Semáforo:* ${ed.decisao_recomendada || 'Avaliar'} (Nota ${nota}/10)`,
      `💰 *Recurso:* ${ed.valor_financiado || 'Consultar edital'}`,
      `📅 *Prazo:* ${prazoFormatado}`,
      `🤝 *Investimento próprio:* ${ed.contrapartida || 'Consultar edital'}`,
      resumo ? `\n📝 *Resumo:* ${resumo}` : '',
      ed.ideia_projeto_cais ? `\n💡 *Ideia CAIS:* ${ed.ideia_projeto_cais}` : '',
      ed.parceiros_sugeridos ? `👥 *Parceiros:* ${ed.parceiros_sugeridos}` : '',
      '',
      `🔗 *Edital oficial:* ${linkOficial}`,
    ].filter(Boolean).join('\n');
  }

  function copiarResumoTelegram(ed) {
    if (!ed) return;
    copiarParaAreaDeTransferencia(
      montarTextoTelegram(ed),
      'Mensagem formatada para Telegram copiada!'
    );
  }

  function obterPassosSubmissao(ed) {
    const org = ((ed && ed.orgao) || '').toLowerCase();
    const tit = ((ed && ed.titulo) || '').toLowerCase();
    if (org.includes('anp')) {
      return [
        { t: '1. Credenciamento na ANP (Pré-requisito)', d: 'Garantir o credenciamento do Instituto CAIS / UECE como Unidade de Pesquisa na Cláusula de PD&I da ANP (fluxo contínuo).' },
        { t: '2. Prospecção de Petrolíferas Obrigadas', d: 'Consultar no Painel da ANP empresas com obrigação aberta (Petrobras, Shell, TotalEnergies, Equinor, PetroReconcavo) e apresentar proposta cooperativa.' },
        { t: '3. Formalização do Termo de Cooperação', d: 'Assinar contrato/acordo de PD&I diretamente com a petrolífera parceira e registrar o projeto no sistema da ANP.' },
      ];
    }
    if (org.includes('petrobras')) {
      return [
        { t: '1. Cadastro no Portal Conexões para Inovação', d: 'Acessar o link oficial do módulo correspondente, cadastrar o Instituto CAIS/UECE ou startup parceira e selecionar o desafio.' },
        { t: '2. Envio da Proposta Técnica / Pitch', d: 'Submeter a solução tecnológica (IA, gêmeos digitais, IoT ou transição energética) dentro do formulário da plataforma.' },
        { t: '3. Contratação / Acordo Tecnológico', d: 'Após aprovação na triagem técnica da Petrobras, avançar para assinatura do instrumento jurídico (PD&I ANP ou Encomenda).' },
      ];
    }
    if (org.includes('pncp') || org.includes('compras públicas')) {
      const ehCpsi = tit.includes('cpsi') || tit.includes('inovação');
      return [
        { t: ehCpsi ? '1. Leitura do Edital CPSI (LC 182/2021)' : '1. Análise do Termo de Referência no PNCP', d: 'Acessar a contratação no PNCP pelo link oficial e baixar o edital/TR completo e os anexos de habilitação.' },
        { t: '2. Habilitação como ICT / Proponente', d: 'Conferir documentação jurídica/fiscal do CAIS ou consórcio e verificar enquadramento (CPSI ou contratação direta Art. 75, XV da Lei 14.133).' },
        { t: '3. Protocolo no Portal de Compras Indicado', d: 'Enviar a proposta técnica/comercial no sistema indicado no edital (Compras.gov.br ou portal estadual/municipal) antes do encerramento.' },
      ];
    }
    if (org.includes('transferegov') || org.includes('emenda')) {
      return [
        { t: '1. Alinhamento com Gabinete Parlamentar', d: 'Apresentar Plano de Trabalho pronto (Projeto-Âncora do CAIS/UECE) a Deputados Federais ou Senadores da Bancada do Ceará para indicação.' },
        { t: '2. Cadastro da Proposta no Transferegov.br', d: 'Após a indicação da emenda (RP6/RP7) e abertura do programa ministerial (MCTI/MEC/Saúde), cadastrar a proposta no portal Transferegov.' },
        { t: '3. Termo de Fomento (MROSC) ou Convênio', d: 'Anexar certidões da entidade (CAIS sem fins lucrativos ou UECE) para análise técnica e liberação do recurso.' },
      ];
    }
    if (org.includes('celesc') || org.includes('cemig') || org.includes('aneel')) {
      return [
        { t: '1. Escolher o Termo de Referência (TR) aderente', d: 'Abrir a chamada oficial da concessionária e selecionar o TR compatível (IA na medição, IoT, geração solar ou cibersegurança).' },
        { t: '2. Montar Proposta no Padrão PDI/PEE ANEEL', d: 'Estruturar cronograma, entregáveis e orçamento conforme o Manual de PD&I da ANEEL e o regulamento da chamada.' },
        { t: '3. Submeter no Sistema da Concessionária', d: 'Realizar o envio eletrônico pelo portal indicado na página oficial da chamada antes do prazo limite.' },
      ];
    }
    if (org.includes('finep')) {
      return [
        { t: '1. Formar Consórcio (Empresa + ICT/CAIS)', d: 'Verificar se a chamada exige empresa líder brasileira (subvenção/crédito) ou permite submissão direta por ICT/Universidade (UECE/CAIS).' },
        { t: '2. Preencher Formulário no Sistema FINEP (FAP/SIGFap)', d: 'Cadastrar instituição, equipe, metas físicas e orçamento detalhado no sistema eletrônico oficial da FINEP.' },
        { t: '3. Enviar Documentação e Anuência', d: 'Anexar cartas de anuência dos parceiros e protocolar eletronicamente dentro do prazo final.' },
      ];
    }
    if (org.includes('cnpq')) {
      return [
        { t: '1. Atualizar Currículo Lattes do Coordenador', d: 'Garantir que o pesquisador líder (UECE/CAIS) tenha Lattes atualizado e vínculo institucional ativo.' },
        { t: '2. Submeter via Plataforma Carlos Chagas', d: 'Acessar a Plataforma Integrada Carlos Chagas (CNPq), preencher o formulário da chamada e anexar o projeto em PDF.' },
        { t: '3. Anuência Institucional', d: 'Confirmar o envio antes do horário limite de Brasília (geralmente 18h ou 23h59 conforme o edital).' },
      ];
    }
    if (org.includes('funcap')) {
      return [
        { t: '1. Acesso à Plataforma Montenegro (FUNCAP)', d: 'Entrar com o login do pesquisador/coordenador cearense (UECE/CAIS) no Sistema Montenegro.' },
        { t: '2. Preenchimento do Projeto e Orçamento', d: 'Inserir resumo, metas, equipe e itens financiáveis (bolsas/custeio/capital) conforme o edital.' },
        { t: '3. Submissão e Assinatura Institucional', d: 'Enviar a proposta no sistema e acompanhar a homologação da instituição executora até o prazo final.' },
      ];
    }
    return [
      { t: '1. Conferir Elegibilidade no Edital Oficial', d: 'Abrir o link oficial e validar se o Instituto CAIS ou a UECE participa como proponente principal ou ICT parceira.' },
      { t: '2. Estruturar Plano de Trabalho & Parceiros', d: 'Alinhar equipe, metas e eventual empresa parceira/contrapartida exigida.' },
      { t: '3. Protocolar no Portal Indicado', d: 'Cadastrar a proposta e anexar a documentação institucional no sistema do órgão antes do encerramento do prazo.' },
    ];
  }

  function obterPlataformaSubmissao(ed) {
    const org = ((ed && ed.orgao) || '').toLowerCase();
    if (org.includes('pncp') || org.includes('compras públicas')) return 'PNCP / Compras.gov.br';
    if (org.includes('transferegov') || org.includes('emenda')) return 'Transferegov.br';
    if (org.includes('finep')) return 'Sistema FINEP (FAP / SIGFap)';
    if (org.includes('cnpq')) return 'Plataforma Carlos Chagas (CNPq)';
    if (org.includes('funcap')) return 'Plataforma Montenegro (FUNCAP)';
    if (org.includes('celesc') || org.includes('cemig') || org.includes('aneel')) return 'Portal PDI / PEE ANEEL da Concessionária';
    if (org.includes('petrobras')) return 'Portal Conexões para Inovação (Petrobras)';
    if (org.includes('anp')) return 'Sistema ANP / Prospecção Direta de Petrolíferas';
    if (org.includes('embrapii')) return 'Unidade EMBRAPII Credenciada';
    return `Portal Oficial (${(ed && ed.orgao) || 'Órgão Financiador'})`;
  }

  function popularAbaSubmissaoModal(ed) {
    if (!ed || !conteudoComoSubmeterModal) return;
    if (btnAbrirPortalSubmissao) {
      btnAbrirPortalSubmissao.href = sanitizarUrlSegura(ed.link);
    }
    const labelPlat = document.getElementById('plataformaSubmissaoLabel');
    if (labelPlat) {
      labelPlat.textContent = `ONDE PROTOCOLAR · ${obterPlataformaSubmissao(ed).toUpperCase()}`;
    }
    const dias = calcularDiasRestantes(ed.prazo_submissao);
    const prazoFormatado = formatarPrazoDidatico(ed.prazo_submissao, dias);
    const enq = obterEnquadramentoCurto(ed);
    const inv = ed.contrapartida || 'Consultar edital';
    const passos = obterPassosSubmissao(ed);
    const passosHtml = passos.map((p, idx) => `
      <div class="passo-zebra-item ${idx % 2 === 1 ? 'zebra-par' : 'zebra-impar'}">
        <div class="passo-zebra-cabecalho">
          <span class="passo-zebra-num font-mono">0${idx + 1}</span>
          <h5 class="passo-zebra-titulo">${escapeHtml(p.t.replace(/^\d+\.\s*/, ''))}</h5>
        </div>
        <p class="passo-zebra-desc">${escapeHtml(p.d)}</p>
      </div>
    `).join('');

    conteudoComoSubmeterModal.innerHTML = `
      <div class="submissao-contexto-linha">
        <span><strong>Prazo:</strong> ${escapeHtml(prazoFormatado)}</span>
        <span>·</span>
        <span><strong>Enquadramento:</strong> ${escapeHtml(enq)}</span>
        <span>·</span>
        <span><strong>Investimento próprio:</strong> ${escapeHtml(inv)}</span>
      </div>
      <div class="passos-submissao-zebra">${passosHtml}</div>
    `;
  }

  function popularAbaResumoModal(ed) {
    if (!ed) return;
    const dias = calcularDiasRestantes(ed.prazo_submissao);
    const prazoFormatado = formatarPrazoDidatico(ed.prazo_submissao, dias);
    const nota = Number(ed.score_ponderado || 0).toFixed(1);
    const enq = obterEnquadramentoCurto(ed);
    const plat = obterPlataformaSubmissao(ed);
    if (resumoVisualCardModal) {
      resumoVisualCardModal.innerHTML = `
        <div class="fichamento-titulo-label">FICHAMENTO DE BOLSO (3 LINHAS)</div>
        <div class="fichamento-linha"><strong>Síntese:</strong> ${escapeHtml(ed.orgao || '—')} · Nota ${nota}/10 (${escapeHtml(ed.decisao_recomendada || '—')}) · Prazo: ${escapeHtml(prazoFormatado)} · ${escapeHtml(enq)}</div>
        <div class="fichamento-linha"><strong>Encaixe CAIS:</strong> ${escapeHtml(truncarTexto(ed.ideia_projeto_cais || ed.resumo_objetivo || ed.titulo || '—', 220))}</div>
        <div class="fichamento-linha"><strong>Parceiros &amp; Canal:</strong> ${escapeHtml(truncarTexto(ed.parceiros_sugeridos || 'UECE e parceiros CAIS', 160))} · <em>${escapeHtml(plat)}</em></div>
      `;
    }
    if (textareaResumoTelegram) {
      textareaResumoTelegram.value = montarTextoTelegram(ed);
    }
  }

  function copiarResumoDeEdital(ed) {
    if (!ed) return;
    const dias = calcularDiasRestantes(ed.prazo_submissao);
    const dataRef = ed.data_atualizacao || ed.data_descoberta || obterDataHojeBR();
    const prazoFormatado = formatarPrazoDidatico(ed.prazo_submissao, dias);
    const texto = `
📌 RADAR CAIS — OPORTUNIDADE OFICIAL (Ref: ${dataRef})
======================================================
🏢 Órgão: ${ed.orgao}
📄 Edital: ${ed.titulo}
🌐 Link Oficial: ${ed.link}

💰 Quanto Dinheiro: ${ed.valor_financiado}
📅 Prazo Fatal: ${prazoFormatado}
👥 Quem Pode Submeter: ${ed.publico_elegivel}
🤝 Investimento Próprio Exigido: ${ed.contrapartida}

🎯 SEMÁFORO CAIS: ${ed.decisao_recomendada} (Nota: ${Number(ed.score_ponderado || 0).toFixed(1)}/10)
- Aderência Temática: ${ed.nota_aderencia || 0}/10
- Chance de Aprovação: ${ed.nota_chance_aprovacao || 0}/10
- Atratividade Financeira: ${ed.nota_financeira || 0}/10

💡 Ideia de Projeto para o CAIS:
${ed.ideia_projeto_cais}

🤝 Parceiros Recomendados:
${ed.parceiros_sugeridos}
======================================================
    `.trim();

    copiarParaAreaDeTransferencia(texto, 'Resumo executivo copiado para a área de transferência!');
  }

  function copiarResumoDidatico() {
    if (!editalSelecionado) return;
    copiarResumoDeEdital(editalSelecionado);
  }

  function restaurarEstadoBotoesVarredura() {
    varreduraEmProgresso = false;
    btnVarreduraTopo.disabled = false;
    if (btnIniciarVarreduraCentral) btnIniciarVarreduraCentral.disabled = false;
    document.getElementById('labelVarredura').textContent = 'Atualizar';
    const icone = document.getElementById('iconeGirar');
    if (icone) icone.style.animation = '';
  }

  async function executarVarreduraAoVivo() {
    if (!isServidorLocal) {
      await carregarDados();
      pontoStatus.className = 'ponto-status verde';
      exibirToast('🌐 Modo Online (GitHub Pages): Base recarregada com a última coleta automática diária!', 'success');
      return;
    }

    if (varreduraEmProgresso) {
      exibirToast('Uma varredura já está em andamento neste momento!', 'info');
      return;
    }

    try {
      varreduraEmProgresso = true;
      btnVarreduraTopo.disabled = true;
      if (btnIniciarVarreduraCentral) btnIniciarVarreduraCentral.disabled = true;

      document.getElementById('labelVarredura').textContent = 'Robô consultando portais...';
      const icone = document.getElementById('iconeGirar');
      if (icone) {
        icone.style.display = 'inline-block';
        icone.style.animation = 'spin 1s linear infinite';
      }
      pontoStatus.className = 'ponto-status amarelo';
      textoStatus.textContent = 'Coletando nos portais do governo...';

      exibirToast('O robô iniciou a varredura ao vivo nas páginas governamentais (ETICE, FINEP, FUNCAP, CNPq...)!', 'info');

      const res = await fetch('/api/varredura', { method: 'POST' });
      if (!res.ok) {
        restaurarEstadoBotoesVarredura();
        await carregarDados();
        pontoStatus.className = 'ponto-status verde';
        exibirToast('🌐 Modo Online (GitHub Pages): Base sincronizada com a última coleta automática do GitHub Actions!', 'success');
        return;
      }

      exibirToast('🛰️ Robô navegando nos portais do governo. Isso leva de 15 a 30 segundos.', 'info');

      // Polling para acompanhar término da varredura real (sem finally prematuro)
      let segundos = 0;
      const pollingStatus = setInterval(async () => {
        segundos += 2;
        if (segundos > 180) {
          clearInterval(pollingStatus);
          restaurarEstadoBotoesVarredura();
          exibirToast('Tempo limite de acompanhamento atingido. Recarregando base...', 'info');
          await carregarDados();
          return;
        }
        try {
          const statusRes = await fetch('/api/status-varredura', { cache: 'no-store' });
          if (statusRes.ok) {
            const st = await statusRes.json();
            textoStatus.textContent = `${st.mensagem || 'Consultando páginas oficiais...'} (${segundos}s)`;

            if (!st.em_progresso) {
              clearInterval(pollingStatus);
              restaurarEstadoBotoesVarredura();
              pontoStatus.className = 'ponto-status verde';

              await carregarDados();
              if (editais.length > 0) {
                exibirToast(`✅ Varredura concluída! ${editais.length} oportunidades disponíveis no painel.`, 'success');
              } else {
                exibirToast('Varredura finalizada. Nenhum novo edital aberto neste exato instante.', 'info');
              }
            }
          }
        } catch (e) {
          console.error(e);
        }
      }, 2000);
    } catch (err) {
      restaurarEstadoBotoesVarredura();
      await carregarDados();
      pontoStatus.className = 'ponto-status verde';
      exibirToast('🌐 Modo Online (GitHub Pages): Base sincronizada com a última coleta automática!', 'success');
    }
  }

  function exportarCsvClientSide() {
    const sanitizarCelula = (val) => {
      let s = String(val ?? '').replace(/[\r\n]+/g, ' ').trim();
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return `"${s.replace(/"/g, '""')}"`;
    };
    const cabecalho = [
      'ID', 'Orgao', 'Titulo', 'Prazo_Submissao', 'Valor_Financiado',
      'Contrapartida', 'Publico_Elegivel', 'Score_Ponderado', 'Decisao_Recomendada',
      'Nucleo_Lab_CAIS', 'Ideia_Projeto_CAIS', 'Parceiros_Sugeridos', 'Link_Oficial'
    ];
    const linhas = [cabecalho.join(',')];
    editaisFiltrados.forEach(ed => {
      linhas.push([
        sanitizarCelula(ed.id_edital),
        sanitizarCelula(ed.orgao),
        sanitizarCelula(ed.titulo),
        sanitizarCelula(ed.prazo_submissao),
        sanitizarCelula(ed.valor_financiado),
        sanitizarCelula(ed.contrapartida),
        sanitizarCelula(ed.publico_elegivel),
        sanitizarCelula(ed.score_ponderado),
        sanitizarCelula(ed.decisao_recomendada),
        sanitizarCelula(obterLaboratorioCais(ed)),
        sanitizarCelula(ed.ideia_projeto_cais),
        sanitizarCelula(ed.parceiros_sugeridos),
        sanitizarCelula(ed.link),
      ].join(','));
    });
    const blob = new Blob(['\uFEFF' + linhas.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'pipeline_oportunidades_cais.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    exibirToast(`Planilha CSV (${editaisFiltrados.length} oportunidades) exportada com sucesso!`, 'success');
  }

  function resetarFiltros() {
    campoBusca.value = '';
    btnLimparBusca.style.display = 'none';
    if (dicaAtalhoBusca) dicaAtalhoBusca.style.display = 'inline-block';
    filtrarApenasFavoritos = false;
    filtrarApenasNovos7d = false;
    filtroTrilhaFomento = '';
    if (barraTrilhasFomento) {
      barraTrilhasFomento.querySelectorAll('.btn-trilha-fomento').forEach(b => {
        const ehTodas = (b.getAttribute('data-trilha') || '') === '';
        b.classList.toggle('ativo', ehTodas);
        b.setAttribute('aria-selected', ehTodas ? 'true' : 'false');
      });
    }
    filtroDecisao.value = '';
    filtroOrgao.value = '';
    filtroPrazo.value = '';
    if (filtroLaboratorio) filtroLaboratorio.value = '';
    if (filtroProtagonismo) filtroProtagonismo.value = '';
    if (chkOcultarEncerrados) chkOcultarEncerrados.checked = true;
    selectOrdenacao.value = 'score_desc';
    sincronizarChipsComSelects();
    aplicarFiltros();
    exibirToast('Filtros restaurados!', 'info');
  }

  function exibirToast(msg, tipo = 'info') {
    const toast = document.createElement('div');
    toast.className = 'toast';
    if (tipo === 'success') toast.style.borderLeftColor = 'var(--semaforo-verde-txt)';
    if (tipo === 'error') toast.style.borderLeftColor = 'var(--semaforo-vermelho-txt)';
    toast.textContent = msg;

    containerToasts.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateX(100%)';
      toast.style.transition = 'all 0.3s ease-out';
      setTimeout(() => toast.remove(), 300);
    }, 4500);
  }

  function truncarTexto(txt, limite) {
    if (!txt) return '';
    return txt.length > limite ? txt.substring(0, limite) + '...' : txt;
  }

  // ============================================================================
  // GESTÃO INTERNA DO FUNIL, CHECKLIST POR ÓRGÃO, AGENDA (.ICS) E RELATÓRIO PDF
  // ============================================================================
  function carregarGestaoLocal() {
    try {
      const salvo = localStorage.getItem(CHAVE_STORAGE_GESTAO);
      return salvo ? JSON.parse(salvo) : {};
    } catch (e) {
      return {};
    }
  }

  function salvarGestaoLocal(sincronizarServidor = true) {
    try {
      localStorage.setItem(CHAVE_STORAGE_GESTAO, JSON.stringify(gestaoInterna));
    } catch (e) {
      // Fallback silencioso
    }
    if (sincronizarServidor && isServidorLocal) {
      fetch('/api/gestao', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(gestaoInterna),
      }).catch(() => { });
    } else if (sincronizarServidor && isGitHubPages) {
      sincronizarGestaoSheets(gestaoInterna);
    }
  }

  function navegarEditalModal(direcao) {
    if (!editalSelecionado || editaisFiltrados.length <= 1) return;
    salvarGestaoDoModal(false);
    const idxAtual = editaisFiltrados.findIndex(item => item.id_edital === editalSelecionado.id_edital);
    if (idxAtual < 0) return;
    const novoIdx = idxAtual + direcao;
    if (novoIdx >= 0 && novoIdx < editaisFiltrados.length) {
      abrirModal(editaisFiltrados[novoIdx], true);
    }
  }

  function obterLaboratorioCais(ed) {
    const texto = `${ed.titulo || ''} ${ed.ideia_projeto_cais || ''} ${ed.orgao || ''}`.toLowerCase();
    if (texto.includes('semicondutor') || texto.includes('embarcad') || texto.includes('microeletrônica') || texto.includes('risc-v') || texto.includes('hardware') || texto.includes('iot')) {
      return 'Lab Semicondutores & Embarcados';
    }
    if (texto.includes('nuvem') || texto.includes('cloud') || texto.includes('cinturão digital') || texto.includes('rede') || texto.includes('ciber') || texto.includes('telecom')) {
      return 'Lab Nuvem, Redes & Cibersegurança';
    }
    if (texto.includes('hidrogênio') || texto.includes('transição energética') || texto.includes('hídric') || texto.includes('water4all') || texto.includes('caatinga') || texto.includes('biorrefino') || texto.includes('resíduos') || texto.includes('florest')) {
      return 'Lab Transição Energética & Clima';
    }
    if (texto.includes('startup') || texto.includes('catalisa') || texto.includes('centelha') || texto.includes('empreendedora') || texto.includes('empresas juniores')) {
      return 'Núcleo de Inovação & Spin-offs';
    }
    return 'Lab IA & Ciência de Dados';
  }

  function destacarTermoBusca(texto, termo) {
    const seguro = escapeHtml(texto || '');
    if (!termo || termo.length < 2) return seguro;
    const termoEscapado = escapeHtml(termo).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    try {
      const regex = new RegExp(`(${termoEscapado})`, 'gi');
      return seguro.replace(regex, '<mark class="grifo-busca">$1</mark>');
    } catch (e) {
      return seguro;
    }
  }

  function obterGestaoEdital(idEdital) {
    if (!idEdital) return { etapa: 'triagem', responsavel: '', notas: '', checks: {} };
    return gestaoInterna[idEdital] || { etapa: 'triagem', responsavel: '', notas: '', checks: {} };
  }

  function atualizarGestaoEdital(idEdital, novosCampos) {
    if (!idEdital) return;
    const atual = obterGestaoEdital(idEdital);
    gestaoInterna[idEdital] = { ...atual, ...novosCampos };
    salvarGestaoLocal();
  }

  function alternarFavoritoEdital(ed) {
    if (!ed || !ed.id_edital) return;
    const atual = obterGestaoEdital(ed.id_edital);
    const novoFav = !atual.favorito;
    atualizarGestaoEdital(ed.id_edital, { favorito: novoFav });
    const gos = editais.filter(e => {
      const dec = (e.decisao_recomendada || '').toUpperCase();
      return dec.includes('GO') && !dec.includes('NO-GO');
    }).length;
    const urgentes = editais.filter(e => {
      const dias = calcularDiasRestantes(e.prazo_submissao);
      return dias !== null && dias >= 0 && dias <= 7;
    }).length;
    atualizarContadoresChips(editais.length, gos, urgentes);
    aplicarFiltros();
    exibirToast(
      novoFav
        ? `★ "${truncarTexto(ed.titulo, 48)}" adicionado aos Favoritos da equipe CAIS!`
        : 'Removido dos Favoritos.',
      novoFav ? 'success' : 'info'
    );
  }

  function gerarMinutaTecnicaProjeto(ed) {
    if (!ed) return;
    const hojeBR = obterDataHojeBR();
    const lab = obterLaboratorioCais(ed);
    const infoG = obterGestaoEdital(ed.id_edital);
    const itensCheck = obterChecklistPorOrgao(ed);
    const checklistTxt = itensCheck.map((it, idx) => `   [ ] ${idx + 1}. (${it.cat}) ${it.texto}`).join('\n');

    const minuta = [
      '========================================================================',
      'INSTITUTO CAIS (CENTRO ÁGIL DE INOVAÇÃO E SABER) — MINUTA TÉCNICA 1-PAGE',
      'TERMO DE ABERTURA DE PROPOSTA DE PD&I E CAPTAÇÃO DE FOMENTO',
      '========================================================================',
      `Data de Emissão: ${hojeBR} | ID Radar CAIS: ${ed.id_edital || 'N/A'}`,
      `Status Interno: ${rotuloEtapaFunil(infoG.etapa || 'triagem')} | Líder Designado: ${infoG.responsavel || 'A definir pelo Comitê Técnico'}`,
      '',
      '1. IDENTIFICAÇÃO OFICIAL DA CHAMADA',
      `   • Órgão Financiador: ${ed.orgao}`,
      `   • Chamada / Edital: ${ed.titulo}`,
      `   • Link Oficial Verificado: ${ed.link}`,
      `   • Prazo Final de Submissão: ${ed.prazo_submissao}`,
      `   • Dotação / Recurso Financiável: ${ed.valor_financiado}`,
      `   • Investimento Próprio Exigido: ${ed.contrapartida}`,
      '',
      '2. TESE DE ADERÊNCIA E RECOMENDAÇÃO ESTRATÉGICA CAIS',
      `   • Semáforo & Nota Ponderada: ${ed.decisao_recomendada} (Score ${Number(ed.score_ponderado || 0).toFixed(2)}/10)`,
      `   • Matriz Técnica: Aderência ${ed.nota_aderencia}/10 | Chance ${ed.nota_chance_aprovacao}/10 | Financeiro ${ed.nota_financeira}/10`,
      `   • Núcleo Executor Recomendado: ${lab}`,
      `   • Objeto da Chamada: ${ed.resumo_objetivo}`,
      `   • Justificativa Executiva CAIS: ${ed.justificativa_cais}`,
      '',
      '3. ESCOPO TÉCNICO PRELIMINAR E PACOTES DE TRABALHO (WORK PACKAGES)',
      `   • Proposta Central CAIS: ${ed.ideia_projeto_cais}`,
      '   • Estrutura Sugerida de Pacotes de Trabalho (WPs):',
      '     - WP1 (Requisitos & Arquitetura): Levantamento de requisitos técnicos, estado da arte e especificação da arquitetura junto ao parceiro.',
      `     - WP2 (P&D Nuclear — ${lab}): Desenvolvimento dos algoritmos, modelos de IA, software ou protótipo de hardware embarcado.`,
      '     - WP3 (Integração & Validação em Ambiente Real): Testes de bancada/campo, aferição de métricas de desempenho (TRL) e segurança.',
      '     - WP4 (Transferência Tecnológica & Propriedade Intelectual): Documentação técnica, registro de software/patente (INPI) e capacitação.',
      '',
      '4. ELEGIBILIDADE E ARRANJO DE CONSÓRCIO RECOMENDADO',
      `   • Regras de Elegibilidade: ${ed.publico_elegivel}`,
      `   • Parceiros Estratégicos Sugeridos: ${ed.parceiros_sugeridos}`,
      '',
      '5. CHECKLIST IMEDIATO DE SUBMISSÃO (' + ed.orgao + ')',
      checklistTxt,
      '========================================================================',
    ].join('\n');

    copiarParaAreaDeTransferencia(
      minuta,
      'Minuta Técnica (1-Page Pitch com Work Packages) copiada! Cole no Google Docs, Word ou Notion.'
    );
  }

  function rotuloEtapaFunil(etapa) {
    const mapa = {
      triagem: 'Em Triagem',
      articulacao: 'Em Articulação',
      redacao: 'Redigindo Proposta',
      submetido: 'Submetido',
    };
    return mapa[etapa] || 'Em Triagem';
  }

  function obterChecklistPorOrgao(ed) {
    const org = (ed.orgao || '').toUpperCase();
    if (org.includes('FUNCAP')) {
      return [
        { id: 'fc_1', cat: 'CADASTRO', texto: 'Verificar vínculo e currículo atualizado do Coordenador (Doutor) na Plataforma Montenegro FUNCAP' },
        { id: 'fc_2', cat: 'ANUÊNCIA', texto: 'Emitir Carta de Anuência Institucional assinada pela direção do Instituto CAIS / Reitoria ou PPG da UECE' },
        { id: 'fc_3', cat: 'TÉCNICO', texto: 'Estruturar Plano de Trabalho Técnico com metas trimestrais, entregáveis de PD&I e indicadores para o Ceará' },
        { id: 'fc_4', cat: 'EQUIPE', texto: 'Definir plano de alocação de bolsistas (Doutores/Mestres/BICT) e pesquisadores associados do LDI/CAIS' },
        { id: 'fc_5', cat: 'ORÇAMENTO', texto: 'Detalhar memória de cálculo das rubricas (Bolsas, Custeio e Capital) respeitando os tetos do edital FUNCAP' },
        { id: 'fc_6', cat: 'SUBMISSÃO', texto: 'Submeter formulário eletrônico e anexos PDF assinados digitalmente (Gov.br) na Plataforma Montenegro' },
      ];
    }
    if (org.includes('FINEP')) {
      return [
        { id: 'fn_1', cat: 'CONSÓRCIO', texto: 'Formalizar Termo de Compromisso / Acordo de Parceria entre a Empresa Líder e o Instituto CAIS (ICT Coexecutora)' },
        { id: 'fn_2', cat: 'CADASTRO', texto: 'Validar cadastro institucional ativo do Instituto CAIS/UECE e da Empresa Líder no portal FINEP / FAP' },
        { id: 'fn_3', cat: 'TÉCNICO', texto: 'Redigir memorial descritivo de inovação tecnológica, grau de maturidade (TRL inicial e final) e risco tecnológico' },
        { id: 'fn_4', cat: 'FINANCEIRO', texto: 'Dimensionar orçamento de serviços técnicos especializados e equipe de P&D do CAIS + contrapartida da empresa' },
        { id: 'fn_5', cat: 'JURÍDICO', texto: 'Conferir certidões de regularidade fiscal (CND Federal, FGTS, Trabalhista) e cláusulas de Propriedade Intelectual' },
        { id: 'fn_6', cat: 'SUBMISSÃO', texto: 'Transmitir proposta no Sistema de Apoio e Financiamento da FINEP com assinatura eletrônica dos representantes' },
      ];
    }
    if (org.includes('CNPQ')) {
      return [
        { id: 'cn_1', cat: 'LATTES', texto: 'Atualizar Currículo Lattes do Coordenador do Projeto e de todos os pesquisadores doutores da equipe CAIS/UECE' },
        { id: 'cn_2', cat: 'PICC', texto: 'Verificar cadastro institucional na Plataforma Integrada Carlos Chagas (PICC / CNPq)' },
        { id: 'cn_3', cat: 'PARCERIA', texto: 'Coletar Carta de Anuência / Termo de Adesão da empresa ou instituição parceira (quando exigido pela chamada)' },
        { id: 'cn_4', cat: 'TÉCNICO', texto: 'Elaborar Projeto de Pesquisa Aplicada destacando originalidade, metodologia científica e impacto tecnológico' },
        { id: 'cn_5', cat: 'ORÇAMENTO', texto: 'Distribuir cotas de bolsas (MAI/DAI, DT, IC, Pós-Doc) e itens de custeio/taxa de bancada permitidos' },
        { id: 'cn_6', cat: 'SUBMISSÃO', texto: 'Enviar proposta na Plataforma Carlos Chagas até o horário limite de Brasília especificado na chamada' },
      ];
    }
    if (org.includes('ETICE')) {
      return [
        { id: 'et_1', cat: 'HABILITAÇÃO', texto: 'Reunir documentação jurídica, fiscal e estatutária do Instituto CAIS e parceiros tecnológicos do consórcio' },
        { id: 'et_2', cat: 'ATESTADOS', texto: 'Selecionar Atestados de Capacidade Técnica em Arquitetura em Nuvem, IA, Redes ou Segurança da Informação' },
        { id: 'et_3', cat: 'ARQUITETURA', texto: 'Documentar catálogo de serviços técnicos e arquitetura de referência para atendimento ao Governo do Ceará' },
        { id: 'et_4', cat: 'EQUIPE', texto: 'Comprovar certificações técnicas e titulação da equipe de engenheiros de software, dados e redes do CAIS' },
        { id: 'et_5', cat: 'CONFORMIDADE', texto: 'Validar requisitos de LGPD, segurança cibernética e soberania de dados exigidos pelo termo da ETICE' },
        { id: 'et_6', cat: 'PROTOCOLO', texto: 'Protocolar dossiê de pré-qualificação / credenciamento permanente junto à comissão da ETICE' },
      ];
    }
    if (org.includes('PETROBRAS')) {
      return [
        { id: 'pb_1', cat: 'PORTAL', texto: 'Realizar ou atualizar cadastro da instituição/equipe no Portal Petrobras Conexões para Inovação (conexoes-inovacao.petrobras.com.br)' },
        { id: 'pb_2', cat: 'ANP / ICT', texto: 'Confirmar enquadramento da unidade parceira (UECE / Instituto CAIS) no credenciamento de ICTs da Cláusula de PD&I da ANP' },
        { id: 'pb_3', cat: 'DESAFIO', texto: 'Selecionar o desafio aberto ou módulo aderente (Parcerias Tecnológicas, Radar de Soluções ou Módulo Startups) e validar requisitos' },
        { id: 'pb_4', cat: 'TÉCNICO', texto: 'Estruturar proposta técnica com entregas, maturidade tecnológica (TRL), equipe de pesquisadores e aplicabilidade operacional' },
        { id: 'pb_5', cat: 'PI / JURÍDICO', texto: 'Alinhar minuta de confidencialidade (NDA), propriedade intelectual e plano de trabalho conforme diretrizes do CENPES/Petrobras' },
        { id: 'pb_6', cat: 'SUBMISSÃO', texto: 'Submeter a proposta oficial na plataforma Conexões para Inovação e acompanhar o retorno da banca técnica do CENPES' },
      ];
    }
    if (org.includes('CONFAP') || org.includes('HORIZON')) {
      return [
        { id: 'he_1', cat: 'CONSÓRCIO UE', texto: 'Articular participação com pelo menos 3 instituições de Estados-Membros/Associados da União Europeia' },
        { id: 'he_2', cat: 'ELEGIBILIDADE', texto: 'Confirmar diretrizes específicas de cofinanciamento da FUNCAP (Ceará) para pesquisadores brasileiros na chamada' },
        { id: 'he_3', cat: 'PIC NUMBER', texto: 'Validar o Participant Identification Code (PIC) da instituição no EU Funding & Tenders Portal' },
        { id: 'he_4', cat: 'WORK PACKAGE', texto: 'Definir o Work Package (Pacote de Trabalho) liderado pelo CAIS/UECE (ex: WP de IA, Gêmeos Digitais ou IoT)' },
        { id: 'he_5', cat: 'ORÇAMENTO', texto: 'Elaborar orçamento espelho: solicitação internacional em Euros (consórcio) + rubrica estadual via FUNCAP/CONFAP' },
        { id: 'he_6', cat: 'SUBMISSÃO', texto: 'Submeter a proposta conjunta em inglês no portal europeu + cadastro complementar na plataforma CONFAP/FUNCAP' },
      ];
    }
    return [
      { id: 'ge_1', cat: 'EDITAL', texto: 'Realizar leitura integral do regulamento oficial e anexos para confirmar enquadramento do Instituto CAIS/UECE' },
      { id: 'ge_2', cat: 'PARCEIROS', texto: 'Articular reunião de alinhamento com os parceiros estratégicos (UECE, LDI e indústria parceira) e colher anuência' },
      { id: 'ge_3', cat: 'ESCOPO', texto: 'Estruturar o escopo técnico preliminar baseado na sugestão de projeto do Radar CAIS, com cronograma físico' },
      { id: 'ge_4', cat: 'ORÇAMENTO', texto: 'Levantar custos de equipe de P&D, bolsas, equipamentos e verificar exigência de contrapartida econômica/financeira' },
      { id: 'ge_5', cat: 'DOCUMENTOS', texto: 'Atualizar certidões institucionais, estatuto de ICT sem fins lucrativos e currículos da equipe executora' },
      { id: 'ge_6', cat: 'SUBMISSÃO', texto: 'Realizar cadastro e submissão na plataforma oficial do órgão financiador com antecedência mínima de 48h' },
    ];
  }

  function popularAbaChecklistModal(ed) {
    if (!ed) return;
    const infoG = obterGestaoEdital(ed.id_edital);
    if (selectEtapaFunilModal) selectEtapaFunilModal.value = infoG.etapa || 'triagem';
    if (inputResponsavelModal) inputResponsavelModal.value = infoG.responsavel || '';
    if (inputNotasInternasModal) inputNotasInternasModal.value = infoG.notas || '';
    if (labelChecklistOrgao) labelChecklistOrgao.textContent = `Requisitos de Submissão • ${ed.orgao}`;

    const itens = obterChecklistPorOrgao(ed);
    const checksSalvos = infoG.checks || {};

    if (!listaItensChecklist) return;
    listaItensChecklist.innerHTML = '';

    const atualizarContadorChecklist = () => {
      const estadoAtual = obterGestaoEdital(ed.id_edital).checks || {};
      const concluidos = itens.filter(it => Boolean(estadoAtual[it.id])).length;
      if (badgeProgressoChecklist) {
        badgeProgressoChecklist.textContent = `${concluidos}/${itens.length} concluídos`;
      }
    };

    itens.forEach(item => {
      const marcado = Boolean(checksSalvos[item.id]);
      const labelEl = document.createElement('label');
      labelEl.className = `item-checklist-linha ${marcado ? 'concluido' : ''}`;
      labelEl.innerHTML = `
        <input type="checkbox" ${marcado ? 'checked' : ''}>
        <div class="texto-item-checklist">
          <span class="tag-categoria-check">${escapeHtml(item.cat)}</span>
          <span>${escapeHtml(item.texto)}</span>
        </div>
      `;

      const checkbox = labelEl.querySelector('input[type="checkbox"]');
      checkbox.addEventListener('change', () => {
        const atual = obterGestaoEdital(ed.id_edital);
        const novosChecks = { ...(atual.checks || {}), [item.id]: checkbox.checked };
        atualizarGestaoEdital(ed.id_edital, { checks: novosChecks });
        labelEl.classList.toggle('concluido', checkbox.checked);
        atualizarContadorChecklist();
      });

      listaItensChecklist.appendChild(labelEl);
    });

    atualizarContadorChecklist();
  }

  function salvarGestaoDoModal(mostrarToast = true) {
    if (!editalSelecionado) return;
    const etapa = selectEtapaFunilModal ? selectEtapaFunilModal.value : 'triagem';
    const responsavel = inputResponsavelModal ? inputResponsavelModal.value.trim() : '';
    const notas = inputNotasInternasModal ? inputNotasInternasModal.value.trim() : '';

    atualizarGestaoEdital(editalSelecionado.id_edital, { etapa, responsavel, notas });
    renderizarResultados();
    if (mostrarToast) {
      exibirToast(`Status salvo no Funil CAIS (${rotuloEtapaFunil(etapa)})!`, 'success');
    }
  }

  function exportarEventoCalendarioIcs(ed) {
    if (!ed) return;
    const match = String(ed.prazo_submissao || '').match(/(\d{2})\/(\d{2})\/(\d{4})/);
    let dataBase;
    if (match) {
      const [_, d, m, y] = match;
      dataBase = new Date(Number(y), Number(m) - 1, Number(d));
    } else {
      dataBase = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    }
    const formatarDataIcs = (dt) => {
      const y = dt.getFullYear();
      const m = String(dt.getMonth() + 1).padStart(2, '0');
      const d = String(dt.getDate()).padStart(2, '0');
      return `${y}${m}${d}`;
    };
    const dtInicio = formatarDataIcs(dataBase);
    const dataFim = new Date(dataBase.getFullYear(), dataBase.getMonth(), dataBase.getDate() + 1);
    const dtFim = formatarDataIcs(dataFim);

    const limparIcs = (str) => String(str || '').replace(/[\r\n]+/g, ' ').replace(/[,;\\]/g, ' ').trim();
    const sumario = limparIcs(`[Prazo Edital ${ed.orgao}] ${ed.titulo}`);
    const descricao = limparIcs(
      `Órgão: ${ed.orgao} | Nota CAIS: ${Number(ed.score_ponderado || 0).toFixed(1)}/10 | Recurso: ${ed.valor_financiado} | Proposta Sugerida CAIS: ${ed.ideia_projeto_cais} | Link Oficial: ${ed.link}`
    );

    const conteudoIcs = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Instituto CAIS//Radar CAIS Inteligencia de Editais//PT-BR',
      'BEGIN:VEVENT',
      `UID:radar-cais-${ed.id_edital || Date.now()}@institutocais.org.br`,
      `DTSTAMP:${dtInicio}T120000Z`,
      `DTSTART;VALUE=DATE:${dtInicio}`,
      `DTEND;VALUE=DATE:${dtFim}`,
      `SUMMARY:${sumario}`,
      `DESCRIPTION:${descricao}`,
      `URL:${ed.link || ''}`,
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const blob = new Blob([conteudoIcs], { type: 'text/calendar;charset=utf-8' });
    const urlBlob = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = urlBlob;
    a.download = `prazo_${(ed.orgao || 'edital').toLowerCase().replace(/[^a-z0-9]/g, '_')}_${ed.id_edital || 'cais'}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(urlBlob);
    exibirToast('Evento de calendário (.ics) baixado! Abra para adicionar ao Outlook ou Google Agenda.', 'success');
  }

  function gerarRelatorioExecutivoImpressao() {
    if (editais.length === 0) {
      exibirToast('Carregue os editais antes de gerar o relatório executivo.', 'info');
      return;
    }

    const hojeBR = obterDataHojeBR();
    const prioritarios = editaisFiltrados.filter(ed => {
      const dias = calcularDiasRestantes(ed.prazo_submissao);
      const isEnc = dias !== null && dias < 0;
      const dec = (ed.decisao_recomendada || '').toUpperCase();
      return !isEnc && (dec.includes('GO') || dec.includes('AVALIAR'));
    });

    const listaRelatorio = prioritarios.length > 0 ? prioritarios : editaisFiltrados;

    // Identifica se o relatório reflete a carteira completa ou um recorte filtrado ativo
    const filtrosAtivos = [];
    if (filtroOrgao && filtroOrgao.value) filtrosAtivos.push(`Órgão: ${filtroOrgao.value}`);
    if (filtroDecisao && filtroDecisao.value) filtrosAtivos.push(`Decisão: ${filtroDecisao.value}`);
    if (filtroPrazo && filtroPrazo.value) filtrosAtivos.push(`Prazo: ${filtroPrazo.value}`);
    if (filtroLaboratorio && filtroLaboratorio.value) filtrosAtivos.push(`Núcleo: ${filtroLaboratorio.value}`);
    if (filtrarApenasNovos7d) filtrosAtivos.push('Novos (7d)');
    if (filtrarApenasFavoritos) filtrosAtivos.push('Favoritos');
    if (campoBusca && campoBusca.value.trim()) filtrosAtivos.push(`Busca: "${campoBusca.value.trim()}"`);
    const rotuloRecorte = filtrosAtivos.length > 0
      ? `Recorte filtrado: ${filtrosAtivos.join(' • ')}`
      : 'Carteira completa de editais vigentes';

    const linhasHtml = listaRelatorio.map((ed, idx) => {
      const infoG = obterGestaoEdital(ed.id_edital);
      const etapaTxt = rotuloEtapaFunil(infoG.etapa || 'triagem');
      const liderTxt = infoG.responsavel ? ` • Líder: ${escapeHtml(infoG.responsavel)}` : '';
      const dias = calcularDiasRestantes(ed.prazo_submissao);
      const decUp = String(ed.decisao_recomendada || '').toUpperCase();
      const isGo = decUp.includes('GO') && !decUp.includes('NO-GO');
      const badgeDec = isGo
        ? '<span class="pill-dec pill-go">● GO</span>'
        : '<span class="pill-dec pill-av">● AVALIAR</span>';
      const prazoExtra = (dias !== null && dias >= 0 && dias <= 7)
        ? `<div class="tag-urgente-pdf">⚠️ ${dias === 0 ? 'Vence hoje' : `Faltam ${dias}d`}</div>`
        : (dias !== null && dias > 7 ? `<div class="tag-dias-pdf">Em ${dias} dias</div>` : '');
      const urlOficial = sanitizarUrlSegura(ed.link);
      const urlRadar = obterLinkDiretoEdital(ed);
      const linksLinha = urlOficial
        ? `<div class="links-linha-pdf"><a href="${escapeHtml(urlOficial)}" target="_blank" rel="noopener noreferrer">Abrir edital oficial ↗</a> &nbsp;•&nbsp; <a href="${escapeHtml(urlRadar)}" target="_blank" rel="noopener noreferrer">Abrir no Radar CAIS</a></div>`
        : '';

      return `
        <tr>
          <td class="col-orgao">
            <div class="orgao-num">${idx + 1}. ${escapeHtml(ed.orgao)}</div>
            <div style="margin-top:6px;">${badgeDec}</div>
          </td>
          <td class="col-detalhes">
            <div class="titulo-ed-pdf">${escapeHtml(ed.titulo)}</div>
            <div class="proposta-pdf"><strong>Proposta CAIS:</strong> ${escapeHtml(ed.ideia_projeto_cais || ed.resumo_objetivo)}</div>
            <div class="meta-ed-pdf"><strong>Parceiros:</strong> ${escapeHtml(ed.parceiros_sugeridos || 'UECE / LDI')} &nbsp;|&nbsp; <strong>Etapa:</strong> ${escapeHtml(etapaTxt)}${liderTxt}</div>
            ${linksLinha}
          </td>
          <td class="col-valor">${escapeHtml(ed.valor_financiado)}</td>
          <td class="col-prazo">
            <div class="prazo-txt-pdf">${escapeHtml(ed.prazo_submissao)}</div>
            ${prazoExtra}
          </td>
          <td class="col-nota">
            <span class="nota-pill-pdf">${Number(ed.score_ponderado || 0).toFixed(1)}</span>
          </td>
        </tr>
      `;
    }).join('');

    const textoPautaResumo = [
      `Pauta Executiva Radar CAIS (${hojeBR}) — ${rotuloRecorte}`,
      `Total listado: ${listaRelatorio.length} editais vigentes`,
      '',
      ...listaRelatorio.slice(0, 10).map((ed, i) =>
        `${i + 1}. [${ed.orgao}] ${ed.titulo} — Nota ${Number(ed.score_ponderado || 0).toFixed(1)}/10 | Valor: ${ed.valor_financiado} | Prazo: ${ed.prazo_submissao} | Link: ${obterLinkDiretoEdital(ed)}`
      )
    ].join('\n');

    const janelaPrint = window.open('', '_blank');
    if (!janelaPrint) {
      exibirToast('Permita pop-ups no navegador para abrir o Relatório Executivo para impressão/PDF.', 'error');
      return;
    }

    janelaPrint.document.write(`
      <!DOCTYPE html>
      <html lang="pt-BR">
      <head>
        <meta charset="UTF-8">
        <title>Relatório Executivo de Editais e Fomento — Instituto CAIS (${hojeBR})</title>
        <style>
          * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          body {
            font-family: 'Segoe UI', Roboto, Arial, sans-serif;
            color: #090D16;
            background: #DCE5F0;
            margin: 0;
            padding: 24px 16px 40px;
            line-height: 1.5;
          }
          .folha {
            max-width: 1140px;
            margin: 0 auto;
            background: #FFFFFF;
            border: 1px solid #94A3B8;
            border-radius: 10px;
            padding: 26px 28px;
            box-shadow: 0 12px 32px rgba(11, 37, 69, 0.14);
          }
          .acoes-topo {
            margin-bottom: 16px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 10px;
            flex-wrap: wrap;
          }
          .badge-recorte {
            display: inline-block;
            background: #E0F2FE;
            color: #075985;
            border: 1px solid #7DD3FC;
            font-size: 12px;
            font-weight: 700;
            padding: 5px 12px;
            border-radius: 999px;
          }
          .botoes-acoes { display: flex; gap: 8px; flex-wrap: wrap; }
          .btn-print {
            background: #0B2545;
            color: #FFFFFF;
            border: 1px solid #0B2545;
            padding: 8px 16px;
            border-radius: 6px;
            font-size: 13px;
            font-weight: 700;
            cursor: pointer;
          }
          .btn-print:hover { background: #0284C7; border-color: #0284C7; }
          .btn-copiar-pauta {
            background: #FFFFFF;
            color: #0B2545;
            border: 1px solid #64748B;
            padding: 8px 14px;
            border-radius: 6px;
            font-size: 13px;
            font-weight: 700;
            cursor: pointer;
          }
          .btn-copiar-pauta:hover { background: #F1F5F9; border-color: #0B2545; }
          .cabecalho {
            display: flex;
            justify-content: space-between;
            align-items: flex-end;
            border-bottom: 3px solid #0B2545;
            padding-bottom: 12px;
            margin-bottom: 18px;
            gap: 14px;
          }
          .titulo { font-size: 21px; font-weight: 800; color: #0B2545; margin: 0; letter-spacing: -0.01em; }
          .subtitulo { font-size: 12.5px; color: #334155; margin: 4px 0 0 0; font-weight: 500; }
          .meta { font-size: 12px; color: #1E293B; text-align: right; line-height: 1.6; }
          .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 20px; }
          .kpi-box {
            border: 1px solid #94A3B8;
            border-top: 4px solid #0B2545;
            border-radius: 6px;
            padding: 10px 14px;
            background: #F1F5F9;
          }
          .kpi-label { font-size: 10.5px; text-transform: uppercase; color: #334155; font-weight: 800; letter-spacing: 0.04em; }
          .kpi-val { font-size: 20px; font-weight: 800; color: #090D16; margin-top: 2px; }
          table {
            width: 100%;
            border-collapse: collapse;
            font-size: 12.5px;
            border: 1px solid #94A3B8;
          }
          thead th {
            background: #0B2545;
            color: #FFFFFF;
            text-align: left;
            padding: 11px 12px;
            font-size: 11px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.04em;
            border-bottom: 2px solid #0284C7;
          }
          tbody tr {
            break-inside: avoid;
            page-break-inside: avoid;
          }
          tbody tr:nth-child(odd) { background: #FFFFFF; }
          tbody tr:nth-child(even) { background: #EBF2FA; }
          tbody tr:hover { background: #DBEAFE; }
          td {
            border-bottom: 1px solid #94A3B8;
            border-right: 1px solid #CBD5E1;
            padding: 11px 12px;
            vertical-align: top;
          }
          td:last-child { border-right: none; }
          .orgao-num { font-weight: 800; color: #0B2545; font-size: 12.5px; }
          .pill-dec {
            display: inline-block;
            font-size: 10.5px;
            font-weight: 800;
            padding: 2px 8px;
            border-radius: 999px;
          }
          .pill-go { background: #D1FAE5; color: #064E3B; border: 1px solid #10B981; }
          .pill-av { background: #FEF3C7; color: #78350F; border: 1px solid #F59E0B; }
          .titulo-ed-pdf { font-weight: 800; color: #090D16; font-size: 13px; margin-bottom: 5px; line-height: 1.35; }
          .proposta-pdf { font-size: 12px; color: #1E293B; margin-bottom: 5px; }
          .meta-ed-pdf { font-size: 11.5px; color: #334155; }
          .links-linha-pdf { margin-top: 6px; font-size: 11.5px; }
          .links-linha-pdf a { color: #0369A1; font-weight: 700; text-decoration: none; }
          .links-linha-pdf a:hover { text-decoration: underline; }
          .col-valor { font-family: 'Consolas', monospace; font-weight: 700; color: #075985; font-size: 12px; }
          .col-prazo { font-family: 'Consolas', monospace; white-space: nowrap; }
          .prazo-txt-pdf { font-weight: 700; color: #090D16; }
          .tag-urgente-pdf {
            display: inline-block;
            margin-top: 5px;
            background: #FFE4E6;
            color: #9F1239;
            border: 1px solid #FB7185;
            font-family: 'Segoe UI', sans-serif;
            font-size: 10.5px;
            font-weight: 800;
            padding: 2px 7px;
            border-radius: 4px;
          }
          .tag-dias-pdf { margin-top: 4px; font-family: 'Segoe UI', sans-serif; font-size: 11px; color: #334155; font-weight: 600; }
          .col-nota { text-align: center; vertical-align: middle; }
          .nota-pill-pdf {
            display: inline-block;
            font-family: 'Consolas', monospace;
            font-weight: 800;
            font-size: 13px;
            background: #0B2545;
            color: #FFFFFF;
            padding: 4px 9px;
            border-radius: 6px;
          }
          @media print {
            body { background: #FFFFFF; padding: 0; margin: 8mm; }
            .folha { max-width: none; border: none; box-shadow: none; padding: 0; }
            .acoes-topo { display: none; }
            tbody tr:hover { background: inherit; }
          }
        </style>
      </head>
      <body>
        <div class="folha">
          <div class="acoes-topo">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <button class="btn-copiar-pauta" id="btnVoltarHomeSecundaria" type="button" style="display:inline-flex;align-items:center;gap:6px;" title="Voltar para a tela principal do Radar CAIS"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg><span>Voltar ao Radar CAIS</span></button>
              <span class="badge-recorte">${escapeHtml(rotuloRecorte)}</span>
            </div>
            <div class="botoes-acoes">
              <button class="btn-copiar-pauta" id="btnCopiarPautaRelatorio" type="button">📋 Copiar Pauta (Top 10)</button>
              <button class="btn-print" id="btnImprimirRelatorio" type="button">🖨️ Imprimir / Salvar PDF</button>
            </div>
          </div>
          <div class="cabecalho">
            <div>
              <h1 class="titulo">Radar CAIS — Pauta Executiva de Captação e Fomento em PD&amp;I</h1>
              <p class="subtitulo">Instituto CAIS (Centro Ágil de Inovação e Saber) • Base Oficial Auditada (20 Portais)</p>
            </div>
            <div class="meta">
              <div><strong>Data de Emissão:</strong> ${hojeBR}</div>
              <div><strong>Oportunidades no Relatório:</strong> ${listaRelatorio.length} vigentes</div>
            </div>
          </div>
          <div class="kpis">
            <div class="kpi-box"><div class="kpi-label">Total Mapeado</div><div class="kpi-val">${editais.length} editais</div></div>
            <div class="kpi-box" style="border-top-color:#047857;"><div class="kpi-label">Recomendados (GO)</div><div class="kpi-val" style="color:#065F46;">${kpiGo.textContent} prioritários</div></div>
            <div class="kpi-box" style="border-top-color:#BE123C;"><div class="kpi-label">Prazo Crítico (&le; 7d)</div><div class="kpi-val" style="color:#9F1239;">${kpiUrgentes.textContent} urgentes</div></div>
            <div class="kpi-box" style="border-top-color:#0284C7;"><div class="kpi-label">Nota Média CAIS</div><div class="kpi-val">${kpiMediaScore.textContent}</div></div>
          </div>
          <table>
            <thead>
              <tr>
                <th style="width:13%;">Órgão</th>
                <th style="width:52%;">Chamada Pública &amp; Plano de Ação Sugerido para o CAIS</th>
                <th style="width:16%;">Recurso / Teto</th>
                <th style="width:11%;">Prazo</th>
                <th style="width:8%; text-align:center;">Nota</th>
              </tr>
            </thead>
            <tbody>
              ${linhasHtml}
            </tbody>
          </table>
        </div>
      </body>
      </html>
    `);
    janelaPrint.document.close();
    const btnImprimirRel = janelaPrint.document.querySelector('#btnImprimirRelatorio');
    if (btnImprimirRel) {
      btnImprimirRel.addEventListener('click', () => janelaPrint.print());
    }
    const btnCopiarPauta = janelaPrint.document.querySelector('#btnCopiarPautaRelatorio');
    if (btnCopiarPauta) {
      btnCopiarPauta.addEventListener('click', () => {
        copiarParaAreaDeTransferencia(textoPautaResumo, 'Pauta executiva copiada!');
        btnCopiarPauta.textContent = '✅ Pauta copiada!';
        setTimeout(() => { btnCopiarPauta.textContent = '📋 Copiar Pauta (Top 10)'; }, 2200);
      });
    }
    vincularBotaoVoltarHome(janelaPrint);
  }

  function montarMensagemChefeTop5(top5, totalVigentes) {
    const hojeBR = obterDataHojeBR();
    const linhas = [
      'Olá! Tudo bem?',
      '',
      `Preparei um resumo atualizado da nossa prospecção de editais (${hojeBR}). Monitoramos ${editais.length} chamadas oficiais e hoje temos ${totalVigentes} oportunidades abertas. Separei os 5 editais com maior aderência para o Instituto CAIS:`,
      ''
    ];

    top5.forEach((ed, idx) => {
      const dias = calcularDiasRestantes(ed.prazo_submissao);
      const prazoLimpo = String(ed.prazo_submissao || '').toLowerCase().includes('fluxo')
        ? 'Fluxo Contínuo'
        : (dias !== null && dias >= 0 ? `até ${ed.prazo_submissao} (${dias}d)` : (ed.prazo_submissao || 'Consultar edital'));
      const ideiaCurta = truncarTexto(String(ed.ideia_projeto_cais || ed.resumo_objetivo || '').replace(/\s+/g, ' ').trim(), 165);
      const tituloLimpo = String(ed.titulo || '').toLowerCase().startsWith(String(ed.orgao || '').toLowerCase())
        ? ed.titulo
        : `${ed.orgao} — ${ed.titulo}`;
      linhas.push(`${idx + 1}. ${tituloLimpo} (Nota ${Number(ed.score_ponderado || 0).toFixed(1)}/10)`);
      linhas.push(`   • Recurso: ${ed.valor_financiado || 'Conforme edital'} | Prazo: ${prazoLimpo}`);
      linhas.push(`   • O que podemos propor: ${ideiaCurta}`);
      linhas.push('');
    });

    linhas.push('Já deixei mapeado o escopo inicial e os parceiros recomendados para cada um deles. Qual dessas frentes faz mais sentido priorizarmos primeiro?');
    return linhas.join('\n');
  }

  function abrirMapaBolsoTop5() {
    if (editais.length === 0) {
      exibirToast('Carregue os editais antes de abrir o Mapa Top 5.', 'info');
      return;
    }

    const hojeBR = obterDataHojeBR();
    const vigentes = editais.filter(ed => {
      const dias = calcularDiasRestantes(ed.prazo_submissao);
      const dec = (ed.decisao_recomendada || '').toUpperCase();
      return !((dias !== null && dias < 0) || dec.includes('ENCERRADO'));
    });

    const ordenados = [...vigentes].sort((a, b) => {
      const diffScore = (Number(b.score_ponderado) || 0) - (Number(a.score_ponderado) || 0);
      if (Math.abs(diffScore) > 0.001) return diffScore;
      const diffAder = (Number(b.nota_aderencia) || 0) - (Number(a.nota_aderencia) || 0);
      if (Math.abs(diffAder) > 0.001) return diffAder;
      return (Number(b.nota_chance_aprovacao) || 0) - (Number(a.nota_chance_aprovacao) || 0);
    });

    const top5 = ordenados.slice(0, 5);
    const top5PrazoDefinido = ordenados
      .filter(ed => calcularDiasRestantes(ed.prazo_submissao) !== null)
      .slice(0, 5);
    if (top5.length === 0) {
      exibirToast('Nenhum edital vigente encontrado no momento.', 'info');
      return;
    }

    const blocoPrazoDefinidoHtml = top5PrazoDefinido.length > 0
      ? `
        <section style="margin-top:24px; background:rgba(255,255,255,0.96); border:1px solid #CBD5E1; border-radius:12px; padding:16px 18px;">
          <h2 style="margin:0 0 10px; font-size:15.5px; color:#0B2545;">⏱️ Top ${top5PrazoDefinido.length} Vigentes com Prazo Definido</h2>
          <div style="display:grid; gap:8px;">
            ${top5PrazoDefinido.map((ed, i) => {
              const d = calcularDiasRestantes(ed.prazo_submissao);
              return `<div style="display:flex; justify-content:space-between; gap:10px; padding:8px 10px; background:#F8FAFC; border:1px solid #E2E8F0; border-radius:8px; font-size:13px;">
                <span><strong>${i + 1}.</strong> ${escapeHtml(ed.orgao)} — ${escapeHtml(ed.titulo)}</span>
                <span style="white-space:nowrap; font-weight:700; color:#0369A1;">Nota ${Number(ed.score_ponderado || 0).toFixed(1)} • ${escapeHtml(ed.prazo_submissao)} (${d}d)</span>
              </div>`;
            }).join('')}
          </div>
        </section>
      `
      : '';

    const mensagemChefe = montarMensagemChefeTop5(top5, vigentes.length);

    const cardsTop5Html = top5.map((ed, idx) => {
      const dias = calcularDiasRestantes(ed.prazo_submissao);
      const prazoTxt = formatarPrazoDidatico(ed.prazo_submissao, dias);
      const lab = obterLaboratorioCais(ed);
      const score = Number(ed.score_ponderado || 0).toFixed(1);
      const passosChecklist = obterChecklistPorOrgao(ed).slice(0, 3);
      const contrapartida = ed.contrapartida || 'Não exigida';
      const pontosFortes = [
        `Alta compatibilidade técnica com o CAIS (${ed.nota_aderencia || 0}/10) — núcleo indicado: ${lab}.`,
        ed.justificativa_cais || 'Forte aderência ao portfólio de PD&I do Instituto CAIS.',
        `Chance estimada de aprovação: ${ed.nota_chance_aprovacao || 0}/10 • Contrapartida: ${contrapartida}.`
      ];

      const tituloIndividual = String(ed.titulo || '').toLowerCase().startsWith(String(ed.orgao || '').toLowerCase())
        ? ed.titulo
        : `${ed.orgao} — ${ed.titulo}`;
      const textoIndividual = [
        `Olá! Segue o resumo do edital #${idx + 1} do nosso Mapa Top 5 CAIS:`,
        '',
        `• Edital: ${tituloIndividual}`,
        `• Compatibilidade CAIS: ${score}/10`,
        `• Recurso: ${ed.valor_financiado || 'Conforme edital'}`,
        `• Prazo: ${prazoTxt}`,
        `• Contrapartida: ${contrapartida}`,
        '',
        `Por que vale a pena: ${ed.justificativa_cais || 'Alta aderência ao Instituto CAIS.'}`,
        `Escopo sugerido: ${ed.ideia_projeto_cais || ed.resumo_objetivo || ''}`,
        `Parceiros sugeridos: ${ed.parceiros_sugeridos || 'UECE / Parceiros CAIS'}`,
        `Link oficial: ${ed.link || ''}`
      ].join('\n');

      return `
        <article class="card-top5">
          <div class="card-topo">
            <div class="card-topo-esq">
              <span class="pos-badge">${idx + 1}º lugar</span>
              <span class="orgao-badge">${escapeHtml(ed.orgao)}</span>
              <span class="lab-badge">${escapeHtml(lab)}</span>
            </div>
            <div class="nota-destaque">Nota ${score}<span>/10</span></div>
          </div>

          <h2 class="card-titulo">${escapeHtml(ed.titulo)}</h2>

          <div class="metricas-linha">
            <div class="metrica-item">
              <span class="metrica-label">Recurso disponível</span>
              <strong class="metrica-valor destaque-azul">${escapeHtml(ed.valor_financiado || 'Consultar edital')}</strong>
            </div>
            <div class="metrica-item">
              <span class="metrica-label">Prazo de submissão</span>
              <strong class="metrica-valor">${escapeHtml(prazoTxt)}</strong>
            </div>
            <div class="metrica-item">
              <span class="metrica-label">Investimento Próprio</span>
              <strong class="metrica-valor">${escapeHtml(contrapartida)}</strong>
            </div>
          </div>

          <div class="secao-card">
            <span class="secao-label">Resumo objetivo</span>
            <p>${escapeHtml(ed.resumo_objetivo || 'Chamada oficial de fomento à pesquisa e inovação.')}</p>
          </div>

          <div class="grade-dupla">
            <div class="box-suave box-verde">
              <span class="secao-label verde">Pontos fortes deste edital</span>
              <ul>
                ${pontosFortes.map(p => `<li>${escapeHtml(p)}</li>`).join('')}
              </ul>
            </div>

            <div class="box-suave box-azul">
              <span class="secao-label azul">Escopo sugerido para o CAIS</span>
              <p>${escapeHtml(ed.ideia_projeto_cais || 'Estruturar proposta aplicada com equipe de PD&I do CAIS.')}</p>
              <p class="parceiro-linha"><strong>Com quem articular:</strong> ${escapeHtml(ed.parceiros_sugeridos || 'UECE e parceiros do ecossistema CAIS.')}</p>
            </div>
          </div>

          <div class="box-suave box-passos">
            <span class="secao-label">Como submeter (primeiros passos práticos)</span>
            <ol>
              ${passosChecklist.map(st => `<li>${escapeHtml(st.texto)}</li>`).join('')}
            </ol>
          </div>

          <div class="card-rodape">
            <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
              <a href="${escapeHtml(ed.link || '#')}" target="_blank" rel="noopener noreferrer" class="btn-copiar-item" style="text-decoration:none; background:linear-gradient(135deg, #007BBC 0%, #186ADE 100%); color:#FFFFFF; border-color:rgba(0, 137, 226, 0.45);" title="Abrir a página oficial do órgão financiador">🌐 Página Oficial</a>
              <a href="${escapeHtml(obterLinkDiretoEdital(ed))}" target="_blank" rel="noopener noreferrer" class="btn-copiar-item" style="text-decoration:none;" title="Abrir este edital direto no painel Radar CAIS">🔗 Abrir no Radar CAIS</a>
            </div>
            <button type="button" class="btn-copiar-item" data-texto="${escapeHtml(textoIndividual)}">Copiar resumo</button>
          </div>
        </article>
      `;
    }).join('');

    const janelaMapa = window.open('', '_blank');
    if (!janelaMapa) {
      if (fundoModalComparador && conteudoComparadorModal) {
        if (tituloModalComparador) tituloModalComparador.textContent = '🗺️ Mapa Top 5 da Semana — CAIS';
        if (subtituloModalComparador) subtituloModalComparador.textContent = `${vigentes.length} oportunidades vigentes avaliadas em ${hojeBR}`;
        conteudoComparadorModal.innerHTML = `${cardsTop5Html}${blocoPrazoDefinidoHtml}`;
        fundoModalComparador.classList.add('aberto');
        exibirToast('Pop-up bloqueado: exibindo Mapa Top 5 diretamente na tela!', 'info');
      } else {
        exibirToast('Permita pop-ups no navegador para abrir a tela do Mapa Top 5.', 'error');
      }
      return;
    }

    janelaMapa.document.write(`
      <!DOCTYPE html>
      <html lang="pt-BR">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Mapa de Bolso CAIS — Top 5 Editais Prioritários (${hojeBR})</title>
        <style>
          * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          body {
            margin: 0;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
            background-color: #1B4366;
            background-image:
              radial-gradient(ellipse 85% 420px at 50% 0%, rgba(0, 137, 226, 0.16), transparent 72%),
              linear-gradient(180deg, #1B4366 0%, #23527A 52%, #1B4366 100%);
            background-attachment: fixed;
            color: #0F2C59;
            line-height: 1.58;
            padding: 0 0 52px 0;
            min-height: 100vh;
          }
          .container { max-width: 1000px; margin: 24px auto 0; padding: 0 20px; }
          .topo-pagina {
            position: sticky;
            top: 0;
            z-index: 200;
            width: 100%;
            background: linear-gradient(135deg, rgba(0, 108, 168, 0.96) 0%, rgba(0, 137, 226, 0.95) 52%, rgba(24, 106, 222, 0.94) 100%);
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
            color: #FFFFFF;
            border-bottom: 1px solid rgba(186, 230, 253, 0.48);
            box-shadow: 0 10px 28px rgba(10, 32, 56, 0.30), inset 0 1px 0 rgba(255, 255, 255, 0.22);
          }
          .topo-pagina-interno {
            max-width: 1260px;
            margin: 0 auto;
            padding: 15px 28px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 24px;
            flex-wrap: nowrap;
          }
          .topo-marca {
            display: flex;
            align-items: center;
            gap: 14px;
            flex: 1 1 auto;
            min-width: 0;
          }
          .topo-logo-icone {
            width: 42px;
            height: 42px;
            border-radius: 10px;
            background: rgba(255, 255, 255, 0.16);
            border: 1px solid rgba(224, 242, 254, 0.48);
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
            box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.22);
          }
          .eyebrow {
            font-size: 10.5px;
            font-weight: 800;
            text-transform: uppercase;
            letter-spacing: 0.08em;
            color: #FDE047;
            margin-bottom: 2px;
          }
          h1 { margin: 0; font-size: 20px; line-height: 1.25; color: #FFFFFF; letter-spacing: -0.01em; }
          .sub { margin: 3px 0 0 0; font-size: 13px; color: #E0F2FE; line-height: 1.4; }
          .acoes-topo { display: flex; align-items: center; gap: 8px; flex-wrap: nowrap; flex: 0 0 auto; }
          .btn {
            font-family: inherit;
            font-size: 12.5px;
            font-weight: 700;
            padding: 8px 13px;
            border-radius: 8px;
            cursor: pointer;
            border: 1px solid transparent;
            white-space: nowrap;
            transition: all 0.18s cubic-bezier(0.22, 1, 0.36, 1);
          }
          .btn-primario {
            background: linear-gradient(135deg, #007BBC 0%, #186ADE 100%);
            color: #FFFFFF;
            border-color: rgba(56, 189, 248, 0.45);
            box-shadow: 0 4px 12px rgba(0, 123, 188, 0.34);
          }
          .btn-primario:hover { filter: brightness(1.08); border-color: #7DD3FC; transform: translateY(-1px); }
          .btn-claro { background: rgba(255,255,255,0.12); color: #FFFFFF; border-color: rgba(224,242,254,0.35); }
          .btn-claro:hover { background: rgba(255,255,255,0.22); transform: translateY(-1px); }

          .box-mensagem-chefe {
            background: rgba(255, 255, 255, 0.94);
            backdrop-filter: blur(10px);
            -webkit-backdrop-filter: blur(10px);
            border: 1px solid rgba(255, 255, 255, 0.65);
            border-left: 5px solid #007BBC;
            border-radius: 12px;
            padding: 18px 22px;
            margin-bottom: 22px;
            box-shadow: 0 12px 28px -4px rgba(2, 24, 43, 0.32), 0 3px 8px rgba(2, 24, 43, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.92);
          }
          .topo-box-msg {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 12px;
            flex-wrap: wrap;
            margin-bottom: 10px;
          }
          .topo-box-msg h2 { margin: 0; font-size: 16px; color: #0B2545; }
          .dica-msg { font-size: 12.5px; color: #334155; font-weight: 500; margin: 2px 0 0 0; }
          .area-msg {
            width: 100%;
            min-height: 175px;
            font-family: inherit;
            font-size: 13.5px;
            font-weight: 500;
            line-height: 1.58;
            color: #090D16;
            background: rgba(248, 251, 255, 0.88);
            border: 1.5px solid rgba(100, 116, 139, 0.55);
            border-radius: 8px;
            padding: 12px 14px;
            resize: vertical;
          }
          .area-msg:focus { outline: none; border-color: #0284C7; background: #FFFFFF; }

          .card-top5 {
            background: rgba(255, 255, 255, 0.84);
            backdrop-filter: blur(10px);
            -webkit-backdrop-filter: blur(10px);
            border: 1px solid rgba(255, 255, 255, 0.56);
            border-top: 4px solid #0284C7;
            border-radius: 12px;
            padding: 20px 22px;
            margin-bottom: 18px;
            box-shadow: 0 12px 28px -4px rgba(4, 15, 30, 0.32), 0 3px 8px rgba(11, 37, 69, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.90);
            transition: transform 0.2s cubic-bezier(0.22, 1, 0.36, 1), background-color 0.2s ease, box-shadow 0.2s ease;
            page-break-inside: avoid;
            break-inside: avoid;
          }
          .card-top5:hover {
            background: rgba(255, 255, 255, 0.94);
            transform: translateY(-2px);
            box-shadow: 0 18px 38px -6px rgba(4, 15, 30, 0.42), 0 6px 14px rgba(11, 37, 69, 0.20);
          }
          .card-topo {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 10px;
            flex-wrap: wrap;
            margin-bottom: 10px;
          }
          .card-topo-esq { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }
          .pos-badge {
            background: #0B2545;
            color: #FFFFFF;
            font-size: 11.5px;
            font-weight: 700;
            padding: 4px 10px;
            border-radius: 999px;
          }
          .orgao-badge {
            background: #075985;
            color: #FFFFFF;
            font-size: 11.5px;
            font-weight: 700;
            padding: 4px 10px;
            border-radius: 6px;
          }
          .lab-badge {
            background: #E2E8F0;
            color: #0F172A;
            border: 1px solid #94A3B8;
            font-size: 11.5px;
            font-weight: 700;
            padding: 3px 9px;
            border-radius: 6px;
          }
          .nota-destaque {
            font-size: 15.5px;
            font-weight: 800;
            color: #FFFFFF;
            background: #047857;
            border: 1px solid #065F46;
            padding: 5px 12px;
            border-radius: 8px;
          }
          .nota-destaque span { font-size: 12px; font-weight: 600; color: #D1FAE5; }
          .card-titulo { margin: 0 0 14px 0; font-size: 17.5px; font-weight: 700; color: #090D16; line-height: 1.35; }

          .metricas-linha {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 10px;
            margin-bottom: 14px;
          }
          .metrica-item {
            background: #F1F5F9;
            border: 1px solid #94A3B8;
            border-radius: 8px;
            padding: 10px 12px;
            box-shadow: 0 2px 6px rgba(15, 23, 42, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.70);
          }
          .metrica-label {
            display: block;
            font-size: 11px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.03em;
            color: #334155;
            margin-bottom: 3px;
          }
          .metrica-valor { font-size: 13.5px; font-weight: 700; color: #090D16; }
          .destaque-azul { color: #075985; }

          .secao-card { margin-bottom: 14px; }
          .secao-card p { margin: 4px 0 0 0; font-size: 13.5px; font-weight: 500; color: #0F172A; }
          .secao-label {
            display: block;
            font-size: 11.5px;
            font-weight: 800;
            text-transform: uppercase;
            letter-spacing: 0.04em;
            color: #0B2545;
            margin-bottom: 6px;
          }
          .secao-label.verde { color: #065F46; }
          .secao-label.azul { color: #075985; }

          .grade-dupla {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 12px;
            margin-bottom: 12px;
          }
          .box-suave {
            border-radius: 8px;
            padding: 13px 15px;
            font-size: 13px;
            font-weight: 500;
            color: #0F172A;
            box-shadow: 0 3px 8px rgba(11, 37, 69, 0.08);
          }
          .box-verde { background: #ECFDF5; border: 1px solid #34D399; border-left: 4px solid #047857; }
          .box-azul { background: #F0F9FF; border: 1px solid #38BDF8; border-left: 4px solid #0284C7; }
          .box-passos { background: #F8FAFC; border: 1px solid #94A3B8; border-left: 4px solid #0B2545; margin-bottom: 14px; }
          .box-suave ul, .box-suave ol { margin: 0; padding-left: 18px; }
          .box-suave li { margin-bottom: 5px; }
          .box-suave p { margin: 0 0 8px 0; }
          .parceiro-linha { margin-bottom: 0 !important; font-size: 12.5px; color: #0F172A; }

          .card-rodape {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 10px;
            flex-wrap: wrap;
            padding-top: 12px;
            border-top: 1px solid #CBD5E1;
          }
          .link-oficial {
            font-size: 13px;
            font-weight: 700;
            color: #0369A1;
            text-decoration: none;
          }
          .link-oficial:hover { text-decoration: underline; }
          .btn-copiar-item {
            font-family: inherit;
            font-size: 12.5px;
            font-weight: 700;
            color: #0B2545;
            background: #FFFFFF;
            border: 1.5px solid #64748B;
            border-radius: 7px;
            padding: 7px 13px;
            cursor: pointer;
            transition: all 0.15s ease;
          }
          .btn-copiar-item:hover { background: #F1F5F9; border-color: #0B2545; }

          .aviso-copia {
            position: fixed;
            bottom: 20px;
            right: 20px;
            background: #065F46;
            color: #FFFFFF;
            font-size: 13px;
            font-weight: 600;
            padding: 10px 16px;
            border-radius: 8px;
            box-shadow: 0 6px 18px rgba(0,0,0,0.18);
            display: none;
          }

          @media (max-width: 1080px) {
            .topo-pagina-interno { flex-wrap: wrap; gap: 14px; }
            .acoes-topo { width: 100%; justify-content: flex-start; flex-wrap: wrap; }
          }
          @media (max-width: 720px) {
            .topo-pagina { position: static; }
            .topo-pagina-interno { padding: 14px 16px; gap: 12px; }
            .topo-pagina h1 { font-size: 18px; }
            .container { margin-top: 16px; padding: 0 14px; }
            .metricas-linha, .grade-dupla { grid-template-columns: 1fr; }
            .area-msg { font-size: 16px; }
          }

          /* ABA LATERAL SUTIL DE INTELIGÊNCIA (70 EDITAIS) + CARD NA TELA */
          .dock-inteligencia-mapa {
            position: fixed;
            right: 16px;
            top: 50%;
            transform: translateY(-50%);
            z-index: 250;
            display: flex;
            flex-direction: column;
            gap: 8px;
            background: rgba(11, 37, 69, 0.92);
            backdrop-filter: blur(10px);
            -webkit-backdrop-filter: blur(10px);
            border: 1px solid rgba(186, 230, 253, 0.38);
            border-radius: 14px;
            padding: 10px 8px;
            box-shadow: 0 18px 40px rgba(2, 8, 20, 0.48), 0 4px 12px rgba(4, 15, 30, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.14);
          }
          .dock-titulo-mini {
            font-size: 9.5px;
            font-weight: 800;
            text-transform: uppercase;
            letter-spacing: 0.06em;
            color: #93C5FD;
            text-align: center;
            padding-bottom: 6px;
            border-bottom: 1px solid rgba(186, 230, 253, 0.22);
            margin-bottom: 2px;
          }
          .btn-dock-inteligencia {
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            gap: 5px;
            width: 84px;
            padding: 10px 6px;
            border-radius: 10px;
            border: 1px solid transparent;
            background: transparent;
            color: #E0F2FE;
            font-family: inherit;
            font-size: 11px;
            font-weight: 600;
            line-height: 1.15;
            text-align: center;
            cursor: pointer;
            transition: background-color 150ms ease, border-color 150ms ease, color 150ms ease, transform 150ms ease, box-shadow 150ms ease;
          }
          .btn-dock-inteligencia svg {
            width: 22px;
            height: 22px;
            flex-shrink: 0;
          }
          .btn-dock-inteligencia:hover {
            background: rgba(255, 255, 255, 0.14);
            border-color: rgba(186, 230, 253, 0.42);
            color: #FFFFFF;
            transform: translateY(-1px);
            box-shadow: 0 4px 10px rgba(2, 8, 20, 0.28);
          }
          .btn-dock-inteligencia.ativo {
            background: #FFFFFF;
            border-color: #7DD3FC;
            color: #0B2545;
            font-weight: 700;
            box-shadow: 0 4px 12px rgba(2, 8, 20, 0.30);
          }
          .card-inteligencia-mapa {
            display: none;
            background: rgba(255, 255, 255, 0.96);
            border: 1.5px solid #38BDF8;
            border-radius: 12px;
            margin-bottom: 20px;
            box-shadow: 0 18px 42px rgba(2, 8, 20, 0.40), 0 4px 12px rgba(4, 15, 30, 0.20);
            overflow: hidden;
          }
          .card-inteligencia-mapa.aberto {
            display: block;
          }
          .topo-card-inteligencia {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 12px;
            padding: 13px 18px;
            background: linear-gradient(135deg, #0B2545 0%, #143A66 100%);
            color: #FFFFFF;
          }
          .topo-card-inteligencia h2 {
            margin: 0;
            font-size: 15.5px;
            font-weight: 700;
          }
          .topo-card-inteligencia p {
            margin: 2px 0 0;
            font-size: 12px;
            color: #BAE6FD;
          }
          .btn-fechar-inteligencia {
            background: rgba(255, 255, 255, 0.14);
            border: 1px solid rgba(255, 255, 255, 0.32);
            color: #FFFFFF;
            border-radius: 6px;
            padding: 6px 11px;
            font-family: inherit;
            font-size: 12px;
            font-weight: 700;
            cursor: pointer;
            white-space: nowrap;
          }
          .btn-fechar-inteligencia:hover {
            background: rgba(255, 255, 255, 0.26);
          }
          .corpo-card-inteligencia {
            padding: 16px 18px 18px;
          }
          .grade-selects-comp {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 10px;
            margin-bottom: 14px;
          }
          .select-inteligencia, .input-inteligencia {
            width: 100%;
            font-family: inherit;
            font-size: 12.5px;
            padding: 7px 10px;
            border: 1px solid #CBD5E1;
            border-radius: 6px;
            background: #FFFFFF;
            color: #0F172A;
          }
          .scroll-tabela-intel {
            width: 100%;
            overflow-x: auto;
            -webkit-overflow-scrolling: touch;
          }
          .tabela-inteligencia {
            width: 100%;
            min-width: 520px;
            border-collapse: collapse;
            font-size: 12.5px;
          }
          .tabela-inteligencia th, .tabela-inteligencia td {
            border: 1px solid #E2E8F0;
            padding: 8px 10px;
            text-align: left;
            vertical-align: top;
          }
          .tabela-inteligencia th {
            background: #F8FAFC;
            color: #334155;
            font-size: 11px;
            text-transform: uppercase;
            letter-spacing: 0.04em;
            font-weight: 700;
          }
          .grid-cards-inteligencia {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
            gap: 10px;
          }
          .mini-card-intel {
            background: #F8FAFC;
            border: 1px solid #CBD5E1;
            border-left: 3px solid #0284C7;
            border-radius: 8px;
            padding: 10px 12px;
          }
          .mini-card-intel h4 {
            margin: 0 0 4px;
            font-size: 13px;
            color: #0B2545;
          }
          .mini-card-intel p {
            margin: 0;
            font-size: 12px;
            color: #475569;
          }
          .barra-progresso-intel {
            height: 6px;
            background: #E2E8F0;
            border-radius: 99px;
            overflow: hidden;
            margin-top: 7px;
          }
          .barra-progresso-intel > div {
            height: 100%;
            background: #0284C7;
          }
          .chips-ancora-row {
            display: flex;
            flex-wrap: wrap;
            gap: 6px;
            margin-bottom: 10px;
          }
          .chip-ancora-btn {
            background: #F1F5F9;
            border: 1px solid #CBD5E1;
            color: #0F172A;
            border-radius: 6px;
            padding: 5px 10px;
            font-family: inherit;
            font-size: 11.5px;
            font-weight: 600;
            cursor: pointer;
          }
          .chip-ancora-btn.ativo, .chip-ancora-btn:hover {
            background: #0B2545;
            border-color: #0B2545;
            color: #FFFFFF;
          }
          .kpis-funil-roi {
            display: grid;
            grid-template-columns: repeat(3, minmax(0, 1fr));
            gap: 10px;
            margin-bottom: 12px;
          }
          .kpi-roi-item {
            background: #F8FAFC;
            border: 1px solid #CBD5E1;
            border-radius: 8px;
            padding: 9px 12px;
          }
          .kpi-roi-item span {
            display: block;
            font-size: 10.5px;
            text-transform: uppercase;
            color: #475569;
            font-weight: 700;
          }
          .kpi-roi-item strong {
            font-size: 18px;
            color: #0B2545;
          }
          @media (max-width: 1160px) {
            .dock-inteligencia-mapa {
              position: static;
              transform: none;
              flex-direction: row;
              flex-wrap: wrap;
              justify-content: center;
              margin-bottom: 14px;
            }
            .dock-titulo-mini {
              width: 100%;
              border-bottom: none;
              padding-bottom: 0;
            }
            .btn-dock-inteligencia {
              width: auto;
              flex-direction: row;
              padding: 6px 10px;
            }
            .grade-selects-comp, .kpis-funil-roi {
              grid-template-columns: 1fr;
            }
          }
          @media print {
            body { background: #FFFFFF; padding: 0; }
            .topo-pagina { position: static; border-radius: 10px; margin-bottom: 16px; box-shadow: none; }
            .acoes-topo, .box-mensagem-chefe, .btn-copiar-item, .dock-inteligencia-mapa, .card-inteligencia-mapa { display: none !important; }
            .card-top5 { box-shadow: none; border-color: #CBD5E1; }
          }
        </style>
      </head>
      <body>
        <header class="topo-pagina">
          <div class="topo-pagina-interno">
            <div class="topo-marca">
              <div class="topo-logo-icone" aria-hidden="true">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
                  <circle cx="12" cy="12" r="9" stroke="#E0F2FE" stroke-width="1.8" />
                  <circle cx="12" cy="12" r="5" stroke="#BAE6FD" stroke-width="1.5" stroke-dasharray="3 2" />
                  <circle cx="12" cy="12" r="2" fill="#FFFFFF" />
                  <path d="M12 3v3M21 12h-3M12 21v-3M3 12h3" stroke="#E0F2FE" stroke-width="1.5" stroke-linecap="round" />
                </svg>
              </div>
              <div>
                <div class="eyebrow">Mapa de Bolso • Radar CAIS (${hojeBR})</div>
                <h1>Top 5 Editais Prioritários — Instituto CAIS</h1>
                <p class="sub">
                  ${vigentes.length} vigentes hoje (de ${editais.length} monitorados) com maior aderência para decisão da diretoria.
                </p>
              </div>
            </div>
            <div class="acoes-topo">
              <button type="button" class="btn btn-claro" id="btnVoltarHomeSecundaria" style="display:inline-flex;align-items:center;gap:6px;" title="Voltar para a tela principal do Radar CAIS"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg><span>Voltar</span></button>
              <button type="button" class="btn btn-primario" id="btnCopiarChefeTopo">Copiar p/ Chefe</button>
              <button type="button" class="btn btn-claro" id="btnCopiarTop5Telegram">✈️ Telegram</button>
              <button type="button" class="btn btn-claro" id="btnImprimirMapa">Salvar PDF</button>
            </div>
          </div>
        </header>
        <div class="container">

          <aside class="dock-inteligencia-mapa" id="dockInteligenciaMapa" aria-label="Ferramentas estratégicas da base de 70 editais">
            <div class="dock-titulo-mini">Base (${editais.length})</div>
            <button type="button" class="btn-dock-inteligencia" data-ferramenta="preditivo" title="Calendário Preditivo das próximas edições cíclicas">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>
              <span>Preditivo</span>
            </button>
            <button type="button" class="btn-dock-inteligencia" data-ferramenta="comparador" title="Comparar 2 a 3 editais lado a lado">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z"/><path d="M7 21h10"/><path d="M12 3v18"/><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2"/></svg>
              <span>Comparar</span>
            </button>
            <button type="button" class="btn-dock-inteligencia" data-ferramenta="raiox" title="Raio-X de oportunidades por Núcleo / Laboratório CAIS">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 3h6"/><path d="M10 3v6l-4.5 9A2 2 0 0 0 7.3 21h9.4a2 2 0 0 0 1.8-3L14 9V3"/></svg>
              <span>Raio-X Labs</span>
            </button>
            <button type="button" class="btn-dock-inteligencia" data-ferramenta="match" title="Match Reverso: Projetos-Âncora do CAIS para Editais">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/></svg>
              <span>Match CAIS</span>
            </button>
            <button type="button" class="btn-dock-inteligencia" data-ferramenta="roi" title="Registrar desfecho e calcular ROI do Funil de Submissão">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="m19 9-5 5-4-4-3 3"/></svg>
              <span>Funil &amp; ROI</span>
            </button>
          </aside>

          <section class="card-inteligencia-mapa" id="cardInteligenciaMapa" aria-live="polite">
            <div class="topo-card-inteligencia">
              <div>
                <h2 id="tituloCardInteligencia">Inteligência da Base (${editais.length} Editais)</h2>
                <p id="subCardInteligencia">Selecione uma ferramenta na aba lateral.</p>
              </div>
              <button type="button" class="btn-fechar-inteligencia" id="btnFecharCardInteligencia">✕ Fechar</button>
            </div>
            <div class="corpo-card-inteligencia" id="corpoCardInteligencia"></div>
          </section>

          <section class="box-mensagem-chefe">
            <div class="topo-box-msg">
              <div>
                <h2>Mensagem pronta para enviar ao seu gestor</h2>
                <p class="dica-msg">Texto direto, respeitoso e objetivo — você pode ajustar antes de copiar para WhatsApp, Teams ou E-mail.</p>
              </div>
              <button type="button" class="btn btn-primario" id="btnCopiarChefeBox">Copiar Mensagem</button>
            </div>
            <textarea id="textoMensagemChefe" class="area-msg">${escapeHtml(mensagemChefe)}</textarea>
          </section>

          <section>
            ${cardsTop5Html}
          </section>
          ${blocoPrazoDefinidoHtml}
        </div>

        <div id="avisoCopia" class="aviso-copia">Copiado para a área de transferência!</div>
      </body>
      </html>
    `);
    janelaMapa.document.close();

    // Vincula eventos diretamente a partir do app.js (100% compatível com CSP estrita script-src 'self')
    const mostrarAvisoMapa = (rotulo) => {
      const el = janelaMapa.document.querySelector('#avisoCopia');
      if (!el) return;
      el.textContent = rotulo || 'Copiado!';
      el.style.display = 'block';
      clearTimeout(janelaMapa._tAviso);
      janelaMapa._tAviso = janelaMapa.setTimeout(() => { el.style.display = 'none'; }, 2800);
    };
    const copiarNoMapa = (texto, rotulo) => {
      const fallbackMapa = () => {
        try {
          const ta = janelaMapa.document.createElement('textarea');
          ta.value = texto;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          janelaMapa.document.body.appendChild(ta);
          ta.select();
          janelaMapa.document.execCommand('copy');
          ta.remove();
          mostrarAvisoMapa(rotulo);
        } catch (e) { }
      };
      if (janelaMapa.navigator && janelaMapa.navigator.clipboard && janelaMapa.navigator.clipboard.writeText) {
        janelaMapa.navigator.clipboard.writeText(texto).then(() => mostrarAvisoMapa(rotulo)).catch(fallbackMapa);
      } else {
        fallbackMapa();
      }
    };
    const acionarCopiaChefe = () => {
      const taMsg = janelaMapa.document.querySelector('#textoMensagemChefe');
      const txt = taMsg ? taMsg.value.trim() : mensagemChefe;
      copiarNoMapa(txt, 'Mensagem pronta para o gestor copiada!');
    };
    const btnTopoMapa = janelaMapa.document.querySelector('#btnCopiarChefeTopo');
    const btnBoxMapa = janelaMapa.document.querySelector('#btnCopiarChefeBox');
    const btnCopiarTop5Tg = janelaMapa.document.querySelector('#btnCopiarTop5Telegram');
    if (btnCopiarTop5Tg) {
      btnCopiarTop5Tg.addEventListener('click', () => {
        const resumoTg = [
          `*📌 RADAR CAIS — TOP 5 OPORTUNIDADES (${hojeBR})*`,
          '',
          ...top5.map((ed, idx) => {
            const nota = Number(ed.score_ponderado || 0).toFixed(1);
            return [
              `*${idx + 1}. ${ed.orgao || 'Órgão'}* (Nota ${nota}/10)`,
              `📄 ${ed.titulo || ''}`,
              `💰 ${ed.valor_financiado || 'Consultar'} • 📅 ${ed.prazo_submissao || 'Consultar'}`,
              `🔗 ${ed.link || ''}`,
            ].join('\n');
          }),
        ].join('\n\n');
        copiarNoMapa(resumoTg, 'Top 5 formatado para Telegram copiado!');
      });
    }

    const btnPrintMapa = janelaMapa.document.querySelector('#btnImprimirMapa');
    if (btnTopoMapa) btnTopoMapa.addEventListener('click', acionarCopiaChefe);
    if (btnBoxMapa) btnBoxMapa.addEventListener('click', acionarCopiaChefe);
    if (btnPrintMapa) btnPrintMapa.addEventListener('click', () => janelaMapa.print());
    janelaMapa.document.querySelectorAll('.btn-copiar-item').forEach(btn => {
      const txtItem = btn.getAttribute('data-texto');
      if (txtItem) {
        btn.addEventListener('click', () => copiarNoMapa(txtItem, 'Resumo do edital copiado!'));
      }
    });
    vincularBotaoVoltarHome(janelaMapa);

    // Vincula a Aba Lateral Sutil de Inteligência (5 ferramentas sobre os 70 editais)
    const dockEl = janelaMapa.document.querySelector('#dockInteligenciaMapa');
    const cardIntelEl = janelaMapa.document.querySelector('#cardInteligenciaMapa');
    const tituloIntelEl = janelaMapa.document.querySelector('#tituloCardInteligencia');
    const subIntelEl = janelaMapa.document.querySelector('#subCardInteligencia');
    const corpoIntelEl = janelaMapa.document.querySelector('#corpoCardInteligencia');
    const btnFecharIntelEl = janelaMapa.document.querySelector('#btnFecharCardInteligencia');
    let ferramentaAtiva = '';

    const fecharCardInteligencia = () => {
      ferramentaAtiva = '';
      if (cardIntelEl) cardIntelEl.classList.remove('aberto');
      if (dockEl) dockEl.querySelectorAll('.btn-dock-inteligencia').forEach(b => b.classList.remove('ativo'));
    };
    if (btnFecharIntelEl) btnFecharIntelEl.addEventListener('click', fecharCardInteligencia);

    const renderizarFerramentaMapa = (tipo) => {
      if (!cardIntelEl || !corpoIntelEl) return;
      if (ferramentaAtiva === tipo && cardIntelEl.classList.contains('aberto')) {
        fecharCardInteligencia();
        return;
      }
      ferramentaAtiva = tipo;
      cardIntelEl.classList.add('aberto');
      if (dockEl) {
        dockEl.querySelectorAll('.btn-dock-inteligencia').forEach(b => {
          b.classList.toggle('ativo', b.getAttribute('data-ferramenta') === tipo);
        });
      }

      if (tipo === 'preditivo') {
        if (tituloIntelEl) tituloIntelEl.textContent = 'Calendário Preditivo — Próximas Edições Cíclicas';
        const encerrados = editais.filter(e => {
          const d = calcularDiasRestantes(e.prazo_submissao);
          const dec = (e.decisao_recomendada || '').toUpperCase();
          return (d !== null && d < 0) || dec.includes('ENCERRADO');
        });
        if (subIntelEl) subIntelEl.textContent = `Projeção anual baseada nos ${encerrados.length} editais históricos encerrados para articulação antecipada.`;
        const hoje = new Date();
        hoje.setHours(0, 0, 0, 0);
        const previsoes = encerrados.map(e => {
          const m = String(e.prazo_submissao || '').match(/(\d{2})\/(\d{2})\/(\d{4})/);
          if (!m) return null;
          const prev = new Date(parseInt(m[3], 10) + 1, parseInt(m[2], 10) - 1, parseInt(m[1], 10));
          const diasAte = Math.ceil((prev - hoje) / 86400000);
          return { ed: e, prev, diasAte };
        }).filter(Boolean).sort((a, b) => a.diasAte - b.diasAte).slice(0, 12);

        corpoIntelEl.innerHTML = previsoes.length === 0
          ? '<p>Nenhum edital histórico com data fechada disponível para projeção.</p>'
          : `<div class="scroll-tabela-intel"><table class="tabela-inteligencia">
              <thead><tr><th>Órgão</th><th>Edital Histórico (Base)</th><th>Previsão Próx. Janela</th><th>Nota CAIS</th></tr></thead>
              <tbody>
                ${previsoes.map(p => {
            const dataPrev = `${String(p.prev.getDate()).padStart(2, '0')}/${String(p.prev.getMonth() + 1).padStart(2, '0')}/${p.prev.getFullYear()}`;
            const tagJanela = p.diasAte <= 90 ? 'Em breve (<= 90d)' : (p.diasAte <= 180 ? 'Médio prazo' : 'Planejamento');
            return `<tr>
                    <td><strong>${escapeHtml(p.ed.orgao)}</strong></td>
                    <td>${escapeHtml(truncarTexto(p.ed.titulo, 72))}</td>
                    <td><strong>${dataPrev}</strong> <span style="color:#0369A1;">(${tagJanela})</span></td>
                    <td><strong>${Number(p.ed.score_ponderado || 0).toFixed(1)}/10</strong></td>
                  </tr>`;
          }).join('')}
              </tbody>
            </table></div>`;
      } else if (tipo === 'comparador') {
        if (tituloIntelEl) tituloIntelEl.textContent = 'Comparador Lado a Lado (Decisão Go / No-Go)';
        if (subIntelEl) subIntelEl.textContent = `Compare até 3 dos ${vigentes.length} editais vigentes para decidir onde focar a equipe.`;
        const optsHtml = ordenados.map((e, i) => `<option value="${escapeHtml(e.id_edital)}">${i + 1}. [${escapeHtml(e.orgao)}] ${escapeHtml(truncarTexto(e.titulo, 52))} (${Number(e.score_ponderado || 0).toFixed(1)})</option>`).join('');
        corpoIntelEl.innerHTML = `
          <div class="grade-selects-comp">
            <select class="select-inteligencia" id="compSel0">${optsHtml}</select>
            <select class="select-inteligencia" id="compSel1">${optsHtml}</select>
            <select class="select-inteligencia" id="compSel2">${optsHtml}</select>
          </div>
          <div id="tabelaComparacaoWrap"></div>
        `;
        const s0 = corpoIntelEl.querySelector('#compSel0');
        const s1 = corpoIntelEl.querySelector('#compSel1');
        const s2 = corpoIntelEl.querySelector('#compSel2');
        if (s0 && ordenados[0]) s0.value = ordenados[0].id_edital;
        if (s1 && ordenados[1]) s1.value = ordenados[1].id_edital;
        if (s2 && ordenados[2]) s2.value = ordenados[2].id_edital;
        const atualizarComp = () => {
          const selecionados = [s0?.value, s1?.value, s2?.value]
            .map(id => ordenados.find(x => x.id_edital === id))
            .filter(Boolean);
          const wrap = corpoIntelEl.querySelector('#tabelaComparacaoWrap');
          if (!wrap || selecionados.length === 0) return;
          wrap.innerHTML = `
            <div class="scroll-tabela-intel"><table class="tabela-inteligencia">
              <thead><tr><th>Critério</th>${selecionados.map(s => `<th>${escapeHtml(s.orgao)} — Nota ${Number(s.score_ponderado || 0).toFixed(1)}</th>`).join('')}</tr></thead>
              <tbody>
                <tr><td><strong>Título</strong></td>${selecionados.map(s => `<td>${escapeHtml(s.titulo)}</td>`).join('')}</tr>
                <tr><td><strong>Recurso / Teto</strong></td>${selecionados.map(s => `<td><strong style="color:#075985;">${escapeHtml(s.valor_financiado || 'Consultar')}</strong></td>`).join('')}</tr>
                <tr><td><strong>Prazo Final</strong></td>${selecionados.map(s => `<td>${escapeHtml(s.prazo_submissao || 'Consultar')}</td>`).join('')}</tr>
                <tr><td><strong>Investimento Próprio</strong></td>${selecionados.map(s => `<td>${escapeHtml(s.contrapartida || '—')}</td>`).join('')}</tr>
                <tr><td><strong>Núcleo CAIS</strong></td>${selecionados.map(s => `<td>${escapeHtml(obterLaboratorioCais(s))}</td>`).join('')}</tr>
                <tr><td><strong>Parceiros</strong></td>${selecionados.map(s => `<td>${escapeHtml(s.parceiros_sugeridos || 'UECE / Parceiros CAIS')}</td>`).join('')}</tr>
              </tbody>
            </table></div>`;
        };
        [s0, s1, s2].forEach(sel => sel && sel.addEventListener('change', atualizarComp));
        atualizarComp();
      } else if (tipo === 'raiox') {
        if (tituloIntelEl) tituloIntelEl.textContent = 'Raio-X de Oportunidades por Núcleo / Laboratório CAIS';
        if (subIntelEl) subIntelEl.textContent = `Distribuição dos ${editais.length} editais (${vigentes.length} vigentes) entre os núcleos técnicos do Instituto CAIS.`;
        const mapaLabs = {};
        editais.forEach(e => {
          const lab = obterLaboratorioCais(e);
          if (!mapaLabs[lab]) mapaLabs[lab] = { total: 0, vig: 0, go: 0, crit: 0, somaScore: 0 };
          mapaLabs[lab].total += 1;
          mapaLabs[lab].somaScore += Number(e.score_ponderado || 0);
          const d = calcularDiasRestantes(e.prazo_submissao);
          const dec = (e.decisao_recomendada || '').toUpperCase();
          const enc = (d !== null && d < 0) || dec.includes('ENCERRADO');
          if (!enc) {
            mapaLabs[lab].vig += 1;
            if (dec.includes('GO') && !dec.includes('NO-GO')) mapaLabs[lab].go += 1;
            if (d !== null && d >= 0 && d <= 7) mapaLabs[lab].crit += 1;
          }
        });
        const labsOrd = Object.entries(mapaLabs).sort((a, b) => b[1].vig - a[1].vig);
        const maxVig = Math.max(1, ...labsOrd.map(([, v]) => v.vig));
        corpoIntelEl.innerHTML = `<div class="grid-cards-inteligencia">
          ${labsOrd.map(([nome, st]) => {
          const pct = Math.round((st.vig / maxVig) * 100);
          const media = (st.somaScore / Math.max(1, st.total)).toFixed(1);
          return `<div class="mini-card-intel">
              <h4>${escapeHtml(nome)}</h4>
              <p><strong>${st.vig} vigentes</strong> (${st.go} GO! • ${st.crit} críticos) | ${st.total} na base • Média ${media}/10</p>
              <div class="barra-progresso-intel"><div style="width:${pct}%"></div></div>
            </div>`;
        }).join('')}
        </div>`;
      } else if (tipo === 'match') {
        if (tituloIntelEl) tituloIntelEl.textContent = 'Match Reverso — Projetos-Âncora do CAIS para Editais';
        if (subIntelEl) subIntelEl.textContent = 'Escolha um projeto-âncora ou descreva uma linha de pesquisa para encontrar editais compatíveis na base completa.';
        const ancoras = [
          { nome: 'IA Aplicada & Agentes', query: 'inteligencia artificial ciencia de dados agentes llm software' },
          { nome: 'Semicondutores & Embarcados', query: 'semicondutores chips embarcados iot microeletronica hardware' },
          { nome: 'Nuvem & Cibersegurança', query: 'nuvem cloud ciberseguranca redes govtech software publico' },
          { nome: 'Energia & Clima', query: 'hidrogenio verde transicao energetica clima baixo carbono descarbonizacao' }
        ];
        corpoIntelEl.innerHTML = `
          <div class="chips-ancora-row">
            ${ancoras.map((a, idx) => `<button type="button" class="chip-ancora-btn ${idx === 0 ? 'ativo' : ''}" data-q="${escapeHtml(a.query)}" aria-label="Filtrar por ${escapeHtml(a.nome || 'área')}">${escapeHtml(a.nome || 'Área CAIS')}</button>`).join('')}
          </div>
          <input type="text" class="input-inteligencia" id="inputMatchReverso" value="${escapeHtml(ancoras[0].query)}" placeholder="Ou digite seu projeto-âncora (ex: visão computacional para saúde sem contrapartida)...">
          <div id="listaMatchReverso" style="margin-top:12px;"></div>
        `;
        const inputMatch = corpoIntelEl.querySelector('#inputMatchReverso');
        const listaMatch = corpoIntelEl.querySelector('#listaMatchReverso');
        const executarMatch = (q) => {
          const termos = String(q || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').split(/[^a-z0-9]+/).filter(t => t.length >= 2);
          const ranqueados = vigentes.map(e => {
            const doc = `${e.titulo || ''} ${e.resumo_objetivo || ''} ${e.justificativa_cais || ''} ${e.ideia_projeto_cais || ''} ${obterLaboratorioCais(e)}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
            const hits = termos.reduce((acc, t) => acc + (doc.includes(t) ? 1 : 0), 0);
            const scoreMatch = hits * 10 + Number(e.score_ponderado || 0);
            return { ed: e, hits, scoreMatch };
          }).sort((a, b) => b.scoreMatch - a.scoreMatch).slice(0, 6);
          if (!listaMatch) return;
          listaMatch.innerHTML = `<div class="grid-cards-inteligencia">
            ${ranqueados.map(r => `<div class="mini-card-intel">
              <h4>[${escapeHtml(r.ed.orgao)}] ${escapeHtml(truncarTexto(r.ed.titulo, 64))}</h4>
              <p>Nota CAIS: <strong>${Number(r.ed.score_ponderado || 0).toFixed(1)}/10</strong> • Prazo: ${escapeHtml(r.ed.prazo_submissao || 'Consultar')} • ${r.hits} termos alinhados</p>
            </div>`).join('')}
          </div>`;
        };
        corpoIntelEl.querySelectorAll('.chip-ancora-btn').forEach(btn => {
          btn.addEventListener('click', () => {
            corpoIntelEl.querySelectorAll('.chip-ancora-btn').forEach(x => x.classList.remove('ativo'));
            btn.classList.add('ativo');
            const q = btn.getAttribute('data-q') || '';
            if (inputMatch) inputMatch.value = q;
            executarMatch(q);
          });
        });
        if (inputMatch) inputMatch.addEventListener('input', () => executarMatch(inputMatch.value));
        executarMatch(ancoras[0].query);
      } else if (tipo === 'roi') {
        if (tituloIntelEl) tituloIntelEl.textContent = 'Funil & ROI — Desfecho de Submissões CAIS';
        if (subIntelEl) subIntelEl.textContent = 'Registre o desfecho real (Submetido, Aprovado, Não Aprovado) e o valor captado para acompanhar o retorno do Radar.';
        const listaBase = ordenados.slice(0, 10);
        const renderRoi = () => {
          let submetidos = 0;
          let aprovados = 0;
          let naoAprovados = 0;
          let valorCaptado = 0;
          editais.forEach(e => {
            const g = obterGestaoEdital(e.id_edital);
            if (g.etapa === 'submetido' || g.desfecho === 'aprovado' || g.desfecho === 'nao_aprovado') submetidos += 1;
            if (g.desfecho === 'aprovado') {
              aprovados += 1;
              valorCaptado += Number(g.valorCaptado || 0);
            } else if (g.desfecho === 'nao_aprovado') {
              naoAprovados += 1;
            }
          });
          const taxa = (aprovados + naoAprovados) > 0 ? `${Math.round((aprovados / (aprovados + naoAprovados)) * 100)}%` : '—';
          corpoIntelEl.innerHTML = `
            <div class="kpis-funil-roi">
              <div class="kpi-roi-item"><span>Submetidos / Avaliados</span><strong>${submetidos}</strong></div>
              <div class="kpi-roi-item"><span>Taxa de Aprovação</span><strong>${taxa} (${aprovados} aprov.)</strong></div>
              <div class="kpi-roi-item"><span>Valor Captado (R$)</span><strong>R$ ${valorCaptado.toLocaleString('pt-BR')}</strong></div>
            </div>
            <div class="scroll-tabela-intel"><table class="tabela-inteligencia">
              <thead><tr><th>Edital Prioritário</th><th>Desfecho CAIS</th><th>Valor Captado (R$)</th></tr></thead>
              <tbody>
                ${listaBase.map(e => {
            const g = obterGestaoEdital(e.id_edital);
            return `<tr>
                    <td><strong>[${escapeHtml(e.orgao)}]</strong> ${escapeHtml(truncarTexto(e.titulo, 58))}</td>
                    <td>
                      <select class="select-inteligencia sel-desfecho-roi" data-id="${escapeHtml(e.id_edital)}">
                        <option value="" ${!g.desfecho ? 'selected' : ''}>Em andamento</option>
                        <option value="aprovado" ${g.desfecho === 'aprovado' ? 'selected' : ''}>Aprovado</option>
                        <option value="espera" ${g.desfecho === 'espera' ? 'selected' : ''}>Lista de Espera</option>
                        <option value="nao_aprovado" ${g.desfecho === 'nao_aprovado' ? 'selected' : ''}>Não Aprovado</option>
                      </select>
                    </td>
                    <td><input type="number" min="0" step="1000" class="input-inteligencia inp-valor-roi" data-id="${escapeHtml(e.id_edital)}" value="${Number(g.valorCaptado || 0)}" placeholder="0"></td>
                  </tr>`;
          }).join('')}
              </tbody>
            </table></div>`;
          corpoIntelEl.querySelectorAll('.sel-desfecho-roi').forEach(sel => {
            sel.addEventListener('change', () => {
              atualizarGestaoEdital(sel.getAttribute('data-id'), { desfecho: sel.value });
              renderRoi();
              mostrarAvisoMapa('Desfecho atualizado no Funil CAIS!');
            });
          });
          corpoIntelEl.querySelectorAll('.inp-valor-roi').forEach(inp => {
            inp.addEventListener('change', () => {
              atualizarGestaoEdital(inp.getAttribute('data-id'), { valorCaptado: Number(inp.value || 0) });
              renderRoi();
              mostrarAvisoMapa('Valor captado salvo!');
            });
          });
        };
        renderRoi();
      }
      cardIntelEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    if (dockEl) {
      dockEl.querySelectorAll('.btn-dock-inteligencia').forEach(btn => {
        btn.addEventListener('click', () => {
          renderizarFerramentaMapa(btn.getAttribute('data-ferramenta'));
        });
      });
    }
  }

  function vincularBotaoVoltarHome(janelaFilha) {
    if (!janelaFilha || !janelaFilha.document) return;
    const urlHome = window.location.protocol.startsWith('http')
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://jaimeabreu2.github.io/radar-cais/';
    const voltarParaHome = (ev) => {
      if (ev) ev.preventDefault();
      try {
        if (janelaFilha.opener && !janelaFilha.opener.closed) {
          janelaFilha.opener.focus();
          janelaFilha.close();
        }
      } catch (_) { }
      setTimeout(() => {
        try {
          if (!janelaFilha.closed) janelaFilha.location.href = urlHome;
        } catch (_) { }
      }, 80);
    };
    const btnVoltar = janelaFilha.document.querySelector('#btnVoltarHomeSecundaria');
    if (btnVoltar) btnVoltar.addEventListener('click', voltarParaHome);
    const logoHomeSec = janelaFilha.document.querySelector('#btnLogoHomeSecundaria');
    if (logoHomeSec) {
      logoHomeSec.addEventListener('click', voltarParaHome);
      logoHomeSec.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          voltarParaHome(e);
        }
      });
    }
  }

  function renderizarPopoverNoticias() {
    const listaEl = document.getElementById('listaPopoverNoticias');
    const popoverEl = document.getElementById('popoverNoticias');
    const btnSino = document.getElementById('btnAbrirNoticias');
    const btnAbaAlertas = document.getElementById('btnAbaNotifAlertas');
    const btnAbaNoticias = document.getElementById('btnAbaNotifNoticias');
    const btnMarcar = document.getElementById('btnMarcarAlertasLidos');
    if (!listaEl) return;

    const alertas = gerarAlertasRadar();
    const lidos = obterAlertasLidosSet();

    if (btnAbaAlertas) {
      btnAbaAlertas.textContent = `Alertas & Novos (${alertas.length})`;
      btnAbaAlertas.classList.toggle('ativa', abaAtivaNotificacoes === 'alertas');
      btnAbaAlertas.setAttribute('aria-selected', abaAtivaNotificacoes === 'alertas' ? 'true' : 'false');
      btnAbaAlertas.onclick = () => {
        abaAtivaNotificacoes = 'alertas';
        renderizarPopoverNoticias();
      };
    }
    if (btnAbaNoticias) {
      btnAbaNoticias.textContent = `Notícias (${noticiasFomento.length})`;
      btnAbaNoticias.classList.toggle('ativa', abaAtivaNotificacoes === 'noticias');
      btnAbaNoticias.setAttribute('aria-selected', abaAtivaNotificacoes === 'noticias' ? 'true' : 'false');
      btnAbaNoticias.onclick = () => {
        abaAtivaNotificacoes = 'noticias';
        renderizarPopoverNoticias();
      };
    }
    if (btnMarcar) {
      btnMarcar.style.display = abaAtivaNotificacoes === 'alertas' ? 'inline-flex' : 'none';
      btnMarcar.onclick = () => {
        try {
          const chaves = alertas.map(a => a.chave);
          localStorage.setItem(CHAVE_NOTIF_LIDAS, JSON.stringify(chaves));
        } catch (_) {}
        atualizarContadorSinoAlertas();
        renderizarPopoverNoticias();
      };
    }

    if (abaAtivaNotificacoes === 'alertas') {
      if (alertas.length === 0) {
        listaEl.innerHTML = '<div style="padding:16px;text-align:center;font-size:12.5px;color:#475569;">Nenhum edital novo ou com prazo crítico nos últimos 7 dias.</div>';
        return;
      }
      listaEl.innerHTML = alertas.map((item, idx) => {
        const ed = item.edital;
        const badgeTipo = item.isUrgente
          ? `<span class="badge-notif-tipo badge-notif-urgente">${item.diasRestantes === 0 ? 'Vence hoje' : `Prazo ${item.diasRestantes}d`}</span>`
          : `<span class="badge-notif-tipo badge-notif-novo">Novo</span>`;
        const naoLidoMarca = !lidos.has(item.chave) ? ' •' : '';
        return `
          <button type="button" class="item-popover-noticia item-popover-alerta" data-alerta-idx="${idx}">
            <div class="meta-item-popover">
              <span>${badgeTipo}<span class="orgao-item-popover">${escapeHtml(ed.orgao || 'Fomento')}</span>${naoLidoMarca}</span>
              <span>Nota ${Number(ed.score_ponderado || 0).toFixed(1)}</span>
            </div>
            <div class="titulo-item-popover">${escapeHtml(ed.titulo || '')}</div>
          </button>
        `;
      }).join('');

      listaEl.querySelectorAll('.item-popover-alerta').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = parseInt(btn.getAttribute('data-alerta-idx') || '-1', 10);
          const item = alertas[idx];
          if (!item) return;
          try {
            lidos.add(item.chave);
            localStorage.setItem(CHAVE_NOTIF_LIDAS, JSON.stringify(Array.from(lidos)));
          } catch (_) {}
          atualizarContadorSinoAlertas();
          if (popoverEl) popoverEl.style.display = 'none';
          if (btnSino) btnSino.setAttribute('aria-expanded', 'false');
          abrirModal(item.edital);
        });
      });
      return;
    }

    if (!noticiasFomento || noticiasFomento.length === 0) {
      listaEl.innerHTML = '<div style="padding:16px;text-align:center;font-size:12.5px;color:#475569;">Nenhuma notícia recente registrada.</div>';
      return;
    }
    listaEl.innerHTML = noticiasFomento.map((n, idx) => {
      const tit = String(n.titulo || '').trim();
      const resBruto = String(n.resumo || '').trim();
      const resCurto = (resBruto && resBruto.toLowerCase() !== tit.toLowerCase())
        ? resBruto
        : `Novidade publicada por ${n.orgao || 'Fomento PD&I'}. Clique para ver os detalhes.`;
      return `
      <button type="button" class="item-popover-noticia" data-idx="${idx}">
        <div class="meta-item-popover">
          <span class="orgao-item-popover">${escapeHtml(n.orgao || 'Fomento PD&I')}</span>
          <span>•</span>
          <span>${escapeHtml(n.data || '')}</span>
        </div>
        <div class="titulo-item-popover">${escapeHtml(tit)}</div>
        <div class="resumo-item-popover">${escapeHtml(resCurto)}</div>
      </button>`;
    }).join('');
    listaEl.querySelectorAll('.item-popover-noticia[data-idx]').forEach(btn => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.getAttribute('data-idx') || '-1', 10);
        if (popoverEl) popoverEl.style.display = 'none';
        if (btnSino) btnSino.setAttribute('aria-expanded', 'false');
        abrirModalNoticia(idx);
      });
    });
  }

  function abrirModalNoticia(indice = 0) {
    const item = noticiasFomento[indice];
    const fundo = document.getElementById('fundoModalNoticia');
    const tituloEl = document.getElementById('tituloModalNoticia');
    const subEl = document.getElementById('subtituloModalNoticia');
    const bodyEl = document.getElementById('conteudoNoticiaModal');
    const btnFechar = document.getElementById('btnFecharNoticiaModal');

    if (!item || !fundo || !tituloEl || !bodyEl) {
      abrirTelaNoticias(indice);
      return;
    }

    const orgao = escapeHtml(item.orgao || 'Fomento PD&I');
    const dataTxt = escapeHtml(item.data || obterDataHojeBR());
    const tit = String(item.titulo || '').trim();
    const res = String(item.resumo || tit).trim();
    const urlSeg = sanitizarUrlSegura(item.link || '');

    if (subEl) subEl.innerHTML = `${orgao} &bull; ${dataTxt}`;
    tituloEl.textContent = tit;
    bodyEl.innerHTML = `
      <div class="card-noticia-modal">
        <p class="resumo-noticia-modal">${escapeHtml(res)}</p>
        <div class="acoes-noticia-modal">
          ${urlSeg ? `<a href="${escapeHtml(urlSeg)}" target="_blank" rel="noopener noreferrer" class="btn-noticia-primario">Acessar novidade na fonte ↗</a>` : '<span></span>'}
          <button type="button" class="btn-noticia-secundario">Ver todas as notícias</button>
        </div>
      </div>
    `;

    const btnTodas = bodyEl.querySelector('.btn-noticia-secundario');
    if (btnTodas) {
      btnTodas.addEventListener('click', () => {
        fundo.classList.remove('aberto');
        abrirTelaNoticias(indice);
      });
    }
    if (btnFechar && !btnFechar.dataset.bound) {
      btnFechar.dataset.bound = '1';
      btnFechar.addEventListener('click', () => fundo.classList.remove('aberto'));
      fundo.addEventListener('click', (e) => {
        if (e.target === fundo) fundo.classList.remove('aberto');
      });
    }
    fundo.classList.add('aberto');
  }

  function abrirTelaNoticias(indiceDestaque = -1) {
    const hojeBR = obterDataHojeBR();
    const janelaNot = window.open('', '_blank');
    if (!janelaNot) {
      exibirToast('Permita pop-ups no navegador para abrir a tela de Notícias de Fomento.', 'error');
      return;
    }

    const listaOrdenada = noticiasFomento.map((n, i) => ({ ...n, _origIdx: i }));
    if (indiceDestaque >= 0 && indiceDestaque < listaOrdenada.length) {
      const [selecionada] = listaOrdenada.splice(indiceDestaque, 1);
      listaOrdenada.unshift(selecionada);
    }

    const itensHtml = listaOrdenada.length > 0
      ? listaOrdenada.map((n, pos) => {
        const isFocada = indiceDestaque >= 0 && n._origIdx === indiceDestaque;
        const urlSeg = sanitizarUrlSegura(n.link || '');
        const linkBtn = urlSeg
          ? `<a href="${escapeHtml(urlSeg)}" target="_blank" rel="noopener noreferrer" class="btn-ler-noticia">Ler na fonte oficial ↗</a>`
          : '';
        return `
            <article class="card-noticia ${isFocada ? 'card-noticia-destaque' : ''}" id="noticiaItem${n._origIdx}">
              <div class="topo-noticia">
                <div class="tags-noticia">
                  ${isFocada ? '<span class="tag-selecionada"><svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg><span>Selecionada</span></span>' : ''}
                  <span class="tag-tipo-noticia"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 22h16a2 2 0 0 0 2-2V4a2 2 0 0 0-2-2H8a2 2 0 0 0-2 2v16a2 2 0 0 1-2 2Zm0 0a2 2 0 0 1-2-2v-9c0-1.1.9-2 2-2h2"/><path d="M18 14h-8"/><path d="M15 18h-5"/><path d="M10 6h8v4h-8V6Z"/></svg><span>Notícia / Anúncio</span></span>
                  <span class="tag-orgao-noticia">${escapeHtml(n.orgao || 'Fomento PD&I')}</span>
                </div>
                <span class="data-noticia">${escapeHtml(n.data || hojeBR)}</span>
              </div>
              <h2 class="titulo-noticia">${pos + 1}. ${escapeHtml(n.titulo || '')}</h2>
              <p class="resumo-noticia">${escapeHtml(n.resumo || n.titulo || '')}</p>
              <div class="rodape-noticia">${linkBtn}</div>
            </article>
          `;
      }).join('')
      : `<div class="vazio-noticias">Nenhuma notícia recente registrada no momento. Novos anúncios e resultados dos órgãos de fomento aparecerão aqui automaticamente, separados da lista principal de editais.</div>`;

    janelaNot.document.write(`
      <!DOCTYPE html>
      <html lang="pt-BR">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>Notícias e Resultados de Fomento — Radar CAIS (${hojeBR})</title>
        <style>
          * { box-sizing: border-box; }
          body {
            margin: 0;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif;
            background-color: #1B3B5C;
            background-image:
              radial-gradient(ellipse 85% 45% at 50% -8%, rgba(56, 189, 248, 0.22), transparent 72%),
              linear-gradient(180deg, #1B3B5C 0%, #22486E 50%, #193757 100%);
            background-attachment: fixed;
            color: #090D16;
            line-height: 1.56;
            padding: 0 0 48px;
            min-height: 100vh;
          }
          .header-institucional-noticias {
            position: sticky;
            top: 0;
            z-index: 100;
            background: linear-gradient(135deg, rgba(25, 102, 168, 0.96) 0%, rgba(36, 128, 198, 0.96) 52%, rgba(45, 146, 218, 0.96) 100%);
            backdrop-filter: blur(12px);
            -webkit-backdrop-filter: blur(12px);
            border-bottom: 1px solid rgba(186, 230, 253, 0.42);
            box-shadow: 0 6px 22px rgba(11, 37, 69, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.22);
            padding: 11px 16px;
            margin-bottom: 22px;
          }
          .header-noticias-inner {
            max-width: 1040px;
            margin: 0 auto;
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 14px;
            flex-wrap: wrap;
          }
          .logo-home-sec {
            display: flex;
            align-items: center;
            gap: 11px;
            cursor: pointer;
            padding: 3px 6px;
            margin: -3px -6px;
            border-radius: 10px;
            transition: background-color 0.15s ease;
          }
          .logo-home-sec:hover { background: rgba(255, 255, 255, 0.10); }
          .logo-icone-sec {
            width: 38px;
            height: 38px;
            border-radius: 9px;
            background: rgba(255, 255, 255, 0.16);
            border: 1px solid rgba(224, 242, 254, 0.48);
            display: flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
          }
          .logo-titulo-sec {
            font-size: 18px;
            font-weight: 700;
            color: #FFFFFF;
            display: flex;
            align-items: center;
            gap: 8px;
          }
          .tag-central-sec {
            font-size: 10.5px;
            font-weight: 700;
            text-transform: uppercase;
            letter-spacing: 0.05em;
            background: rgba(255, 255, 255, 0.18);
            color: #FFFFFF;
            border: 1px solid rgba(224, 242, 254, 0.45);
            padding: 2px 8px;
            border-radius: 999px;
          }
          .logo-sub-sec {
            font-size: 11.5px;
            color: #E0F2FE;
            margin-top: 1px;
          }
          .header-acoes-sec {
            display: flex;
            align-items: center;
            gap: 10px;
            flex-wrap: wrap;
          }
          .pill-status-sec {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            background: rgba(11, 37, 69, 0.28);
            border: 1px solid rgba(224, 242, 254, 0.35);
            color: #F0F9FF;
            font-size: 12px;
            font-weight: 600;
            padding: 6px 12px;
            border-radius: 6px;
            white-space: nowrap;
          }
          .container { max-width: 920px; margin: 0 auto; padding: 0 16px; }
          .topo {
            background: rgba(255, 255, 255, 0.10);
            backdrop-filter: blur(8px);
            -webkit-backdrop-filter: blur(8px);
            color: #FFFFFF;
            border: 1px solid rgba(186, 230, 253, 0.32);
            border-radius: 12px;
            padding: 16px 20px;
            margin-bottom: 14px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 14px;
            flex-wrap: wrap;
          }
          .btn-voltar-home {
            display: inline-flex;
            align-items: center;
            gap: 6px;
            background: linear-gradient(180deg, #0B2545 0%, #07192E 100%);
            color: #FFFFFF;
            border: 1px solid rgba(186, 230, 253, 0.48);
            border-radius: 6px;
            padding: 8px 14px;
            font-family: inherit;
            font-size: 12.5px;
            font-weight: 600;
            cursor: pointer;
            white-space: nowrap;
            box-shadow: 0 2px 8px rgba(4, 15, 30, 0.24);
          }
          .btn-voltar-home:hover { background: #0F3460; border-color: #7DD3FC; }
          .eyebrow {
            display: inline-block;
            background: rgba(250, 204, 21, 0.22);
            color: #FDE047;
            border: 1px solid rgba(250, 204, 21, 0.55);
            font-size: 10.5px;
            font-weight: 800;
            text-transform: uppercase;
            letter-spacing: 0.06em;
            padding: 2px 9px;
            border-radius: 999px;
            margin-bottom: 6px;
          }
          h1 { margin: 0; font-size: 19px; line-height: 1.3; }
          .sub { margin: 4px 0 0; font-size: 13px; color: #E0F2FE; }
          .aviso-separacao {
            display: flex;
            align-items: flex-start;
            gap: 10px;
            background: #FFFBEB;
            border: 1px solid #FDE68A;
            border-left: 3px solid #D97706;
            color: #78350F;
            border-radius: 8px;
            padding: 12px 16px;
            margin-bottom: 16px;
            font-size: 13px;
            font-weight: 500;
          }
          .aviso-separacao svg { flex-shrink: 0; margin-top: 2px; color: #D97706; }
          .card-noticia {
            background: rgba(255, 255, 255, 0.85);
            backdrop-filter: blur(10px);
            -webkit-backdrop-filter: blur(10px);
            border: 1px solid rgba(255, 255, 255, 0.58);
            border-left: 4px solid #0284C7;
            border-radius: 12px;
            padding: 16px 20px;
            margin-bottom: 14px;
            box-shadow: 0 6px 20px -6px rgba(11, 37, 69, 0.25);
            transition: transform 0.18s ease, background-color 0.18s ease;
          }
          .card-noticia:hover {
            background: rgba(255, 255, 255, 0.95);
            transform: translateY(-2px);
          }
          .card-noticia-destaque {
            background: rgba(255, 255, 255, 0.96);
            border: 2px solid #38BDF8;
            border-left: 6px solid #0284C7;
            box-shadow: 0 12px 30px rgba(2, 132, 199, 0.28);
          }
          .topo-noticia {
            display: flex;
            justify-content: space-between;
            align-items: center;
            gap: 8px;
            flex-wrap: wrap;
            margin-bottom: 8px;
          }
          .tags-noticia { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
          .tag-selecionada {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            background: #0284C7;
            color: #FFFFFF;
            font-size: 10.5px;
            font-weight: 700;
            text-transform: uppercase;
            padding: 2px 8px;
            border-radius: 5px;
          }
          .tag-tipo-noticia {
            display: inline-flex;
            align-items: center;
            gap: 4px;
            background: #FFFBEB;
            color: #92400E;
            border: 1px solid #FDE68A;
            font-size: 10.5px;
            font-weight: 700;
            text-transform: uppercase;
            padding: 2px 8px;
            border-radius: 5px;
          }
          .tag-orgao-noticia {
            background: #0B2545;
            color: #FFFFFF;
            font-size: 11px;
            font-weight: 700;
            padding: 2px 9px;
            border-radius: 6px;
          }
          .data-noticia { font-family: 'Consolas', monospace; font-size: 12px; color: #334155; font-weight: 700; }
          .titulo-noticia { margin: 0 0 6px; font-size: 15.5px; color: #090D16; line-height: 1.35; }
          .resumo-noticia { margin: 0 0 12px; font-size: 13px; color: #1E293B; }
          .rodape-noticia { display: flex; justify-content: flex-end; }
          .btn-ler-noticia {
            display: inline-flex;
            align-items: center;
            background: #0B2545;
            color: #FFFFFF;
            text-decoration: none;
            font-size: 12.5px;
            font-weight: 700;
            padding: 7px 14px;
            border-radius: 7px;
          }
          .btn-ler-noticia:hover { background: #0284C7; }
          .vazio-noticias {
            background: rgba(255, 255, 255, 0.88);
            border-radius: 12px;
            padding: 28px;
            text-align: center;
            color: #334155;
            font-size: 14px;
          }
        </style>
      </head>
      <body>
        <header class="header-institucional-noticias">
          <div class="header-noticias-inner">
            <div class="logo-home-sec" id="btnLogoHomeSecundaria" role="button" tabindex="0" title="Voltar para a página principal de Editais do Radar CAIS">
              <div class="logo-icone-sec">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                  <circle cx="12" cy="12" r="9" stroke="#E0F2FE" stroke-width="1.75" />
                  <circle cx="12" cy="12" r="5" stroke="#7DD3FC" stroke-width="1.5" stroke-dasharray="3 2" />
                  <circle cx="12" cy="12" r="2" fill="#FFFFFF" />
                  <path d="M12 3v3M21 12h-3M12 21v-3M3 12h3" stroke="#BAE6FD" stroke-width="1.5" stroke-linecap="round" />
                </svg>
              </div>
              <div>
                <div class="logo-titulo-sec">Radar CAIS <span class="tag-central-sec">Central de Notícias</span></div>
                <div class="logo-sub-sec">Inteligência de Editais e Captação de Fomento em PD&amp;I • Instituto CAIS</div>
              </div>
            </div>
            <div class="header-acoes-sec">
              <span class="pill-status-sec"><svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg><span>${noticiasFomento.length} comunicado${noticiasFomento.length === 1 ? '' : 's'} ${noticiasFomento.length === 1 ? 'oficial' : 'oficiais'}</span></span>
              <a class="btn-voltar-home" id="btnVoltarHomeSecundaria" href="${escapeHtml(window.location.protocol.startsWith('http') ? window.location.origin + window.location.pathname : 'https://jaimeabreu2.github.io/radar-cais/')}" style="text-decoration:none;" title="Voltar para a tela principal de Editais do Radar CAIS"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m12 19-7-7 7-7"/><path d="M19 12H5"/></svg><span>Voltar ao Radar CAIS</span></a>
            </div>
          </div>
        </header>

        <main class="container">
          <section class="topo">
            <div>
              <span class="eyebrow">Comunicados e Resultados • Não são Editais Abertos</span>
              <h1>Notícias, Eventos e Resultados de Fomento em PD&amp;I</h1>
              <p class="sub">Publicações informativas captadas nos portais oficiais (${noticiasFomento.length} registro${noticiasFomento.length === 1 ? '' : 's'}) — separadas da lista principal de editais.</p>
            </div>
          </section>
          <div style="margin-bottom:14px;">
            <input type="search" id="filtroNoticiasTela" placeholder="Filtrar notícias por órgão ou palavra-chave..." style="width:100%;padding:10px 14px;border-radius:9px;border:1px solid rgba(186,230,253,0.45);background:rgba(255,255,255,0.92);color:#0F172A;font-size:13.5px;font-family:inherit;outline:none;">
          </div>
          <div class="aviso-separacao">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>
            <div>Esta tela reúne exclusivamente <strong>notícias, resultados divulgados e eventos</strong> de órgãos financiadores. Para oportunidades abertas de submissão, clique no logo <strong>Radar CAIS</strong> ou em <strong>Voltar ao Radar CAIS</strong> no topo.</div>
          </div>
          ${itensHtml}
        </main>
        <script>
          (function(){
            var inp = document.querySelector('input[type="search"]');
            if (inp) {
              inp.addEventListener('input', function(){
                var q = (inp.value || '').toLowerCase().trim();
                var cards = document.querySelectorAll('.card-noticia');
                for (var i = 0; i < cards.length; i++) {
                  var txt = (cards[i].innerText || '').toLowerCase();
                  cards[i].style.display = (!q || txt.indexOf(q) !== -1) ? '' : 'none';
                }
              });
            }
          })();
        </script>
      </body>
      </html>
    `);
    janelaNot.document.close();
    vincularBotaoVoltarHome(janelaNot);
  }

  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // ============================================================================
  // MÓDULO: COPILOTO CAIS (RAG VETORIAL TF-IDF/COSSENO + GEMINI LLM) &
  //         MOTOR PREDITIVO DE CAPTAÇÃO (MACHINE LEARNING)
  // ============================================================================

  const STOPWORDS_PT = new Set([
    'a', 'ao', 'aos', 'aquela', 'aquelas', 'aquele', 'aqueles', 'aquilo', 'as', 'ate',
    'com', 'como', 'da', 'das', 'de', 'dela', 'delas', 'dele', 'deles', 'depois', 'do',
    'dos', 'e', 'ela', 'elas', 'ele', 'eles', 'em', 'entre', 'era', 'essa', 'essas',
    'esse', 'esses', 'esta', 'estas', 'este', 'estes', 'eu', 'foi', 'for', 'foram',
    'ha', 'isso', 'isto', 'ja', 'la', 'lhe', 'lhes', 'mais', 'mas', 'me', 'mesmo',
    'meu', 'meus', 'minha', 'minhas', 'muito', 'na', 'nas', 'nem', 'no', 'nos', 'nossa',
    'nossas', 'nosso', 'nossos', 'num', 'numa', 'o', 'os', 'ou', 'para', 'pela', 'pelas',
    'pelo', 'pelos', 'por', 'qual', 'quais', 'quando', 'que', 'quem', 'sao', 'se', 'sem',
    'ser', 'seu', 'seus', 'so', 'sua', 'suas', 'tambem', 'te', 'tem', 'temos', 'tenho',
    'ter', 'teu', 'teus', 'tu', 'tua', 'tuas', 'um', 'uma', 'umas', 'uns', 'voce', 'voces',
    'edital', 'editais', 'chamada', 'chamadas', 'programa', 'projeto', 'projetos', 'cais',
    'instituto', 'abertos', 'aberto', 'hoje', 'melhor', 'melhores', 'maior', 'quero', 'queremos'
  ]);

  const SINONIMOS_DOMINIO_CAIS = {
    ia: ['inteligencia', 'artificial', 'machine', 'learning', 'dados', 'algoritmos', 'llm', 'visao', 'computacional'],
    inteligencia: ['ia', 'artificial', 'dados', 'machine', 'learning'],
    chip: ['semicondutores', 'embarcados', 'hardware', 'iot', 'sensores', 'microeletronica'],
    chips: ['semicondutores', 'embarcados', 'hardware', 'iot', 'sensores', 'microeletronica'],
    semicondutores: ['embarcados', 'hardware', 'iot', 'sensores', 'microeletronica'],
    bolsa: ['bolsas', 'mestrado', 'doutorado', 'fixacao', 'pesquisadores', 'funcap', 'cnpq', 'capes', 'profix'],
    bolsas: ['bolsa', 'mestrado', 'doutorado', 'fixacao', 'pesquisadores', 'funcap', 'cnpq', 'capes'],
    uece: ['universidade', 'ict', 'doutores', 'bolsas', 'pesquisa', 'academica', 'funcap'],
    ict: ['icts', 'universidade', 'uece', 'pesquisa', 'laboratorio', 'doutores', 'funcap', 'finep'],
    icts: ['ict', 'universidade', 'uece', 'pesquisa', 'laboratorio'],
    empresa: ['industria', 'industrial', 'startup', 'startups', 'embrapii', 'subvencao', 'mover', 'sebrae', 'parceria'],
    industria: ['empresa', 'industrial', 'embrapii', 'mover', 'senai', 'bndes', 'subvencao'],
    startup: ['startups', 'sebrae', 'centelha', 'catalisa', 'spin', 'inovacao', 'subvencao', 'fip'],
    nuvem: ['cloud', 'ciberseguranca', 'redes', 'etice', 'governo', 'digital', 'software'],
    energia: ['energetica', 'hidrogenio', 'clima', 'sustentabilidade', 'renovavel', 'descarbonizacao', 'florestal', 'petrobras', 'biorrefino'],
    petrobras: ['anp', 'cenpes', 'energia', 'biorrefino', 'hidrogenio', 'conexoes', 'inspiracao'],
    saude: ['sus', 'clinica', 'ceis', 'ensaios', 'biotecnologia', 'vida', 'hospital', 'digital'],
    sus: ['saude', 'clinica', 'ceis', 'ensaios', 'finep', 'ict'],
    agro: ['agricultura', 'familiar', 'semiarido', 'cooperativas', 'irrigacao', 'biomassa', 'alimentos'],
    defesa: ['aeroespacial', 'seguranca', 'ciberseguranca', 'soberania', 'autonomia'],
    governo: ['govtech', 'publico', 'publica', 'etice', 'funcap', 'ceara', 'estado'],
    finep: ['fndct', 'subvencao', 'cooperamais', 'proinfra', 'reembolsavel'],
    rapido: ['continuo', 'fluxo', 'credenciamento', 'simplificado', 'embrapii', 'etice']
  };

  function extrairValorEmReais(textoValor) {
    const t = normalizarTextoRag(textoValor || '');
    if (!t) return 0;
    const matches = [...String(textoValor || '').matchAll(/(\d{1,3}(?:\.\d{3})*(?:,\d+)?|\d+(?:[.,]\d+)?)\s*(bilh[õo]es|bilh[ãa]o|bi|milh[õo]es|milh[ãa]o|mi|mil)?/gi)];
    let maior = 0;
    for (const m of matches) {
      let numStr = m[1];
      if (numStr.includes('.') && numStr.includes(',')) {
        numStr = numStr.replace(/\./g, '').replace(',', '.');
      } else if (numStr.includes(',')) {
        numStr = numStr.replace(',', '.');
      } else if (/^\d{1,3}(\.\d{3})+$/.test(numStr)) {
        numStr = numStr.replace(/\./g, '');
      }
      let val = parseFloat(numStr);
      if (Number.isNaN(val)) continue;
      const mult = (m[2] || '').toLowerCase();
      if (mult.startsWith('bi')) val *= 1e9;
      else if (mult.startsWith('mi')) val *= 1e6;
      else if (mult === 'mil') val *= 1e3;
      if (val >= 1000 && val > maior) maior = val;
    }
    return maior;
  }

  function extrairRestricoesConsultaRag(consulta) {
    const norm = normalizarTextoRag(consulta);
    const restricoes = {
      valorMinimoReais: 0,
      prazoMaximoDias: null,
      orgaoAlvo: '',
      apenasIct: false,
      etiquetas: []
    };

    // Detecta piso financeiro (ex.: "acima de 50 milhões", "mais de 10 mi", "100 milhões")
    const mVal = String(consulta || '').match(/(?:acima de|mais de|maior que|minimo de|mínimo de|>=?|a partir de)?\s*(?:r\$\s*)?(\d+(?:[.,]\d+)?)\s*(bilh[õo]es|bilh[ãa]o|bi|milh[õo]es|milh[ãa]o|mi|mil)\b/i);
    if (mVal) {
      let n = parseFloat(mVal[1].replace(',', '.'));
      const u = mVal[2].toLowerCase();
      if (u.startsWith('bi')) n *= 1e9;
      else if (u.startsWith('mi')) n *= 1e6;
      else if (u === 'mil') n *= 1e3;
      if (!Number.isNaN(n) && n > 0) {
        restricoes.valorMinimoReais = n;
        const rot = n >= 1e6 ? `R$ ${Math.round(n / 1e6)}M` : `R$ ${Math.round(n / 1e3)} mil`;
        restricoes.etiquetas.push(`≥ ${rot}`);
      }
    }

    // Detecta janela de prazo (ex.: "próximos 15 dias", "até 30 dias", "esta semana", "urgentes")
    const mDias = norm.match(/(?:proximos?|ate|em|nos proximos?|menos de)\s+(\d{1,3})\s+dias?/);
    if (mDias) {
      const d = parseInt(mDias[1], 10);
      if (d > 0 && d <= 365) {
        restricoes.prazoMaximoDias = d;
        restricoes.etiquetas.push(`≤ ${d} dias`);
      }
    } else if (norm.includes('esta semana') || norm.includes('essa semana') || norm.includes('urgente') || norm.includes('vencendo')) {
      restricoes.prazoMaximoDias = 10;
      restricoes.etiquetas.push('≤ 10 dias');
    } else if (norm.includes('este mes') || norm.includes('esse mes')) {
      restricoes.prazoMaximoDias = 30;
      restricoes.etiquetas.push('≤ 30 dias');
    }

    // Detecta órgão citado diretamente na pergunta
    const orgaosMap = [
      ['petrobras', 'Petrobras'], ['finep', 'FINEP'], ['cnpq', 'CNPq'],
      ['funcap', 'FUNCAP'], ['embrapii', 'EMBRAPII'], ['capes', 'CAPES'],
      ['etice', 'ETICE'], ['horizon', 'Horizon Europe'], ['bndes', 'BNDES'],
      ['senai', 'SENAI'], ['sebrae', 'SEBRAE'], ['confap', 'CONFAP']
    ];
    for (const [chave, nome] of orgaosMap) {
      if (new RegExp(`\\b${chave}\\b`).test(norm)) {
        restricoes.orgaoAlvo = nome;
        restricoes.etiquetas.push(nome);
        break;
      }
    }

    if (/\b(so ict|apenas ict|exclusivo ict|para ict|para icts)\b/.test(norm)) {
      restricoes.apenasIct = true;
      restricoes.etiquetas.push('Foco ICT');
    }

    return restricoes;
  }

  /**
   * Aprendizado Online (Rocchio / Relevance Feedback):
   * Constrói dinamicamente o vetor de preferências reais da equipe CAIS a partir de Favoritos e Kanban.
   */
  function construirPerfilAprendizadoEquipe() {
    if (!indiceVetorialRag || typeof gestaoInterna === 'undefined' || !gestaoInterna) return { ativo: false, totalSinais: 0 };
    const pesoPos = {};
    const pesoNeg = {};
    let totalPos = 0;
    let totalNeg = 0;

    indiceVetorialRag.vetoresDocs.forEach(doc => {
      const g = gestaoInterna[doc.id];
      if (!g) return;
      let w = 0;
      const st = String(g.status || '').toLowerCase();
      if (g.favorito) w += 1.0;
      if (st.includes('analise') || st.includes('análise')) w += 0.7;
      else if (st.includes('redigindo') || st.includes('redacao') || st.includes('proposta')) w += 1.2;
      else if (st.includes('submetido') || st.includes('aprovado')) w += 1.5;
      else if (st.includes('descartado') || st.includes('no-go')) w -= 1.0;

      if (w > 0) {
        totalPos += 1;
        Object.keys(doc.vec).forEach(t => {
          pesoPos[t] = (pesoPos[t] || 0) + (doc.vec[t] * w);
        });
      } else if (w < 0) {
        totalNeg += 1;
        Object.keys(doc.vec).forEach(t => {
          pesoNeg[t] = (pesoNeg[t] || 0) + (doc.vec[t] * Math.abs(w));
        });
      }
    });

    const calcNorma = (vec) => Math.sqrt(Object.values(vec).reduce((acc, v) => acc + v * v, 0)) || 0;
    const normaPos = calcNorma(pesoPos);
    const normaNeg = calcNorma(pesoNeg);
    return {
      ativo: (totalPos + totalNeg) > 0,
      totalSinais: totalPos + totalNeg,
      perfilPositivo: pesoPos,
      normaPos,
      perfilNegativo: pesoNeg,
      normaNeg
    };
  }

  function calcularAjusteAprendizadoEquipe(ed, perfilEquipe) {
    if (!perfilEquipe || !perfilEquipe.ativo || !indiceVetorialRag || !ed) return 0;
    const doc = indiceVetorialRag.vetoresDocs.find(d => d.id === ed.id_edital);
    if (!doc) return 0;
    const simPos = perfilEquipe.normaPos > 0
      ? calcularSimilaridadeCossenoVetores(doc.vec, doc.norma, perfilEquipe.perfilPositivo, perfilEquipe.normaPos)
      : 0;
    const simNeg = perfilEquipe.normaNeg > 0
      ? calcularSimilaridadeCossenoVetores(doc.vec, doc.norma, perfilEquipe.perfilNegativo, perfilEquipe.normaNeg)
      : 0;
    return Math.max(-5, Math.min(6, Math.round((simPos * 9) - (simNeg * 7))));
  }

  function normalizarTextoRag(texto) {
    return String(texto || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ');
  }

  function tokenizarRag(texto, expandirSinonimos = false) {
    const norm = normalizarTextoRag(texto);
    const brutos = norm.split(/\s+/).filter(t => t.length >= 2 && !STOPWORDS_PT.has(t));
    const tokens = [];
    brutos.forEach(tok => {
      const raiz = tok.length > 5 ? tok.replace(/(acoes|acao|mentos|mento|dores|doras|icos|icas|ais|eis|ois|res|oes|s)$/, '') : tok;
      tokens.push(raiz || tok);
      if (expandirSinonimos && SINONIMOS_DOMINIO_CAIS[tok]) {
        SINONIMOS_DOMINIO_CAIS[tok].forEach(sin => {
          const rSin = sin.length > 5 ? sin.replace(/(acoes|acao|mentos|mento|dores|doras|icos|icas|ais|eis|ois|res|oes|s)$/, '') : sin;
          tokens.push(rSin || sin);
        });
      }
    });
    return tokens;
  }

  /**
   * Motor Preditivo de Machine Learning para cada edital:
   * Estima dias de preparo documental, probabilidade de conversão, risco de gargalo e ROI sobre o tempo da equipe.
   */
  function calcularPredicaoMlEdital(ed) {
    const diasRestantes = calcularDiasRestantes(ed.prazo_submissao);
    const isEncerrado = diasRestantes !== null && diasRestantes < 0;
    const complexidade = Number(ed.nota_complexidade || 5);
    const aderencia = Number(ed.nota_aderencia || 7);
    const chance = Number(ed.nota_chance_aprovacao || 7);
    const financeira = Number(ed.nota_financeira || 7);
    const orgaoUp = String(ed.orgao || '').toUpperCase();
    const contrapartidaTxt = normalizarTextoRag(ed.contrapartida || '');
    const semContrapartida = contrapartidaTxt.includes('nao exigida') || contrapartidaTxt.includes('isento') || contrapartidaTxt.includes('100');

    // Predição de esforço (em dias úteis de articulação + escrita técnica)
    let baseDiasPreparo = Math.round(6 + complexidade * 1.9);
    if (orgaoUp.includes('HORIZON') || orgaoUp.includes('CONFAP') || orgaoUp.includes('BNDES')) {
      baseDiasPreparo += 4;
    } else if (orgaoUp.includes('EMBRAPII') || orgaoUp.includes('ETICE')) {
      baseDiasPreparo = Math.max(6, baseDiasPreparo - 2);
    }
    const diasPreparo = Math.min(28, Math.max(5, baseDiasPreparo));

    // Classificação preditiva de gargalo (Prazo Restante vs Tempo Estimado de Preparo)
    let statusGargalo = 'confortavel';
    let classeGargalo = 'ml-janela-ok';
    let rotuloJanela = '🟢 Janela Confortável';
    let penalidadePrazo = 0;

    if (isEncerrado) {
      statusGargalo = 'encerrado';
      classeGargalo = 'ml-janela-critica';
      rotuloJanela = '🔴 Encerrado';
      penalidadePrazo = 40;
    } else if (diasRestantes !== null) {
      if (diasRestantes < diasPreparo) {
        statusGargalo = 'critico';
        classeGargalo = 'ml-janela-critica';
        rotuloJanela = `🔴 Gargalo (${diasRestantes}d < ~${diasPreparo}d preparo)`;
        penalidadePrazo = 14;
      } else if (diasRestantes <= Math.round(diasPreparo * 1.6)) {
        statusGargalo = 'atencao';
        classeGargalo = 'ml-janela-atencao';
        rotuloJanela = `🟡 Iniciar Já (Faltam ${diasRestantes}d)`;
        penalidadePrazo = 4;
      } else {
        rotuloJanela = `🟢 Janela Confortável (${diasRestantes}d)`;
      }
    } else {
      rotuloJanela = '🟢 Fluxo Contínuo / Vigente';
    }

    // Probabilidade Preditiva de Conversão e Índice de ROI do Esforço (0 a 100%)
    const eficienciaEsforco = Math.max(2, 10 - complexidade);
    const bonusSemContrapartida = semContrapartida ? 4 : 0;
    const bonusRegional = (orgaoUp.includes('FUNCAP') || orgaoUp.includes('ETICE') || orgaoUp.includes('BNB')) ? 4 : 0;
    const perfilEquipe = construirPerfilAprendizadoEquipe();
    const ajusteEquipe = calcularAjusteAprendizadoEquipe(ed, perfilEquipe);

    const scoreRoiBruto =
      (aderencia * 3.6) +
      (chance * 3.2) +
      (financeira * 1.7) +
      (eficienciaEsforco * 1.5) +
      bonusSemContrapartida +
      bonusRegional +
      ajusteEquipe -
      penalidadePrazo;

    const indiceRoi = isEncerrado ? 0 : Math.min(99, Math.max(45, Math.round(scoreRoiBruto)));
    const probConversao = isEncerrado ? 0 : Math.min(95, Math.max(35, Math.round((chance * 6.5) + (aderencia * 2.5) + bonusRegional + (ajusteEquipe * 0.8) - (penalidadePrazo * 0.6))));

    // Explicabilidade (XAI): até 3 micro-fatores objetivos que explicam a predição
    const fatoresXai = [];
    if (aderencia >= 8.5) fatoresXai.push({ texto: '+Alta aderência CAIS', tipo: 'pos' });
    if (semContrapartida) fatoresXai.push({ texto: '+Sem contrapartida', tipo: 'pos' });
    if (bonusRegional > 0) fatoresXai.push({ texto: '+Foco Regional CE', tipo: 'pos' });
    if (ajusteEquipe >= 2) fatoresXai.push({ texto: `+Alinhado às escolhas da equipe (+${ajusteEquipe})`, tipo: 'pos' });
    if (statusGargalo === 'critico') fatoresXai.push({ texto: '-Prazo apertado', tipo: 'neg' });
    else if (statusGargalo === 'atencao') fatoresXai.push({ texto: '•Iniciar articulação já', tipo: 'neu' });
    if (complexidade >= 6) fatoresXai.push({ texto: '-Alta complexidade', tipo: 'neg' });
    if (ajusteEquipe <= -2) fatoresXai.push({ texto: '-Perfil próximo a descartados', tipo: 'neg' });

    const explicacaoCurta = `Predição ML: ROI do esforço ${indiceRoi}% | Chance estimada ${probConversao}% | Tempo médio de preparo documental: ~${diasPreparo} dias.`;

    return {
      diasPreparo,
      diasRestantes,
      statusGargalo,
      classeGargalo,
      rotuloJanela,
      indiceRoi,
      probConversao,
      semContrapartida,
      ajusteEquipe,
      fatoresXai: fatoresXai.slice(0, 3),
      explicacaoCurta
    };
  }

  /**
   * Constrói o índice híbrido BM25 + Vetorial TF-IDF sobre todos os editais para busca RAG e clustering.
   */
  function construirIndiceVetorialRag() {
    if (!editais || editais.length === 0) {
      indiceVetorialRag = null;
      return;
    }

    const docsTokens = [];
    const df = {};
    const N = editais.length;
    let somaComprimentos = 0;

    editais.forEach(ed => {
      const lab = obterLaboratorioCais(ed);
      // Pesos maiores para campos mais informativos (Título, Órgão, Ideia CAIS, Resumo e Lab)
      const textoPonderado = [
        ed.titulo, ed.titulo, ed.titulo,
        ed.orgao, ed.orgao,
        lab, lab,
        ed.ideia_projeto_cais, ed.ideia_projeto_cais,
        ed.resumo_objetivo, ed.resumo_objetivo,
        ed.justificativa_cais,
        ed.publico_elegivel,
        ed.parceiros_sugeridos,
        ed.valor_financiado,
        ed.contrapartida
      ].join(' ');

      const tokens = tokenizarRag(textoPonderado, false);
      somaComprimentos += tokens.length;
      docsTokens.push({ id: ed.id_edital, ed, tokens });

      const unicos = new Set(tokens);
      unicos.forEach(t => {
        df[t] = (df[t] || 0) + 1;
      });
    });

    const avgDocLen = somaComprimentos / Math.max(1, N);
    const idf = {};
    const idfBm25 = {};
    Object.keys(df).forEach(t => {
      idf[t] = Math.log(1 + (N / (1 + df[t])));
      idfBm25[t] = Math.log(((N - df[t] + 0.5) / (df[t] + 0.5)) + 1);
    });

    const vetoresDocs = docsTokens.map(doc => {
      const tf = {};
      doc.tokens.forEach(t => {
        tf[t] = (tf[t] || 0) + 1;
      });
      const vec = {};
      let normaSq = 0;
      Object.keys(tf).forEach(t => {
        const peso = (1 + Math.log(tf[t])) * (idf[t] || 1);
        vec[t] = peso;
        normaSq += peso * peso;
      });
      return {
        id: doc.id,
        ed: doc.ed,
        tf,
        docLen: doc.tokens.length || 1,
        vec,
        norma: Math.sqrt(normaSq) || 1
      };
    });

    indiceVetorialRag = { idf, idfBm25, avgDocLen, vetoresDocs };
  }

  function calcularScoreBm25(tokensConsulta, doc) {
    if (!indiceVetorialRag || !doc || !doc.tf) return 0;
    const k1 = 1.5;
    const b = 0.75;
    const avgLen = indiceVetorialRag.avgDocLen || 1;
    let score = 0;
    const unicosQ = new Set(tokensConsulta);
    unicosQ.forEach(t => {
      const freq = doc.tf[t] || 0;
      if (freq > 0) {
        const idf = indiceVetorialRag.idfBm25[t] || 0.8;
        score += idf * ((freq * (k1 + 1)) / (freq + k1 * (1 - b + b * (doc.docLen / avgLen))));
      }
    });
    return score;
  }

  function calcularSimilaridadeCossenoVetores(vecA, normaA, vecB, normaB) {
    if (!normaA || !normaB) return 0;
    let prod = 0;
    const chavesMenores = Object.keys(vecA).length <= Object.keys(vecB).length ? vecA : vecB;
    const outro = chavesMenores === vecA ? vecB : vecA;
    Object.keys(chavesMenores).forEach(t => {
      if (outro[t]) {
        prod += vecA[t] * vecB[t];
      }
    });
    return prod / (normaA * normaB);
  }

  /**
   * Encontra os 2 editais vigentes mais similares matematicamente (Cosine Similarity Cluster)
   * para permitir reaproveitamento de proposta técnica pela equipe CAIS.
   */
  function obterEditaisSimilaresMl(edAlvo, limite = 2) {
    if (!indiceVetorialRag || !edAlvo) return [];
    const docAlvo = indiceVetorialRag.vetoresDocs.find(d => d.id === edAlvo.id_edital);
    if (!docAlvo) return [];

    const candidatos = [];
    indiceVetorialRag.vetoresDocs.forEach(doc => {
      if (doc.id === edAlvo.id_edital) return;
      const dias = calcularDiasRestantes(doc.ed.prazo_submissao);
      if (dias !== null && dias < 0) return; // Prioriza vigentes
      const sim = calcularSimilaridadeCossenoVetores(docAlvo.vec, docAlvo.norma, doc.vec, doc.norma);
      const mesmoLab = obterLaboratorioCais(doc.ed) === obterLaboratorioCais(edAlvo) ? 0.12 : 0;
      const afinidade = Math.min(98, Math.round((sim * 185 + mesmoLab * 100 + 38)));
      candidatos.push({ ed: doc.ed, sim: sim + mesmoLab, afinidade });
    });

    candidatos.sort((a, b) => b.sim - a.sim);
    return candidatos.slice(0, limite);
  }

  /**
   * Renderiza o Painel Preditivo de Machine Learning (Coluna 2 do Copiloto):
   * - Top 3 Editais com maior ROI do Esforço
   * - Diagnóstico de Gargalos de Prazo e distribuição por Laboratório CAIS
   */
  function renderizarPainelPreditivoMl() {
    if (!listaTopRoiMl || !resumoGargalosMl) return;

    const vigentes = editais.filter(ed => {
      const d = calcularDiasRestantes(ed.prazo_submissao);
      const dec = (ed.decisao_recomendada || '').toUpperCase();
      return !((d !== null && d < 0) || dec.includes('ENCERRADO'));
    });

    const comPredicao = vigentes.map(ed => ({
      ed,
      ml: calcularPredicaoMlEdital(ed),
      lab: obterLaboratorioCais(ed)
    }));

    comPredicao.sort((a, b) => {
      if (b.ml.indiceRoi !== a.ml.indiceRoi) return b.ml.indiceRoi - a.ml.indiceRoi;
      return (Number(b.ed.score_ponderado) || 0) - (Number(a.ed.score_ponderado) || 0);
    });

    const top3 = comPredicao.slice(0, 3);
    listaTopRoiMl.innerHTML = '';

    top3.forEach((item, idx) => {
      const div = document.createElement('div');
      div.className = 'card-top-roi-ml';
      div.innerHTML = `
        <div class="topo-card-roi-ml">
          <span class="rank-roi-ml">${idx + 1}º</span>
          <span class="badge-tag badge-orgao">${escapeHtml(item.ed.orgao)}</span>
          <span class="pilula-roi-ml font-mono">Nota ${Number(item.ed.score_ponderado || 0).toFixed(1)} • Chance ~${item.ml.probConversao}%</span>
        </div>
        <div class="titulo-card-roi-ml">${escapeHtml(item.ed.titulo)}</div>
        <div class="meta-card-roi-ml">
          <span class="pill-rag-meta">⏱️ ~${item.ml.diasPreparo}d preparo</span>
          <span class="pill-rag-meta">${escapeHtml(item.ml.rotuloJanela)}</span>
          <span class="link-abrir-roi-ml">Abrir &rarr;</span>
        </div>
      `;
      div.addEventListener('click', () => abrirModal(item.ed));
      listaTopRoiMl.appendChild(div);
    });

    // Contabiliza gargalos de prazo e distribuição por Laboratório CAIS
    const gargalosCriticos = comPredicao.filter(i => i.ml.statusGargalo === 'critico' || i.ml.statusGargalo === 'atencao');
    const contagemLabs = {};
    comPredicao.forEach(i => {
      contagemLabs[i.lab] = (contagemLabs[i.lab] || 0) + 1;
    });

    const alertaGargaloHtml = gargalosCriticos.length > 0
      ? `<div class="alerta-gargalo-ml">
           <strong>⚠️ Atenção ao prazo (${gargalosCriticos.length}):</strong>
           ${escapeHtml(gargalosCriticos[0].ed.orgao)} — ${escapeHtml(truncarTexto(gargalosCriticos[0].ed.titulo, 55))} (faltam <strong>${gargalosCriticos[0].ml.diasRestantes}d</strong>; preparo ~${gargalosCriticos[0].ml.diasPreparo}d).
         </div>`
      : `<div class="alerta-gargalo-ml alerta-gargalo-ok">
           <strong>✅ Prazos sob controle:</strong> todos os ${vigentes.length} editais abertos têm margem confortável de preparo.
         </div>`;

    const chipsLabsHtml = Object.entries(contagemLabs)
      .sort((a, b) => b[1] - a[1])
      .map(([nomeLab, qtd]) => {
        const pct = Math.round((qtd / Math.max(1, vigentes.length)) * 100);
        return `
          <button type="button" class="barra-lab-ml" data-lab="${escapeHtml(nomeLab)}" title="Clique para filtrar os ${qtd} editais vigentes do ${escapeHtml(nomeLab)}">
            <div class="info-barra-lab-ml">
              <span class="nome-barra-lab-ml">${escapeHtml(nomeLab)}</span>
              <span class="qtd-barra-lab-ml font-mono">${qtd} vigentes (${pct}%)</span>
            </div>
            <div class="trilho-barra-lab-ml"><div class="preenchimento-barra-lab-ml" style="width:${Math.max(8, pct)}%"></div></div>
          </button>
        `;
      }).join('');

    resumoGargalosMl.innerHTML = `
      ${alertaGargaloHtml}
      <div class="grade-barras-labs-ml">${chipsLabsHtml}</div>
    `;

    resumoGargalosMl.querySelectorAll('.barra-lab-ml').forEach(btn => {
      btn.addEventListener('click', () => {
        const labAlvo = btn.getAttribute('data-lab') || '';
        if (filtroLaboratorio) {
          filtroLaboratorio.value = labAlvo;
          sincronizarChipsComSelects();
          aplicarFiltros();
          areaResultados.scrollIntoView({ behavior: 'smooth', block: 'start' });
          exibirToast(`Filtrando carteira pelo núcleo: ${labAlvo}`, 'info');
        }
      });
    });
  }

  /**
   * Popula o Diagnóstico Preditivo ML + Cluster de Reaproveitamento dentro da Aba 2 do Modal
   */
  function renderizarPredicaoMlNoModal(ed) {
    if (!boxPredicaoMlModal || !ed) return;
    const ml = calcularPredicaoMlEdital(ed);
    const similares = obterEditaisSimilaresMl(ed, 2);

    const similaresHtml = similares.length > 0
      ? `<div class="bloco-cluster-ml">
           <div class="titulo-cluster-ml">💡 Aproveite este projeto em editais parecidos:</div>
           <p class="sub-cluster-ml">Mesmo escopo técnico permite submissão em paralelo:</p>
           <div class="lista-similares-ml">
             ${similares.map(s => `
               <button type="button" class="item-similar-ml" data-id="${escapeHtml(s.ed.id_edital)}">
                 <span class="badge-tag badge-orgao">${escapeHtml(s.ed.orgao)}</span>
                 <span class="texto-similar-ml">${escapeHtml(truncarTexto(s.ed.titulo, 68))}</span>
                 <span class="afinidade-similar-ml font-mono">${s.afinidade}% parecido &rarr;</span>
               </button>
             `).join('')}
           </div>
         </div>`
      : '';

    const fatoresXaiHtml = (ml.fatoresXai && ml.fatoresXai.length > 0)
      ? `<div class="lista-fatores-xai" aria-label="Fatores da predição">
           ${ml.fatoresXai.map(f => `<span class="tag-xai tag-xai-${f.tipo}">${escapeHtml(f.texto)}</span>`).join('')}
         </div>`
      : '';

    boxPredicaoMlModal.innerHTML = `
      <div class="cabecalho-predicao-modal">
        <span class="tag-modulo-ia tag-ml">📌 RESUMO PRÁTICO &amp; SIMILARES</span>
      </div>
      <div class="grid-metricas-ml-modal">
        <div class="item-metrica-ml-modal">
          <span class="label-metrica-ml">Chance Estimada</span>
          <strong class="valor-metrica-ml font-mono">~${ml.probConversao}%</strong>
        </div>
        <div class="item-metrica-ml-modal">
          <span class="label-metrica-ml">Tempo para Preparar Proposta</span>
          <strong class="valor-metrica-ml font-mono">Cerca de ${ml.diasPreparo} dias</strong>
        </div>
        <div class="item-metrica-ml-modal">
          <span class="label-metrica-ml">Situação do Prazo</span>
          <strong class="valor-metrica-ml">${escapeHtml(ml.rotuloJanela)}</strong>
        </div>
      </div>
      ${fatoresXaiHtml}
      ${similaresHtml}
    `;

    boxPredicaoMlModal.querySelectorAll('.item-similar-ml').forEach(btn => {
      btn.addEventListener('click', () => {
        const idAlvo = btn.getAttribute('data-id');
        const edAlvo = editais.find(item => item.id_edital === idAlvo);
        if (edAlvo) {
          abrirModal(edAlvo, true);
          exibirToast(`Exibindo edital similar (${edAlvo.orgao})`, 'info');
        }
      });
    });
  }

  /**
   * Executa a recuperação vetorial RAG (TF-IDF + Cosine Similarity + Boosts Semânticos)
   * e sintetiza o Parecer Consultivo (com suporte híbrido ao Google Gemini LLM).
   */
  async function executarConsultaRag(perguntaUsuario, usarLlm = false) {
    if (!resultadoRagContainer) return;
    if (!indiceVetorialRag || editais.length === 0) {
      construirIndiceVetorialRag();
    }
    if (!indiceVetorialRag) return;

    const consulta = String(perguntaUsuario || '').trim() ||
      'Quais os melhores editais abertos hoje com maior ROI e aderência para o Instituto CAIS?';

    const normConsulta = normalizarTextoRag(consulta);
    const tokensConsulta = tokenizarRag(consulta, true);

    // Monta vetor TF-IDF da consulta
    const tfQ = {};
    tokensConsulta.forEach(t => {
      tfQ[t] = (tfQ[t] || 0) + 1;
    });
    const vecQ = {};
    let normaQSq = 0;
    Object.keys(tfQ).forEach(t => {
      const peso = (1 + Math.log(tfQ[t])) * (indiceVetorialRag.idf[t] || 1.2);
      vecQ[t] = peso;
      normaQSq += peso * peso;
    });
    const normaQ = Math.sqrt(normaQSq) || 1;

    // Intenções semânticas + restrições estruturadas (valor, prazo, órgão, ICT) detectadas na pergunta
    const restricoes = extrairRestricoesConsultaRag(consulta);
    const pedeSemContrapartida = normConsulta.includes('sem contrapartida') || normConsulta.includes('fundo perdido') || normConsulta.includes('100') || normConsulta.includes('nao reembolsavel');
    const pedeBolsa = normConsulta.includes('bolsa') || normConsulta.includes('doutor') || normConsulta.includes('mestrado') || normConsulta.includes('uece') || normConsulta.includes('fixacao');
    const pedeEmpresa = normConsulta.includes('empresa') || normConsulta.includes('industria') || normConsulta.includes('startup') || normConsulta.includes('parceria');
    const pedeRapidoRoi = normConsulta.includes('roi') || normConsulta.includes('rapido') || normConsulta.includes('rapida') || normConsulta.includes('menor esforco') || normConsulta.includes('continuo');

    const ranqueados = [];
    indiceVetorialRag.vetoresDocs.forEach(doc => {
      const ed = doc.ed;
      const dias = calcularDiasRestantes(ed.prazo_submissao);
      const isEncerrado = dias !== null && dias < 0;
      if (isEncerrado) return; // RAG foca nos editais vigentes para ação prática

      const simCosseno = calcularSimilaridadeCossenoVetores(vecQ, normaQ, doc.vec, doc.norma);
      const bm25Raw = calcularScoreBm25(tokensConsulta, doc);
      const bm25Norm = Math.min(1, bm25Raw / 12);
      const ml = calcularPredicaoMlEdital(ed);
      const textoDocNorm = normalizarTextoRag(`${ed.orgao} ${ed.titulo} ${ed.valor_financiado} ${ed.contrapartida} ${ed.publico_elegivel} ${ed.ideia_projeto_cais}`);

      let boostIntencao = 0;
      if (pedeSemContrapartida && ml.semContrapartida) boostIntencao += 0.22;
      if (pedeBolsa && (textoDocNorm.includes('bolsa') || textoDocNorm.includes('doutor') || textoDocNorm.includes('mestrado'))) boostIntencao += 0.25;
      if (pedeEmpresa && (textoDocNorm.includes('empresa') || textoDocNorm.includes('industria') || textoDocNorm.includes('startup') || textoDocNorm.includes('embrapii'))) boostIntencao += 0.22;
      if (pedeRapidoRoi) boostIntencao += (ml.indiceRoi / 400);

      // Restrições naturais (valor mínimo, prazo máximo, órgão, foco ICT)
      if (restricoes.valorMinimoReais > 0) {
        const valEd = extrairValorEmReais(ed.valor_financiado);
        if (valEd >= restricoes.valorMinimoReais) boostIntencao += 0.45;
        else if (valEd > 0) boostIntencao -= 0.35;
      }
      if (restricoes.prazoMaximoDias !== null) {
        if (dias !== null && dias >= 0 && dias <= restricoes.prazoMaximoDias) boostIntencao += 0.50;
        else boostIntencao -= 0.40;
      }
      if (restricoes.orgaoAlvo) {
        const bateOrgao = restricoes.orgaoAlvo === 'Petrobras'
          ? editalEnvolvePetrobras(ed)
          : String(ed.orgao || '').toLowerCase().includes(restricoes.orgaoAlvo.toLowerCase());
        boostIntencao += bateOrgao ? 0.45 : -0.25;
      }
      if (restricoes.apenasIct) {
        if (textoDocNorm.includes('ict') || textoDocNorm.includes('universidade')) boostIntencao += 0.25;
      }

      const relevanciaHibrida = (bm25Norm * 0.42) + (simCosseno * 0.38);
      const scoreCombinado = relevanciaHibrida + boostIntencao + ((Number(ed.score_ponderado) || 7) * 0.025) + (ml.indiceRoi * 0.0018);
      const pctMatch = Math.min(99, Math.max(68, Math.round(58 + (relevanciaHibrida * 135) + (Math.max(0, boostIntencao) * 45))));

      ranqueados.push({
        ed,
        ml,
        simCosseno,
        bm25Norm,
        scoreCombinado,
        pctMatch,
        lab: obterLaboratorioCais(ed)
      });
    });

    ranqueados.sort((a, b) => b.scoreCombinado - a.scoreCombinado);
    const topRecuperados = ranqueados.slice(0, 3);

    if (topRecuperados.length === 0) {
      resultadoRagContainer.innerHTML = `<div class="parecer-rag-box">Nenhum edital aberto encontrado para esta busca.</div>`;
      return;
    }

    const primeiro = topRecuperados[0];
    const contrapartidaCurta = truncarTexto(primeiro.ed.contrapartida || 'Sem contrapartida', 48);
    const tituloPrimeiro = String(primeiro.ed.titulo || '').toLowerCase().startsWith(String(primeiro.ed.orgao || '').toLowerCase())
      ? primeiro.ed.titulo
      : `${primeiro.ed.orgao} — ${primeiro.ed.titulo}`;
    const pillFiltrosEntendidos = restricoes.etiquetas.length > 0
      ? `<span class="pill-rag-meta">🎯 ${escapeHtml(restricoes.etiquetas.join(' • '))}</span>`
      : '';

    // Resumo em 1 linha direta + etiquetas curtas (sem paredão de texto)
    let sinteseRagHtml = `
      <div class="parecer-rag-linha">
        <span><strong>💡 Melhor opção hoje:</strong> ${escapeHtml(truncarTexto(tituloPrimeiro, 78))}</span>
        <div class="parecer-rag-pills">
          ${pillFiltrosEntendidos}
          <span class="pill-rag-meta">${primeiro.pctMatch}% compatível</span>
          <span class="pill-rag-meta">⏱️ ~${primeiro.ml.diasPreparo}d preparo</span>
          <span class="pill-rag-meta">${escapeHtml(contrapartidaCurta)}</span>
        </div>
      </div>
    `;

    const cardsRecuperadosHtml = topRecuperados.map((item, idx) => `
      <div class="card-recuperado-rag" data-id="${escapeHtml(item.ed.id_edital)}">
        <div class="topo-card-rag">
          <span class="badge-match-rag">${idx + 1}º • ${item.pctMatch}%</span>
          <span class="badge-tag badge-orgao">${escapeHtml(item.ed.orgao)}</span>
          <span class="nota-circulo font-mono" style="font-size:11px; padding:2px 6px;">${Number(item.ed.score_ponderado || 0).toFixed(1)}</span>
        </div>
        <div class="titulo-card-rag">${escapeHtml(item.ed.titulo)}</div>
        <div class="rodape-card-rag">
          <span>💰 ${escapeHtml(resumirValorCard(item.ed.valor_financiado))}</span>
          <span class="acao-abrir-rag">Abrir &rarr;</span>
        </div>
      </div>
    `).join('');

    resultadoRagContainer.innerHTML = `
      <div class="parecer-rag-box" id="boxTextoParecerRag">
        ${sinteseRagHtml}
      </div>
      <div class="grade-recuperados-rag">
        ${cardsRecuperadosHtml}
      </div>
    `;

    resultadoRagContainer.querySelectorAll('.card-recuperado-rag').forEach(el => {
      el.addEventListener('click', () => {
        const idAlvo = el.getAttribute('data-id');
        const edAlvo = editais.find(item => item.id_edital === idAlvo);
        if (edAlvo) abrirModal(edAlvo);
      });
    });

    // Se o usuário conectou uma chave opcional do Google Gemini nesta sessão e acionou uma consulta interativa, enriquece o parecer via LLM
    const chaveGemini = (sessionStorage.getItem(CHAVE_STORAGE_GEMINI) || '').trim();
    if (chaveGemini && usarLlm && perguntaUsuario) {
      const boxParecer = resultadoRagContainer.querySelector('.parecer-rag-box');
      if (boxParecer) {
        boxParecer.innerHTML += `<div class="status-llm-rag">🤖 <em>Consultando Google Gemini 2.5 Flash com os ${topRecuperados.length} editais mais compatíveis...</em></div>`;
      }
      try {
        const contextoRag = topRecuperados.map((it, i) =>
          `[${i + 1}] Órgão: ${it.ed.orgao} | Título: ${it.ed.titulo} | Nota CAIS: ${it.ed.score_ponderado}/10 | Recurso: ${it.ed.valor_financiado} | Contrapartida: ${it.ed.contrapartida} | Prazo: ${it.ed.prazo_submissao} | Proposta CAIS: ${it.ed.ideia_projeto_cais} | Parceiros: ${it.ed.parceiros_sugeridos}`
        ).join('\n');

        const promptRagLlm = `Você é o Copiloto Estratégico de PD&I do Instituto CAIS (Ceará). Responda em português de forma executiva, direta e prática (máximo 2 parágrafos curtos) à pergunta do pesquisador usando EXCLUSIVAMENTE os editais oficiais recuperados abaixo:\n\nPERGUNTA/PROJETO: ${consulta}\n\nEDITAIS RECUPERADOS (RAG):\n${contextoRag}`;

        const resp = await fetch('https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-goog-api-key': chaveGemini
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: promptRagLlm }] }],
            generationConfig: { temperature: 0.25, maxOutputTokens: 320 }
          })
        });
        if (resp.ok) {
          const jsonLlm = await resp.json();
          const textoLlm = jsonLlm?.candidates?.[0]?.content?.parts?.[0]?.text;
          if (textoLlm && boxParecer) {
            boxParecer.innerHTML = `
              <p><strong>🤖 Parecer Generativo (Gemini 2.5 Flash + RAG Vetorial CAIS):</strong></p>
              <p style="margin-top:4px; white-space:pre-line;">${escapeHtml(textoLlm.trim())}</p>
            `;
          }
        } else {
          const st = resultadoRagContainer.querySelector('.status-llm-rag');
          if (st) st.remove();
        }
      } catch (err) {
        const st = resultadoRagContainer.querySelector('.status-llm-rag');
        if (st) st.remove();
      }
    }
  }

  function atualizarBadgeStatusGemini() {
    if (!labelStatusGemini) return;
    const chave = (sessionStorage.getItem(CHAVE_STORAGE_GEMINI) || '').trim();
    if (chave) {
      labelStatusGemini.textContent = '🟢 Gemini Ativo';
    } else {
      labelStatusGemini.textContent = '⚙️ Gemini';
    }
  }

  function alternarAbaInternaAssistente(qualAba) {
    if (!abaAssistenteBusca || !abaAssistentePrioridades) return;
    const isBusca = qualAba === 'busca';
    abaAssistenteBusca.style.display = isBusca ? 'block' : 'none';
    abaAssistentePrioridades.style.display = isBusca ? 'none' : 'block';
    if (btnAbaAssistenteBusca) btnAbaAssistenteBusca.classList.toggle('ativa', isBusca);
    if (btnAbaAssistentePrioridades) btnAbaAssistentePrioridades.classList.toggle('ativa', !isBusca);
  }

  function configurarEventosCopilotoRagMl() {
    atualizarBadgeStatusGemini();

    if (btnAbaAssistenteBusca) {
      btnAbaAssistenteBusca.addEventListener('click', () => alternarAbaInternaAssistente('busca'));
    }
    if (btnAbaAssistentePrioridades) {
      btnAbaAssistentePrioridades.addEventListener('click', () => alternarAbaInternaAssistente('prioridades'));
    }

    if (btnAbrirCopilotoTopo && painelCopilotoRagMl) {
      btnAbrirCopilotoTopo.addEventListener('click', () => {
        if (corpoCopilotoRagMl) {
          const estavaOculto = painelCopilotoRagMl.style.display === 'none' || corpoCopilotoRagMl.style.display === 'none';
          painelCopilotoRagMl.style.display = estavaOculto ? 'block' : 'none';
          corpoCopilotoRagMl.style.display = estavaOculto ? 'block' : 'none';
          if (textoToggleCopiloto) {
            textoToggleCopiloto.textContent = estavaOculto ? '✕' : '✕';
          }
          if (estavaOculto) {
            painelCopilotoRagMl.classList.remove('minimizado');
            if (btnMinimizarCopiloto) btnMinimizarCopiloto.textContent = '—';
          }
          if (btnToggleCorpoCopiloto) {
            btnToggleCorpoCopiloto.setAttribute('aria-expanded', estavaOculto ? 'true' : 'false');
          }
          if (estavaOculto) {
            painelCopilotoRagMl.scrollIntoView({ behavior: 'smooth', block: 'start' });
            if (inputPerguntaRag) inputPerguntaRag.focus();
          }
        }
      });
    }

    if (btnToggleCorpoCopiloto && corpoCopilotoRagMl) {
      btnToggleCorpoCopiloto.addEventListener('click', () => {
        const oculto = corpoCopilotoRagMl.style.display === 'none';
        corpoCopilotoRagMl.style.display = oculto ? 'block' : 'none';
        if (!oculto && painelCopilotoRagMl) {
          painelCopilotoRagMl.style.display = 'none';
        }
        btnToggleCorpoCopiloto.setAttribute('aria-expanded', oculto ? 'true' : 'false');
        if (textoToggleCopiloto) {
          textoToggleCopiloto.textContent = oculto ? 'Fechar Assistente' : 'Abrir Assistente Inteligente';
        }
      });
    }

    if (btnConfigGeminiKey && boxConfigGemini) {
      btnConfigGeminiKey.addEventListener('click', () => {
        const oculto = boxConfigGemini.style.display === 'none';
        boxConfigGemini.style.display = oculto ? 'block' : 'none';
        if (oculto && inputChaveGeminiUser) {
          inputChaveGeminiUser.value = sessionStorage.getItem(CHAVE_STORAGE_GEMINI) || '';
          inputChaveGeminiUser.focus();
        }
      });
    }

    if (btnSalvarChaveGemini && inputChaveGeminiUser) {
      btnSalvarChaveGemini.addEventListener('click', () => {
        const val = inputChaveGeminiUser.value.trim();
        if (!val) {
          exibirToast('Cole uma chave válida do Google AI Studio ou use o motor RAG Vetorial Local.', 'info');
          return;
        }
        sessionStorage.setItem(CHAVE_STORAGE_GEMINI, val);
        localStorage.removeItem(CHAVE_STORAGE_GEMINI);
        atualizarBadgeStatusGemini();
        if (boxConfigGemini) boxConfigGemini.style.display = 'none';
        exibirToast('Chave Gemini salva apenas nesta sessão (limpa ao fechar a aba)!', 'success');
      });
    }

    if (btnRemoverChaveGemini) {
      btnRemoverChaveGemini.addEventListener('click', () => {
        sessionStorage.removeItem(CHAVE_STORAGE_GEMINI);
        localStorage.removeItem(CHAVE_STORAGE_GEMINI);
        if (inputChaveGeminiUser) inputChaveGeminiUser.value = '';
        atualizarBadgeStatusGemini();
        if (boxConfigGemini) boxConfigGemini.style.display = 'none';
        exibirToast('Modo RAG Vetorial Local (100% gratuito e instantâneo) ativado.', 'info');
      });
    }

    if (btnExecutarRag && inputPerguntaRag) {
      btnExecutarRag.addEventListener('click', () => {
        executarConsultaRag(inputPerguntaRag.value, true);
      });
      inputPerguntaRag.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          executarConsultaRag(inputPerguntaRag.value, true);
        }
      });
    }

    if (chipsPromptsRag) {
      chipsPromptsRag.addEventListener('click', (e) => {
        const chip = e.target.closest('.chip-prompt-ia');
        if (!chip) return;
        chipsPromptsRag.querySelectorAll('.chip-prompt-ia').forEach(c => c.classList.remove('ativo'));
        chip.classList.add('ativo');
        const promptTxt = chip.getAttribute('data-prompt') || '';
        if (inputPerguntaRag) inputPerguntaRag.value = promptTxt;
        executarConsultaRag(promptTxt, true);
      });
    }

    if (btnMinimizarCopiloto && painelCopilotoRagMl) {
      btnMinimizarCopiloto.addEventListener('click', (e) => {
        e.stopPropagation();
        const min = painelCopilotoRagMl.classList.toggle('minimizado');
        btnMinimizarCopiloto.textContent = min ? '▢' : '—';
        btnMinimizarCopiloto.title = min ? 'Restaurar Assistente' : 'Minimizar Assistente';
      });
    }

    // Tornar o widget do Assistente IA arrastável pelo cabeçalho (Pointer Events: mouse + touch)
    const cabecalhoCopiloto = painelCopilotoRagMl ? painelCopilotoRagMl.querySelector('.cabecalho-copiloto-ml') : null;
    if (cabecalhoCopiloto && painelCopilotoRagMl) {
      let arrastando = false;
      let offsetX = 0;
      let offsetY = 0;
      cabecalhoCopiloto.addEventListener('pointerdown', (e) => {
        if (e.target.closest('button') || window.innerWidth <= 768) return;
        arrastando = true;
        const rect = painelCopilotoRagMl.getBoundingClientRect();
        offsetX = e.clientX - rect.left;
        offsetY = e.clientY - rect.top;
        painelCopilotoRagMl.style.right = 'auto';
        painelCopilotoRagMl.style.left = `${rect.left}px`;
        painelCopilotoRagMl.style.top = `${rect.top}px`;
        cabecalhoCopiloto.setPointerCapture(e.pointerId);
      });
      cabecalhoCopiloto.addEventListener('pointermove', (e) => {
        if (!arrastando) return;
        const maxLeft = Math.max(8, window.innerWidth - painelCopilotoRagMl.offsetWidth - 8);
        const maxTop = Math.max(8, window.innerHeight - 64);
        const novoLeft = Math.min(maxLeft, Math.max(8, e.clientX - offsetX));
        const novoTop = Math.min(maxTop, Math.max(8, e.clientY - offsetY));
        painelCopilotoRagMl.style.left = `${novoLeft}px`;
        painelCopilotoRagMl.style.top = `${novoTop}px`;
      });
      const encerrarArraste = () => { arrastando = false; };
      cabecalhoCopiloto.addEventListener('pointerup', encerrarArraste);
      cabecalhoCopiloto.addEventListener('pointercancel', encerrarArraste);
    }

    // Redimensionamento lateral da direita para a esquerda pela borda esquerda do Assistente IA
    const alcaEsquerdaIA = document.getElementById('alcaResizeEsquerdaIA');
    if (alcaEsquerdaIA && painelCopilotoRagMl) {
      let redimensionando = false;
      let startX = 0;
      let startWidth = 410;
      let anchoredRight = 20;
      let usaLeft = false;

      alcaEsquerdaIA.addEventListener('pointerdown', (e) => {
        if (window.innerWidth <= 768 || painelCopilotoRagMl.classList.contains('minimizado')) return;
        e.preventDefault();
        e.stopPropagation();
        redimensionando = true;
        const rect = painelCopilotoRagMl.getBoundingClientRect();
        startX = e.clientX;
        startWidth = rect.width;
        anchoredRight = rect.right;
        usaLeft = Boolean(painelCopilotoRagMl.style.left && painelCopilotoRagMl.style.left !== 'auto');
        alcaEsquerdaIA.setPointerCapture(e.pointerId);
      });

      alcaEsquerdaIA.addEventListener('pointermove', (e) => {
        if (!redimensionando) return;
        const delta = startX - e.clientX; // puxar para esquerda aumenta largura
        const maxLarg = Math.min(820, window.innerWidth - 24);
        const novaLarg = Math.max(320, Math.min(maxLarg, startWidth + delta));
        painelCopilotoRagMl.style.width = `${novaLarg}px`;
        if (usaLeft) {
          painelCopilotoRagMl.style.left = `${Math.max(8, anchoredRight - novaLarg)}px`;
        }
      });

      const pararResize = () => { redimensionando = false; };
      alcaEsquerdaIA.addEventListener('pointerup', pararResize);
      alcaEsquerdaIA.addEventListener('pointercancel', pararResize);
    }
  }
});
