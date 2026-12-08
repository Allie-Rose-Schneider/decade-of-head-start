# Stretched Thin: A Decade of Head Start

Head Start access, enrollment and staffing, 2016–2026, by county, state and congressional district.
A static website: open `index.html` through any web server, or publish it with GitHub Pages.

## Publish on GitHub Pages

1. On github.com, create a new **public** repository (for example `head-start-dashboard`).
2. On the repository page, choose **Add file → Upload files**. Drag in **everything in this folder**: `index.html`,
   `theme.css`, `.nojekyll`, `README.md`, and the `js`, `data` and `tools` folders. Then click **Commit changes**.
   Your file browser may hide `.nojekyll` because its name starts with a dot. The site works without it.
3. Go to **Settings → Pages**. Under "Build and deployment", set **Source** to *Deploy from a branch*, choose
   the **main** branch and the **/ (root)** folder, and click **Save**.
4. After a minute or two, the page shows your link: `https://YOUR-USERNAME.github.io/head-start-dashboard/`.

The largest data file is about 4 MB, well under GitHub's 25 MB limit for uploads in the browser.

## Look at it on your own computer

A browser won't load the data files from a page opened by double-clicking. Start a small local server in this folder instead:

```
python -m http.server 8000
```

Then open http://localhost:8000.

## Folders

| Path | Holds |
| --- | --- |
| `index.html` | The page: text, layout and styles |
| `js/core.js`, `today.js`, `served.js`, `story.js`, `workforce.js`, `explore.js` | The charts, maps and explorer |
| `js/dash-lite.js` | Loads the files in `data/` and draws the charts (it stands in for the dashboard viewer) |
| `js/d3.min.js` | D3 version 7, the charting library |
| `theme.css` | Colors, spacing and fonts the page expects |
| `data/` | The datasets, outputs of the pipeline scripts (see below) |
| `tools/build_site.py`, `tools/src/` | Rebuilds this folder from the page files and new data |

## Updating the data

Each file in `data/` is an output of the pipeline (`hs_scripts.zip`, see its README for the steps):

| File | Pipeline step |
| --- | --- |
| `national.json`, `community.json`, `program_profiles.json` | 29 `build_story_data.py` |
| `counties.json`, `trends.csv`, `programs_2026.json` | 31 `export_map_data.py` |
| `counties_geo.json` | 30 `build_counties_geo.js` |
| `site_points.json`, `serving_now.json`, `eligibility.json` | 20 `site_points.py` |
| `county_served.json`, `ruca_served.json` | 21 `county_served.py` |
| `funding_trend.json`, `funding_mix.json`, `funding_black.json` | 22 `funding_per_slot.py` |
| `county_funding.json`, `state_funding.json`, `region_funding.json` | 23 `funding_geo.py` |
| `staffing_enrollment.json` | 24 `staffing_enrollment.py` |
| `county_staff.json`, `state_staff.json` | 25 `county_staff.py` |
| `workforce_detail.json` | 26 `workforce_detail.py` |
| `units.json` (after step 28), `unit_trends.json`, `units_geo.json`, `sites_2026_12_cd.json` | 32 `export_site_list.py`, 27 `geo_units.py` and 28 `geo_units_acs.py` |

To refresh the site, run `python scripts/run_pipeline.py`. It collects these files into `dashboard_data/`. Copy them
over the ones in `data/`, keeping the same names, and upload them to the repository again. To rebuild everything at once from a folder of outputs:

```
python tools/build_site.py PAGE_DIR DATA_DIR OUT_DIR
```

`PAGE_DIR` is the folder of page files exported from the dashboard (`index.html` and the six scripts).

## Privacy

Site locations on the opening map are rounded to about 5 km. The site list has no street addresses. Family child care
homes are listed only as "Family child care home", with no provider names.

## Fonts

Body text is set in Bembo Book and headings in ITC Franklin Gothic, for readers who have those fonts installed.
Everyone else sees the free stand-ins EB Garamond and Libre Franklin, loaded from jsDelivr.
