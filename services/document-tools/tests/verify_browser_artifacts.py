"""Independent native validation of the browser engine's generated fixtures."""
from pathlib import Path
import pymupdf
from PIL import ImageChops,ImageStat
root=Path(__file__).resolve().parents[3]/'tmp/pdfs/browser-release-review'
count=0
for rotation in [0,90,180,270]:
    directory=root/str(rotation)
    with pymupdf.open(directory/'source.pdf') as before:
        for tool in ['crop','watermark','page-numbers']:
            with pymupdf.open(directory/(tool+'.pdf')) as after:
                assert len(after)==3
                for index in [0,2]:assert before[index].get_pixmap().samples==after[index].get_pixmap().samples
                if tool=='crop':
                    image=before[1].get_pixmap().pil_image()
                    expected=image.crop((round(image.width*.1),round(image.height*.15),round(image.width*.8),round(image.height*.75)))
                    actual=after[1].get_pixmap().pil_image()
                    assert abs(expected.width-actual.width)<=1 and abs(expected.height-actual.height)<=1
                    assert max(ImageStat.Stat(ImageChops.difference(expected,actual.resize(expected.size))).mean)<1.5
                else:
                    match=after[1].search_for('APPROVED' if tool=='watermark' else '2 / 3')
                    assert len(match)==1
                    rectangle=match[0]*after[1].rotation_matrix
                    if tool=='watermark':
                        assert abs((rectangle.x0+rectangle.x1)/2/after[1].rect.width-.3)<.01
                        assert abs((rectangle.y0+rectangle.y1)/2/after[1].rect.height-.4)<.015
                    else:assert rectangle.x0>after[1].rect.width*.7 and rectangle.y1<after[1].rect.height*.2
                count+=1
with pymupdf.open(root/'text.pdf') as document:assert 'Synthetic browser text' in document[0].get_text();count+=1
with pymupdf.open(root/'bates.pdf') as document:
    assert 'SHOP-000008' in document[0].get_text() and 'SHOP-000010' in document[2].get_text();count+=1
with pymupdf.open(root/'split-selection-0.pdf') as document:assert 'page 3' in document[0].get_text() and 'page 1' in document[1].get_text();count+=1
with pymupdf.open(root/'images-a4.pdf') as document:
    assert len(document)==2
    for page in document:
        assert abs(page.rect.width-210*72/25.4)<.01 and abs(page.rect.height-297*72/25.4)<.01
    document[0].get_pixmap().save(root/'a4-review.png');count+=1
with pymupdf.open(root/'0/watermark.pdf') as document:document[1].get_pixmap().save(root/'watermark-review.png')
print(f'PASS {count} independent browser-output checks with MuPDF: appearance, crop, placement, scope, text, order, A4.')
