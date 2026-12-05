"use client";
import LoggedInUser from "../common/LoggedInUser";

import { useState } from "react";
import {
  House,
  LogOut,
  LayoutDashboard,
  Wrench,
  ClipboardList,
  Users,
  Package,
  ShoppingCart,
  FileText,
  Receipt,
  Wallet,
  BookOpen,
  CalendarDays,
  PanelLeftClose,
  PanelLeftOpen,
  Menu,
  X,
} from "lucide-react";

const groups = [
  {
    title: "WORKSHOP",
    items: [
      { label: "Dashboard", screen: "dashboard", icon: LayoutDashboard },
      { label: "In-Take", labelAr: "استقبال المركبات", screen: "workshop-intake", icon: ClipboardList },
      { label: "New Job / Intake", screen: "new-job-intake", icon: Wrench },
      { label: "Customers", screen: "customer-records", icon: Users },
    ],
  },
  {
    title: "ACCOUNTS",
    items: [
      { label: "Quotations", screen: "quotation-records", icon: FileText },
      { label: "Sales", screen: "sales", icon: Receipt },
      { label: "Central Invoice Register", screen: "central-invoice-register", icon: BookOpen },
      { label: "Purchases", screen: "purchase-records", icon: ShoppingCart },
      { label: "Expenses", screen: "expense-records", icon: Wallet },
      { label: "Customer Ledger", screen: "customer-ledger", icon: BookOpen },
      { label: "Customer Statement", screen: "customer-statement", icon: BookOpen },
      { label: "Daily Ledger", screen: "daily-ledger", icon: BookOpen },
      { label: "Monthly Ledger", screen: "monthly-ledger", icon: CalendarDays },
    ],
  },
];

