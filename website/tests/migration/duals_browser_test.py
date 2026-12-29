"""Optional local browser checks: python3 -B tests/migration/duals_browser_test.py.
Uses an existing dev server (DUALS_BASE_URL, default http://localhost:3000),
Python Playwright and system Chromium. Never contacts the legacy apps.
"""
import json
import os
import unittest
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = os.environ.get('DUALS_BASE_URL', 'http://localhost:3000').rstrip('/')


class DualsBrowserTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.playwright = sync_playwright().start()
        cls.browser = cls.playwright.chromium.launch(executable_path='/usr/bin/chromium', headless=True, args=['--no-sandbox'])

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()

    def setUp(self):
        self.context = self.browser.new_context(viewport={'width': 1280, 'height': 900})
        self.legacy_requests = []
        self.errors = []
        def reject_legacy(route):
            self.legacy_requests.append(route.request.url)
            route.abort()
        self.context.route('**/*.nwcatech.org/**', reject_legacy)
        self.page = self.context.new_page()
        self.page.on('pageerror', lambda error: self.errors.append(str(error)))

    def tearDown(self):
        self.assertEqual(self.legacy_requests, [], 'A legacy-origin request was attempted')
        self.assertEqual(self.errors, [], 'Uncaught browser error')
        self.context.close()

    def open(self, query=''):
        self.page.goto(BASE + '/duals' + query, wait_until='networkidle')
        self.page.get_by_role('heading', name='National Duals', exact=True).wait_for()

    def test_overview_and_mobile_containment(self):
        self.open()
        self.assertTrue(self.page.get_by_role('heading', name='Seven divisions. One championship stage.').is_visible())
        self.assertTrue(self.page.get_by_text('The supplied public field contains 113 teams', exact=False).is_visible())
        self.assertEqual(self.page.locator('a[href*="unitix.evenue.net"]').count(), 1)
        self.assertEqual(self.page.locator('a[href*="nwcatech.org"]').count(), 0)
        self.assertEqual(self.page.locator('iframe').count(), 0)
        self.page.set_viewport_size({'width': 390, 'height': 844})
        self.page.screenshot(path='/tmp/duals-mobile.png', full_page=True)
        self.assertLessEqual(self.page.evaluate('document.documentElement.scrollWidth'), 391)

    def test_filter_sort_dialog_escape_and_empty_state(self):
        self.open('?view=teams&div=d1m')
        self.page.get_by_label('Search teams, coaches or locations').fill('Troy Nickerson')
        self.page.wait_for_timeout(300)
        self.assertTrue(self.page.get_by_text('1 of 113 teams', exact=True).is_visible())
        self.page.get_by_role('button', name='D1 Men').filter(has_text='Army West Point').click()
        dialog = self.page.get_by_role('dialog')
        dialog.wait_for()
        self.assertTrue(dialog.get_by_role('heading', name='Army West Point', exact=True).is_visible())
        self.assertTrue(dialog.get_by_text('Troy Nickerson', exact=True).is_visible())
        self.page.keyboard.press('Escape')
        dialog.wait_for(state='detached')
        self.assertEqual(self.page.get_by_role('dialog').count(), 0)
        self.assertTrue(self.page.evaluate("document.activeElement.textContent.includes('Army West Point')"))
        self.page.get_by_label('Search teams, coaches or locations').fill('not-a-real-school')
        self.page.get_by_text('No records match these filters.', exact=True).wait_for()
        self.page.get_by_label('Search teams, coaches or locations').fill('')
        self.page.get_by_label('Division', exact=True).select_option('naiaw')
        self.page.get_by_text('17 of 113 teams', exact=True).wait_for()
        self.page.get_by_label('Sort teams', exact=True).select_option('name')
        self.assertIn('sort=name', self.page.url)
        with self.page.expect_download() as info:
            self.page.get_by_role('button', name='Filtered team CSV').click()
        self.assertEqual(info.value.suggested_filename, 'national-duals-teams.csv')

    def test_schedule_and_pending_current_brackets(self):
        self.open('?view=schedule&div=d2m')
        self.assertTrue(self.page.get_by_role('heading', name='NCAA Division II Men schedule').is_visible())
        self.assertEqual(self.page.locator('table').count(), 2)
        self.assertIn('Championship final', self.page.locator('table').last.inner_text())
        self.open('?view=brackets&div=naiaw')
        self.assertTrue(self.page.get_by_role('heading', name='2027 brackets not published in this snapshot').is_visible())
        self.assertEqual(self.page.get_by_text('No approved payload supplied', exact=True).count(), 7)
        self.assertTrue(self.page.get_by_text('17 public entries vs.', exact=False).is_visible())

    def test_historic_results_and_scored_rounds(self):
        self.open('?view=archives&year=2026&histdiv=Division+I+Men')
        self.assertEqual(self.page.locator('tbody tr').count(), 8)
        self.assertIn('Northern Iowa', self.page.locator('tbody tr').first.inner_text())
        self.page.get_by_label('Results year').select_option('2025')
        self.assertIn('year=2025', self.page.url)
        self.open('?view=bracket-archive&year=2026&div=d1m')
        self.page.get_by_role('heading', name='NCAA Division I Men', exact=True).wait_for()
        self.assertTrue(self.page.get_by_role('heading', name='Pool A', exact=True).is_visible())
        self.assertTrue(self.page.get_by_text('Recorded winner: Northern Illinois University', exact=True).count() >= 1)
        self.page.get_by_label('Bracket text size').select_option('130')
        self.page.get_by_label('Team or round').fill('not-a-team')
        self.page.get_by_text('No archived bouts match these filters.', exact=True).wait_for()

    def test_native_program_and_honest_missing_services(self):
        self.open('?view=program')
        self.page.get_by_role('heading', name='2027 native event program').wait_for()
        self.assertEqual(self.page.locator('.duals-program-team').count(), 113)
        self.assertEqual(self.page.locator('.duals-print a[href$=".pdf"]').count(), 0)
        self.page.emulate_media(media='print')
        self.assertEqual(self.page.locator('nav[aria-label="National Duals views"]').evaluate("el => getComputedStyle(el).display"), 'none')
        self.page.emulate_media(media='screen')
        self.open('?view=media')
        self.assertTrue(self.page.get_by_role('heading', name='Media credentials · service unavailable').is_visible())
        self.assertEqual(self.page.locator('main input, main textarea').count(), 0)
        self.open('?view=news')
        self.assertTrue(self.page.get_by_text('There is no live news feed in this migration.', exact=False).is_visible())

    def test_public_data_error_and_empty_states(self):
        self.context.route('**/nwca-data/duals/catalog.json', lambda route: route.fulfill(status=503, body='Unavailable'))
        self.open()
        self.page.get_by_role('alert').wait_for()
        self.assertTrue(self.page.get_by_role('button', name='Try again').is_visible())
        self.context.unroute('**/nwca-data/duals/catalog.json')
        catalog = json.loads((Path(__file__).resolve().parents[2] / 'data/nwca-public/duals/catalog.json').read_text())
        catalog['divisions'] = []
        self.context.route('**/nwca-data/duals/catalog.json', lambda route: route.fulfill(status=200, content_type='application/json', body=json.dumps(catalog)))
        self.page.reload(wait_until='networkidle')
        self.page.get_by_text('No public event divisions were supplied.', exact=True).wait_for()


if __name__ == '__main__':
    unittest.main()
