import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width':1200,'height':630})
        await pg.goto('file:///tmp/ogbuild/og.html'); await pg.evaluate('document.fonts.ready'); await pg.wait_for_timeout(300)
        await pg.screenshot(path='/tmp/ogbuild/og.png', clip={'x':0,'y':0,'width':1200,'height':630})
        await b.close()
asyncio.run(main())
