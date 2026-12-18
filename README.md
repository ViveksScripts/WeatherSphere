# WeatherSphere

A responsive weather dashboard maintained by **Vivek Yadav**.

Search for a city, choose between matching locations or click a point on the map. The dashboard uses the selected location’s time zone and shows the next 24 hours alongside a seven-day outlook. Percentages in both forecasts represent precipitation probability.

## Run locally

Open index.html in a modern browser with internet access. For location and voice permissions, use HTTPS or serve this directory on localhost with **npx serve .**. No build step or API key is required for personal use.

## Features

- Live conditions, feels-like temperature, wind, visibility, dew point, pressure, cloud cover, UV, US AQI and solar times
- Interactive temperature, humidity, wind and pressure charts
- Map selection, voice input where supported, five world cities and optional geolocation
- Favorites, recent searches, Celsius/Fahrenheit, light/dark themes and motion preferences
- Weather-based suggestions, forecast flags, offline status and retry controls

## Implementation

An independent implementation in HTML, CSS and JavaScript. The browser contacts [Open-Meteo](https://open-meteo.com/) for geocoding, weather and CAMS air quality. [Leaflet](https://leafletjs.com/) displays [OpenStreetMap](https://www.openstreetmap.org/copyright) tiles. [Chart.js](https://www.chartjs.org/) draws the trends. Libraries load from public CDNs.

Recent searches and saved places stay in browser storage. Using location sends coordinates to weather services and requests nearby map tiles. Voice recognition may use a browser vendor service. Forecast flags are estimates, not government alerts.

## Manual QA checklist

| Scenario | Expected result |
| --- | --- |
| Search for Springfield | Choose between matching places |
| Submit a blank or unknown city | Validation or a helpful message |
| Change temperature units | Current, daily, hourly, chart and map readings agree |
| Save a city twice using the toggle | The second click removes it |
| Deny location access | Search remains available |
| Select a point on the map | Marker and forecast follow the selected coordinates |
| Disconnect and refresh | Retry appears and previous readings remain visible |
| Resize to phone width | Cards stack and hourly readings scroll horizontally |
