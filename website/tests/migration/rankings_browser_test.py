#!/usr/bin/env python3
"""Run with a local dev server: python3 tests/migration/rankings_browser_test.py.

Only visits the local target. Legacy requests are blocked and fail the test.
"""
import argparse
import asyncio
import csv
import io
import json
from pathlib import Path
from urllib.parse import urlparse
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]
CATALOG = json.loads((ROOT / 'data/nwca-public/rankings/catalog.json').read_text())
LEGACY = {'logos.nwcatech.org', 'rankings.nwcatech.org', 'awards.nwcatech.org', 'duals.nwcatech.org',
          'nwca-where-to-wrestle.nwca-account.workers.dev', 'nwca-state-profiles.nwca-account.workers.dev'}
REGIONAL = '/rankings?division=ncaa-d3-men&season=2023-24&type=Individual%20%5BRegional%5D&release=2024-02-26&weight=125'


async def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--origin', default='http://127.0.0.1:3000')
    args = parser.parse_args()
    async with async_playwright() as p:
        browser = await p.chromium.launch(executable_path='/usr/bin/chromium', headless=True, args=['--no-sandbox'])
        for width, height, device in [(1440, 1000, 'desktop'), (393, 852, 'mobile')]:
            context = await browser.new_context(viewport={'width': width, 'height': height}, reduced_motion='reduce')
            blocked, errors = [], []
            async def route(request_route):
                if urlparse(request_route.request.url).hostname in LEGACY:
                    blocked.append(request_route.request.url)
                    await request_route.abort()
                else:
                    await request_route.continue_()
            await context.route('**/*', route)
            page = await context.new_page()
            page.on('pageerror', lambda error: errors.append(str(error)))
            await page.goto(args.origin + REGIONAL, wait_until='networkidle')
            await expect(page.locator('table')).to_be_visible()
            await expect(page.locator('main select').nth(0)).to_have_value('NCAA D3 Men')
            await expect(page.locator('main select').nth(3)).to_have_value('2024-02-26')
            assert await page.locator('thead th').all_text_contents() == ['Weight', 'Rank', 'Region', 'Year', 'Wrestler', 'School']
            assert await page.locator('tbody tr').count() == 54  # 48 athletes plus six regional headings.
            assert not await page.evaluate('document.documentElement.scrollWidth > innerWidth + 2')
            assert not await page.locator('a[href]').evaluate_all('(a)=>a.some(x=>/nwcatech\\.org/.test(x.href))')
            await page.get_by_role('button', name='133 pounds', exact=True).click()
            await expect(page).to_have_url(__import__('re').compile('weight=133'))
            await expect(page.locator('caption')).to_contain_text('133 pounds')
            await page.get_by_role('searchbox', name='Search rankings by athlete, school, team or region').fill('not-a-real-athlete-zzzz')
            await expect(page.get_by_text('No rankings match your search.', exact=False)).to_be_visible()
            await page.get_by_role('searchbox', name='Search rankings by athlete, school, team or region').fill('')
            async with page.expect_download() as event:
                await page.get_by_role('button', name='CSV', exact=True).click()
            download = await event.value
            content = Path(await download.path()).read_text(encoding='utf-8-sig')
            exported = list(csv.reader(io.StringIO(content)))
            assert len(exported) == 481, len(exported)  # all weights, not just active weight.
            assert exported[0] == ['Weight', 'Rank', 'Region', 'Year', 'Wrestler', 'School']
            assert len({r[0] for r in exported[1:]}) == 10
            async with page.expect_download() as event:
                await page.get_by_role('button', name='TXT', exact=True).click()
            content = Path(await (await event.value).path()).read_text()
            assert '/rankings?division=ncaa-d3-men' in content and 'nwcatech.org' not in content
            assert '125 lbs' in content and '285 lbs' in content
            await page.get_by_role('button', name='Older', exact=True).click()
            await expect(page.locator('main select').nth(3)).to_have_value('2024-01-26')
            await page.get_by_role('button', name='Newer', exact=True).click()
            await expect(page.locator('main select').nth(3)).to_have_value('2024-02-26')
            await page.goto(args.origin + '/rankings/ncaa-women?season=2025-26&type=Individual%20%5BNational%5D', wait_until='networkidle')
            await expect(page.locator('main select').nth(0)).to_have_value('NCAA NC Women')
            await expect(page.locator('table')).to_be_visible()
            await page.goto(args.origin + '/rankings?division=cccaa-women&season=1992-93&type=Individual', wait_until='networkidle')
            await expect(page.get_by_text('No published rankings for this division, season and type', exact=False)).to_be_visible()
            await page.goto(args.origin + '/rankings', wait_until='networkidle')
            await expect(page.locator('main select').nth(0)).to_have_value('NCAA D1 Men')
            await expect(page.locator('table')).to_be_visible()
            await expect(page.get_by_text('Receiving votes:', exact=False)).to_be_visible()
            # Native shared CSV sanitizer is used by this app, including for source headings.
            async with page.expect_download() as event:
                await page.evaluate('''async () => {
                  const {downloadCsv} = await import('/src/components/NwcaToolLayout.tsx');
                  downloadCsv('rankings-safety-test.csv', ['=unsafe header'], [['=1+1'], ['+2'], ['@command'], ['-4'], ['normal,"quoted"']]);
                }''')
            escaped = Path(await (await event.value).path()).read_text(encoding='utf-8-sig')
            safe = list(csv.reader(io.StringIO(escaped)))
            assert safe[:5] == [["'=unsafe header"], ["'=1+1"], ["'+2"], ["'@command"], ["'-4"]]
            assert safe[5] == ['normal,"quoted"']
            assert not errors, errors
            assert not blocked, blocked
            print(f'{device}: filters, historical regional/weight deep link, search/empty, older/newer, alias path, all-weight CSV/TXT, shared formula neutralization, no legacy requests/errors/overflow: PASS', flush=True)
            await context.close()
        # Explicit catalog loading and failure states with a fresh provider cache.
        context = await browser.new_context()
        page = await context.new_page()
        async def slow(route):
            await asyncio.sleep(1)
            await route.continue_()
        await page.route('**/nwca-data/rankings/catalog.json', slow)
        await page.goto(args.origin + '/rankings', wait_until='domcontentloaded')
        await expect(page.get_by_text('Loading NWCA records…')).to_be_visible()
        await expect(page.locator('table')).to_be_visible()
        await context.close()
        context = await browser.new_context()
        page = await context.new_page()
        await page.route('**/nwca-data/rankings/catalog.json', lambda route: route.fulfill(status=500, body='Unavailable'))
        await page.goto(args.origin + '/rankings')
        await expect(page.get_by_role('alert')).to_contain_text('The data could not be loaded')
        await context.close()
        print('loading and error states: PASS', flush=True)
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
