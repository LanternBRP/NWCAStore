#!/usr/bin/env python3
"""Run against existing Vite: python3 tests/migration/logos_browser_test.py [--isolated]

--isolated intercepts ONLY the browser's main module App import, mounting the
actual logo page without changing repo routes. Use while sibling routes are in
progress; this is component smoke coverage, not full App route acceptance.
No original app origins are allowed. No source exports are read.
"""
import argparse
import asyncio
import re
from pathlib import Path
from urllib.parse import urlparse
from playwright.async_api import async_playwright, expect


async def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--origin', default='http://127.0.0.1:3000')
    parser.add_argument('--isolated', action='store_true')
    args = parser.parse_args()
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(executable_path='/usr/bin/chromium', headless=True, args=['--no-sandbox'])
        for width, height in [(1440, 1000), (393, 852)]:
            context = await browser.new_context(viewport={'width': width, 'height': height}, reduced_motion='reduce')
            legacy = []
            errors = []

            async def block_legacy(route):
                legacy.append(route.request.url)
                await route.abort()

            await context.route(re.compile(r'https?://[^/]*(?:nwcatech\.org|nwca-account\.workers\.dev)/'), block_legacy)
            if args.isolated:
                async def isolated_entry(route):
                    response = await route.fetch()
                    text = await response.text()
                    text = re.sub(r'from "/src/App\.tsx[^\"]*"', 'from "/src/pages/tools/LogoLibrary.tsx"', text)
                    await route.fulfill(response=response, body=text)
                await context.route('**/src/main.tsx', isolated_entry)
            page = await context.new_page()
            page.on('pageerror', lambda error: errors.append(str(error)))
            await page.goto(args.origin + '/logos', wait_until='domcontentloaded')
            await expect(page.get_by_role('heading', name='College Logo Library', exact=True)).to_be_visible(timeout=30000)
            await expect(page.get_by_role('status').filter(has_text='579 schools')).to_be_visible()
            assert await page.locator('article').count() == 48
            await page.get_by_role('button', name='Next', exact=True).click()
            await expect(page.get_by_text('Page 2 of 13', exact=True)).to_be_visible()
            await page.get_by_role('button', name='NCWA', exact=True).click()
            await expect(page.get_by_role('status').filter(has_text='102 schools')).to_be_visible()
            await page.get_by_role('button', name='Dropped & closed', exact=True).click()
            await expect(page.get_by_role('status').filter(has_text='134 schools')).to_be_visible()
            assert await page.get_by_role('group', name='Division', exact=True).count() == 0
            await page.get_by_label('Search school, state or alias').fill('no-school-will-match-this-search')
            await expect(page.get_by_role('heading', name='No schools match', exact=True)).to_be_visible()
            await page.get_by_role('button', name='Reset filters', exact=True).click()
            await expect(page.get_by_role('status').filter(has_text='579 schools')).to_be_visible()
            await page.get_by_label('Search school, state or alias').fill('California Baptist University')
            await expect(page.get_by_role('status').filter(has_text='1 school')).to_be_visible()
            await expect(page.get_by_text('Image unavailable in this snapshot', exact=True)).to_be_visible()
            await expect(page.get_by_role('button', name='Copy image link for California Baptist University', exact=True)).to_be_disabled()
            # A known transferred mark exercises real variant switching + denied clipboard.
            await page.get_by_label('Search school, state or alias').fill('Adams State University')
            await expect(page.locator('article')).to_have_count(1)
            await expect(page.locator('article img')).to_be_visible()
            await page.get_by_role('button', name='Dark', exact=True).click()
            assert 'background=dark' in page.url
            async with page.expect_download() as png_info:
                await page.get_by_role('button', name='Download Adams State University PNG', exact=True).click()
            png_download = await png_info.value
            assert png_download.suggested_filename.endswith('.png')
            png_path = await png_download.path()
            assert Path(png_path).read_bytes().startswith(b'\x89PNG\r\n\x1a\n')
            await page.evaluate("window.__copiedLogoLink = ''; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { window.__copiedLogoLink = text; } } })")
            await page.get_by_role('button', name='Copy image link for Adams State University', exact=True).click()
            await expect(page.get_by_role('status').filter(has_text='Image link copied.')).to_be_visible()
            assert (await page.evaluate('window.__copiedLogoLink')).startswith(args.origin + '/manus-storage/')
            await page.evaluate("Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async () => { throw new Error('denied'); } } })")
            await page.get_by_role('button', name='Copy image link for Adams State University', exact=True).click()
            link = page.get_by_role('textbox', name='Image link for Adams State University', exact=True)
            await expect(link).to_be_visible()
            assert (await link.input_value()).startswith(args.origin + '/manus-storage/')
            async with page.expect_download() as csv_info:
                await page.get_by_role('button', name='Export filtered list', exact=True).click()
            csv_download = await csv_info.value
            assert csv_download.suggested_filename == 'nwca-logos-2026-12-28.csv'
            assert not await page.evaluate('document.documentElement.scrollWidth > innerWidth + 2')
            assert not legacy, legacy
            assert not errors, errors
            # Fresh page resets the module-level fetch cache, so loading/error
            # checks exercise the actual shared hook rather than a fake UI.
            loading_page = await context.new_page()
            async def slow_data(route):
                await asyncio.sleep(1)
                await route.continue_()
            await loading_page.route('**/nwca-data/logos/catalog.json', slow_data)
            await loading_page.goto(args.origin + '/logos', wait_until='domcontentloaded')
            await expect(loading_page.get_by_role('status').filter(has_text='Loading NWCA records')).to_be_visible()
            await expect(loading_page.get_by_role('status').filter(has_text='579 schools')).to_be_visible()
            await loading_page.close()
            error_page = await context.new_page()
            await error_page.route('**/nwca-data/logos/catalog.json', lambda route: route.fulfill(status=503, body='Unavailable'))
            await error_page.goto(args.origin + '/logos', wait_until='domcontentloaded')
            await expect(error_page.get_by_role('alert')).to_contain_text('The data could not be loaded')
            await expect(error_page.get_by_role('button', name='Try again', exact=True)).to_be_visible()
            await error_page.close()
            print(f'PASS logos {width}px: current/archive/NCWA, pagination, loading/error/empty, missing image, dark preview, success/denied clipboard, real PNG + CSV downloads, no horizontal overflow, no legacy requests', flush=True)
            await context.close()
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
