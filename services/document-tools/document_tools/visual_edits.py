"""Visual coordinates are fractions of the displayed, rotated CropBox.

Keep the source content, page rotation and annotations intact. Only transform
the new overlay, or map crop corners back to the source coordinate system.
"""
import io
from pypdf import PdfReader, PdfWriter, Transformation
from pypdf.generic import RectangleObject
from .validation import InputError, inspect_pdf, number, pages, text


def edit_selection(options, count):
    scope = options.get('editorPages', 'all')
    if scope == 'all':
        return list(range(count))
    if scope != 'current':
        raise InputError('Choose all pages or the current page.')
    page = number(options, 'editorPage', 1, 1, count)
    if int(page) != page:
        raise InputError('Choose a whole page number.')
    return [int(page)-1]


def geometry(page):
    box = page.cropbox
    left, bottom, width, height = map(float, (box.left, box.bottom, box.width, box.height))
    rotation = page.rotation % 360
    if rotation not in {0,90,180,270} or width <= 0 or height <= 0:
        raise InputError('This page has unsupported dimensions or rotation.')
    display_width, display_height = (height, width) if rotation in {90,270} else (width,height)
    matrix = {
        0: (1,0,0,1,left,bottom),
        90: (0,1,-1,0,left+width,bottom),
        180: (-1,0,0,-1,left+width,bottom+height),
        270: (0,-1,1,0,left,bottom+height),
    }[rotation]
    return display_width, display_height, Transformation(matrix)


def crop_pdf(source, output, options, password=''):
    reader = inspect_pdf(source, password)
    selected = edit_selection(options, len(reader.pages))
    crop = options.get('crop')
    if not isinstance(crop, dict):
        raise InputError('Choose a crop rectangle.')
    margins = {edge: number(crop, edge, 0, 0, 98) / 100 for edge in ['left','top','right','bottom']}
    if margins['left'] + margins['right'] >= .99 or margins['top'] + margins['bottom'] >= .99:
        raise InputError('Keep at least 1% of the page in each direction.')
    writer = PdfWriter()
    for index, original in enumerate(reader.pages):
        page = writer.add_page(original)
        if index not in selected:
            continue
        width, height, transform = geometry(page)
        corners = [transform.apply_on((x*width,y*height)) for x in [margins['left'],1-margins['right']] for y in [margins['bottom'],1-margins['top']]]
        page.cropbox = RectangleObject((min(p[0] for p in corners), min(p[1] for p in corners), max(p[0] for p in corners), max(p[1] for p in corners)))
    writer.write(output)


def watermark_pdf(source, output, options, password=''):
    # The requested upstream's fixed Letter/48pt/45-degree watermark cannot
    # represent an editor selection. Extend its ReportLab + page-merge pattern
    # with actual page geometry rather than silently ignoring the user's edits.
    from reportlab.pdfgen import canvas
    from reportlab.pdfbase.pdfmetrics import getAscentDescent
    label = text(options, 'watermark', maximum=160)
    if any(ord(char) < 32 or ord(char) > 255 for char in label):
        raise InputError('This watermark font supports Latin characters. Choose supported text.')
    x = number(options, 'x', 50, 0, 100) / 100
    y = number(options, 'y', 50, 0, 100) / 100
    size = number(options, 'fontSize', 48, 8, 120)
    angle = number(options, 'angle', -45, -180, 180)
    opacity = number(options, 'opacity', .3, .01, 1)
    reader = inspect_pdf(source, password)
    selected = edit_selection(options, len(reader.pages))
    writer = PdfWriter()
    for index, original in enumerate(reader.pages):
        page = writer.add_page(original)
        if index not in selected:
            continue
        width, height, transform = geometry(page)
        packet = io.BytesIO()
        drawing = canvas.Canvas(packet, pagesize=(width,height))
        drawing.setFillColorRGB(.4,.4,.4); drawing.setFillAlpha(opacity)
        drawing.setFont('Helvetica', size)
        drawing.translate(x*width, (1-y)*height); drawing.rotate(-angle)
        ascent, descent = getAscentDescent('Helvetica', size)
        drawing.drawCentredString(0, -(ascent+descent)/2, label)
        drawing.save(); packet.seek(0)
        overlay = PdfReader(packet).pages[0]
        page.merge_transformed_page(overlay, transform)
    writer.write(output)


def split_pdf(source, work, options, password=''):
    reader = inspect_pdf(source, password)
    count = len(reader.pages)
    mode = options.get('splitMode', 'each')
    if mode not in {'each','selection','ranges'}:
        raise InputError('Choose one PDF per page, selected pages, or one PDF per range.')
    value = options.get('pages', 'all')
    if isinstance(value, str): value = value.strip().lower()
    selected = pages(value, count)
    if mode == 'ranges' and value not in (None,'','all'):
        groups = [pages(part, count) for part in value.split(',')]
    else:
        groups = [[page] for page in selected] if mode == 'each' else [selected]
    for index, group in enumerate(groups, 1):
        writer = PdfWriter()
        for page in group:
            writer.add_page(reader.pages[page])
        writer.write(work / f'part-{index:03d}.pdf')
