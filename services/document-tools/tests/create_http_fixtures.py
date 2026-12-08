"""Synthetic fixtures for the real local frontend-client HTTP checks."""
from pathlib import Path
from PIL import Image, ImageDraw
from reportlab.pdfgen import canvas

directory = Path(__file__).resolve().parents[3] / 'tmp/document-tools-http-fixtures'
directory.mkdir(parents=True, exist_ok=True)
drawing = canvas.Canvas(str(directory / 'synthetic.pdf'))
for index in range(2):
    drawing.drawString(60, 780, f'PrintWithQR synthetic page {index+1}')
    drawing.showPage()
drawing.save()
import pikepdf
with pikepdf.open(directory / 'synthetic.pdf') as document:
    note = document.make_indirect(pikepdf.Dictionary(
        Type=pikepdf.Name.Annot, Subtype=pikepdf.Name.Text,
        Rect=pikepdf.Array([10,10,50,50]), Contents=pikepdf.String('Synthetic compatibility test'),
        State=pikepdf.String('Marked'), StateModel=pikepdf.String('Marked')))
    document.pages[0].obj['/Annots'] = pikepdf.Array([note])
    document.save(directory / 'compatibility.pdf', force_version='1.3')
    note['/State'] = pikepdf.String('invalid')
    document.save(directory / 'unsupported.pdf', force_version='1.3')
for name, size in [('portrait.png',(400,800)), ('landscape.jpg',(1000,600))]:
    with Image.new('RGB', size, '#b8d5ee') as image:
        draw = ImageDraw.Draw(image)
        draw.rectangle((0,0,size[0]-1,size[1]-1), outline='#274b8e', width=12)
        draw.text((30,40), 'PrintWithQR - synthetic A4 test', fill='#132a52')
        image.save(directory / name)
