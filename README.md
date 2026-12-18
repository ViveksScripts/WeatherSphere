# 🌤️ WeatherSphere

**A weather dashboard and software testing case study by [Vivek Yadav](https://github.com/ViveksScripts)**

## 🚀 Live Demo

🔗 **GitHub Pages:** [https://viveksscripts.github.io/WeatherSphere/](https://viveksscripts.github.io/WeatherSphere/)

---

## 📌 Overview

[![Regression suite](https://img.shields.io/badge/Regression-22%2F22%20passed-167548)](weather.test.cjs)
[![QA report](https://img.shields.io/badge/QA-4%20defects%20retested-2459c4)](QA.md)
[![JavaScript](https://img.shields.io/badge/JavaScript-Vanilla-f7df1e?logo=javascript&logoColor=black)](script.js)

[GitHub profile](https://github.com/ViveksScripts) · [Repository](https://github.com/ViveksScripts/WeatherSphere) · [QA report](QA.md) · [Run the tests](#run-the-tests) · [Download ZIP](https://github.com/ViveksScripts/WeatherSphere/archive/refs/heads/main.zip)

WeatherSphere answers three practical questions. What does it feel like outside right now? When is rain most likely? How does the outlook change at another location? Search a city, compare hourly conditions and select a point on the map to see its forecast.

## A two-minute walkthrough

1. Search **Kanpur**. Choose Uttar Pradesh, India from the matching locations. Check the city name, local clock and current weather.
2. Switch to **°F**, save the city and reload. The unit and favorite should persist.
3. Open **Analytics** and hover over the temperature curve to inspect individual hours. Compare the same hour across humidity, pressure and wind.
4. Open **Map** and click a nearby town. The pin and forecast should follow the new coordinates.
5. Search **zzzxqnoncity98271**. The app should explain that no city matched and keep the last successful forecast visible.

## Testing highlights

A successful HTTP response can still contain unusable data. One regression test returns HTTP 200 with an empty object. The original dashboard tried to read the missing forecast and crashed. The repaired version preserves the previous reading and offers a retry.

| Evidence | Result | Inspect |
| --- | --- | --- |
| Automated regression | 22 passed, 0 failed, 0 skipped | [Executable suite](weather.test.cjs) |
| Browser checks | 8 documented scenarios across the map and QA passes | [Manual observations](QA.md#manual-browser-checks) |
| Defect investigation | Blocked tiles, incomplete data, GPS denial and missing readings | [Steps, fixes and retests](QA.md#bug-log-and-retests) |
| Performance | Three mobile audits before and after tuning | [Lighthouse measurements](QA.md#mobile-performance) |

## What the dashboard covers

| Area | Functionality |
| --- | --- |
| Current conditions | Local date and time, temperature, feels-like reading, humidity, wind speed and compass direction |
| Forecasts | Rolling 24-hour outlook, daily highs and lows, weather icons and precipitation probability for seven days |
| Environmental details | US AQI, UV level, dew point, pressure, visibility, cloud cover, sunrise and sunset |
| Analytics | Four interactive charts for temperature, humidity, wind speed and pressure |
| Map | Select coordinates, zoom, pan and inspect a temperature marker. A backup embed is available if the primary map fails |
| Discovery | Typed search, voice input where supported, optional device location and seven world cities |
| Preferences | Favorites, six recent searches, light and dark themes, °C/°F and optional motion |
| Resilience | Offline notice, retry controls, stale-response protection and automatic refresh every 15 minutes while visible and online |

Forecast flags are calculated from weather readings. They are estimates, not official emergency warnings. The backup map supports viewing only. Use city search to change the forecast in that mode.

## Architecture and data sources

The browser resolves a city into coordinates and requests a time-zone-aware forecast. The most recent location request owns the display, so a slow earlier response cannot overwrite a newer choice. The app loads AQI, charts, map resources and world weather as their sections approach the viewport.

| Component | Role |
| --- | --- |
| [Open-Meteo Geocoding](https://open-meteo.com/en/docs/geocoding-api) | Match names to coordinates and distinguish similar cities |
| [Open-Meteo Forecast](https://open-meteo.com/en/docs) | Current, hourly and daily conditions in local time |
| [Open-Meteo Air Quality](https://open-meteo.com/en/docs/air-quality-api) and CAMS | US AQI for the selected point |
| [BigDataCloud](https://www.bigdatacloud.com/) | Resolve device coordinates to a place name |
| [Chart.js](https://www.chartjs.org/) | Interactive trend charts |
| [MapLibre GL JS](https://maplibre.org/) and [OpenFreeMap](https://openfreemap.org/) | Vector maps using [OpenStreetMap](https://www.openstreetmap.org/copyright) data |
| Browser APIs | Geolocation, speech recognition, local storage and visibility detection |

**Privacy** Saved cities, preferences and recent searches stay in browser storage. Searching sends the query to the geocoding provider. Weather and map services receive location information. Device location uses BigDataCloud for place names. Voice processing depends on the browser. Google Maps is used for the backup embed and external map link.

## Run locally

Use a recent version of Node.js with npm. The dashboard needs internet access for live readings and map resources. No build step or API key is required for a local demo.

~~~sh
git clone https://github.com/ViveksScripts/WeatherSphere.git
cd WeatherSphere
npx --yes serve . -l 3000
~~~

Open the local URL printed by the server. For a hosted demo, use [GitHub Pages](https://viveksscripts.github.io/WeatherSphere/). If speech recognition is unavailable, type a city name.

## Run the tests

The suite uses built-in Node.js modules. It exercises the application with controlled API responses and simulated browser interfaces. It does not require a live weather service.

~~~sh
node --check script.js
node --test --test-reporter=spec weather.test.cjs
~~~

**Latest QA pass · 18 December 2026**  
Mobile Lighthouse performance on a local test server was **85 median** across three runs (82, 85, 91). Accessibility, Best Practices and SEO each scored 100. Physical GPS and microphone checks remain open. See [test scope and limitations](QA.md#remaining-coverage).

## Repository guide

| File | Contents |
| --- | --- |
| [index.html](index.html) | Dashboard sections, search controls and dialogs |
| [style.css](style.css) | Responsive layouts, themes and motion preferences |
| [script.js](script.js) | Service requests, validation, state, charts and maps |
| [weather.test.cjs](weather.test.cjs) | Automated regression suite and fixtures |
| [QA.md](QA.md) | Test environment, browser observations, defect log, retests and Lighthouse results |

---

**Maintained by [Vivek Yadav · @ViveksScripts](https://github.com/ViveksScripts)** · [View source](https://github.com/ViveksScripts/WeatherSphere) · [Report an issue](https://github.com/ViveksScripts/WeatherSphere/issues)
