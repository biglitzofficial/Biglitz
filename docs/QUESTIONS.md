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
28. **Gym dual shift (morning and evening)** is not in the spec. Today each person has one shift and one punch-in / punch-out per day (8.1). On 19 Dec 2026 the team confirmed: both F6G1 and F6G2; morning 06:00–10:00; evening 17:00–22:00; the same trainer works both shifts, so two punch-ins and two punch-outs that day; sales once, before the last punch-out. Not built yet. Still unclear:
    - Missed one shift: the team wrote "if they didnt come one half its consider as leave full day leave". Confirm which of these is meant: (a) missed one shift = half-day leave, missed both = full-day leave; (b) missed one shift = full-day leave; (c) missed one shift = half day present (0.5), no leave record.
    - Should that missed shift become leave automatically, or should a Manager mark it?
    - On time for the day: both shifts on time (punch-in ≤ 06:00 and punch-out ≥ 10:00, then punch-in ≤ 17:00 and punch-out ≥ 22:00)?
    - Late-punch WhatsApp alerts currently run only 05:30–14:00, so an evening shift starting at 17:00 would not alert. Confirm alerts should also run for the evening start.
29. **Sales entry wording** is not in the spec (8.5 is the same amount/count fields for every unit). Implemented: each unit has a sales style. Mobile (Boys Mobiles, or a unit named with "mobile") asks for Product + Quantity + Value. Gym / fitness (F6G units, or a name with "gym" or "fitness") asks for Package + Price. Other units stay Quantity + Amount. An admin can change this on the unit. Confirm OK.
30. **Unit scoreboard** replaces nothing in payroll. Spec 8.7 still ranks monthly rewards by discipline only (sales do not affect that rank). A separate live board on staff Home ranks everyone in the same unit. Score out of 100 = discipline 25% + reviews 25% + sales 50%. Discipline is the existing attendance + on-time score through yesterday ("report" was taken as that, not a new written report). Sales points are % of the person's own monthly target, capped at 100 (no target = 0). Reviews are testimonials the staff member types in for today; points are their month total compared with the best person in the unit. Staff see names, rank and the three points, not anyone else's salary or incentive. Confirm this split, and whether "report" should be something else.
31. **Group posters** (Team → Reports) are not in the spec. For a team leader or admin, two single sheets: Arrival (who punched first, who is late — late is punch-in after that person's shift start, spec 8.1) and Performance (yesterday's attendance, sales and leads created that day, this month's sales, and the live scoreboard rank with a one-line note). The note is generated from those facts. The monthly reward ranking stays discipline-only. Confirm the note should stay automatic, and that "leads opened" means leads created yesterday and assigned to that person.
32. **One manager for two business units** is not in the spec (each employee has one `businessId`, and a Manager sees staff whose `managerId` is them). Implemented: a Manager keeps one home unit for salary and daily sales, and can also be marked manager of other units. Staff in those units can report to them. Punch-in and punch-out are allowed at the home unit or at any extra unit they manage. Confirm OK.
