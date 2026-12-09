# SOS backend demo

This Node.js demo uses selected SOS backend modules to show how a hazard report is normalized and how an existing route is scored against hazard zones and closures. The example compares two synthetic paths using a circular hazard and a closure polygon buffered from a line segment.

## Run locally

Use Node.js 20 or newer. Run these commands from `backend-demo`. The demo runs offline with no dependencies or credentials.

```sh
npm run demo
npm test
```

The first command prints the normalized report and both assessments as JSON. Each assessment includes a score from 0 to 100, a risk level and the estimated distance inside each intersecting area. The second command checks report normalization, polygon geometry, repeated areas and the behavior of the example paths.

## Source modules

| File | Purpose |
| --- | --- |
| `src/services/hazardZoneInput.js` | Maps reports and supplied detection fields to a common hazard format. |
| `src/services/roadClosures/geometry.js` | Projects, slices and buffers line segments and checks polygon intersections. |
| `src/services/routing/geo.js` | Provides geographic distance, projection and circle helpers. |
| `src/services/routing/riskAssessment.js` | Samples a supplied path and scores the distance inside each risk area. |
| `src/services/routing/riskLevels.js` | Maps severities to risk levels and defines score weights. |

The example uses invented reports, coordinates and route lines. It is a software portfolio demo for inspecting the scoring workflow. Its output is illustrative and unsuitable for navigation or emergency decisions.
