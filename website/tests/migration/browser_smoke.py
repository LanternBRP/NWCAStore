#!/usr/bin/env python3
"""Read-only browser verification against a running NWCA development/build preview."""
import argparse
import asyncio
import json
from pathlib import Path
from urllib.parse import urlparse
from playwright.async_api import async_playwright

LEGACY_HOSTS = {
    'logos.nwcatech.org', 'rankings.nwcatech.org', 'awards.nwcatech.org',
    'duals.nwcatech.org', 'nwca-where-to-wrestle.nwca-account.workers.dev',
    'nwca-state-profiles.nwca-account.workers.dev',
}
ROUTES = ['/tools', '/logos', '/rankings', '/awards', '/duals', '/grow/where-to-wrestle', '/grow/state-map']


async def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--origin', default='http://127.0.0.1:3000')
    parser.add_argument('--output', default='/home/ubuntu/nwca-migration-browser-results.json')
    parser.add_argument('--screenshots', default='/home/ubuntu/nwca-migration-screenshots')
    args = parser.parse_args()
    results = []
    screenshots = Path(args.screenshots)
    screenshots.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(executable_path='/usr/bin/chromium', headless=True, args=['--no-sandbox'])
        for width, height, device in [(1440, 1000, 'desktop'), (393, 852, 'mobile')]:
            context = await browser.new_context(viewport={'width': width, 'height': height}, reduced_motion='reduce')
            for route in ROUTES:
                page = await context.new_page()
                forbidden = []
                errors = []
                page.on('request', lambda request: forbidden.append(request.url) if urlparse(request.url).hostname in LEGACY_HOSTS else None)
                page.on('pageerror', lambda error: errors.append(str(error)))
                try:
                    response = await page.goto(args.origin.rstrip('/') + route, wait_until='networkidle', timeout=60000)
                    await page.wait_for_timeout(700)
                    headline = await page.locator('h1').first.inner_text()
                    body = await page.locator('body').inner_text()
                    overflow = await page.evaluate('document.documentElement.scrollWidth > innerWidth + 2')
                    alerts = await page.locator('[role=alert]').all_text_contents()
                    legacy_links = await page.locator('a[href]').evaluate_all('(links) => links.map(x=>x.href)')
                    legacy_links = [link for link in legacy_links if urlparse(link).hostname in LEGACY_HOSTS]
                    name = route.strip('/').replace('/', '-')
                    await page.screenshot(path=str(screenshots / f'{device}-{name}.png'), full_page=False)
                    results.append({'route': route, 'device': device, 'status': response.status if response else None,
                                    'headline': headline, 'body_length': len(body), 'overflow': overflow,
                                    'alerts': alerts, 'errors': errors, 'legacy_requests': forbidden, 'legacy_links': legacy_links})
                    print(f'{device} {route}: HTTP {response.status if response else "?"}; h1={headline!r}; overflow={overflow}; alerts={len(alerts)}; errors={len(errors)}; legacy={len(forbidden)}', flush=True)
                except Exception as error:
                    results.append({'route': route, 'device': device, 'failure': str(error), 'errors': errors, 'legacy_requests': forbidden})
                    print(f'{device} {route}: FAILED {error}', flush=True)
                finally:
                    await page.close()
            await context.close()
        await browser.close()
    Path(args.output).write_text(json.dumps(results, indent=2) + '\n')
    failures = [row for row in results if row.get('failure') or row.get('status') != 200 or row.get('overflow') or row.get('alerts') or row.get('errors') or row.get('legacy_requests') or row.get('legacy_links')]
    print(f'Browser route checks: {len(results) - len(failures)}/{len(results)} passed', flush=True)
    if failures:
        raise SystemExit(1)


if __name__ == '__main__':
    asyncio.run(main())
