import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  Award,
  Briefcase,
  CalendarDays,
  ClipboardList,
  Home,
  LayoutDashboard,
  Menu,
  Moon,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Phone,
  Search,
  Store,
  Sun,
  Users,
  Wallet,
  FileText,
  ScrollText,
} from "lucide-react";
import { AuthProvider, isAdminish, isManagerish, isSuper, useAuth, useMe } from "./auth";
import { CommandPalette, type CommandItem } from "./CommandPalette";
import { go, useRoute } from "./router";
import { ChangePin, Login } from "./screens/Login";
import { AadhaarVerify } from "./screens/Me";
import { Home as HomeScreen } from "./screens/Home";
import { Punch } from "./screens/Punch";
import { SalesToday } from "./screens/Sales";
import { Tasks } from "./screens/Tasks";
import { LeadDetail, Leads } from "./screens/Leads";
import { Attendance } from "./screens/Attendance";
import { Achievements, Leave, More, Payslips, Profile } from "./screens/Me";
import { EmployeeDrill, Team } from "./screens/Team";
import { Audit, EmployeeAdmin, Employees, Overview, Units } from "./screens/Admin";
import { Payroll, Reports } from "./screens/Payroll";
import { useTheme } from "./theme";

type NavItem = { path: string; label: string; match: string; icon: typeof Home; group: string };

function navFor(me: ReturnType<typeof useMe>): NavItem[] {
  const home = { path: "/", label: "Home", icon: Home, match: "", group: "Work" };
  const more = { path: "/more", label: "More", icon: MoreHorizontal, match: "more", group: "Account" };
  const team = { path: "/team/today", label: "Team", icon: Users, match: "team", group: "Team" };
  if (isSuper(me)) return [{ ...home, label: "Overview", icon: LayoutDashboard }, team, { path: "/admin/payroll", label: "Payroll", icon: Wallet, match: "admin/payroll", group: "Admin" }, { path: "/admin/employees", label: "People", icon: Briefcase, match: "admin/employees", group: "Admin" }, more];
  if (isAdminish(me)) return [home, team, { path: "/admin/employees", label: "People", icon: Briefcase, match: "admin/employees", group: "Admin" }, { path: "/admin/payroll", label: "Payroll", icon: Wallet, match: "admin/payroll", group: "Admin" }, more];
  if (isManagerish(me)) return [home, team, { path: "/tasks", label: "My tasks", icon: ClipboardList, match: "tasks", group: "Work" }, { path: "/leads", label: "Leads", icon: Phone, match: "leads", group: "Work" }, more];
  return [home, { path: "/tasks", label: "Tasks", icon: ClipboardList, match: "tasks", group: "Work" }, { path: "/leads", label: "Leads", icon: Phone, match: "leads", group: "Work" }, { path: "/attendance", label: "Attendance", icon: CalendarDays, match: "attendance", group: "Work" }, more];
}

function sideFor(me: ReturnType<typeof useMe>): NavItem[] {
  const items: NavItem[] = [
    { path: "/", label: isSuper(me) ? "Overview" : "My home", icon: isSuper(me) ? LayoutDashboard : Home, match: "", group: "Work" },
  ];
  if (!isSuper(me)) {
    items.push(
      { path: "/tasks", label: "Tasks", icon: ClipboardList, match: "tasks", group: "Work" },
      { path: "/leads", label: "Leads", icon: Phone, match: "leads", group: "Work" },
      { path: "/attendance", label: "Attendance", icon: CalendarDays, match: "attendance", group: "Work" },
      { path: "/leave", label: "Leave", icon: CalendarDays, match: "leave", group: "Work" },
      { path: "/payslips", label: "Payslips", icon: FileText, match: "payslips", group: "Work" },
      { path: "/achievements", label: "Achievements", icon: Award, match: "achievements", group: "Work" },
    );
  }
  if (isManagerish(me)) {
    items.push({ path: "/team/today", label: "Team today", icon: Users, match: "team", group: "Team" });
  }
  if (isAdminish(me)) {
    items.push(
      { path: "/admin/employees", label: "People", icon: Briefcase, match: "admin/employees", group: "Admin" },
      { path: "/admin/payroll", label: "Payroll", icon: Wallet, match: "admin/payroll", group: "Admin" },
      { path: "/admin/reports", label: "Reports", icon: FileText, match: "admin/reports", group: "Admin" },
      { path: "/admin/units", label: "Business units", icon: Store, match: "admin/units", group: "Admin" },
    );
  }
  if (isSuper(me)) items.push({ path: "/admin/audit", label: "Audit log", icon: ScrollText, match: "admin/audit", group: "Admin" });
  items.push({ path: "/profile", label: "Profile & PIN", icon: Menu, match: "profile", group: "Account" });
  return items.filter((item) => {
    if (item.group === "Admin" && !isAdminish(me)) return false;
    if (item.path.startsWith("/team") && !isManagerish(me)) return false;
    return true;
  });
}

