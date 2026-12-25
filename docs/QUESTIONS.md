# Questions for Boobalan

Defaults from spec Section 16 awaiting confirmation:

1. Missing punch-out -> present but not on time (8.1).
2. Partial-month salary formula for joiners/leavers (8.3).
3. Advance larger than salary -> net 0, rest carried forward (8.3).
4. Round-robin when nobody eligible -> normal order + Manager alerted (10.4).
5. Monthly rewards -> one ranking across all units (8.8).
6. Count-type categories (InBody, Ice bath, Steam) not in incentive for v1 (8.6).
7. GPS accuracy limit 100 m (8.1).

Gaps found while reading the spec:

8. Section 8.1 says "punch-out time >= shift end" for on-time, but 8.8 says rewards/streak depend on on-time days; confirm that early leave breaks the streak (spec implies yes).
9. Section 7.4: "login disabled from the next day" - confirm it means the day after the exit date (test 17 implies yes).
10. Payslip PDF "generated after both are approved" (8.6) but salary is paid on the 5th and incentive on the 10th - confirm staff see no PDF until the incentive is approved.

11. Unit GPS coordinates (lat/lng) for BM, F6G1, F6G2, GZ, FB are not in the spec. Seeded as null; punch-in is blocked for a unit until set.
12. Default shift for all seeded units is 09:30-22:00 (the spec example). Confirm per unit.

Assumptions made while building (each is a one-line change if you decide otherwise):

13. Badge criteria (spec names only): Never late = at least one present day this month and no late day; Full attendance = every eligible day of a finished month present (1.0); 30-day streak = on-time streak of 30 or more; No unapproved leave 100 = 100 consecutive eligible days with no absence or late leave application.
14. An approved half-day leave does not break the on-time streak.
15. Monthly rewards for month M (5000/3000/1000) are added as bonus lines to M's payroll draft. If that draft is already submitted/approved they are not added; they stay visible on the Achievements screen.
16. A lead whose source has no pool (and no "all" pool) stays unassigned and is visible to the unit's Managers.
17. A monthly recurring task on day 31 falls back to the month's last day in shorter months.
18. The "all units" leaderboard is served by the API; Firestore rules limit direct reads to the user's own unit.
19. A payroll line for someone with zero attendance still gets the 2 free-leave bonus days from the spec formula (P + (32-D)*E/D), exactly as written.
20. Admin reports (Section 11.3) are computed from the same day-level data as payroll; the attendance trend counts a person as present for any day with a punch-in.
21. The app has no offline punching: GPS and a live camera selfie are always required online (spec 11.1.2). The camera/GPS code is isolated in apps/web/src/lib/device.ts so it can be swapped for a native shell later.
22. Lead intake bursts are applied one at a time per pool within an API instance (verified: 100 simultaneous leads spread evenly over 50 staff in about 6 s). Run a single API instance on Railway unless you need more.
23. **Staff fines / penalties** were not in the master spec. Implemented after request: Manager (own team), Admin, or Super Admin can add a salary deduction (amount + required reason). It reduces staff Home "Salary so far" / "Projected" immediately, appears on the next salary draft as a negative adjustment, and is marked applied when salary is approved. Confirm: if a deduction is larger than salary, net is ₹0 and the full amount is still cleared on approval — OK? Spec 8.8 originally defined salary so far as attendance only; we subtract pending deductions so staff see the reduced figure.
24. **Per-category sales targets** were not in the master spec (8.6 has one monthly ₹ target). Implemented after request: Manager/Admin/Super Admin set a ₹ target per amount-type category (e.g. New mobiles, Second-hand mobiles, Accessories, Service). Incentive still uses the **sum** of those as the monthly target vs total amount sales. Confirm OK.
25. **Moving an employee to another company/unit** is not in the master spec. Implemented: Admin/Super Admin can change `businessId` on edit (employee ID like 26BM010 stays the same; manager is cleared unless a new one is set). Confirm OK, or should a move mint a new unit-prefixed ID?
26. There is **no hard delete** of employees (spec uses exit). UI uses "Remove / record exit". Confirm hard-delete of pending mistakes is not needed.
27. **Sales quantity** per amount category (e.g. how many New mobiles sold, plus ₹) was not in the master spec (8.5 only has amount or count per category). Implemented: amount categories collect Quantity + Amount (₹); incentive still uses ₹ only. Confirm OK.
28. **Gym dual shift (morning and evening)** is not in the spec. Spec 8.1 allows one shift and one punch-in / punch-out per day. Spec 8.1 half day is only from approved half-day leave or a Manager/Admin correction. Confirmed 20 Dec 2026 and implemented:
    - Dual shifts **only** when the unit business type is Gym.
    - Business type: fixed list **Boys Mobiles / Gym / Gyroz Studio / FitoBowl / Other**. Choosing Other allows free text.
    - Super Admin and the unit Admin can both set / edit the type. Existing units are edited by hand (F6G is not auto-marked Gym).
    - Gym Manager / unit Admin sets shift times when creating staff, and can edit times later.
    - Staff can be **both shifts**, **morning only**, or **evening only** (one-shift / part time), set by the unit Admin at create and on edit.
    - Default times if blank: morning 06:00–10:00, evening 17:00–22:00.
    - Both-shift staff: miss one shift → automatic half-day leave and half-day salary. Miss both → full-day leave.
    - Discipline score **drops** for that automatic half-day / full-day leave (same as unapproved leave).
    - On time for the day only if **both** assigned shifts are on time.
    - Sales once per day, before the last punch-out of the day (evening punch-out for both-shift and evening-only; morning punch-out for morning-only).
    - Evening late WhatsApp alerts: yes.
    - Punch-in allowed from **10 minutes before** that shift start.
    - Gym only: punch-in up to **15 minutes after** shift start is still **on time**; after that is late. (Exception to spec 8.1 no-grace, gym units only.)
    - Late punch-in is still allowed (e.g. 06:20 or 07:00 for a 06:00 start). Accept automatically and mark **late** (no approval hold).
    - If they **never punch in** for morning: when morning shift ends, auto-close morning as missed and allow evening punch-in.
    - If morning punch-out is missing when evening starts: **evening punch-in is allowed**.
    - Morning punch-out is required. Punch-out after morning end is allowed, shows a **warning**, and is **not on time**.
    - If they never punch out for morning: still **present, missing punch-out, not on time** (not half-day).
    - One-shift / part-time miss their only shift → automatic full-day leave, score drops.
    - Miss both shifts → automatic full-day leave at day end.
    - Unit Admin **and** gym Manager can set shift pattern and times (they may be the same person).
    - Late WhatsApp alert fires at shift start **+ 16 min**, so it does not fire inside the 15 min on-time window.
    - Non-gym units keep spec 8.1: one punch-in/out, no grace.
