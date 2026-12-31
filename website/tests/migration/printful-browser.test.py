#!/usr/bin/env python3
"""Verify the preserved Printful UI with public synthetic responses, never a provider key."""
import argparse
import json
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[2]
STORES = ['19255633', '19255638', '19255640', '19255645', '19255648']
CATEGORIES = ['Tops', 'Performance', 'Headwear', 'Accessories', 'Bags']


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--origin', default='http://127.0.0.1:4173')
    args = parser.parse_args()
    origin = args.origin.rstrip('/')
    thumbnail = next(iter(json.loads((ROOT / 'client/src/lib/migration-assets.json').read_text()).values()))
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
        page = browser.new_page(viewport={'width': 1440, 'height': 1000})
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(origin + '/shop', wait_until='networkidle')
        expect(page.get_by_text('The product catalog is unavailable.', exact=False)).to_be_visible()
        expect(page.get_by_role('heading', name='LOADING SHOP PRODUCTS')).to_have_count(0)
        assert not errors, errors
        print('PASS unconfigured catalog shows a clear notice, not an endless loader', flush=True)
        page.close()

        context = browser.new_context(viewport={'width': 1440, 'height': 1000})
        requests = []

        def catalog(route):
            request = route.request
            headers = request.headers
            assert 'authorization' not in headers
            assert request.method == 'GET'
            assert urlsplit(request.url).netloc == urlsplit(origin).netloc
            store = headers['x-pf-store-id']
            index = STORES.index(store)
            product_id = 1000 + index
            requests.append((store, urlsplit(request.url).path))
            if urlsplit(request.url).path == '/api/printful/store/products':
                payload = {'result': [{'id': product_id}]}
            else:
                assert urlsplit(request.url).path == f'/api/printful/store/products/{product_id}'
                payload = {'result': {
                    'sync_product': {'id': product_id, 'name': 'Synthetic ' + CATEGORIES[index], 'thumbnail_url': thumbnail},
                    'sync_variants': [{'id': 2000 + index, 'brand': 'Public test brand', 'retail_price': '24.00',
                                       'color': 'Navy', 'size': 'M', 'files': [{'created': 1}]}],
                }}
            route.fulfill(status=200, content_type='application/json', body=json.dumps(payload))

        context.route('**/api/printful/**', catalog)
        page = context.new_page()
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(origin + '/shop', wait_until='networkidle')
        expect(page.locator('h3').filter(has_text='Synthetic ')).to_have_count(5)
        assert {store for store, _ in requests} == set(STORES)
        assert len(requests) == 10
        print('PASS five store categories use only same-origin requests without Authorization', flush=True)
        page.get_by_role('button', name='Tops', exact=True).click()
        expect(page.locator('h3').filter(has_text='Synthetic ')).to_have_count(1)
        page.get_by_role('heading', name='Synthetic Tops', exact=True).click()
        expect(page.get_by_role('button', name='Add to Cart', exact=True)).to_be_visible()
        print('PASS category isolation and preserved product detail modal', flush=True)
        page.get_by_role('button', name='Add to Cart', exact=True).click()
        page.get_by_role('button', name='View Cart', exact=True).click()
        expect(page.get_by_text('Your Cart', exact=True)).to_be_visible()
        assert 'Synthetic Tops' in page.locator('body').inner_text()
        assert '$24.00' in page.locator('body').inner_text()
        assert not errors, errors
        print('PASS preserved add-to-cart and priced cart drawer; no checkout or provider call made', flush=True)
        context.close()
        browser.close()


if __name__ == '__main__':
    main()
