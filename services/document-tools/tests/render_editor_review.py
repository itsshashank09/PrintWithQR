"""Generate a visual review sheet using synthetic documents only."""
from pathlib import Path
import pymupdf
from PIL import Image, ImageDraw
from test_visual_edits import source_pdf
from document_tools.engines import process

root = Path(__file__).resolve().parents[3] / 'tmp/pdfs/editor-review'
root.mkdir(parents=True,exist_ok=True)
source = source_pdf(root/'synthetic-source.pdf')
items = [('Original',source)]
for tool,options,label in [
    ('crop',{'crop':{'left':10,'right':20,'top':15,'bottom':25},'editorPages':'current','editorPage':2},'Crop: keep 70% width / 60% height'),
    ('watermark',{'visualEditor':True,'watermark':'APPROVED','x':30,'y':40,'fontSize':30,'angle':-30,'opacity':.6,'editorPages':'current','editorPage':2},'Watermark: selected page / position / angle'),
    ('page-numbers',{'position':'tr','fontSize':18,'margin':24,'numberFormat':'fraction','editorPages':'current','editorPage':2},'Page number: top right / 2 of 3'),
]:
    destination=root/tool; destination.mkdir(exist_ok=True)
    result=process(tool,[source],options,destination)[0]
    items.append((label,result))
sheet=Image.new('RGB',(920,1220),'#dfe5ec')
draw=ImageDraw.Draw(sheet)
for index,(label,path) in enumerate(items):
    x=(index%2)*460;y=(index//2)*610
    draw.text((x+18,y+12),label,fill='black')
    with pymupdf.open(path) as document:
        image=document[1].get_pixmap(matrix=pymupdf.Matrix(1,1)).pil_image()
        image.thumbnail((420,560))
        sheet.paste(image,(x+int((460-image.width)/2),y+40))
sheet.save(root/'review.png')
print(root/'review.png')
