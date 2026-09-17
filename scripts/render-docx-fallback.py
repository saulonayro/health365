from pathlib import Path
from docx import Document
from docx.oxml.ns import qn
from docx.table import Table as DocxTable
from docx.text.paragraph import Paragraph as DocxParagraph
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import BaseDocTemplate, Frame, LongTable, PageBreak, PageTemplate, Paragraph, Spacer, TableStyle
from xml.sax.saxutils import escape


def blocks(document):
    body = document.element.body
    for child in body.iterchildren():
        if child.tag == qn("w:p"):
            yield DocxParagraph(child, document)
        elif child.tag == qn("w:tbl"):
            yield DocxTable(child, document)


def has_page_break(paragraph):
    return bool(paragraph._p.xpath('.//w:br[@w:type="page"]'))


def cell_fill(cell):
    nodes = cell._tc.xpath('./w:tcPr/w:shd')
    if not nodes:
        return None
    value = nodes[0].get(qn("w:fill"))
    return value if value and value not in ("auto", "nil") else None


def color_for_fill(value):
    if not value:
        return colors.black
    r, g, b = [int(value[i:i + 2], 16) for i in (0, 2, 4)]
    luminance = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
    return colors.white if luminance < 0.53 else colors.HexColor("#111111")


def main():
    root = Path(__file__).resolve().parents[1]
    source = root / "docs" / "Diagnostico-paleta-de-cores-Health365.docx"
    out_dir = root / "docs" / ".qa-palette-v3"
    out_dir.mkdir(parents=True, exist_ok=True)
    output = out_dir / "fallback-preview.pdf"
    document = Document(source)

    base = getSampleStyleSheet()
    styles = {
        "Normal": ParagraphStyle("Body", parent=base["BodyText"], fontName="Helvetica", fontSize=9.6, leading=12.2, textColor=colors.HexColor("#26322E"), spaceAfter=6),
        "Title": ParagraphStyle("Title2", parent=base["Title"], fontName="Helvetica-Bold", fontSize=24, leading=28, textColor=colors.black, alignment=TA_LEFT, spaceAfter=10),
        "Subtitle": ParagraphStyle("Subtitle2", parent=base["BodyText"], fontName="Helvetica", fontSize=12, leading=15, textColor=colors.HexColor("#53665F"), spaceAfter=12),
        "Heading 1": ParagraphStyle("H1", parent=base["Heading1"], fontName="Helvetica-Bold", fontSize=16, leading=20, textColor=colors.black, spaceBefore=10, spaceAfter=6, keepWithNext=True),
        "Heading 2": ParagraphStyle("H2", parent=base["Heading2"], fontName="Helvetica-Bold", fontSize=12, leading=15, textColor=colors.black, spaceBefore=8, spaceAfter=5, keepWithNext=True),
        "Heading 3": ParagraphStyle("H3", parent=base["Heading3"], fontName="Helvetica-Bold", fontSize=10.5, leading=13, textColor=colors.black, spaceBefore=7, spaceAfter=4, keepWithNext=True),
        "List Bullet": ParagraphStyle("Bullet2", parent=base["BodyText"], fontName="Helvetica", fontSize=9.4, leading=12, textColor=colors.HexColor("#26322E"), leftIndent=14, firstLineIndent=-8, bulletIndent=4, spaceAfter=4),
        "Table": ParagraphStyle("TableText", parent=base["BodyText"], fontName="Helvetica", fontSize=7.6, leading=9.5, textColor=colors.HexColor("#26322E"), spaceAfter=0),
        "TableHeader": ParagraphStyle("TableHeader", parent=base["BodyText"], fontName="Helvetica-Bold", fontSize=8, leading=10, textColor=colors.white, spaceAfter=0),
    }

    def footer(canvas, _doc):
        canvas.saveState()
        canvas.setFont("Helvetica", 8)
        canvas.setFillColor(colors.HexColor("#6B7772"))
        canvas.drawCentredString(letter[0] / 2, 0.42 * inch, f"Health365  Diagnóstico visual  Setembro de 2026    {canvas.getPageNumber()}")
        canvas.restoreState()

    doc = BaseDocTemplate(str(output), pagesize=letter, leftMargin=0.72 * inch, rightMargin=0.72 * inch, topMargin=0.65 * inch, bottomMargin=0.65 * inch)
    frame = Frame(doc.leftMargin, doc.bottomMargin, doc.width, doc.height, id="normal")
    doc.addPageTemplates(PageTemplate(id="report", frames=[frame], onPage=footer))

    story = []
    for block in blocks(document):
        if isinstance(block, DocxParagraph):
            if has_page_break(block):
                story.append(PageBreak())
                story.append(Spacer(1, 12))
                continue
            text = block.text.strip()
            if not text:
                story.append(Spacer(1, 3))
                continue
            style_name = block.style.name if block.style else "Normal"
            style = styles.get(style_name, styles["Normal"])
            if style_name == "List Bullet":
                story.append(Paragraph("• " + escape(text), style))
            else:
                story.append(Paragraph(escape(text), style))
        else:
            data = []
            fills = []
            for row_index, row in enumerate(block.rows):
                rendered_row = []
                row_fills = []
                for cell in row.cells:
                    fill = cell_fill(cell)
                    text_color = color_for_fill(fill)
                    style = ParagraphStyle(
                        f"cell-{row_index}-{len(rendered_row)}",
                        parent=styles["TableHeader"] if row_index == 0 else styles["Table"],
                        textColor=text_color,
                    )
                    rendered_row.append(Paragraph(escape(cell.text.replace("\n", " ").strip()), style))
                    row_fills.append(fill)
                data.append(rendered_row)
                fills.append(row_fills)
            column_count = len(data[0])
            if column_count == 2:
                widths = [1.55 * inch, 5.25 * inch]
            else:
                widths = [1.15 * inch, 2.1 * inch, 3.55 * inch]
            table = LongTable(data, colWidths=widths, repeatRows=1, hAlign="CENTER")
            commands = [
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#D9D9D9")),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#23463D")),
            ]
            for row_index, row_fills in enumerate(fills):
                for col_index, fill in enumerate(row_fills):
                    if fill:
                        commands.append(("BACKGROUND", (col_index, row_index), (col_index, row_index), colors.HexColor("#" + fill)))
                    elif row_index > 0 and row_index % 2 == 0:
                        commands.append(("BACKGROUND", (col_index, row_index), (col_index, row_index), colors.HexColor("#F4F8F6")))
            table.setStyle(TableStyle(commands))
            story.extend([table, Spacer(1, 8)])

    doc.build(story)
    print(output)


if __name__ == "__main__":
    main()
