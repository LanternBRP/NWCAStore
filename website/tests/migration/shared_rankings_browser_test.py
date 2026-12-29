#!/usr/bin/env python3
"""Check the real App's homepage and twelve inline division ranking previews."""
import argparse
import asyncio
import json
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[2]


async def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--origin', default='http://127.0.0.1:3000')
    args = parser.parse_args()
    summary = json.loads((ROOT / 'client/src/lib/migratedRankingsSummary.json').read_text())
    divisions = {division['id']: division for division in summary['divisions']}
    manifest = json.loads((ROOT / 'client/public/manus-routes.json').read_text())
    routes = [route['path'] for route in manifest['routes'] if route['path'].startswith('/divisions/')]
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
        page = await browser.new_page(viewport={'width': 1440, 'height': 1000})
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        for route in routes:
            division = divisions[route.rsplit('/', 1)[-1]]
            await page.goto(args.origin.rstrip('/') + route, wait_until='networkidle')
            before = page.url
            await page.get_by_role('button', name='Rankings', exact=True).last.click()
            await page.get_by_text(division['teams'][0]['institution'], exact=True).first.wait_for()
            assert page.url == before, f'Division tab navigated away: {route}'
            body = await page.locator('body').inner_text()
            assert f"Poll released {division['pollDate']}" in body, route
            assert 'Public snapshot imported December 28, 2026' in body, route
            link = page.get_by_role('link', name='Explore this division’s full rankings archive')
            assert await link.get_attribute('href') == division['href'], route
            print('PASS inline division:', route, flush=True)
        await page.goto(args.origin.rstrip('/') + '/', wait_until='networkidle')
        rankings = page.locator('section').filter(has=page.get_by_role('heading', name='RANKINGS', exact=True))
        assert await rankings.count() == 1
        division = divisions['ncaa-d2-men']
        await rankings.get_by_role('button', name=division['shortLabel'], exact=True).click()
        await rankings.get_by_text(division['teams'][0]['institution'], exact=True).wait_for()
        assert f"Poll released {division['pollDate']}" in await rankings.inner_text()
        await rankings.get_by_role('button').filter(has_text=division['teams'][0]['institution']).click()
        await page.wait_for_url('**/rankings?**')
        assert page.url.endswith(division['href']), page.url
        assert not errors, errors
        print('PASS homepage snapshot, division selection and internal archive deep link', flush=True)
        await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
