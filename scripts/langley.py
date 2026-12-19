#!/usr/bin/env python3
"""Refresh one fixed open-licence sample without sending any visitor input."""
from datetime import datetime, timezone
from http.client import HTTPException
import json
import math
import os
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, build_opener, HTTPRedirectHandler

WEB = Path(__file__).resolve().parents[1] / 'web'
KEY = 'OPENCHARGEMAP_API_KEY'
ENDPOINT = 'https://api.openchargemap.io/v3/poi/'
CENTRE = {'lat': 49.1395, 'lon': -122.6597}
RADIUS = 12
CAP = 1000
LIMIT = 16_000_000


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise ValueError('Redirect refused')


def fetch(key):
    params = {'output': 'json', 'countrycode': 'CA', 'latitude': CENTRE['lat'],
              'longitude': CENTRE['lon'], 'distance': RADIUS, 'distanceunit': 'km',
              'maxresults': CAP, 'opendata': 'true', 'compact': 'false', 'verbose': 'true'}
    request = Request(ENDPOINT + '?' + urlencode(params), headers={
        'X-API-Key': key, 'Accept': 'application/json',
        'User-Agent': 'CoolCode ChargeGaps/1.0 (+https://coolcode.ca/chargegaps/)'})
    with build_opener(NoRedirect()).open(request, timeout=60) as response:
        if response.status != 200:
            raise ValueError('Unexpected response')
        raw = response.read(LIMIT + 1)
    if len(raw) > LIMIT:
        raise ValueError('Too large')
    return json.loads(raw)


def valid_id(value):
    return type(value) is int and 0 < value < 2**53


def label(value, limit):
    if not isinstance(value, str) or not value.strip() or len(value) > limit:
        raise ValueError('Unexpected label')
    return value.strip()


def distance_km(lat, lon):
    if any(type(v) not in (int, float) or not math.isfinite(v) for v in (lat, lon)) or abs(lat) > 90 or abs(lon) > 180:
        raise ValueError('Invalid coordinates')
    a, b = map(math.radians, [lat, CENTRE['lat']])
    h = math.sin((a-b)/2)**2 + math.cos(a)*math.cos(b)*math.sin(math.radians(lon-CENTRE['lon'])/2)**2
    return 12742.0176 * math.asin(math.sqrt(h))


def normalize(items, previous=0):
    if not isinstance(items, list) or not 25 <= len(items) < CAP:
        raise ValueError('Empty or capped response')
    rows, providers, ids = [], {}, set()
    excluded = 0
    for item in items:
        provider = item.get('DataProvider') or {}
        # Re-check each record even though the request specifies opendata=true.
        if provider.get('IsOpenDataLicensed') is not True or not (provider.get('License') or '').strip():
            excluded += 1
            continue
        identity, pid = item['ID'], item['DataProviderID']
        if not valid_id(identity) or identity in ids or not valid_id(pid) or provider['ID'] != pid:
            raise ValueError('Invalid identifier')
        ids.add(identity)
        address = item['AddressInfo']
        lat, lon = address['Latitude'], address['Longitude']
        # Allow for different Earth models at the outer edge. All selectable
        # circles fit comfortably inside the request radius, including a buffer.
        if address['Country']['ISOCode'] != 'CA' or distance_km(lat, lon) > RADIUS + 0.2:
            raise ValueError('Location outside requested area')
        credit = {'title': label(provider['Title'], 250), 'license': label(provider['License'], 5000)}
        if providers.setdefault(str(pid), credit) != credit:
            raise ValueError('Inconsistent provider attribution')
        rows.append({'id': identity, 'lat': lat, 'lon': lon, 'provider': pid,
                     'title': label(address.get('Title') or 'Unnamed location', 500)})
    if len(rows) < max(25, 0.75 * previous):
        raise ValueError('Insufficient coverage')
    return {'schema': 'coolcode.chargegaps.langley.v1', 'centre': CENTRE, 'radiusKm': RADIUS,
            'source': 'Open Charge Map', 'sourceRecords': len(items), 'excludedLicence': excluded,
            'providers': providers, 'recordCount': len(rows),
            'records': sorted(rows, key=lambda r: r['id'])}


def replace(path, body):
    temp = path.with_suffix('.tmp')
    temp.write_text(body + '\n', encoding='utf-8')
    temp.replace(path)


def refresh(web, key):
    path = web / 'data/langley.json'
    old = json.loads(path.read_text()) if path.exists() else {}
    key = key.strip()
    status = 'missing' if not key else 'rejected'
    if key and key.isascii() and key.isprintable() and not any(c.isspace() for c in key):
        try:
            data = normalize(fetch(key), old.get('recordCount', 0))
            encoded = json.dumps(data, ensure_ascii=False, separators=(',', ':'))
            if json.dumps(key, ensure_ascii=False)[1:-1] in encoded:
                raise ValueError('Credential echoed')
            status = 'ok'
        except HTTPError as error:
            status = ('quota' if error.code == 429 else 'rejected' if error.code in (401, 403)
                      else 'upstream' if error.code >= 500 else 'invalid')
        except (URLError, OSError, HTTPException):
            status = 'upstream'
        except Exception:
            # Provider text, URLs, headers and exceptions must never reach logs.
            status = 'invalid'
    at = datetime.now(timezone.utc).isoformat(timespec='seconds').replace('+00:00', 'Z')
    if status == 'ok':
        data['checkedAt'] = at
        replace(path, json.dumps(data, ensure_ascii=False, separators=(',', ':')))
    receipt = {'key': KEY, 'status': status, 'checkedAt': at,
               'lastSuccessAt': at if status == 'ok' else old.get('checkedAt')}
    replace(web / 'api-health.json', json.dumps([receipt], indent=2))
    print(f'Langley open-data check {status}. ' +
          (f"Accepted {data['recordCount']} records." if status == 'ok' else 'Earlier captures preserved.'))
    return status


if __name__ == '__main__':
    refresh(WEB, os.environ.get(KEY, ''))