export default function OdooModuleLayout({
  activeScreen,
  setActiveScreen,
  currentUser,
  onLogout,
  children,
}) {
  const isManager = currentUser?.role === "Manager";
  const isMechanic = currentUser?.role === "Mechanic";

  // WORKSHOP_INTAKE_MOBILE_NAV_V1
  const isIntakeScreen = [
    "workshop-intake",
    "workshop-intake-new"
  ].includes(activeScreen);

  const managerScreens = new Set([
    "dashboard",
    "workshop-intake",
    "new-job-intake",
    "job-cards",
    "customer-records",
    "quotation-records",
    "expense-records",
  ]);

  const visibleGroups = isMechanic
    ? groups
        .map((group) => ({
          ...group,
          items: group.items.filter(
            (item) => item.screen === "workshop-intake"
          ),
        }))
        .filter((group) => group.items.length > 0)
    : isManager
    ? groups
        .map((group) => ({
          ...group,
          items: group.items.filter(
            (item) => managerScreens.has(item.screen)
          ),
        }))
        .filter((group) => group.items.length > 0)
    : groups.map((group) => ({
        ...group,
        items: group.items.filter(
          (item) =>
            item.screen !== "central-invoice-register" ||
            currentUser?.role === "Super User"
        ),
      }));

  const [collapsed, setCollapsed] = useState(false);

  // CW_MOBILE_NAVIGATION_V2
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navigateFromMenu = (screen) => {
    setMobileMenuOpen(false);
    setActiveScreen(screen);
  };
  const [openGroups, setOpenGroups] = useState({
    WORKSHOP: true,
    INVENTORY: true,
    ACCOUNTS: true,
  });

  return (
    <div className="flex min-h-screen min-w-0 bg-slate-100">

      {mobileMenuOpen && (
        <button
          type="button"
          aria-label="Close navigation"
          onClick={() => setMobileMenuOpen(false)}
          className="fixed inset-0 z-[70] bg-black/50 md:hidden print:hidden"
        />
      )}
      <aside
        className={`${mobileMenuOpen ? "fixed inset-y-0 left-0 z-[80] block" : "hidden"} md:static md:z-auto md:block print:hidden shrink-0 border-r border-slate-200 bg-white transition-all duration-200 ${
          collapsed ? "w-64 max-w-[85vw] md:w-20" : "w-64 max-w-[85vw]"
        }`}
      >
        <div className="sticky top-0 flex h-dvh flex-col">
          <button
            type="button"
            aria-label="Close navigation menu"
            onClick={() => setMobileMenuOpen(false)}
            className="ml-auto m-2 rounded-lg p-3 text-slate-700 md:hidden"
          >
            <X size={22} />
          </button>
          <div className="flex items-center justify-between border-b border-slate-200 p-4">
            {!collapsed && (
              <span className="font-black text-violet-700">
                Car Workshop
              </span>
            )}

            <button
              type="button"
              onClick={() => setCollapsed(!collapsed)}
              className="hidden rounded-lg p-2 hover:bg-slate-100 md:block"
              title="Toggle Sidebar"
            >
              {collapsed ? (
                <PanelLeftOpen size={20} />
              ) : (
                <PanelLeftClose size={20} />
              )}
            </button>
          </div>

          <button
            type="button"
            onClick={() => isMechanic ? onLogout?.() : navigateFromMenu("desktop")}
            className="mx-3 mt-4 flex items-center gap-3 rounded-xl bg-violet-600 px-3 py-3 font-bold text-white hover:bg-violet-700"
            title={isMechanic ? "Logout" : "Desktop Home"}
          >
            {isMechanic ? <LogOut size={20} /> : <House size={20} />}
            {!collapsed && <span>{isMechanic ? "Logout" : "Desktop Home"}</span>}
          </button>

          <nav className="mt-5 flex-1 space-y-3 overflow-y-auto px-3 pb-6">
            {visibleGroups.map((group) => (
              <div key={group.title}>
                {!collapsed && (
                  <button
                    type="button"
                    onClick={() =>
                      setOpenGroups((previous) => ({
                        ...previous,
                        [group.title]: !previous[group.title],
                      }))
                    }
                    className="w-full px-3 py-2 text-left text-xs font-black tracking-wider text-slate-400"
                  >
                    {group.title}
                    <span className="float-right">
                      {openGroups[group.title] ? "−" : "+"}
                    </span>
                  </button>
                )}

                {(collapsed || openGroups[group.title]) &&
                  group.items.map((item) => {
                    const Icon = item.icon;

                    return (
                      <button
                        key={item.screen}
                        type="button"
                        onClick={() => navigateFromMenu(item.screen)}
                        title={item.label}
                        className={`mb-1 flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left text-sm font-semibold transition ${
                          activeScreen === item.screen
                            ? "bg-violet-100 text-violet-700"
                            : "text-slate-600 hover:bg-slate-100"
                        }`}
                      >
                        <Icon size={19} />
                        {!collapsed && (
                          <div>
                            <div>{item.label}</div>
                            {item.labelAr && (
                              <div lang="ar" className="text-lg font-bold">
                                {item.labelAr}
                              </div>
                            )}
                          </div>
                        )}
                      </button>
                    );
                  })}
              </div>
            ))}
          </nav>
        </div>
      </aside>

      <div className="cw-mobile-workspace min-w-0 flex-1">

        {(
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 py-2 print:hidden md:hidden">

            <button
              type="button"
              onClick={() => isMechanic ? onLogout?.() : navigateFromMenu("desktop")}
              className="flex min-h-11 items-center gap-2 rounded-lg bg-violet-600 px-3 py-2 text-sm font-bold text-white hover:bg-violet-700"
            >
              {isMechanic ? <LogOut size={18} /> : <House size={18} />}
              {isMechanic ? "Logout" : "Desktop Home"}
            </button>

            <button
              type="button"
              aria-label="Open navigation"
              aria-expanded={mobileMenuOpen}
              onClick={() => {
                setCollapsed(false);
                setMobileMenuOpen(true);
              }}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-200 text-violet-700"
            >
              <Menu size={24} />
            </button>

            <span className="hidden text-sm font-black text-violet-700 sm:inline">
              Car Workshop
            </span>

          </div>
        )}
        <div className="print:hidden flex flex-wrap items-center justify-end border-b border-slate-200 bg-white px-4 py-2">
          <LoggedInUser currentUser={currentUser} />

          {isMechanic && (
            <button
              type="button"
              onClick={onLogout}
              className="ml-3 flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2 text-sm font-bold text-white hover:bg-red-700"
              title="Log Off"
            >
              <LogOut size={18} />
              Log Off
            </button>
          )}
        </div>

        {children}
      </div>
    </div>
  );
}