29. **Sales entry wording** is not in the spec (8.5 is the same amount/count fields for every unit). Implemented: each unit has a sales style. Mobile (Boys Mobiles, or a unit named with "mobile") asks for Product + Quantity + Value. Gym / fitness (F6G units, or a name with "gym" or "fitness") asks for Package + Price. Other units stay Quantity + Amount. An admin can change this on the unit. Confirm OK.
30. **Unit scoreboard** replaces nothing in payroll. Spec 8.7 still ranks monthly rewards by discipline only (sales do not affect that rank). A separate live board on staff Home ranks everyone in the same unit. Score out of 100 = discipline 25% + reviews 25% + sales 50%. Discipline is the existing attendance + on-time score through yesterday ("report" was taken as that, not a new written report). Sales points are % of the person's own monthly target, capped at 100 (no target = 0). Reviews are testimonials the staff member types in for today; points are their month total compared with the best person in the unit. Staff see names, rank and the three points, not anyone else's salary or incentive. Confirm this split, and whether "report" should be something else.
31. **Group posters** (Team → Reports) are not in the spec. For a team leader or admin, two single sheets: Arrival (who punched first, who is late — late is punch-in after that person's shift start, spec 8.1) and Performance (yesterday's attendance, sales and leads created that day, this month's sales, and the live scoreboard rank with a one-line note). The note is generated from those facts. The monthly reward ranking stays discipline-only. Confirm the note should stay automatic, and that "leads opened" means leads created yesterday and assigned to that person.
32. **One manager for two business units** is not in the spec (each employee has one `businessId`, and a Manager sees staff whose `managerId` is them). Implemented: a Manager keeps one home unit for salary and daily sales, and can also be marked manager of other units. Staff in those units can report to them. Punch-in and punch-out are allowed at the home unit or at any extra unit they manage. Confirm OK.
33. **Full UI restyle** (Linear / Stripe / SAP Fiori look, dark mode, command palette, collapsible sidebar, Lucide, Framer Motion) is not in the spec. Spec Section 3 and 11 require a mobile-first installable PWA for Android Chrome; staff use it daily on a phone; Admin is phone and laptop. Current app: yellow/blue brand, Outfit font, emoji icons, phone bottom nav for staff and managers, admin sidebar only from tablet width up. The restyle request also says keep every screen and behaviour, and make it responsive down to tablet. Please confirm before any visual work:
    - Keep phone layout and bottom nav for staff and managers, and restyle colours/type/cards only? Or replace phone nav with a desktop sidebar?
    - Keep the current Biglitz yellow/blue brand, or switch to indigo `#3B5BFF` and teal `#14B8A6`?
    - Add dark mode and a theme toggle?
    - Add a Ctrl/Cmd+K command palette that only opens existing screens?
    - Add Lucide and Framer Motion (not in the spec stack of React + Vite + Tailwind)?
    - Keep labels above fields, or switch to floating labels?
    - Count-up animation on salary and other numbers, as long as the final figure is still the server value?
    - Restyle Team Reports posters, or leave those share sheets as they are?
    - Keep attendance calendar colours distinct for on-time, late/early, half day, approved leave, absent, missing punch-out (spec 11.1.5)?
    - 20 Dec 2026: user asked to proceed with the visual restyle only. Phone bottom nav kept. Routes, API calls and screen behaviour unchanged. Attendance calendar colours stay distinct.
34. **Flutter app for Android and iOS** is not in the spec. Section 2 locks the frontend to React + Vite + TypeScript PWA. Section 1 lists iOS testing and native app store release as out of scope for v1. Section 8.1 mentions a later Android wrapper via Capacitor, not Flutter. Already on disk: Capacitor Android project in `mobile/` that opens `https://biglitz-team.web.app`, and `Biglitz-Team.apk` dated 17 Nov 2026. An APK installs on Android only; iPhone needs an IPA built on a Mac with Xcode. Please confirm before any mobile build:
    - Wrap the existing web app (same screens, same API), or rewrite every screen in Flutter?
    - Android only for now, or also iOS (needs a Mac)?
    - Sideload install file, or Play Store / App Store release?
    - Point the app at live `https://biglitz-team.web.app`, or at the local restyled UI?
    - 20 Dec 2026: wrap the existing web app (same screens and API), point it at the local restyled UI, sideload Android APK now; iOS IPA only if a Mac is available.
35. **Parent brand + franchise children** is not in the spec. Section 1 lists franchise stores as out of scope for v1 (“separate project on hold”). Current app is a flat list of business units (BM, F6G1, F6G2, GZ, FB). Super Admin already sees every unit on Overview. Employee IDs are `YY + unit code + NNN`, and a unit code must be 2–6 letters/digits. 21 Dec 2026 request: many new units will open; Boys Mobiles is the parent business; children with IDs are franchises; Super Admin still sees all data. Stopped before any code. Need answers:
    - Is the parent a brand only (Boys Mobiles, FITO6, Gyroz Studio, FitoBowl), with every store/franchise as a child? Or can a parent also be a working store with its own staff?
    - What happens to today’s units: BM, F6G1, F6G2, GZ, FB? Example: is BM the Boys Mobiles parent, a Head Office child, or both?
    - Franchise ID / code: keep 2–6 characters so employee IDs stay `YY + code + NNN` (example `26BM1014`), or allow a longer franchise ID?
    - Does each franchise get its own Admin, staff, GPS, sales categories, payroll and ranks, same as a business unit today?
    - Besides Super Admin, who can see a franchise: only that franchise’s Admin, or also a parent-brand Admin?
    - Super Admin dashboard: keep one card per store as today, or group cards under the parent brand with brand totals?
    - When opening a franchise, copy shift, categories and sales style from the parent brand?
    - Any royalty, franchise fee, or separate franchise login? (Earlier Option A was no royalty/fees.)
    - 21 Dec 2026 answers so far:
      - Boys Mobiles stays a working store (today’s BM) and is also the parent of new franchise children.
      - Only Boys Mobiles becomes a parent for now. Gym, Gyroz Studio and FitoBowl stay as they are.
      - 22 Dec 2026: FITO6 is also a parent. A Boys Mobiles franchise is a mobile store under BM. A new gym (Gym 2, Gym 3) is a FITO6 franchise under a top-level FITO6 gym (`F6G1` or `F6G2`). Gyroz Studio and FitoBowl stay as they are. Existing F6G2 is not moved under F6G1 unless asked.
      - Franchise ID is a short 2–6 character code (example BM01). Employee IDs stay `YY + code + NNN` (example `26BM01001`).
      - A parent-brand Admin can see every franchise under that brand. Each franchise Admin still sees their own franchise. Super Admin sees all.
      - Super Admin dashboard groups under the parent brand, with brand totals and each franchise listed under it.
    - 21 Dec 2026 remaining answers:
      - Each franchise is a full unit: own Admin, staff, GPS, sales categories, payroll and ranks.
      - Opening a franchise starts blank. GPS, categories, shift and Admin are filled on the new franchise.
      - No royalty, fee, or separate login. Same app as today.
      - 21 Dec 2026: confirmed with “go” and implemented. Boys Mobiles (`BM`) stays a working store and parent. Super Admin adds a franchise with a 2–6 character code. A BM Admin’s scope includes franchise children. Super Admin Overview groups Boys Mobiles with brand totals.
      - 22 Dec 2026: deployed to live API, cron, Firestore rules and hosting. No franchise unit was created on live during deploy.
36. **Aadhaar on a pending ID** is required by spec 7.3 before an employee can be active. The app previously blocked login until an Admin uploaded Aadhaar and activated the ID, so a new franchise owner never saw verification on their own login. Implemented 22 Dec 2026: a pending person can sign in, change PIN, upload Aadhaar front and back, and save the last 4 digits. Punch, sales and the rest of the app stay blocked until an Admin activates them. Confirm this is OK for franchise owners and all new staff.
