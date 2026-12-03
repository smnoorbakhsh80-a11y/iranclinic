# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
Staff of an obesity-surgery and beauty clinic in Tehran (Dr. Iranmanesh), working in Persian, right-to-left:
- Call center operators: work lead queues, call, record results, schedule follow-ups and clinic visits.
- Reception: admits patients during clinic hours, takes the cash desk, books appointments.
- Support and nutrition: follow operated patients through post-op visits (2 weeks to 1 year), nutrition visits, ampoule injections.
- Doctors and the surgery coordinator ("هماهنگی عمل"): read the clinical summary, record opinions, plan surgeries.
- Finance and the manager: finance pages, reports, overview.
Most people use laptops. Reception is busy during clinic hours; other units use the panel as work requires during the day. Doctors sometimes look on a phone.

## Product Purpose
One internal panel that replaces Google Sheets, the Bastani CRM and Mizito. Every patient has one record that follows them from the first lead to one year after surgery. Success: staff find the next action for today at a glance and record it quickly, without entering the same information twice.

## Positioning
Built around this clinic's real patient journey and roles (lead → call center → booking → reception → doctors → surgery coordination → surgery → support/nutrition → beauty), not a generic CRM.

## Operating Context
- Lists first, then the full vertical patient record; dated Jalali (Persian calendar) work queues; "today" defaults.
- Data comes from the clinic's sheets and CRM exports; live at portal.doctoriranmanesh.com behind per-user login and role permissions.
- Priority surfaces for the visual redesign (manager, 1405/09/11): call center first, then reception, then support.

## Capabilities and Constraints
- Vanilla JS classic scripts + Python server; CSP `'self'` (no CDN or external fonts at runtime, no inline `style` attributes); assets must be vendored locally.
- Font: Vazirmatn. Minimum text size 12px. Mobile width 390px must not scroll horizontally.
- Existing DOM ids and classes used by the browser tests must keep working.
- Patient identifiers must never appear in reports, logs, or design artifacts; use synthetic demo data.

## Brand Commitments
- Organization colors: navy (#1f3a60) and white. No other brand color.
- The manager found a heavy dark two-tone theme tiring.
- No arrows on buttons or menus.
- The manager rejects the current look as "what every AI-built panel looks like": lifeless and colorless. Wanted: practical information, fast and easy data entry, and life and color in service of meaning.

## Evidence on Hand
Synthetic demo data in `--demo` mode; real data only for logged-in staff. No screenshots of real patients may be used.

## Product Principles
1. Today's work first: each page answers "who do I deal with today, and what is the next step".
2. Record once: information entered at one stage flows to every later stage.
3. Fast entry beats decoration: fewer clicks, clear defaults, keyboard-friendly forms.
4. Color carries meaning (status, stage, department), never ornament alone.
5. One patient, one record, the whole journey.

## Accessibility & Inclusion
Persian RTL throughout; Jalali dates and Persian digits on display; readable at laptop size for full-day use.
