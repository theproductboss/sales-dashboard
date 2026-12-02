# Webinar funnel analysis

Rebuilds the dashboard's data from the WebinarJam/Demio registrant exports in the
Drive folder "Webinar Exports for Claude".

1. Download every `<date> final.csv` (name each `YYYY-MM-DD.csv`) and
   `webinar_revenue_breakdown.xlsx` into one folder, e.g. `raw/`.
2. `pip install openpyxl`
3. `python3 build.py raw out` → `out/sessions.json` (+ `out/registrants.json`, which holds emails: never commit or publish it)
4. `python3 agg.py out` → `out/channels.json`, `out/bands.json`, `out/phone.json`

Channel rules (from UTM source / medium / campaign) are in `channel()` in `build.py`.
