"""Browser smoke test against the local server, isolated from shared browser tabs.
Run: PYTHONDONTWRITEBYTECODE=1 python3 tests/migration/state-profiles-browser.test.py
Uses installed Playwright and Chromium CDP; never navigates to original apps.
"""
import asyncio
import json
import os
from pathlib import Path
from playwright.async_api import async_playwright

BASE = os.environ.get('STATE_PROFILES_TEST_BASE', 'http://localhost:3000')
CDP = os.environ.get('STATE_PROFILES_TEST_CDP', 'http://localhost:9222')


async def main():
    passed = []
    async with async_playwright() as p:
        browser = await p.chromium.connect_over_cdp(CDP)
        context = await browser.new_context(viewport={'width': 1280, 'height': 900}, accept_downloads=True)
        try:
            page = await context.new_page()
            errors, legacy_requests = [], []
            page.on('pageerror', lambda error: errors.append(str(error)))
            page.on('request', lambda req: legacy_requests.append(req.url) if any(host in req.url for host in ['workers.dev', 'pages.dev']) else None)
            await page.goto(BASE + '/grow/state-map#st=PA')
            await page.get_by_role('heading', name='Pennsylvania PA', exact=True).wait_for()
            assert await page.locator('.sp-map-state').count() == 51
            assert await page.locator('.state-profiles-tool svg[role="img"]').count() == 2
            assert await page.locator('body > .state-profiles-print').count() == 1
            assert await page.locator('.state-profiles-tool a[href="/grow/where-to-wrestle?state=PA"]').count() == 1
            passed.append('PA deep link, 51 native map states, two SVG trends, local program link, print portal')

            await page.reload()
            await page.get_by_role('heading', name='Pennsylvania PA', exact=True).wait_for()
            passed.append('Selected state survives refresh')

            await page.get_by_role('button', name='Directory', exact=True).click()
            await page.get_by_role('searchbox').fill('Pennsylvania')
            await page.wait_for_function("document.querySelector('.state-profiles-tool table tbody').rows.length === 1")
            assert 'Pennsylvania' in await page.locator('.state-profiles-tool table tbody').first.inner_text()
            assert 'q=Pennsylvania' in page.url
            async with page.expect_download() as event:
                await page.get_by_role('button', name='CSV', exact=True).click()
            download = await event.value
            path = await download.path()
            import csv
            rows = list(csv.reader(Path(path).read_text(encoding='utf-8-sig').splitlines()))
            assert len(rows) == 2 and len(rows[0]) == 12 and rows[1][0] == 'Pennsylvania'
            assert download.suggested_filename == 'nwca-state-profiles-2026-12-28.csv'
            passed.append('Real directory search + route query + 12-column one-profile CSV')

            await page.get_by_role('searchbox').fill('no-match-000000')
            await page.locator('.state-profiles-tool').get_by_text('No states match. Clear your search or coverage filter.', exact=True).wait_for()
            await page.get_by_role('button', name='All states / clear filters', exact=True).click()
            await page.get_by_label('Representative coverage', exact=True).select_option('gap')
            await page.wait_for_function("document.querySelector('.state-profiles-tool table tbody').rows.length === 1")
            assert 'Nebraska' in await page.locator('.state-profiles-tool table tbody').first.inner_text()
            passed.append('Empty state and coverage filter are driven by public records')

            await page.get_by_label('Representative coverage', exact=True).select_option('no-profile')
            await page.get_by_role('button', name='Dist. of Columbia (DC)', exact=True).click()
            await page.get_by_role('heading', name='No imported profile', exact=True).wait_for()
            assert 'No imported participation series for Dist. of Columbia.' in await page.locator('.state-profiles-tool').inner_text()
            passed.append('DC selected gracefully with historical data and no invented imported profile')

            await page.goto(BASE + '/grow/state-map#st=NC&layer=b')
            await page.get_by_role('heading', name='North Carolina NC', exact=True).wait_for()
            assert '2025 reported participants' in await page.locator('.state-profiles-tool').inner_text()
            assert await page.get_by_label('Map layer', exact=True).input_value() == 'b'
            await page.get_by_label('Map layer', exact=True).select_option('sanctioned')
            assert 'Historical girls status · May 2025. Not a 2026 status layer.' in await page.locator('.state-profiles-tool').inner_text()
            passed.append('Actual latest year fallback and historical map layer provenance')

            await page.set_viewport_size({'width': 390, 'height': 844})
            await page.get_by_label('Choose a state', exact=True).select_option('PA')
            await page.get_by_role('heading', name='Pennsylvania PA', exact=True).wait_for()
            assert not await page.evaluate('document.documentElement.scrollWidth > innerWidth')
            await page.keyboard.press('Escape')
            await page.get_by_role('heading', name='Start with a state', exact=True).wait_for()
            await page.locator('.sp-map-state[aria-label^="Pennsylvania."]').focus()
            await page.keyboard.press('Enter')
            await page.get_by_role('heading', name='Pennsylvania PA', exact=True).wait_for()
            passed.append('390px mobile has no document overflow; Escape and keyboard map selection work')

            await page.emulate_media(media='print')
            assert await page.locator('body > .state-profiles-print').is_visible()
            assert not await page.locator('#root').is_visible()
            pdf = await page.pdf(path='/tmp/state-profiles-browser-print.pdf', format='A4', print_background=False)
            assert len(pdf) > 1000
            await page.emulate_media(media='screen')
            passed.append('Print media isolates portal and produces an actual PDF')

            await page.evaluate("Object.defineProperty(navigator, 'clipboard', {configurable:true, value:undefined})")
            await page.get_by_role('button', name='Copy link', exact=True).click()
            share = page.locator('input[readonly]')
            assert '#st=PA' in await share.input_value()
            passed.append('Share gracefully offers a copyable same-origin URL without clipboard permission')

            await page.get_by_role('button', name='Directory', exact=True).click()
            await page.get_by_role('searchbox').fill('Pennsylvania')
            await page.emulate_media(media='print')
            assert 'State representatives directory' in await page.locator('.state-profiles-print h1').inner_text()
            assert await page.locator('.state-profiles-print tbody tr').count() == 1
            await page.pdf(path='/tmp/state-profiles-browser-directory-print.pdf', format='A4')
            await page.emulate_media(media='screen')
            passed.append('Directory print mode respects the real search filter')

            fixture = json.loads((Path(__file__).resolve().parents[2] / 'data/nwca-public/state-profiles/catalog.json').read_text())
            fixture['profiles']['Pennsylvania']['c'] = [['BG', '=1+1', 'public@example.org']]
            await page.route('**/nwca-data/state-profiles/catalog.json', lambda route: route.fulfill(status=200, content_type='application/json', body=json.dumps(fixture)))
            await page.reload()
            await page.get_by_role('button', name='CSV', exact=True).wait_for()
            async with page.expect_download() as formula_event:
                await page.get_by_role('button', name='CSV', exact=True).click()
            formula_download = await formula_event.value
            formula_path = await formula_download.path()
            formula_rows = list(csv.reader(Path(formula_path).read_text(encoding='utf-8-sig').splitlines()))
            assert formula_rows[1][1] == "'=1+1" and formula_rows[1][3] == "'=1+1"
            await page.unroute('**/nwca-data/state-profiles/catalog.json')
            passed.append('Actual shared CSV download neutralizes formula-prefixed public representative names')

            async def loading_snapshot(route):
                await asyncio.sleep(1)
                await route.continue_()
            await page.route('**/nwca-data/state-profiles/catalog.json', loading_snapshot)
            await page.reload(wait_until='domcontentloaded')
            await page.get_by_text('Loading NWCA records…', exact=True).wait_for()
            await page.get_by_role('button', name='Directory', exact=True).wait_for()
            await page.unroute('**/nwca-data/state-profiles/catalog.json', loading_snapshot)
            passed.append('Loading state is visible while the local snapshot is pending')

            await page.route('**/nwca-data/state-profiles/catalog.json', lambda route: route.fulfill(status=200, content_type='application/json', body='{"profiles":{},"trends":{}}'))
            await page.reload()
            await page.get_by_role('alert').wait_for()
            assert 'unsupported format' in await page.get_by_role('alert').inner_text()
            await page.unroute('**/nwca-data/state-profiles/catalog.json')
            passed.append('Malformed JSON shape is rejected without a component crash')

            await page.route('**/nwca-data/state-profiles/catalog.json', lambda route: route.fulfill(status=503, body='Unavailable'))
            await page.reload()
            await page.get_by_role('alert').wait_for()
            assert 'could not be loaded' in await page.get_by_role('alert').inner_text()
            passed.append('HTTP failure renders accessible error and retry state')
            assert not errors, 'Runtime errors: ' + '; '.join(errors)
            assert not legacy_requests, 'Unexpected legacy origin dependency'
            passed.append('No page errors or legacy-origin network requests')
        finally:
            await context.close()
        print(json.dumps({'passed': len(passed), 'checks': passed}, indent=2))


if __name__ == '__main__':
    asyncio.run(main())
