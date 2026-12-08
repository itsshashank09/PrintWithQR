# Usage: python render_og.py <template.html> <output.png>
# Renders the template at exactly 1200x630 (the Open Graph size) with headless Chromium.
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

template, output = Path(sys.argv[1]).resolve(), Path(sys.argv[2]).resolve()
with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page(viewport={"width": 1200, "height": 630}, device_scale_factor=1)
    page.goto(template.as_uri())
    page.wait_for_timeout(500)
    page.evaluate("document.fonts.ready")
    page.screenshot(path=str(output), clip={"x": 0, "y": 0, "width": 1200, "height": 630})
    browser.close()
print(f"wrote {output}")
