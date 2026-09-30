# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Status

Greenfield. The repo currently contains only the coursework brief and the dataset. There is no code, build system, linter, or test setup yet, and the directory is not a git repository. Update this file once a toolchain exists.

The stack is not decided. The team is leaning towards Three.js, possibly with Blender models (exported as glTF/GLB). Don't assume a bundler or framework until one is added.

## Context: university assignment

Course "Storytelling with Data" (FHV, WiSe 2026, Dr. Peter Hoffmann). Team of 2. Brief is in `swd-ws2026-formales.pdf` (German). The task is a concept plus a mock-up/prototype for an **immersive, interactive visualization** of one dataset. This project uses Dataset 1, the space missions data. Only a subset of the data is required.

Deliverables:
- **Written concept, due 2026-10-07 23:59** (ILIAS upload), about 3–5 pages plus formal pages. It covers the dataset and its preparation, the chosen visualization metaphor, and the planned interactions (sketched mock-up).
- **Video presentation, due 2026-11-29**, about 10 min (mock-up description and demo) plus 2 min reflecting on the 07.10 plan.

Expected interaction types: spatial navigation (VR, WebXR, or 3D mock-up), filtering, detail-on-demand, heatmaps/cluster views. The prototype should support these, and storytelling matters as much as the tech.

## Data (`Space_Missions_and_Launches_1957_to_2024/`)

Five CSVs, all keyed by name strings rather than IDs, except payloads:

| File | Rows | Notes |
|---|---|---|
| `launches.csv` | 7500 | Main fact table. `launch_id`, `date`/`year`/`month`, `rocket`, `launch_site`, `country`, `operator`, `mission_type`, `orbit`, `payload_mass_kg`, `launch_success`, `failure_mode`, `crewed`, `crew_size`, `booster_reused`, `launch_cost_m_usd`, `rocket_era`, `rocket_type` |
| `launch_sites.csv` | 35 | Has `latitude`/`longitude`, so it maps directly onto a globe. Also `total_launches`, `success_rate`, `latitude_advantage`, active years |
| `rockets.csv` | 92 | Specs: `payload_to_leo_kg`, `height_m`, `mass_tonnes`, `propellant`, `reusable`, cost, era |
| `organizations.csv` | 81 | Budget, success rate, sector |
| `payloads.csv` | 10000 | Not linked to launches by any key (only `year`, `orbit`, `owner_country` overlap). Treat as an independent table |

Join keys: `launches.launch_site` → `launch_sites.site_name` and `launches.rocket` → `rockets.rocket`. Both were checked and resolve with no orphans (35 sites, 89 of 92 rockets used).

Caveats to keep in mind when telling stories:
- The data looks **synthetic or noisy**, not real history. Examples: a 1988 "Juno I" human-spaceflight launch, and Sputnik's propellant listed as LOX/LH2. Don't present findings as factual space history. Frame them as "what the dataset says", or sanity-check first.
- `launch_cost_m_usd` is missing for about 64% of launches (4831/7500). `failure_mode` is only populated for failures (blank means success).
- Per-entity aggregates in `launch_sites.csv` and `organizations.csv` (`total_launches`, `launches_total`) don't necessarily match counts derived from `launches.csv`. Recompute from the fact table when consistency matters.
- `country` in `launches.csv` is a coarse bucket (USA, USSR, Russia, China, Europe, Japan, India, Other).
- Categorical vocabularies: 9 `orbit` values (LEO, SSO, GEO, ISS, GTO, MEO, TLI, HEO, Interplanetary), 18 `mission_type` values, 5 `rocket_era` values (Cold War, Post-Cold War, Post-Soviet, Modern, New Space).

## Architecture guidance for when code is added

- Keep the data layer separate from rendering. Pre-process the CSVs once into compact JSON (or similar) for the browser, with the joins above resolved, instead of parsing 7500 rows of CSV in the render loop.
- Launch sites have real lat/lon, so a globe with sites as anchors is the natural spatial base. Time (1957–2024, via `year`) is the natural animation and filter axis.
- Use instanced rendering (`InstancedMesh`/points) for the 7500 launches, since one mesh per launch will be slow, and keep filters (country, mission type, orbit, success) as GPU/attribute updates.
- Blender assets should be exported as glTF/GLB with a compression pipeline (Draco/meshopt), and kept small enough to load quickly for a WebXR/browser demo.