function commandsFor(me: ReturnType<typeof useMe>): CommandItem[] {
  const items = sideFor(me).map((n) => ({ path: n.path, label: n.label, group: n.group }));
  items.push({ path: "/more", label: "More", group: "Account" });
  if (me.unit.hasSales && me.employee.requiresSalesEntry) items.push({ path: "/sales", label: "Today's sales", group: "Work" });
  return items;
}

function Denied() {
  return <p className="p-6 text-center text-sm text-muted">You do not have access to this page.</p>;
}

function isActive(match: string, key: string): boolean {
  return match === "" ? key === "" : key === match || key.startsWith(`${match}/`);
}

function Shell() {
  const me = useMe();
  const route = useRoute();
  const { theme, toggle } = useTheme();
  const reduce = useReducedMotion();
  const [a = "", b, c] = route.parts;
  const key = route.parts.join("/");
  const mgr = isManagerish(me);
  const adm = isAdminish(me);
  const [collapsed, setCollapsed] = useState(false);
  const [palette, setPalette] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette(true);
      }
      if (e.key === "Escape") setPalette(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  let screen;
  switch (a) {
    case "":
      screen = isSuper(me) ? <Overview /> : <HomeScreen />;
      break;
    case "punch":
      screen = <Punch kind={b === "out" ? "out" : "in"} />;
      break;
    case "tasks":
      screen = <Tasks />;
      break;
    case "leads":
      screen = b ? <LeadDetail id={b} /> : <Leads />;
      break;
    case "sales":
      screen = <SalesToday />;
      break;
    case "attendance":
      screen = <Attendance />;
      break;
    case "leave":
      screen = <Leave />;
      break;
    case "payslips":
      screen = <Payslips />;
      break;
    case "achievements":
      screen = <Achievements />;
      break;
    case "profile":
      screen = <Profile />;
      break;
    case "more":
      screen = <More />;
      break;
    case "team":
      screen = !mgr ? <Denied /> : b === "emp" && c ? <EmployeeDrill key={c} id={c} /> : <Team tab={b ?? "today"} />;
      break;
    case "admin":
      if (!adm) screen = <Denied />;
      else if (b === "employees") screen = c ? <EmployeeAdmin key={c} id={c} /> : <Employees />;
      else if (b === "units") screen = <Units />;
      else if (b === "payroll") screen = <Payroll />;
      else if (b === "reports") screen = <Reports />;
      else if (b === "audit") screen = isSuper(me) ? <Audit /> : <Denied />;
      else screen = <Denied />;
      break;
    default:
      screen = <Denied />;
  }

  const nav = navFor(me);
  const hideNav = a === "punch";
  const side = sideFor(me);
  const commands = useMemo(() => commandsFor(me), [me]);
  const groups = [...new Set(side.map((s) => s.group))];

  return (
    <div className={`min-h-screen bg-canvas ${hideNav ? "pb-6" : "pb-24"} md:pb-0`}>
      <header className="sticky top-0 z-20 border-b border-line bg-surface/80 px-4 py-2.5 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setCollapsed((v) => !v)} className="hidden h-11 w-11 place-items-center rounded-lg text-muted hover:bg-canvas md:grid" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
              {collapsed ? <PanelLeftOpen size={18} strokeWidth={1.5} /> : <PanelLeftClose size={18} strokeWidth={1.5} />}
            </button>
            <button type="button" onClick={() => go("/")} className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand text-sm font-bold text-white">B</span>
              <span className="text-base font-semibold tracking-tight text-ink">Biglitz Team</span>
            </button>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setPalette(true)} className="hidden min-h-11 items-center gap-2 rounded-lg border border-line bg-canvas px-3 text-sm text-muted md:flex">
              <Search size={16} strokeWidth={1.5} />
              Search
              <kbd className="rounded border border-line px-1.5 text-[10px]">Ctrl K</kbd>
            </button>
            <button type="button" onClick={() => setPalette(true)} className="grid h-11 w-11 place-items-center rounded-lg text-muted hover:bg-canvas md:hidden" aria-label="Search screens">
              <Search size={18} strokeWidth={1.5} />
            </button>
            <button type="button" onClick={toggle} className="grid h-11 w-11 place-items-center rounded-lg text-muted hover:bg-canvas" aria-label="Toggle theme">
              {theme === "dark" ? <Sun size={18} strokeWidth={1.5} /> : <Moon size={18} strokeWidth={1.5} />}
            </button>
            <span className="hidden truncate rounded-full border border-line bg-canvas px-3 py-1.5 text-xs font-medium text-ink sm:inline">
              {me.employee.name} · {me.unit.code}
            </span>
          </div>
        </div>
      </header>
      <div className="md:flex md:min-w-0">
        <aside className={`hidden shrink-0 border-r border-line bg-surface/90 backdrop-blur-md transition-[width] duration-300 md:block ${collapsed ? "w-[76px]" : "w-64"}`}>
          <nav className="sticky top-[3.75rem] space-y-4 p-3">
            {groups.map((group) => (
              <div key={group}>
                {!collapsed && <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-muted">{group}</p>}
                <div className="space-y-1">
                  {side.filter((n) => n.group === group).map((n) => {
                    const active = isActive(n.match, key);
                    const Icon = n.icon;
                    return (
                      <button
                        key={n.path}
                        type="button"
                        onClick={() => go(n.path)}
                        title={n.label}
                        className={`relative flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium ${active ? "text-brand" : "text-muted hover:bg-canvas hover:text-ink"}`}
                      >
                        {active && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-lg bg-brand/10" transition={{ type: "spring", stiffness: 400, damping: 32 }} />}
                        <Icon size={18} strokeWidth={1.5} className="relative z-10 shrink-0" />
                        {!collapsed && <span className="relative z-10">{n.label}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </aside>
        <main className="mx-auto w-full min-w-0 max-w-6xl flex-1 p-4 md:p-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={key}
              className="page-enter"
              initial={reduce ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduce ? undefined : { opacity: 0, y: 6 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
            >
              {screen}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      {!hideNav && (
        <nav className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-surface/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden">
          <div className="mx-auto flex max-w-xl">
            {nav.map((n) => {
              const active = isActive(n.match, key);
              const Icon = n.icon;
              return (
                <button key={n.label} type="button" onClick={() => go(n.path)} className={`flex min-h-11 flex-1 flex-col items-center gap-1 py-2 text-[10px] font-semibold uppercase tracking-wide ${active ? "text-brand" : "text-muted"}`}>
                  <span className={`grid h-8 w-8 place-items-center rounded-full ${active ? "bg-brand text-white" : ""}`}>
                    <Icon size={16} strokeWidth={1.5} />
                  </span>
                  {n.label}
                </button>
              );
            })}
          </div>
        </nav>
      )}
      <CommandPalette items={commands} open={palette} onClose={() => setPalette(false)} />
    </div>
  );
}

function Gate() {
  const { me, ready } = useAuth();
  if (!ready) {
    return (
      <div className="min-h-screen bg-canvas">
        <header className="border-b border-line bg-surface px-4 py-3">
          <span className="flex items-center gap-2.5 text-base font-semibold tracking-tight text-ink">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-brand text-sm font-bold text-white">B</span>
            Biglitz Team
          </span>
        </header>
      </div>
    );
  }
  if (!me) return <Login />;
  if (me.mustChangePin) return <ChangePin forced />;
  if (me.employee.status === "pending") return <AadhaarVerify />;
  return <Shell />;
}

export function App() {
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  );
}
