from pathlib import Path
from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_ALIGN_VERTICAL, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "docs" / "Diagnostico-paleta-de-cores-Health365.docx"


def set_cell_fill(cell, color):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), color.replace("#", ""))


def set_cell_margins(cell, top=110, start=130, bottom=110, end=130):
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
    tc_mar = tc_pr.first_child_found_in("w:tcMar")
    if tc_mar is None:
        tc_mar = OxmlElement("w:tcMar")
        tc_pr.append(tc_mar)
    for edge, value in (("top", top), ("start", start), ("bottom", bottom), ("end", end)):
        node = tc_mar.find(qn(f"w:{edge}"))
        if node is None:
            node = OxmlElement(f"w:{edge}")
            tc_mar.append(node)
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")


def set_table_borders(table, color="D9D9D9", size="6"):
    tbl_pr = table._tbl.tblPr
    borders = tbl_pr.find(qn("w:tblBorders"))
    if borders is None:
        borders = OxmlElement("w:tblBorders")
        tbl_pr.append(borders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        tag = borders.find(qn(f"w:{edge}"))
        if tag is None:
            tag = OxmlElement(f"w:{edge}")
            borders.append(tag)
        tag.set(qn("w:val"), "single")
        tag.set(qn("w:sz"), size)
        tag.set(qn("w:color"), color)


def set_repeat_table_header(row):
    tr_pr = row._tr.get_or_add_trPr()
    repeat = OxmlElement("w:tblHeader")
    repeat.set(qn("w:val"), "true")
    tr_pr.append(repeat)


def prevent_row_split(row):
    tr_pr = row._tr.get_or_add_trPr()
    tr_pr.append(OxmlElement("w:cantSplit"))


def font_color_for(hex_color):
    value = hex_color.lstrip("#")
    r, g, b = [int(value[i:i + 2], 16) for i in (0, 2, 4)]
    luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
    return "FFFFFF" if luminance < 0.53 else "111111"


def set_run_font(run, name="Aptos", size=None, bold=None, color=None):
    run.font.name = name
    run._element.get_or_add_rPr().rFonts.set(qn("w:ascii"), name)
    run._element.get_or_add_rPr().rFonts.set(qn("w:hAnsi"), name)
    if size is not None:
        run.font.size = Pt(size)
    if bold is not None:
        run.bold = bold
    if color:
        run.font.color.rgb = RGBColor.from_string(color.replace("#", ""))


def add_hyperlink(paragraph, text, url):
    part = paragraph.part
    relation_id = part.relate_to(
        url,
        "http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink",
        is_external=True,
    )
    hyperlink = OxmlElement("w:hyperlink")
    hyperlink.set(qn("r:id"), relation_id)
    run = OxmlElement("w:r")
    run_pr = OxmlElement("w:rPr")
    color = OxmlElement("w:color")
    color.set(qn("w:val"), "0F766E")
    underline = OxmlElement("w:u")
    underline.set(qn("w:val"), "single")
    run_pr.extend([color, underline])
    text_node = OxmlElement("w:t")
    text_node.text = text
    run.extend([run_pr, text_node])
    hyperlink.append(run)
    paragraph._p.append(hyperlink)


def add_paragraph(doc, text="", style=None, bold_lead=None):
    paragraph = doc.add_paragraph(style=style)
    if bold_lead and text.startswith(bold_lead):
        lead = paragraph.add_run(bold_lead)
        set_run_font(lead, bold=True)
        body = paragraph.add_run(text[len(bold_lead):])
        set_run_font(body)
    else:
        run = paragraph.add_run(text)
        set_run_font(run)
    return paragraph


def add_bullets(doc, items):
    for item in items:
        paragraph = doc.add_paragraph(style="List Bullet")
        paragraph.paragraph_format.space_after = Pt(4)
        run = paragraph.add_run(item)
        set_run_font(run)


def add_table(doc, headers, rows, widths=None, swatch_column=None):
    table = doc.add_table(rows=1, cols=len(headers))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    set_table_borders(table)
    header = table.rows[0]
    set_repeat_table_header(header)
    for index, (cell, title) in enumerate(zip(header.cells, headers)):
        cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        set_cell_fill(cell, "23463D")
        set_cell_margins(cell, 125, 140, 125, 140)
        if widths:
            cell.width = Inches(widths[index])
        paragraph = cell.paragraphs[0]
        paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER if index == swatch_column else WD_ALIGN_PARAGRAPH.LEFT
        run = paragraph.add_run(title)
        set_run_font(run, size=9.5, bold=True, color="FFFFFF")
    for row_index, values in enumerate(rows):
        row = table.add_row()
        prevent_row_split(row)
        for index, (cell, value) in enumerate(zip(row.cells, values)):
            cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            set_cell_margins(cell)
            if widths:
                cell.width = Inches(widths[index])
            paragraph = cell.paragraphs[0]
            paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER if index == swatch_column else WD_ALIGN_PARAGRAPH.LEFT
            run = paragraph.add_run(str(value))
            set_run_font(run, size=9.2)
            if swatch_column == index:
                color = str(value).replace("#", "")
                if len(color) == 6:
                    set_cell_fill(cell, color)
                    set_run_font(run, size=9.2, bold=True, color=font_color_for(color))
            elif row_index % 2:
                set_cell_fill(cell, "F4F8F6")
    doc.add_paragraph().paragraph_format.space_after = Pt(0)
    return table


def heading(doc, text, level=1):
    paragraph = doc.add_heading(text, level=level)
    paragraph.paragraph_format.keep_with_next = True
    return paragraph


def page_break(doc):
    doc.add_page_break()


def build_document():
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    doc = Document()
    section = doc.sections[0]
    section.page_width = Inches(8.5)
    section.page_height = Inches(11)
    section.top_margin = Inches(0.72)
    section.bottom_margin = Inches(0.68)
    section.left_margin = Inches(0.78)
    section.right_margin = Inches(0.78)

    styles = doc.styles
    normal = styles["Normal"]
    normal.font.name = "Aptos"
    normal._element.rPr.rFonts.set(qn("w:ascii"), "Aptos")
    normal._element.rPr.rFonts.set(qn("w:hAnsi"), "Aptos")
    normal.font.size = Pt(10.6)
    normal.font.color.rgb = RGBColor.from_string("26322E")
    normal.paragraph_format.space_after = Pt(7)
    normal.paragraph_format.line_spacing = 1.14

    title_style = styles["Title"]
    title_style.font.name = "Aptos Display"
    title_style._element.rPr.rFonts.set(qn("w:ascii"), "Aptos Display")
    title_style._element.rPr.rFonts.set(qn("w:hAnsi"), "Aptos Display")
    title_style.font.size = Pt(28)
    title_style.font.bold = True
    title_style.font.color.rgb = RGBColor(0, 0, 0)

    for style_name, size in (("Heading 1", 18), ("Heading 2", 13.5), ("Heading 3", 11.5)):
        style = styles[style_name]
        style.font.name = "Aptos Display"
        style._element.rPr.rFonts.set(qn("w:ascii"), "Aptos Display")
        style._element.rPr.rFonts.set(qn("w:hAnsi"), "Aptos Display")
        style.font.size = Pt(size)
        style.font.bold = True
        style.font.color.rgb = RGBColor(0, 0, 0)
        style.paragraph_format.space_before = Pt(14 if style_name == "Heading 1" else 10)
        style.paragraph_format.space_after = Pt(6)

    title = doc.add_paragraph(style="Title")
    title.paragraph_format.space_after = Pt(8)
    title.add_run("Diagnóstico da paleta de cores do Health365")
    subtitle = doc.add_paragraph()
    subtitle.paragraph_format.space_after = Pt(22)
    run = subtitle.add_run("Inventário atual e proposta para uma linguagem visual mais profissional")
    set_run_font(run, size=13, color="53665F")
    meta = doc.add_paragraph()
    meta.paragraph_format.space_after = Pt(26)
    run = meta.add_run("Revisão do projeto web em 15 de setembro de 2026")
    set_run_font(run, size=9.5, bold=True, color="0F766E")

    add_paragraph(
        doc,
        "A paleta atual tem uma base coerente com a proposta do Health365: o verde comunica bem-estar, atividade e progresso, enquanto os cartões brancos deixam os dados fáceis de localizar. A aparência ainda não é a de um produto maduro porque o verde ocupa áreas demais, diferentes tons disputam o papel de cor principal e cada grupo de páginas usa neutros, fundos e cabeçalhos próprios.",
    )
    add_paragraph(
        doc,
        "A recomendação é preservar o verde como identidade, porém deslocá-lo do fundo dominante para ações, progresso e estados positivos. Fundos neutros, texto mais escuro, uma única família de verdes e cores secundárias controladas por categoria dariam mais confiança ao produto sem descaracterizá-lo.",
    )

    heading(doc, "Conclusão principal", 1)
    add_paragraph(
        doc,
        "O caminho mais forte já aparece dentro do próprio projeto: a página de diagnóstico e o protótipo do Modo Sono usam verdes azulados, superfícies menos saturadas e contraste mais deliberado. Essa direção parece mais próxima de um aplicativo de saúde confiável do que os fundos verde-limão das páginas institucionais ou o cabeçalho verde vivo aplicado em todas as telas internas.",
    )
    add_table(
        doc,
        ["Indicador", "Resultado observado", "Leitura"],
        [
            ("Arquivos CSS", "13", "A identidade está distribuída entre estilos específicos de página."),
            ("Cores hexadecimais distintas", "84", "Há variações demais para uma interface com uma única marca."),
            ("Verdes usados como principais", "Pelo menos 7", "O usuário percebe pequenas mudanças de identidade entre seções."),
            ("Subsistemas visuais", "Login, área interna, atividade, institucional e diagnóstico", "O projeto ainda não compartilha um conjunto único de tokens."),
        ],
        widths=[1.65, 1.55, 3.7],
    )

    heading(doc, "Escopo analisado", 1)
    add_paragraph(
        doc,
        "Foram revisados os arquivos CSS e as páginas de autenticação, cadastro, onboarding, dashboard, perfil, histórico, relatórios, atividade, diagnóstico mobile, páginas institucionais e protótipo do Modo Sono. A análise considera a versão local atual e não modifica o código do produto.",
    )

    page_break(doc)
    heading(doc, "Paleta atual", 1)
    add_paragraph(
        doc,
        "A tabela abaixo reúne as cores que mais definem a marca e os principais desvios entre seções. Os valores foram extraídos diretamente dos arquivos CSS do projeto.",
    )
    add_table(
        doc,
        ["Cor", "Uso atual", "Avaliação"],
        [
            ("#2ECC71", "Cabeçalhos, botões, progresso e variáveis principais", "Verde reconhecível, mas claro demais para receber texto branco pequeno."),
            ("#22C55E", "Cadastro, rodapés, links e botões", "Segundo verde principal; é próximo do primeiro, mas não idêntico."),
            ("#27AE60", "Hover, gradientes e verde escuro", "Funciona como variação, porém ainda tem contraste baixo com branco em texto comum."),
            ("#21D27C", "Cabeçalho e rodapé das páginas institucionais", "Mais azulado e luminoso; cria outra identidade visual."),
            ("#1F9D57", "Cabeçalho da página de atividade", "Mais sóbrio e profissional, mas isolado do restante da aplicação."),
            ("#A3D977", "Gradiente de login e onboarding", "Amarelo-esverdeado deixa a tela muito saturada."),
            ("#A8F28C", "Fundo das páginas Sobre, Serviço e Contato", "Chama mais atenção que o conteúdo e aproxima a interface de um projeto escolar."),
            ("#2C3E50", "Texto escuro principal", "Bom contraste e boa leitura; deveria ser consolidado com os outros tons escuros."),
            ("#2D3748", "Texto de rodapés e componentes", "Muito semelhante ao anterior; a coexistência não acrescenta função clara."),
            ("#64748B", "Texto secundário", "Boa opção para legenda e metadados em fundo branco."),
            ("#6C757D", "Outro texto secundário", "Também é adequado, mas duplica a função de #64748B."),
            ("#F5F7FA", "Início de gradientes neutros", "Fundo limpo e compatível com painéis de dados."),
            ("#E4EFE9", "Fim de gradientes neutros", "Acrescenta um tom esverdeado discreto sem dominar a página."),
            ("#E2E8F0", "Bordas e divisores", "Bom neutro; pode ser substituído por uma borda levemente esverdeada no sistema final."),
            ("#FFFFFF", "Cartões e superfícies", "Base correta para legibilidade e separação de conteúdo."),
        ],
        widths=[1.12, 2.15, 3.63],
        swatch_column=0,
    )

    heading(doc, "Cores de estado atuais", 2)
    add_table(
        doc,
        ["Cor", "Função", "Observação"],
        [
            ("#E74C3C", "Erro", "Semântica clara, mas merece uma versão mais escura para texto e botões."),
            ("#F39C12", "Atenção", "Funciona melhor em fundo claro com texto escuro do que com texto branco."),
            ("#3498DB", "Informação", "Pode ser aproveitado para hidratação ou informação, com ajuste de contraste."),
            ("#2ECC71", "Sucesso", "Hoje também é marca, botão e cabeçalho; acumula funções demais."),
        ],
        widths=[1.12, 1.45, 4.33],
        swatch_column=0,
    )

    heading(doc, "Avaliação por área", 1)
    add_table(
        doc,
        ["Área", "O que funciona", "O que reduz a consistência"],
        [
            ("Login e cadastro", "Fluxo centralizado e botão facilmente identificável.", "O gradiente ocupa toda a tela e mistura dois verdes intensos; o cartão perde presença."),
            ("Dashboard", "Cartões brancos, números grandes e boa separação por blocos.", "Cabeçalho e botões repetem o mesmo verde; emojis introduzem cores sem regra e competem com os dados."),
            ("Perfil e relatórios", "Hierarquia de cartões e textos escuros funciona bem.", "Muitos ícones coloridos e títulos com emoji tornam a apresentação menos sóbria."),
            ("Atividade", "O verde mais escuro, os fundos suaves e o mapa neutro parecem mais maduros.", "Cabeçalho, navegação e controles não repetem exatamente o sistema das outras telas."),
            ("Páginas institucionais", "Conteúdo simples e direto.", "O fundo #A8F28C domina a página e não combina com as superfícies internas da aplicação."),
            ("Diagnóstico mobile", "Verde profundo, fundo quase branco e botões contidos.", "Ainda usa regras próprias em vez de tokens compartilhados."),
            ("Modo Sono", "A alternância claro e escuro tem boa legibilidade e um verde mais sofisticado.", "É uma prova isolada; precisa ser incorporada ao futuro sistema de design."),
        ],
        widths=[1.35, 2.65, 2.9],
    )

    heading(doc, "Contraste e acessibilidade", 1)
    add_paragraph(
        doc,
        "O contraste é o problema técnico mais importante da paleta atual. A WCAG 2.2 exige pelo menos 4,5 para 1 em texto comum e 3 para 1 em texto grande. Texto branco sobre os verdes principais não alcança esses valores em vários componentes.",
    )
    add_table(
        doc,
        ["Combinação", "Contraste", "Resultado para texto comum"],
        [
            ("Branco sobre #2ECC71", "2,10 para 1", "Não atende AA"),
            ("Branco sobre #22C55E", "2,28 para 1", "Não atende AA"),
            ("Branco sobre #27AE60", "2,87 para 1", "Não atende AA"),
            ("Branco sobre #1F9D57", "3,49 para 1", "Atende apenas texto grande"),
            ("#2C3E50 sobre branco", "10,98 para 1", "Atende AA e AAA"),
            ("#64748B sobre branco", "4,76 para 1", "Atende AA"),
            ("#125B45 sobre #E5F2ED", "7,00 para 1", "Atende AA e AAA"),
        ],
        widths=[2.45, 1.35, 3.1],
    )
    add_paragraph(
        doc,
        "Isso não obriga o Health365 a abandonar o verde. A solução é usar um verde mais profundo nos elementos que recebem texto branco e reservar os verdes claros para fundos decorativos, barras de progresso ou superfícies sem texto pequeno.",
    )

    heading(doc, "Referências de produtos semelhantes", 1)
    add_paragraph(
        doc,
        "As referências mais úteis não apontam para uma cor específica, mas para um padrão de organização: poucas cores estruturais, superfícies neutras, métricas priorizadas e cor usada para indicar categoria, progresso ou estado.",
    )
    add_table(
        doc,
        ["Referência", "Princípio observado", "Aplicação possível no Health365"],
        [
            ("Fitbit", "A reformulação reduziu a navegação a três áreas, adotou paleta refinada, ícones e gráficos consistentes.", "Simplificar a navegação mobile e padronizar cartões, gráficos e ícones antes de adicionar novas cores."),
            ("Oura", "A interface organiza o conteúdo em Hoje, Sinais Vitais e Minha Saúde, com um destaque diário e métricas detalhadas sob demanda.", "Mostrar primeiro a informação mais útil do dia e deixar detalhes nos relatórios, reduzindo a sensação de painel carregado."),
            ("Apple Saúde", "Resumo, destaques e tendências transformam muitos dados em uma hierarquia previsível.", "Usar um resumo curto no dashboard e reservar gráficos longos para páginas de detalhe."),
            ("Samsung Health", "Métricas diferentes alimentam uma visão personalizada e orientada a ações.", "Usar cor para sinalizar o estado de cada métrica, não para pintar toda a estrutura da página."),
        ],
        widths=[1.25, 2.8, 2.85],
    )

    heading(doc, "Lições visuais para o Health365", 2)
    add_bullets(
        doc,
        [
            "Manter fundos e superfícies neutros para que os dados sejam o foco.",
            "Escolher uma cor de marca principal e uma variação de hover, em vez de vários verdes equivalentes.",
            "Dar a cada métrica uma cor secundária controlada, sempre acompanhada de rótulo ou ícone.",
            "Reduzir emojis decorativos e adotar uma família única de ícones vetoriais.",
            "Usar cores de estado apenas para sucesso, atenção, erro e informação.",
            "Repetir o mesmo cabeçalho, espaçamento, raio, sombra e comportamento de foco em todas as páginas.",
        ],
    )

    page_break(doc)
    heading(doc, "Paleta recomendada", 1)
    add_paragraph(
        doc,
        "A direção recomendada é um verde petróleo moderado, apoiado por superfícies brancas e cinzas esverdeados. Ela preserva a associação com saúde, porém transmite mais estabilidade e confiança que o verde saturado atual.",
    )
    add_table(
        doc,
        ["Cor", "Token sugerido", "Uso recomendado"],
        [
            ("#0F766E", "brand-primary", "Cabeçalho, botão principal e item ativo. Branco sobre esta cor atinge 5,47 para 1."),
            ("#115E59", "brand-strong", "Hover, botão pressionado e navegação selecionada."),
            ("#F6F9F8", "background", "Fundo principal das páginas internas."),
            ("#FFFFFF", "surface", "Cartões, modais, formulários e painéis."),
            ("#ECF4F1", "surface-soft", "Áreas secundárias, blocos de resumo e filtros."),
            ("#162A24", "text-primary", "Títulos, números e texto principal."),
            ("#53665F", "text-secondary", "Legendas, datas e informações auxiliares."),
            ("#D5E2DD", "border", "Bordas, divisores e estados desabilitados."),
            ("#15803D", "success", "Meta atingida, confirmação e progresso concluído."),
            ("#B45309", "warning", "Meta próxima, atenção e aviso não crítico."),
            ("#B42318", "danger", "Erro, exclusão e falha de sincronização."),
            ("#2563EB", "info", "Informação, conexão e ações auxiliares."),
        ],
        widths=[1.12, 1.65, 4.13],
        swatch_column=0,
    )

    heading(doc, "Cores por métrica", 2)
    add_paragraph(
        doc,
        "As cores abaixo devem aparecer em ícones, pequenos indicadores, gráficos e fundos suaves. O nome da métrica continua visível, pois a cor sozinha não pode carregar o significado.",
    )
    add_table(
        doc,
        ["Cor", "Métrica", "Uso"],
        [
            ("#6D5BD0", "Sono", "Indicadores noturnos, gráfico de duração e Modo Sono."),
            ("#4D7C0F", "Alimentação", "Registros de refeições e tendência nutricional."),
            ("#C2410C", "Atividade", "Treino, caminhada, corrida e esforço."),
            ("#0369A1", "Hidratação", "Volume de água, lembretes e gráfico diário."),
        ],
        widths=[1.12, 1.55, 4.23],
        swatch_column=0,
    )

    heading(doc, "Paleta do Modo Sono", 1)
    add_paragraph(
        doc,
        "O protótipo já usa uma base adequada para o estado noturno. A principal melhoria futura é transformar esses valores em tokens compartilhados e garantir que a transição não altere o significado das cores de estado.",
    )
    add_table(
        doc,
        ["Cor", "Token", "Uso"],
        [
            ("#081512", "sleep-background", "Fundo geral durante o modo ativo."),
            ("#10241E", "sleep-surface", "Cartões principais."),
            ("#142E27", "sleep-surface-soft", "Controles e áreas secundárias."),
            ("#EDF8F4", "sleep-text", "Texto principal; contraste de 14,95 para 1 sobre a superfície."),
            ("#A9BEB6", "sleep-muted", "Texto secundário; contraste de 8,30 para 1 sobre a superfície."),
            ("#29483E", "sleep-border", "Divisores e contornos."),
            ("#63D7AD", "sleep-primary", "Progresso, status ativo e ação principal."),
            ("#B7A8FF", "sleep-accent", "Destaque discreto para sono e transições."),
        ],
        widths=[1.12, 1.7, 4.08],
        swatch_column=0,
    )

    heading(doc, "Aplicação por componente", 1)
    add_table(
        doc,
        ["Componente", "Mudança recomendada"],
        [
            ("Cabeçalho", "Usar #0F766E, texto branco, uma única ordem de navegação e estado ativo mais discreto."),
            ("Botão principal", "Usar #0F766E com branco; #115E59 no hover e foco visível em tom claro."),
            ("Cartões", "Fundo branco, borda #D5E2DD e sombra leve; evitar a borda verde em todos os cartões."),
            ("Métricas", "Aplicar cor própria em ícone e gráfico, mantendo textos e valores em #162A24."),
            ("Fundos", "Substituir grandes áreas verde-limão por #F6F9F8 ou #ECF4F1."),
            ("Formulários", "Superfície branca, rótulos escuros, borda neutra e foco com a cor de marca."),
            ("Gráficos", "Usar as quatro cores de métrica e manter eixos, grades e legendas neutros."),
            ("Notificações", "Separar marca de estado; sucesso, atenção, erro e informação usam cores próprias."),
            ("Ícones", "Substituir emojis por SVGs da mesma família, tamanho e espessura."),
        ],
        widths=[1.55, 5.35],
    )

    heading(doc, "Caminhos visuais alternativos", 1)
    add_table(
        doc,
        ["Direção", "Características", "Adequação"],
        [
            ("Verde petróleo recomendado", "Verde profundo, branco e cinzas esverdeados; cores por métrica em áreas pequenas.", "Equilibra saúde, tecnologia e confiança sem romper com a marca atual."),
            ("Azul clínico", "Azul-marinho, azul claro e verde apenas para progresso.", "Parece mais institucional, mas pode afastar o produto da identidade que já foi construída."),
            ("Neutro com energia", "Fundo quase branco, texto grafite e verde vivo apenas em botões e conquistas.", "Mantém energia, porém exige maior disciplina para o verde não voltar a dominar a interface."),
        ],
        widths=[1.55, 3.05, 2.3],
    )

    heading(doc, "Sequência recomendada", 1)
    add_paragraph(
        doc,
        "A mudança visual deve começar por um sistema de tokens, e não por ajustes isolados em cada CSS. Assim é possível aprovar a direção em poucas telas antes de aplicar a mudança ao produto completo.",
    )
    add_bullets(
        doc,
        [
            "Criar um arquivo de tokens com marca, superfícies, textos, bordas, estados e cores de métricas.",
            "Aplicar a paleta primeiro em um protótipo do dashboard e em uma tela de autenticação.",
            "Validar contraste, responsividade, leitura de gráficos e comportamento do Modo Sono.",
            "Substituir emojis por ícones vetoriais consistentes.",
            "Depois da aprovação, migrar perfil, histórico, relatórios, atividade e páginas institucionais.",
            "Manter temporariamente uma cópia restaurável da versão atual para comparação e reversão.",
        ],
    )
    add_paragraph(
        doc,
        "A recomendação final é manter a marca verde, adotar a direção verde petróleo e usar a paleta do Modo Sono como base para o tema escuro. Essa combinação melhora contraste, reduz ruído visual e permite que cada métrica tenha uma identidade própria sem transformar a interface em um conjunto de cores concorrentes.",
    )

    heading(doc, "Fontes consultadas", 1)
    sources = [
        ("Google Fitbit  Meet the new Fitbit app", "https://blog.google/products-and-platforms/devices/fitbit/introducing-the-all-new-fitbit-app/"),
        ("Oura  Introducing the new Oura app design", "https://ouraring.com/blog/new-oura-app-experience/"),
        ("Apple Support  View your data in Health on iPhone", "https://support.apple.com/en-ca/guide/iphone/iphe3d379c32/ios"),
        ("Samsung  Samsung Health", "https://www.samsung.com/us/apps/samsung-health/"),
        ("W3C  WCAG 2.2 Contrast Minimum", "https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html"),
        ("Material Design 3  Color roles", "https://m3.material.io/styles/color/roles"),
    ]
    for label, url in sources:
        paragraph = doc.add_paragraph(style="List Bullet")
        paragraph.paragraph_format.space_after = Pt(4)
        add_hyperlink(paragraph, label, url)
    add_paragraph(doc, "Acesso em 15 de setembro de 2026.")

    footer = section.footer
    footer_paragraph = footer.paragraphs[0]
    footer_paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = footer_paragraph.add_run("Health365  Diagnóstico visual  Setembro de 2026")
    set_run_font(run, size=8.5, color="6B7772")

    doc.core_properties.title = "Diagnóstico da paleta de cores do Health365"
    doc.core_properties.subject = "Inventário atual e proposta de paleta profissional"
    doc.core_properties.author = "Health365"
    doc.save(OUTPUT)
    print(OUTPUT)


if __name__ == "__main__":
    build_document()
