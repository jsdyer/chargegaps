from contextlib import redirect_stdout
from io import StringIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit

from scripts import langley as ocm


def rows():
    return [{
        'ID': i, 'DataProviderID': 2, 'PrivateField': 'discard',
        'DataProvider': {'ID': 2, 'IsOpenDataLicensed': True, 'License': 'CC BY', 'Title': 'Example'},
        'AddressInfo': {'Title': 'Sample', 'Latitude': 49.13, 'Longitude': -122.63,
                        'Country': {'ISOCode': 'CA'}}
    } for i in range(1, 31)]


class TestLangley(unittest.TestCase):
    def test_open_data_only(self):
        data = rows()
        data[0]['DataProvider']['IsOpenDataLicensed'] = 'true'
        data[1]['DataProvider']['License'] = '   '
        data[2].pop('DataProvider')
        capture = ocm.normalize(data)
        self.assertEqual(capture['excludedLicence'], 3)
        self.assertEqual(capture['recordCount'], 27)
        self.assertEqual(capture['records'][0]['id'], 4)
        self.assertEqual(capture['providers']['2']['license'], 'CC BY')
        self.assertNotIn('discard', json.dumps(capture))

    def test_guard(self):
        for bad in (None, [], rows()*40, rows()+rows()):
            with self.assertRaises(ValueError):
                ocm.normalize(bad)
        for field, value in [('Country', {'ISOCode':'US'}), ('Latitude', 45),
                             ('Latitude', float('nan')), ('Longitude', False)]:
            bad = rows()
            bad[0]['AddressInfo'][field] = value
            with self.assertRaises(ValueError):
                ocm.normalize(bad)
        with self.assertRaises(ValueError):
            ocm.normalize(rows(), previous=41)
        self.assertEqual(ocm.normalize(rows(), previous=40)['recordCount'], 30)

    @patch.object(ocm, 'build_opener')
    def test_request(self, opener):
        response = opener.return_value.open.return_value.__enter__.return_value
        response.status = 200
        response.read.return_value = b'[]'
        ocm.fetch('dummy-test')
        req = opener.return_value.open.call_args.args[0]
        url = urlsplit(req.full_url)
        self.assertEqual(url.hostname, 'api.openchargemap.io')
        self.assertNotIn('dummy-test', req.full_url)
        self.assertEqual(req.headers['X-api-key'], 'dummy-test')
        self.assertEqual(parse_qs(url.query)['opendata'], ['true'])
        self.assertEqual(parse_qs(url.query)['distanceunit'], ['km'])
        with self.assertRaises(ValueError):
            ocm.NoRedirect().redirect_request()
        response.read.return_value = b'a'*(ocm.LIMIT + 1)
        with self.assertRaises(ValueError):
            ocm.fetch('dummy-test')

    @patch.object(ocm, 'fetch')
    def test_receipt_and_last_good(self, fetch):
        key = 'mock-credential-for-tests'
        with TemporaryDirectory() as root, redirect_stdout(StringIO()) as output:
            web = Path(root)
            (web/'data').mkdir()
            data, health = web/'data/langley.json', web/'api-health.json'
            self.assertEqual(ocm.refresh(web,''), 'missing')
            fetch.assert_not_called()
            self.assertFalse(data.exists())
            self.assertIsNone(json.loads(health.read_text())[0]['lastSuccessAt'])
            fetch.return_value = rows()
            self.assertEqual(ocm.refresh(web,key), 'ok')
            before = data.read_text()
            for code, expected in [(401,'rejected'),(403,'rejected'),(429,'quota'),
                                   (503,'upstream'),(400,'invalid'),(None,'invalid')]:
                fetch.side_effect = HTTPError(key, code, key, {}, None) if code else None
                fetch.return_value[0]['AddressInfo']['Title'] = key
                self.assertEqual(ocm.refresh(web,key), expected)
                self.assertEqual(data.read_text(), before)
                self.assertNotIn(key, before + health.read_text() + output.getvalue())
                receipt, = json.loads(health.read_text())
                self.assertEqual(set(receipt), {'key','status','checkedAt','lastSuccessAt'})
                self.assertEqual(receipt['key'], ocm.KEY)
                self.assertEqual(receipt['lastSuccessAt'], json.loads(before)['checkedAt'])
                self.assertEqual(receipt['status'], expected)

    def test_retained_data(self):
        health, path = ocm.WEB/'api-health.json', ocm.WEB/'data/langley.json'
        if not health.exists():
            self.assertFalse(path.exists())
            return
        row, = json.loads(health.read_text())
        self.assertEqual(row['key'], ocm.KEY)
        self.assertIn(row['status'], ('ok','missing','rejected','quota','upstream','invalid'))
        self.assertTrue(row['checkedAt'].endswith('Z'))
        self.assertEqual(row['lastSuccessAt'] is None, not path.exists())
        if row['status'] == 'ok':
            self.assertEqual(row['lastSuccessAt'], row['checkedAt'])
        if path.exists():
            capture = json.loads(path.read_text())
            self.assertEqual(capture['checkedAt'], row['lastSuccessAt'])
            self.assertEqual(capture['recordCount'], len(capture['records']))
            self.assertEqual(capture['recordCount'] + capture['excludedLicence'], capture['sourceRecords'])
            self.assertGreaterEqual(capture['recordCount'], 25)
            self.assertLess(capture['sourceRecords'], ocm.CAP)
