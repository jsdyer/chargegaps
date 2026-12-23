# Charge Gaps

[Open Charge Gaps](https://coolcode.ca/chargegaps/) explores charging locations from
Open Charge Map country downloads. It helps inspect recorded coverage around any
latitude/longitude, with connector, power, access, operator and region filters.
Visitors require **no API key**. The weekly collectors use repository secrets in GitHub Actions.

## Try it

<!-- coolcode:guide -->
Start with **Langley**, select a connector and minimum power, then compare the nearest matching record and the number inside your radius. Enter any valid coordinates to investigate another point; the shortcuts are optional. Distances are straight lines, not driving routes, and an empty result means no matching record in this capture—not proof that no charger exists. **Recorded access** and **Recorded status** include private, restricted and planned locations unless filtered. The source export date is prominent because these downloads can be much older than their retrieval date. Use the separate **Cross-check Canadian coverage with AFDC** section for the same point and radius; its filters and counts are independent, and overlapping directory counts must not be added. In **Compare Langley records**, choose Walnut Grove and 5 km to see which Open Charge Map IDs appear in the API sample, the Canadian export or both. The fixed comparison is independent of your map search and imports. Save capture JSON to keep a portable record. Imports and coordinate calculations stay in this tab.
<!-- /coolcode:guide -->

1. Use a place shortcut or enter latitude, longitude and a 1–2,000 km radius.
2. Select connectors and minimum power. Both must match the **same connection**.
3. Click a location in the map or list for connection detail, dates and attribution.
4. Export the matching nearby rows as CSV or save the complete capture JSON.
5. Import a previous `.json`/`.json.gz` capture to inspect it. An imported capture is
   compared with the previously viewed capture only when country coverage matches.

### Starting from another location

Use **Search every station in the capture** to find a town, address, station or Open Charge Map ID without knowing the coordinates. It ignores the current radius and filters, accepts unaccented spellings and shows up to five matches. Use the arrow keys to focus a suggestion and press Enter to select it, or tap a listing. Escape closes the suggestions. Selecting a record uses its own coordinates as the new origin. If the record passes your nearby filters, it appears at zero distance. The station may be outside the town centre.

The nearby filters remain in effect. **Compare radii** shows cumulative counts under these filters. Each count includes matches at exactly that distance. Pick a distance to apply it to the map and list. **Filter nearby records** narrows the results without moving the starting point. Open a listing for its source record and use **Return to this listing** to resume browsing at the same row.

The initial real download contains **18,798** geolocated, explicitly open-licensed
Canadian records, from **18,804** source rows. Six rows lacked an explicit open-data
licence and were excluded. These numbers describe the first capture, not fixed
application limits. The initial export commit is `8e3bedca48ca94807d96b2f5e7ee02cffe63ae54`,
dated **22 April 2026**; it was retrieved **23 November 2026**. The application
calculates and displays the source edition's age. It does not present this as a
current or complete charging inventory.

## Sources and rights

- [Official OCM country exports](https://github.com/openchargemap/ocm-export) contain
  `data/CA/*.json` and shared `data/referencedata.json`. The old `ocm-data` repository
  is deprecated; this application uses its documented successor.
- [Open Charge Map terms](https://www.openchargemap.org/about/terms): contributor
  records are CC BY 4.0; third-party providers retain their own terms. The collector
  includes only providers with `IsOpenDataLicensed: true` and a nonempty `License`.
  Each capture, location detail and CSV retains the provider attribution/licence.
- Initial included providers: Open Charge Map Contributors (CC BY 4.0), NREL/AFDC
  (source states use for any purpose), AddÉnergie Technologies Inc. (CC BY 3.0),
  and Greems Technologies (CC0). Filtering and normalization are performed here;
  neither OCM nor those providers endorse this tool.
- [Leaflet 1.9.4](https://leafletjs.com/) is vendored under its BSD-2-Clause licence
  in `web/vendor/leaflet/`; provenance and upstream licence are retained.
- Street maps use [OpenStreetMap](https://www.openstreetmap.org/copyright) tiles
  under the [tile usage policy](https://operations.osmfoundation.org/policies/tiles/).
  Tiles are requested only for the interactive view, with ordinary browser caching
  and a Referer. No tile downloads/prefetching are offered. CI blocks tile requests.

Power ratings may be estimates and vary by vehicle. Connection quantities are not
necessarily independent stalls. Operational status is **the recorded status in an
export**, not availability now. Straight-line distance does not account for roads,
ferries, water, topography or permitted access. Confirm details with the operator.
No routing, booking, charge-session or real-time status API is called.

## Expand or customize

Edit [`web/config.json`](web/config.json):

```json
{
  "countries": ["CA", "US"],
  "defaultPoint": {"name": "Victoria", "lat": 48.4284, "lon": -123.3656},
  "defaultRadiusKm": 25,
  "presets": [{"name": "Victoria", "lat": 48.4284, "lon": -123.3656}]
}
```

Merge those fields into the complete config rather than replacing the file.
`countries` accepts 1–20 distinct two-letter ISO codes present in the export.
`presets` may contain any named valid coordinate pair; visitors can always enter
coordinates themselves. `pageSize`, `maxMapPoints` and `retainedCaptures` control
presentation and history. The map caps the number of displayed markers, nearest
first; the full list/export still includes every matching record in the radius.
`minimumRecords`, `maximumRecords`, and `maximumDropFraction` protect against
incomplete upstream captures and can be adjusted for deliberate coverage changes.
`tiles.url` can point at another permitted HTTPS tile service; update attribution
in `web/app.mjs` along with provider terms when doing so. A default public tile
service is not an unlimited hosting service.

**Refresh and publish:** push config changes, then open Actions → **Charge Gaps ·
Capture, check and publish** → **Run workflow**, check **Check the country
export, AFDC and Langley** (`refresh`) and run on `main`. After initial setup a code push builds the retained data. Scheduled source checks run Mondays at **08:37 UTC**.
They update the successful check time, but download/compile a new capture only
when the source commit or country coverage changes. Unchanged source data stays
clearly dated. Schedules can be delayed or disabled by GitHub; dates are authoritative.

The collector uses an ignored sparse checkout of the upstream export. Each country
must exist and have records; duplicate IDs, country mismatches and suspicious drops
fail the collection. Validation/build/browser checks must pass before a successful
capture is committed and deployed. A failed build leaves the previous public deployment intact. A rejected Langley check updates the status while preserving the last successful capture.
Eight complete compressed captures are retained by default. Earlier captures stay
usable when the watchlist changes; differing country coverage begins a new baseline.
New or absent directory rows are not claimed as newly opened/closed chargers.

Local equivalent:

```sh
python3 scripts/refresh.py
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
```

The ordinary build is offline. `web/data/index.json` exposes `checkedAt`, source
edition, retrieval time, country coverage, counts and SHA-256 digests. Data uses
`coolcode.chargegaps.v1`; compressed capture files are linked by that index.

## Privacy and deployment

Search terms, reference coordinates and imported files stay in memory in this tab.
Nothing is saved automatically. The map tile provider receives ordinary requests
for the viewed area; switch off **Street map** to stop new tile requests. Opening
OCM/provider links contacts those sites. The shared CoolCode counter records an
aggregate app open, not the tool's coordinate/search/file input. No secret or API key is embedded in the browser.

Source lives in `web/`; `scripts/build.py` produces `dist/` for GitHub Pages at
`/chargegaps/`. Keep the project's Pages source set to GitHub Actions; no CNAME.
Unit tests cover geodesic distances, connection-specific power matching, unknown
values, record/licence validation, capture comparisons, coordinate expansion,
CSV formula handling and source configuration expansion beyond the starter country.
CI also tests real-data loading, a non-preset point, search, import/export and mobile
layout at a project subpath. Browser-only tests use Playwright; no app runtime
package manager is needed.

Related tools: [Road Pulse](https://coolcode.ca/roadpulse/),
[Dock Diary](https://coolcode.ca/dockdiary/) and
[Trailglass](https://coolcode.ca/trailglass/).

<!-- schedule-reliability -->
## Schedule reliability

GitHub Actions schedules refreshes through [pages.yml](.github/workflows/pages.yml). GitHub can disable public schedules after 60 days of inactivity. The weekly [schedule guard](.github/workflows/schedule-guard.yml) asks GitHub to keep the listed workflows and the guard itself enabled. It can restore workflows disabled for inactivity, respects manual disables and never collects data.

The [CoolCode VPS watchdog](https://github.com/jsdyer/jsdyer.github.io/tree/main/services/refresh-watchdog) checks the central registry every five minutes. With GitHub App access, it can request an overdue run through GitHub Actions after a grace period. A dispatch alone does not confirm publication. Compare the [run history](https://github.com/jsdyer/chargegaps/actions) with the published timestamps in the [target list](https://github.com/jsdyer/jsdyer.github.io/blob/main/services/refresh-watchdog/targets.json).
<!-- /schedule-reliability -->

## Canadian AFDC cross-check

The separate AFDC section uses the U.S. Department of Energy / NRCan alternative-fuel-station catalogue. It shows Canadian electric-charging locations at the same coordinates/radius, with independent connector/access filters, source confirmation dates, reported port counts, source pricing text and CSV export. It does not merge identities with Open Charge Map or infer opening/closure from disagreements. Port counts are not added across connector types, and unreported counts stay unknown. This is a dated catalogue, not real-time stall availability.

Add **Settings → Secrets and variables → Actions → repository secret** named `DATA_GOV_API_KEY`, containing the key only. It is sent using `X-Api-Key` to the current official `developer.nlr.gov` API. URLs, captured records and logs never include it; raw responses are not saved. The older developer.nrel.gov hostname is not used. See [official API documentation](https://developer.nlr.gov/docs/transportation/alt-fuel-stations-v1/all/).

The first main push without `web/data/afdc.json` collects it; later ordinary pushes reuse the successful snapshot. The existing weekly schedule and manual `refresh` action refresh all three sources. AFDC failures stop deployment. AFDC collector validates the full returned record count, Canadian electric coverage, IDs, coordinates and a maximum 25% decline before writing atomically. Its `checkedAt` is retrieval time; each station's confirmation/update dates stay separate. Normal builds remain offline.

Local collection: `DATA_GOV_API_KEY` in the private environment, then `python3 scripts/refresh_afdc.py`. Never put the key in a command argument, public variable or source file.

## Langley open-data comparison

[Compare Langley records](https://coolcode.ca/chargegaps/#langley) follows three fixed reference points in Langley City, Willoughby and Walnut Grove. Select a 1, 3 or 5 km straight-line radius to compare Open Charge Map IDs inside each edition's circle. The Canadian export shows its publication date. The API and AFDC show retrieval dates. The AFDC number includes all access types and statuses and has its own IDs. Keep the totals separate because records can overlap. Differences can reflect edits, location corrections, licensing, coverage or timing. They do not establish charger openings or closures.

The [official Open Charge Map API](https://openchargemap.org/develop) receives one fixed 12 km query around 49.1395, −122.6597 in Canada with `opendata=true`. Every selectable circle fits inside the query. No visitor location leaves the tab for this comparison. The collector also checks each provider's affirmative open-data flag and licence. It keeps only OCM IDs, titles, coordinates and provider attribution, recording the count excluded for licensing. See [OCM terms](https://openchargemap.org/about/terms) and the credits under the results. The tool shows no live stall availability.

Configure the repository Actions secret `OPENCHARGEMAP_API_KEY`. Only the collector receives it, as an HTTP header. The first main push without a receipt, the Monday schedule and a manual `refresh` or `refresh_langley` on main run the check. The latter checks only this sample. Requests refuse redirects, capped or oversized results, malformed rows, duplicate IDs, incorrect geography, fewer than 25 usable rows and declines above 25%. The normalized file is `web/data/langley.json`. Raw responses, credentials and request details are excluded from the deployment.

A failed check keeps the last accepted sample, publishes an explicit warning and marks the workflow unsuccessful after deployment. `api-health.json` contains only the binding name, status, UTC attempt and last success. `missing` and `rejected` indicate credential problems. `quota`, `upstream` and `invalid` distinguish limits, network or service trouble, and unexpected results. This receipt covers only the Open Charge Map API.
