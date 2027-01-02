import type { ReactNode } from "react";
import { CalendarCheck, Ellipsis, Gauge, Home, Ticket } from "lucide-react";

/** iOS status bar; the middle stays clear for the dynamic island. */
export function StatusBar() {
  return (
    <div className="flex h-[54px] shrink-0 items-center justify-between px-[28px] pt-[3px]">
      <span className="text-[13px] font-semibold">9:41</span>
      <div className="flex items-center gap-[6px]">
        <span className="flex items-end gap-[2px]">
          <span className="h-[4px] w-[3px] rounded-[1px] bg-[#ececf1]" />
          <span className="h-[6px] w-[3px] rounded-[1px] bg-[#ececf1]" />
          <span className="h-[8px] w-[3px] rounded-[1px] bg-[#ececf1]" />
          <span className="h-[10px] w-[3px] rounded-[1px] bg-[#ececf1]" />
        </span>
        <svg width="16" height="12" viewBox="0 0 16 12" fill="none">
          <path
            d="M2.6 4.6a8 8 0 0 1 10.8 0"
            stroke="#ececf1"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <path
            d="M4.9 7.2a4.6 4.6 0 0 1 6.2 0"
            stroke="#ececf1"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
          <circle cx="8" cy="10" r="1.4" fill="#ececf1" />
        </svg>
        <span className="flex items-center gap-[2px]">
          <span className="flex h-[11px] w-[22px] items-center rounded-[3px] border border-white/40 p-[2px]">
            <span className="h-full w-[70%] rounded-[1px] bg-[#ececf1]" />
          </span>
          <span className="h-[4px] w-[2px] rounded-r-full bg-white/40" />
        </span>
      </div>
    </div>
  );
}

const TABS = [
  { label: "Home", Icon: Home },
  { label: "Dashboard", Icon: Gauge },
  { label: "Events", Icon: Ticket },
  { label: "My events", Icon: CalendarCheck },
  { label: "More", Icon: Ellipsis },
] as const;

export type TabName = (typeof TABS)[number]["label"];

/** The student app's bottom tab bar (components/shell/AppShell.tsx). */
export function TabBar({ active }: { active?: TabName }) {
  return (
    <div className="relative flex h-[66px] shrink-0 items-start justify-around border-t border-white/[0.08] bg-[#0e0e13] px-[8px] pt-[9px]">
      {TABS.map(({ label, Icon }) => (
        <span
          key={label}
          className={`flex flex-col items-center gap-[3px] ${label === active ? "text-[#8b7cf6]" : "text-[#7d7d8a]"}`}
        >
          <Icon className="h-[18px] w-[18px]" />
          <span className="text-[10px] font-medium">{label}</span>
        </span>
      ))}
      <span className="absolute bottom-[6px] left-1/2 h-[4px] w-[120px] -translate-x-1/2 rounded-full bg-white/25" />
    </div>
  );
}

/** A 390x844 phone screen: status bar, top bar, body, tab bar. */
export function Frame({
  tab,
  children,
}: {
  tab?: TabName;
  children: ReactNode;
}) {
  return (
    <div
      aria-hidden
      className="flex h-full w-full flex-col overflow-hidden bg-[#0b0b0f] text-[#ececf1]"
    >
      <StatusBar />
      <TopBar />
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden [&>*]:shrink-0">
        {children}
      </div>
      <TabBar active={tab} />
    </div>
  );
}

/** Top bar with the EMS mark, bell and avatar. */
function TopBar() {
  return (
    <div className="flex h-[46px] shrink-0 items-center justify-between px-[16px]">
      <span className="flex items-center text-[15px] font-bold tracking-tight">
        <span className="mr-[8px] size-[18px] bg-current [mask:url(/ems/mark.svg)_center/contain_no-repeat]" />
        EMS<span className="font-semibold text-[#7d7d8a]">.MLRIT</span>
      </span>
      <div className="flex items-center gap-[10px]">
        <span className="relative flex h-[28px] w-[28px] items-center justify-center rounded-full border border-white/[0.08] bg-[#131319]">
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#a1a1ad"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9" />
            <path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
          </svg>
          <span className="absolute right-[6px] top-[6px] h-[5px] w-[5px] rounded-full bg-[#8b7cf6]" />
        </span>
        <span className="flex h-[28px] w-[28px] items-center justify-center rounded-full border border-[#8b7cf6]/40 bg-[#191920] text-[12px] font-semibold text-[#8b7cf6]">
          F
        </span>
      </div>
    </div>
  );
}
