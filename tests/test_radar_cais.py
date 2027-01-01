"""
Suíte Oficial de Testes Automatizados e Quality Gate — Radar CAIS
Execução:
    python -m unittest discover -s tests -v
"""

import csv
import json
import re
import sqlite3
import sys
import unittest
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BASE_DIR))

import agente_editais_cais as ag  # noqa: E402


class TestRadarCais(unittest.TestCase):
    """Valida integridade dos dados, regras de negócio, segurança, frontend e automação."""

    @classmethod
    def setUpClass(cls):
        cls.dados_root = json.loads((BASE_DIR / "historico_editais.json").read_text(encoding="utf-8"))
        cls.dados_front = json.loads((BASE_DIR / "frontend" / "historico_editais.json").read_text(encoding="utf-8"))
        cls.editais = cls.dados_root.get("editais", {})

    def test_01_sincronia_json_sqlite_csv(self):
        """Garante que JSON raiz, JSON do frontend, SQLite e planilha CSV estão 100% sincronizados."""
        editais_front = self.dados_front.get("editais", {})
        self.assertEqual(len(self.editais), len(editais_front), "Dessincronia entre JSON raiz e frontend/historico_editais.json")
        self.assertGreaterEqual(len(self.editais), 50, "Quantidade de editais abaixo do mínimo esperado (50)")

        with sqlite3.connect(BASE_DIR / "banco_editais_cais.db") as conn:
            total_db = conn.execute("SELECT COUNT(*) FROM editais").fetchone()[0]
        self.assertEqual(total_db, len(self.editais), f"SQLite ({total_db}) dessincronizado do JSON ({len(self.editais)})")

        with (BASE_DIR / "pipeline_oportunidades_cais.csv").open("r", encoding="utf-8-sig") as f:
            linhas_csv = list(csv.reader(f))
        self.assertEqual(len(linhas_csv), len(self.editais) + 1, "Quantidade de linhas no CSV difere do total de editais + cabeçalho")

        titulos = [ed.get("titulo", "").strip() for ed in self.editais.values()]
        links = [ed.get("link", "").strip() for ed in self.editais.values()]
        self.assertEqual(len(titulos), len(set(titulos)), "Existem títulos duplicados na base de editais")
        self.assertEqual(len(links), len(set(links)), "Existem links duplicados na base de editais")

    def test_02_qualidade_factual_e_ausencia_de_ruido(self):
        """Impõe ausência de lixo de scraping, links quebrados ou valores truncados nos editais."""
        for id_ed, ed in self.editais.items():
            link = ed.get("link", "")
            resumo = ed.get("resumo_objetivo", "")
            valor = ed.get("valor_financiado", "")
            titulo = ed.get("titulo", "")

            self.assertTrue(link.startswith(("http://", "https://")), f"Link inválido em {id_ed}: {link}")
            self.assertNotIn("news.confap.org.br", link.lower(), f"Notícia em vez de edital em {id_ed}")
            self.assertNotIn("Acessibilidade | Alto Contraste", resumo, f"Ruído de menu FINEP em {id_ed}")
            self.assertNotIn("= Home = Categorias", resumo, f"Ruído de menu SENAI em {id_ed}")
            self.assertFalse(resumo.startswith(("= Categoria", "Info ")), f"Ruído residual no resumo de {id_ed}")
            self.assertNotIn(valor, ("R$ 30,0 mil", "R$ 15,0 mil", "R$ 1 mil", "R$ 2 mil", "R$ 1.000.000,00 Mil"), f"Valor truncado em {id_ed}: {valor}")
            self.assertNotEqual(titulo.strip().lower(), "busca de chamadas abertas", f"Título genérico de página de busca em {id_ed}")
            self.assertNotIn("consultar cronograma", str(ed.get("prazo_submissao", "")).lower(), f"Prazo não extraído do PDF/página em {id_ed}")
            self.assertTrue(bool(ed.get("cronograma_etapas")), f"Campo cronograma_etapas ausente em {id_ed}")
            self.assertFalse(ag.eh_noticia_ou_resultado(titulo, link), f"Notícia ou chamada encerrada indevida em editais ({id_ed}): {titulo}")

    def test_03_matematica_score_e_semaforo_de_prazos(self):
        """Valida o cálculo da Nota CAIS (0 a 10) e impede que editais vencidos recebam recomendação GO."""
        exemplo = {
            "nota_aderencia": 10.0,
            "nota_chance_aprovacao": 8.0,
            "nota_financeira": 8.0,
            "nota_complexidade": 2.0,  # Viabilidade = 10 - 2 = 8.0
        }
        # 10*0.40 (4.0) + 8*0.25 (2.0) + 8*0.20 (1.6) + 8*0.15 (1.2) = 8.8
        self.assertAlmostEqual(ag.calcular_score_ponderado(exemplo), 8.8, places=2)

        for id_ed, ed in self.editais.items():
            esperado = ag.calcular_score_ponderado(ed)
            atual = float(ed.get("score_ponderado", 0))
            self.assertAlmostEqual(atual, esperado, delta=0.01, msg=f"Score divergente no edital {id_ed}")

            dias = ag.calcular_dias_restantes(ed.get("prazo_submissao", ""))
            decisao = ed.get("decisao_recomendada", "")
            if dias is not None and dias < 0:
                self.assertIn("NO-GO", decisao, f"Edital vencido ({ed.get('prazo_submissao')}) marcado como ativo em {id_ed}")

    def test_04_seguranca_csv_e_servidor_local(self):
        """Verifica proteções contra CSV Formula Injection e Path Traversal no servidor local."""
        self.assertEqual(ag._sanitizar_celula_csv("=CMD|' /C calc'!A0"), "'=CMD|' /C calc'!A0")
        self.assertEqual(ag._sanitizar_celula_csv("+10+20"), "'+10+20")
        self.assertEqual(ag._sanitizar_celula_csv("-2+5"), "'-2+5")
        self.assertEqual(ag._sanitizar_celula_csv("@SUM(A1:A2)"), "'@SUM(A1:A2)")

        ps1_txt = (BASE_DIR / "servidor_local.ps1").read_text(encoding="utf-8")
        self.assertIn("StartsWith($frontendDirFull", ps1_txt, "Proteção Path Traversal ausente em servidor_local.ps1")
        self.assertIn("X-Content-Type-Options", ps1_txt, "Header X-Content-Type-Options ausente em servidor_local.ps1")
        self.assertIn("Permissions-Policy", ps1_txt, "Header Permissions-Policy ausente em servidor_local.ps1")

        html_txt = (BASE_DIR / "frontend" / "index.html").read_text(encoding="utf-8")
        js_txt = (BASE_DIR / "frontend" / "app.js").read_text(encoding="utf-8")
        self.assertIn("Content-Security-Policy", html_txt, "Meta CSP ausente em frontend/index.html")
        self.assertIn("sanitizarUrlSegura", js_txt, "Sanitização de protocolo URL ausente em frontend/app.js")
        self.assertIn("x-goog-api-key", js_txt, "Chave Gemini deve ser enviada no header x-goog-api-key e não na URL")
        self.assertNotIn("ghp_", js_txt + html_txt, "Token GitHub vazado no frontend!")

    def test_05_frontend_dom_e_responsividade_mobile(self):
        """Garante que todos os IDs usados pelo JS existem no HTML e que as regras mobile estão ativas."""
        html_txt = (BASE_DIR / "frontend" / "index.html").read_text(encoding="utf-8")
        js_txt = (BASE_DIR / "frontend" / "app.js").read_text(encoding="utf-8")
        css_txt = (BASE_DIR / "frontend" / "style.css").read_text(encoding="utf-8")

        ids_js = set(re.findall(r"getElementById\('([^']+)'\)", js_txt))
        ids_html = set(re.findall(r'id="([^"]+)"', html_txt))
        faltando = ids_js - ids_html - {"modalPublico"}
        self.assertFalse(faltando, f"IDs referenciados no app.js mas ausentes no index.html: {faltando}")

        self.assertEqual(css_txt.count("{"), css_txt.count("}"), "Chaves desbalanceadas no frontend/style.css")
        self.assertEqual(js_txt.count("{"), js_txt.count("}"), "Chaves desbalanceadas no frontend/app.js")
        self.assertIn("@media (max-width: 768px)", css_txt, "Media query mobile ausente no style.css")
        self.assertIn("overflow-x: clip", css_txt, "Proteção de overflow horizontal mobile ausente no style.css")
        self.assertIn("100dvh", css_txt, "Altura dinâmica mobile (100dvh) ausente no modal")
        self.assertIn("construirIndiceVetorialRag", js_txt, "Motor RAG Vetorial TF-IDF ausente no app.js")
        self.assertIn("calcularScoreBm25", js_txt, "Motor RAG BM25 ausente no app.js")
        self.assertIn("extrairRestricoesConsultaRag", js_txt, "Parser de restrições naturais RAG ausente no app.js")
        self.assertIn("construirPerfilAprendizadoEquipe", js_txt, "Aprendizado online Rocchio ausente no app.js")
        self.assertIn("lista-fatores-xai", css_txt, "Estilos XAI ausentes no style.css")
        self.assertIn("calcularPredicaoMlEdital", js_txt, "Motor Preditivo de Machine Learning ausente no app.js")
        self.assertIn("painelCopilotoRagMl", html_txt, "Painel do Copiloto RAG + ML ausente no index.html")
        self.assertIn("montarTextoConviteParceiro", js_txt, "Gerador de Convite para Parceiro ausente no app.js")
        self.assertIn("btnCopiarConviteParceiro", html_txt, "Botão de Convite para Parceiro ausente no index.html")
        self.assertIn("btnMapaBolso", html_txt, "Botão discreto Mapa Top 5 ausente no index.html")
        self.assertIn("abrirMapaBolsoTop5", js_txt, "Tela executiva Mapa Top 5 ausente no app.js")
        self.assertIn("btnToggleFiltros", html_txt, "Botão de encolher/expandir filtros ausente no index.html")
        self.assertIn("btnCopiarLinkEdital", html_txt, "Botão de link direto do edital ausente no index.html")
        self.assertIn('data-tipo="novos"', html_txt, "Chip de filtro Novos (7d) ausente no index.html")
        self.assertTrue(hasattr(ag, "detectar_retificacao_edital"), "Detector de retificações ausente em agente_editais_cais.py")
        self.assertTrue(hasattr(ag, "atualizar_saude_fontes"), "Monitor de saúde das fontes ausente em agente_editais_cais.py")
        self.assertTrue(hasattr(ag, "obter_top5_vigentes_cais"), "Gerador do Top 5 semanal ausente em agente_editais_cais.py")
        self.assertIn("DTEND;VALUE=DATE:${dtFim}", js_txt, "Evento .ics deve usar DTEND exclusivo (dia seguinte, RFC 5545)")
        self.assertTrue(hasattr(ag, "io"), "Módulo padrão 'io' deve estar importado em agente_editais_cais.py para leitura de PDF")
        self.assertEqual(ag._extrair_texto_pdf_bytes(b"not-a-pdf"), "", "Extrator de PDF deve falhar de forma controlada sem NameError")

    def test_06_workflow_github_actions(self):
        """Verifica se o workflow diário executa os testes antes de publicar e não bloqueia o build do GitHub Pages."""
        wf_txt = (BASE_DIR / ".github" / "workflows" / "monitor_editais.yml").read_text(encoding="utf-8")
        self.assertIn("unittest", wf_txt, "O workflow diário deve rodar a suíte de testes antes de publicar")
        self.assertIn("concurrency:", wf_txt, "O workflow deve declarar concurrency para evitar conflito de push")
        # O commit da branch gh-pages não pode ter [skip ci], senão o GitHub Pages ignora o deploy do site
        linhas_gh_pages = wf_txt.split("gh-pages")[-2] if "gh-pages" in wf_txt else ""
        self.assertNotIn("[skip ci]", linhas_gh_pages, "O commit na branch gh-pages não deve conter [skip ci]")

    def test_07_conectores_api_e_saude_diaria(self):
        """Garante que a API FINEP, o filtro de ruído externo e o monitoramento diário seguem íntegros."""
        self.assertTrue(hasattr(ag, "_extrair_finep_api_liferay"), "Conector API REST da FINEP ausente")
        self.assertTrue(hasattr(ag, "verificar_saude_sistema_online"), "Health-check diário ausente")
        self.assertTrue(hasattr(ag, "_formatar_erro_portal_amigavel"), "Formatador amigável de erros ausente")

        msg_amigavel = ag._formatar_erro_portal_amigavel("HTTPSConnectionPool(host='www.gov.br'): Max retries exceeded")
        self.assertNotIn("HTTPSConnectionPool", msg_amigavel, "Mensagem amigável não deve expor stack técnico")

        # Bloqueio externo/timeout de 3+ dias NÃO deve disparar spam; erro 404 real SIM
        mem_fake = {}
        for _ in range(3):
            alertas_ext = ag.atualizar_saude_fontes(
                mem_fake,
                {
                    "https://www.gov.br/cnpq": {"orgao": "CNPq", "ok": False, "erro": "Max retries exceeded"},
                    "https://exemplo.org/404": {"orgao": "Teste404", "ok": False, "erro": "HTTP 404 Not Found"},
                },
            )
        orgaos_alertados = [a["orgao"] for a in alertas_ext]
        self.assertNotIn("CNPq", orgaos_alertados, "Timeout externo não deve gerar alerta de spam")
        self.assertIn("Teste404", orgaos_alertados, "Erro 404 persistente (3 dias) deve gerar alerta")

        tit_norm = ag._normalizar_titulo_caixa_alta("CHAMADA CNPQ Nº 38/2026 - INOVAÇÃO EM IA PARA O SUS E ICTS NO BRASIL")
        self.assertEqual(tit_norm, "Chamada CNPq nº 38/2026 - Inovação em IA para o SUS e ICTs no Brasil")

        # Trava de recência: nunca aceitar cronograma antigo de 2024 como edital atual
        self.assertFalse(ag._eh_data_edital_recente("15/10/2024"), "Cronograma de 2024 deve ser rejeitado")
        self.assertTrue(ag._eh_data_edital_recente("03/04/2027"), "Cronograma vigente de 2027 deve ser aceito")
        self.assertTrue(ag._eh_data_edital_recente("Fluxo Contínuo"), "Fluxo Contínuo deve ser aceito")

    def test_08_integridade_metadados_e_urls_seguras(self):
        """Garante metadados válidos (score 0-10, data_descoberta DD/MM/AAAA e URLs seguras) em 100% da base."""
        for id_ed, ed in self.editais.items():
            score = float(ed.get("score_ponderado", -1))
            self.assertGreaterEqual(score, 0.0, f"Score negativo em {id_ed}")
            self.assertLessEqual(score, 10.0, f"Score acima de 10 em {id_ed}")
            link_low = str(ed.get("link", "")).strip().lower()
            self.assertFalse(link_low.startswith(("javascript:", "data:", "vbscript:")), f"Protocolo inseguro em {id_ed}")
            data_desc = str(ed.get("data_descoberta", ""))
            self.assertRegex(data_desc, r"^\d{2}/\d{2}/20\d{2}$", f"data_descoberta inválida em {id_ed}: {data_desc}")

    def test_09_alerta_degradacao_silenciosa_scrapers(self):
        """Valida detecção de degradação silenciosa (HTTP 200 com 0 itens, queda >=70%, estrutura inválida) sem falsos positivos."""
        mem_teste = {}
        url_portal = "https://portal.exemplo.gov.br/editais"

        # 1. Simula 3 ciclos saudáveis com 10 itens brutos e 0 novos -> zero falso positivo
        for _ in range(3):
            alertas = ag.atualizar_saude_fontes(
                mem_teste,
                {
                    url_portal: {
                        "orgao": "PortalTeste",
                        "ok": True,
                        "status_codigo": 200,
                        "itens_brutos_portal": 10,
                        "novos_extraidos": 0,
                        "latencia_ms": 120,
                        "sub_falhas": 0,
                        "estrutura_ok": True,
                    }
                },
            )
            self.assertEqual(alertas, [], "Portal com itens_brutos > 0 e novos == 0 não pode gerar falso positivo")

        # 2. Queda abrupta de 10 para 2 itens (80% de queda >= 70%) -> deve alertar QUEDA_ABRUPTA_VOLUME
        alertas_queda = ag.atualizar_saude_fontes(
            mem_teste,
            {
                url_portal: {
                    "orgao": "PortalTeste",
                    "ok": True,
                    "status_codigo": 200,
                    "itens_brutos_portal": 2,
                    "novos_extraidos": 0,
                    "latencia_ms": 140,
                    "sub_falhas": 0,
                    "estrutura_ok": True,
                }
            },
        )
        self.assertEqual(len(alertas_queda), 1)
        self.assertEqual(alertas_queda[0].get("tipo_anomalia"), "QUEDA_ABRUPTA_VOLUME")

        # 3. HTTP 200 com 0 itens brutos por 2 ciclos seguidos -> deve alertar ZERO_BRUTO_COM_HTTP_200
        alertas_z1 = ag.atualizar_saude_fontes(
            mem_teste,
            {
                url_portal: {
                    "orgao": "PortalTeste",
                    "ok": True,
                    "status_codigo": 200,
                    "itens_brutos_portal": 0,
                    "novos_extraidos": 0,
                    "latencia_ms": 95,
                    "sub_falhas": 0,
                    "estrutura_ok": True,
                }
            },
        )
        self.assertEqual(alertas_z1, [], "1º ciclo com 0 itens deve aguardar confirmação antes de alertar")
        alertas_z2 = ag.atualizar_saude_fontes(
            mem_teste,
            {
                url_portal: {
                    "orgao": "PortalTeste",
                    "ok": True,
                    "status_codigo": 200,
                    "itens_brutos_portal": 0,
                    "novos_extraidos": 0,
                    "latencia_ms": 98,
                    "sub_falhas": 0,
                    "estrutura_ok": True,
                }
            },
        )
        self.assertEqual(len(alertas_z2), 1)
        self.assertEqual(alertas_z2[0].get("tipo_anomalia"), "ZERO_BRUTO_COM_HTTP_200")

        # 4. Mudança de estrutura HTML (estrutura_ok=False) -> alerta imediato MUDANCA_ESTRUTURA_HTML
        alertas_html = ag.atualizar_saude_fontes(
            mem_teste,
            {
                "https://portal.quebrado.gov.br": {
                    "orgao": "PortalQuebrado",
                    "ok": True,
                    "status_codigo": 200,
                    "itens_brutos_portal": 0,
                    "novos_extraidos": 0,
                    "latencia_ms": 60,
                    "sub_falhas": 0,
                    "estrutura_ok": False,
                }
            },
        )
        self.assertEqual(len(alertas_html), 1)
        self.assertEqual(alertas_html[0].get("tipo_anomalia"), "MUDANCA_ESTRUTURA_HTML")

    def test_10_calibracao_sem_colisao_titulos_e_editais(self):
        """Garante que CNPq 27/2026, EMBRAPII Unidades 01/2026 e chamadas SESI não colidam com regras erradas."""
        cnpq_27 = ag.calibrar_edital_cais({
            "orgao": "CNPq",
            "titulo": "Chamada CNPq/MCTI/FNDCT - CT-HIDRO Nº 27/2026 - Vulnerabilidades em Eventos Climáticos Extremos",
            "link": "https://www.gov.br/cnpq/pt-br/chamadas/todas-as-chamadas/chamadas-2026/chamada-no-27-2026/chamada-publica-cnpq-N-27-2026",
            "prazo_submissao": "01/02/2027",
        })
        self.assertIn("27/2026", cnpq_27["titulo"])
        self.assertNotIn("34/2026", cnpq_27["titulo"])

        embrapii_if = ag.calibrar_edital_cais({
            "orgao": "EMBRAPII",
            "titulo": "Chamada Pública de Unidades EMBRAPII nº 01/2026",
            "link": "https://embrapii.org.br/chamadas-publicas/chamada-publica-de-unidades-embrapii-no-01-2026/",
            "prazo_submissao": "30/03/2027",
        })
        self.assertIn("01/2026", embrapii_if["titulo"])
        self.assertNotIn("03/2025", embrapii_if["titulo"])
        self.assertIn("NO-GO", embrapii_if["decisao_recomendada"])

        inova_mes = ag.calibrar_edital_cais({
            "orgao": "SENAI / Plataforma Inovação para a Indústria",
            "titulo": "INOVA MES (SESI) Apoiar e financiar projetos que potencializem o atendimento à missão do MES.",
            "link": "https://www.portaldaindustria.com.br/canais/plataforma-inovacao-para-industria/categoria/inova-mes/",
            "prazo_submissao": "Fluxo Contínuo",
        })
        self.assertNotIn("Estação Saúde Conectada", inova_mes["resumo_objetivo"])
        self.assertEqual(inova_mes["prazo_submissao"], "Fluxo Contínuo")

    def test_11_pipeline_sem_contaminacao_mover_horizon_ruido(self):
        """Garante separação Mover/SENAI, Smart Factory próprio, Horizon sem colisão de Apply AI e limpeza de ruído."""
        mover = ag.calibrar_edital_cais({
            "orgao": "Programa Mover (MDIC/FUNDEP)",
            "titulo": "Programa Mover (MDIC/FUNDEP) — Linha IV: Conecta Mais (Submissão Aberta)",
            "link": "https://conectamais.ind.br/documentos/",
            "prazo_submissao": "Fluxo Contínuo",
        })
        self.assertNotIn("Aliança Industrial SENAI", mover["valor_financiado"])
        self.assertNotIn("Aliança Industrial", mover["resumo_objetivo"])

        smart = ag.calibrar_edital_cais({
            "orgao": "SENAI / Plataforma Inovação para a Indústria",
            "titulo": "Smart Factory (SENAI) Desenvolvimento e aplicação de tecnologias 4.0",
            "link": "https://www.portaldaindustria.com.br/canais/plataforma-inovacao-para-industria/categoria/smart-factory/",
            "prazo_submissao": "Fluxo Contínuo",
        })
        self.assertNotIn("Aliança Industrial", smart["resumo_objetivo"])

        horizon_01 = ag.calibrar_edital_cais({
            "orgao": "Horizon Europe (União Europeia)",
            "titulo": "Horizon Europe (HORIZON-CL4-2026-04-DIGITAL-EMERGING-01): Apply AI: Pilot of the Science for AI Pillar of RAISE",
            "link": "https://ec.europa.eu/info/funding-tenders/opportunities/portal/screen/opportunities/topic-details/horizon-cl4-2026-04-digital-emerging-01",
            "prazo_submissao": "15/04/2026",
        })
        self.assertNotIn("DIGITAL-EMERGING-04", horizon_01["resumo_objetivo"])

        limpo_funcap = ag._limpar_ruido_portal("Demanda Espontânea 2026 E-mail: Senha: Lembrar Senha Novo Solicitante")
        self.assertEqual(limpo_funcap, "Demanda Espontânea 2026")
        limpo_cnpq = ag._limpar_ruido_portal("Chamada CNPq Nº 38/2026 Compartilhe: Compartilhe por Facebook Compartilhe por Twitter")
        self.assertEqual(limpo_cnpq, "Chamada CNPq Nº 38/2026")

    def test_12_qualidade_sem_explosao_duplicacao_resumos(self):
        """Impede explosão de resumos idênticos por colisão de templates entre editais distintos."""
        from collections import Counter
        contagem = Counter(
            ed.get("resumo_objetivo", "").strip()
            for ed in self.editais.values()
            if ed.get("resumo_objetivo", "").strip()
        )
        maior_repeticao = max(contagem.values()) if contagem else 0
        self.assertLessEqual(
            maior_repeticao,
            4,
            f"Resumo repetido em excesso na base ({maior_repeticao}x): {contagem.most_common(1)}",
        )

    def test_13_etapa2_pncp_score_e_ci_e_protagonismo(self):
        """Valida diferenciação PNCP Pregão vs CPSI, Top 5 com prazo definido, ordem segura do CI e filtro de Protagonismo."""
        pregao = ag.calibrar_edital_cais({
            "orgao": "PNCP — Compras Públicas",
            "titulo": "PNCP (Pregão - Eletrônico) — PREFEITURA X: Edital nº 10/2026 (Desenvolvimento de software)",
            "link": "https://pncp.gov.br/app/editais/00000000000100/2026/10",
            "prazo_submissao": "30/03/2027",
        })
        cpsi = ag.calibrar_edital_cais({
            "orgao": "PNCP — Compras Públicas",
            "titulo": "CPSI (Marco Legal da Inovação) — PREFEITURA Y: Edital nº 11/2026 (Contrato Público de Solução Inovadora)",
            "link": "https://pncp.gov.br/app/editais/00000000000100/2026/11",
            "prazo_submissao": "30/03/2027",
        })
        self.assertLess(pregao["score_ponderado"], 6.5)
        self.assertGreaterEqual(cpsi["score_ponderado"], 8.5)

        top5_prazo = ag.obter_top5_prazo_definido_cais(self.editais)
        for ed in top5_prazo:
            dias = ag.calcular_dias_restantes(ed.get("prazo_submissao", ""))
            self.assertIsNotNone(dias)
            self.assertGreaterEqual(dias, 0)

        wf_txt = (BASE_DIR / ".github" / "workflows" / "monitor_editais.yml").read_text(encoding="utf-8")
        self.assertLess(wf_txt.index("unittest"), wf_txt.index("--notificar-ultimo-relatorio"))

        html_txt = (BASE_DIR / "frontend" / "index.html").read_text(encoding="utf-8")
        js_txt = (BASE_DIR / "frontend" / "app.js").read_text(encoding="utf-8")
        self.assertIn('id="filtroProtagonismo"', html_txt)
        self.assertIn("obterProtagonismoEdital", js_txt)

    def test_14_conectores_html_offline_fixtures(self):
        """Testa parsers e conectores com fixtures HTML/JSON offline sem depender da rede."""
        from unittest.mock import MagicMock, patch

        html_cnpq = """
        <html><body>
          <a href="/pt-br/chamadas/todas-as-chamadas/chamadas-2026/chamada-no-27-2026/chamada-publica-cnpq-N-27-2026">
            Chamada CNPq/MCTI/FNDCT Nº 27/2026 - Vulnerabilidades em Eventos Climáticos Extremos (Prazo: 01/02/2027)
          </a>
          <a href="/pt-br/noticias/resultado-preliminar-2026">Resultado Preliminar da Chamada 10/2026</a>
        </body></html>
        """
        resp_mock = MagicMock()
        resp_mock.status_code = 200
        resp_mock.text = html_cnpq
        resp_mock.content = html_cnpq.encode("utf-8")
        resp_mock.encoding = "utf-8"

        sessao_mock = MagicMock()
        sessao_mock.get.return_value = resp_mock

        fonte_cnpq = {
            "orgao": "CNPq",
            "url": "https://www.gov.br/cnpq/pt-br/chamadas/todas-as-chamadas",
            "foco": "Fomento científico e tecnológico",
        }
        saude_out = {}
        with patch.object(ag, "criar_sessao_http", return_value=sessao_mock):
            cands = ag.extrair_candidatos_fonte(fonte_cnpq, set(), saude_out)

        self.assertTrue(any("27-2026" in c.get("link", "") for c in cands), "Conector CNPq deve extrair Chamada 27/2026 da fixture HTML")
        self.assertFalse(any("resultado-preliminar" in c.get("link", "") for c in cands), "Notícia/resultado deve ser filtrada")
        self.assertTrue(saude_out[fonte_cnpq["url"]]["ok"])

    def test_15_notificacoes_modal_e_resumo_semanal(self):
        """Valida modal de novidades no frontend, conector Vivo RSS offline e Resumo Executivo Semanal."""
        from unittest.mock import MagicMock, patch
        html_fe = (BASE_DIR / "frontend" / "index.html").read_text(encoding="utf-8")
        css_fe = (BASE_DIR / "frontend" / "style.css").read_text(encoding="utf-8")
        js_fe = (BASE_DIR / "frontend" / "app.js").read_text(encoding="utf-8")
        for req_id in ("fundoModalNoticia", "tituloModalNoticia", "conteudoNoticiaModal", "btnFecharNoticiaModal"):
            self.assertIn(req_id, html_fe)
        self.assertIn("abrirModalNoticia", js_fe)
        self.assertIn(".item-popover-alerta", css_fe)
        self.assertIn(".resumo-item-popover", css_fe)

        rss_vivo = """<?xml version="1.0" encoding="UTF-8"?>
        <rss version="2.0"><channel><item>
          <title>BNCC Computação e IA na educação - Fundação Telefônica Vivo</title>
          <link>https://news.google.com/rss/articles/exemplo123</link>
          <description>BNCC Computação e IA na educação   Fundação Telefônica Vivo</description>
        </item></channel></rss>"""
        resp_rss = MagicMock()
        resp_rss.status_code = 200
        resp_rss.text = rss_vivo
        sessao_rss = MagicMock()
        sessao_rss.get.return_value = resp_rss
        fonte_vivo = {"orgao": "Fundação Telefônica Vivo", "url": "https://www.fundacaotelefonicavivo.org.br/", "foco": "IA"}
        with patch.object(ag, "criar_sessao_http", return_value=sessao_rss):
            cands_v = ag.extrair_candidatos_fonte(fonte_vivo, set(), {})
        self.assertEqual(len(cands_v), 1)
        self.assertEqual(cands_v[0].get("is_noticia"), "1")
        self.assertIn("Inteligência Artificial", cands_v[0].get("contexto_listagem", ""))

        mem = ag.carregar_memoria()
        md_sem, html_sem = ag.gerar_resumo_executivo_semanal(mem)
        self.assertIn("Mudanças de Prazo", md_sem)
        self.assertIn("Top Editais Prioritários", md_sem)
        self.assertIn("INSTITUTO CAIS", html_sem)

    def test_16_destinatarios_email_dinamicos(self):
        """Valida carga combinada de EMAIL_DESTINO, arquivo local e Google Sheets com deduplicação."""
        import os
        import tempfile
        from unittest.mock import MagicMock, patch

        with tempfile.TemporaryDirectory() as tmp:
            arq = Path(tmp) / "destinatarios_email.txt"
            arq.write_text(
                "# Comentario ignorado\nfulano@institutocais.org.br\nJOAO@institutocais.org.br\n",
                encoding="utf-8",
            )
            resp_mock = MagicMock()
            resp_mock.raise_for_status.return_value = None
            resp_mock.json.return_value = {
                "ok": True,
                "emails": ["maria@institutocais.org.br", "fulano@institutocais.org.br", "invalido"],
            }
            with patch.dict(
                os.environ,
                {
                    "EMAIL_DESTINO": "joao@institutocais.org.br, anderson.nunes@institutocais.org.br",
                    "SHEETS_DESTINATARIOS_URL": "https://script.google.com/macros/s/fake/exec?acao=destinatarios",
                },
                clear=False,
            ), patch.object(ag.requests, "get", return_value=resp_mock):
                lista = ag.carregar_destinatarios_email(arquivo_local=arq)
                lista_padrao = ag.carregar_destinatarios_email()
                self.assertIn("joao@institutocais.org.br", lista_padrao)

        self.assertEqual(
            lista,
            [
                "joao@institutocais.org.br",
                "anderson.nunes@institutocais.org.br",
                "fulano@institutocais.org.br",
                "maria@institutocais.org.br",
            ],
        )


if __name__ == "__main__":
    unittest.main(verbosity=2)
