# WeatherSphere | QA report

**Test date** 18 December 2026 · **Project** [ViveksScripts/WeatherSphere](https://github.com/ViveksScripts/WeatherSphere) · [Back to README](README.md)

## Test strategy

Start with a live browser smoke test for the critical path. Use deterministic fixtures for boundary values, permission outcomes, overlapping requests and service failures. Repeat failed cases after the fix and run the complete suite to catch regressions.

| Layer | Environment | Evidence |
| --- | --- | --- |
| Regression | Node.js 24.18.0, Windows, built-in test runner | [22 executable cases](weather.test.cjs) |
| Functional | Chrome on Windows, local HTTP and local file | Browser observations below |
| Performance | Chrome DevTools Lighthouse, mobile navigation, localhost | Repeated audits below |

## Bug log and retests

### WS-01 · Blocked map tiles · High

**Reproduce** Open the original local file and scroll to Weather map. The old raster tile endpoint displayed repeated 403 access-blocked images. A second candidate returned API-key notices and was rejected.

**Expected** A readable map with a marker and working coordinate selection.

**Resolution** Use MapLibre with OpenFreeMap vector tiles. Keep a backup embed for initialization or repeated tile failures. [Map change](https://github.com/ViveksScripts/WeatherSphere/commit/05b960feed6d40fe611df9b72576fd72b5d86c8c)

**Retest** Passed in Chrome. Delhi roads and labels appeared. Selecting a point near Ghaziabad changed the marker from New Delhi at 17°C to 28.68, 77.40 at 16°C. These are observations from the test session, not fixed values to assert in future runs.

### WS-02 · Incomplete forecast crashes rendering · High

**Reproduce** Return HTTP 200 with an empty JSON object after loading a valid city. Reading the missing hourly time array caused an exception instead of opening the retry dialog.

**Resolution and retest** Validate response structure before replacing the active forecast. Case 14 passed with the previous reading still visible and the recovery dialog open. Case 13 checks retry after a failed request.

### WS-03 · Denied GPS leaves a pending status · Medium

**Reproduce** Load a city and simulate denied location permission. The temporary message disappeared while the persistent status still said Locating.

**Resolution and retest** Replace the status with a search fallback and ignore stale location callbacks. Case 16 passed with simulated denial. Case 17 checks simulated success and city naming.

### WS-04 · Missing measurements displayed as real values · Medium

**Reproduce** Set hourly visibility and precipitation probability to null. The dashboard showed 0.0 km and null% even though no measurements were available.

**Resolution and retest** Format unavailable readings with a dash. Case 20 passed for both the current metrics and hourly cards.

## Manual browser checks

These checks span the map fix and the current QA pass. Automated cases below have a separate count.

| ID | Action | Expected result | Observed in Chrome |
| --- | --- | --- | --- |
| M01 | Search Kanpur and pick Uttar Pradesh | Distinguish locations with the same name | Pass · India and Pakistan choices appeared and the selected city loaded |
| M02 | Enter x | Show minimum length feedback | Pass · Kanpur stayed visible |
| M03 | Search zzzxqnoncity98271 | Explain that no city matched | Pass · No matches message, previous forecast retained |
| M04 | Switch to dark mode | Apply the dark palette | Pass · Header, form and background changed |
| M05 | Select °F, save Kanpur and reload | Keep the unit and favorite | Pass · °F and Saved remained selected |
| M06 | Remove Kanpur, restore °C and light mode | Reset the test preferences | Pass · Save city and °C reappeared |
| M07 | Open the narrow layout menu and select Analytics | Show weather trends | Pass · Temperature curve and pressure chart rendered |
| M08 | Select a second location on the map | Move marker and update forecast | Pass · See WS-01 |

## Automated coverage

Run from the repository root with Node.js 24. No network, API keys or npm install are needed.

~~~sh
node --check script.js
node --test --test-reporter=spec weather.test.cjs
~~~

| Cases | Coverage | Test technique |
| --- | --- | --- |
| 01–05 | Readings, midnight rollover, seven days, units, weather codes | Known inputs and expected outputs |
| 06–11 | Favorites, validation, unknown and ambiguous places, history limit | State transitions and input partitions |
| 12 | US AQI values at 50, 51, 100, 101, 151, 201, 301 and missing | Boundary and missing-value checks |
| 13–15 | Failed request, incomplete payload, out-of-order responses | Fault injection and controlled response timing |
| 16–19 | Geolocation and voice handling | Simulated permission, unsupported browser and transcript |
| 20–22 | Missing measurements, invalid storage JSON, coordinate order | Data integrity |

After correcting the test harness, **19 passed and 3 failed** on the pre-fix script. After repairs, **22 passed, 0 failed, 0 skipped**. The suite runs the application script inside a Node VM with a small DOM substitute. It does not measure CSS layout, audio capture or real device sensors.

## Mobile performance

Chrome DevTools Lighthouse · Navigation mode · Mobile emulation · localhost · three runs per build.

| Build | Run 1 | Run 2 | Run 3 | Median |
| --- | ---: | ---: | ---: | ---: |
| Before final tuning | 71 | 83 | 79 | 79 |
| Final build | 82 | 85 | 91 | **85** |

Accessibility, Best Practices and SEO each scored 100 on all three final audits. The final build defers air-quality requests until the details approach the viewport, reduces the preload distance for forecast cards and reuses the local time formatter. In a follow-up Chrome check, opening Highlights for Kanpur displayed US AQI 194 and UV 4.1.

**Interpretation** The median reached the 85 target. One run fell below it. Network conditions, device load and hosting can change the results. These are local lab measurements, not production field data.

## Remaining coverage

- Confirm real microphone recognition and GPS accuracy on a physical phone, including permission denial and recovery.
- Repeat the manual matrix in Firefox and Safari and check keyboard-only map interaction.
- Test the backup map with WebGL disabled, offline recovery, and the full 15-minute automatic refresh cycle.
- After hosting, repeat mobile Lighthouse on the public URL and compare three runs using the same settings.
