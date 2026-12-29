"""Isolated local browser checks, no original app requests.
Run: python3 -B tests/migration/awards_browser_test.py
Requires the existing local Vite preview on port 3000 and preinstalled Playwright.
"""
import json
import os
import re
from pathlib import Path
import unittest
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
BASE = os.environ.get('AWARDS_BASE_URL', 'http://127.0.0.1:3000').rstrip('/')


class AwardsBrowserTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.playwright = sync_playwright().start()
        cls.browser = cls.playwright.chromium.launch(executable_path='/usr/bin/chromium', headless=True, args=['--no-sandbox'])
        cls.catalog = json.loads((ROOT / 'data/nwca-public/awards/catalog.json').read_text())

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()

    def setUp(self):
        self.context = self.browser.new_context(viewport={'width': 1440, 'height': 1000}, accept_downloads=True)
        self.page = self.context.new_page()
        self.legacy_requests = []
        def route(request_route):
            url = request_route.request.url
            if any(host in url for host in ['awards.nwcatech.org', 'logos.nwcatech.org', 'nwca-hs-awards.nwca-account.workers.dev']):
                self.legacy_requests.append(url)
                request_route.abort()
            else:
                request_route.continue_()
        self.context.route('**/*', route)

    def tearDown(self):
        self.context.close()
        self.assertEqual(self.legacy_requests, [])

    def open_award(self, award, year=None):
        from urllib.parse import quote
        url = f"{BASE}/awards/{award['divisionKey']}/{award['key']}"
        if year:
            url += '/' + quote(year, safe='')
        self.page.goto(url)
        self.page.locator('#award-title').wait_for()
        self.page.get_by_role('button', name='Download filtered CSV').wait_for(state='visible')
        self.page.wait_for_function("!document.body.innerText.includes('Loading NWCA records')")

    def test_native_filters_csv_and_honors(self):
        award = next(a for a in self.catalog['awards'] if a['winnerCount'] > 500 and len(a['years']) > 2 and len(a['states']) > 1 and a['category'] not in ['scholar', 'team', 'service'])
        self.open_award(award)
        self.assertIn('DECEMBER 28, 2026', self.page.locator('body').inner_text())
        self.assertLessEqual(self.page.locator('tbody tr').count(), 250)
        self.page.get_by_role('button', name='Next', exact=True).click()
        self.page.wait_for_url(re.compile('page=2'))
        self.page.go_back()
        self.page.wait_for_function("!location.search.includes('page=2')")
        self.page.go_forward()
        self.page.wait_for_url(re.compile('page=2'))
        self.page.get_by_role('button', name='Previous', exact=True).click()
        self.page.get_by_role('button', name=re.compile('Year')).click()
        self.page.wait_for_url(re.compile('dir=asc'))
        search = self.page.get_by_role('searchbox', name='Search this award')
        search.fill('NO_MATCH_987654321')
        self.page.get_by_text('No winners match these filters.').wait_for()
        self.assertIn('q=NO_MATCH_', self.page.url)
        self.page.get_by_role('button', name='Clear filters').click()
        self.page.locator('tbody tr').first.wait_for()
        self.page.get_by_label('State', exact=True).select_option(award['states'][0])
        self.assertIn('state=', self.page.url)
        self.page.get_by_label('Year', exact=True).select_option(award['years'][0])
        self.assertIn('year=', self.page.url)
        if award['levels']:
            self.page.get_by_label('Level', exact=True).select_option(award['levels'][0])
            self.assertIn('level=', self.page.url)
        self.page.get_by_role('button', name='Clear filters').click()
        self.page.locator('tbody tr').first.wait_for()
        with self.page.expect_download() as download:
            self.page.get_by_role('button', name='Download filtered CSV').click()
        csv = Path(download.value.path()).read_text(encoding='utf-8-sig')
        self.assertTrue(csv.startswith('"Year","Place","Name","School","State","Level","Section","Role","Details"'))
        self.assertEqual(len(csv.splitlines()) - 1, award['winnerCount'])
        person = self.page.locator('tbody a[href^="/awards/people/"]').first
        if person.count():
            person.click()
            self.page.get_by_text('People are matched by exact name', exact=False).wait_for()
            self.assertIn('/awards/people/', self.page.url)
        self.open_award(award)
        school = self.page.locator('tbody a[href^="/awards/schools/"]').first
        if school.count():
            school.click()
            self.page.get_by_text('honors in this snapshot', exact=False).wait_for()
            self.assertIn('/awards/schools/', self.page.url)

    def test_deep_year_aliases_and_mobile_table(self):
        award = next(a for a in self.catalog['awards'] if a['divisionKey'] == '3c2a-men' and a['winnerCount'])
        self.page.set_viewport_size({'width': 390, 'height': 844})
        from urllib.parse import quote
        year = next(y for y in award['years'] if y)
        self.page.goto(f"{BASE}/awards/cccaa-men/{award['key']}/{quote(year, safe='')}")
        self.page.locator('#award-title').wait_for()
        self.page.locator('tbody tr').first.wait_for()
        self.assertIn(year, self.page.locator('#award-title').inner_text())
        self.assertEqual(self.page.get_by_label('Year', exact=True).count(), 0)
        self.assertTrue(self.page.evaluate('document.documentElement.scrollWidth <= window.innerWidth + 1'))
        table = self.page.get_by_role('region', name=re.compile('winners; scroll'))
        self.assertGreater(table.evaluate('(el) => el.scrollWidth'), table.evaluate('(el) => el.clientWidth'))
        self.page.get_by_role('link', name='View all years').click()
        self.page.get_by_label('Year', exact=True).wait_for()

    def test_cross_award_search_loads_only_on_demand(self):
        paths = []
        self.page.on('request', lambda req: paths.append(req.url))
        self.page.goto(BASE + '/awards')
        self.page.locator('#award-title').wait_for()
        self.page.locator('tbody tr').first.wait_for()
        self.assertFalse(any('awards/search.json' in url for url in paths))
        self.page.get_by_role('searchbox', name='Search across all awards').fill('smith')
        self.page.get_by_role('button', name='Search all awards').click()
        self.page.locator('tbody tr').first.wait_for()
        self.assertIn('/awards/search?q=smith', self.page.url)
        self.assertTrue(any('awards/search.json' in url for url in paths))
        self.assertLessEqual(self.page.locator('tbody tr').count(), 200)
        self.page.locator('tbody a').first.click()
        self.page.locator('#award-title').wait_for()
        self.assertIn('/awards/', self.page.url)

    def test_visible_catalog_error_and_empty_states(self):
        self.page.route('**/nwca-data/awards/catalog.json', lambda route: route.fulfill(status=503, content_type='application/json', body='{}'))
        self.page.goto(BASE + '/awards')
        self.page.get_by_role('alert').wait_for()
        self.assertIn('could not be loaded', self.page.get_by_role('alert').inner_text())
        self.page.unroute('**/nwca-data/awards/catalog.json')
        self.page.route('**/nwca-data/awards/catalog.json', lambda route: route.fulfill(status=200, content_type='application/json', body=json.dumps({**self.catalog, 'awards': [], 'divisions': []})))
        self.page.reload()
        self.page.get_by_text('No awards are available in this snapshot.').wait_for()


if __name__ == '__main__':
    unittest.main(verbosity=2)
