import { CalendarPlus, MapPin } from "lucide-react";
import { Frame, TopBar } from "./parts";

const DAYS = ["M", "T", "W", "T", "F", "S", "S"];
// December 2026 starts on a Tuesday; days with events carry a dot.
const OFFSET = 1;
const EVENT_DAYS = new Set([4, 11, 18, 19, 27]);
const SELECTED = 18;

/** Campus calendar: month grid, the day's agenda, add to Google Calendar. */
export function CalendarScreen() {
  const cells = [
    ...Array.from({ length: OFFSET }, () => 0),
    ...Array.from({ length: 31 }, (_, i) => i + 1),
  ];
  return (
    <Frame tab="Calendar">
      <TopBar />
      <div className="flex items-center justify-between px-[16px] pt-[2px]">
        <h2 className="text-[22px] font-bold leading-tight">Calendar</h2>
        <div className="flex rounded-full border border-white/[0.08] bg-[#131319] p-[2px] text-[11px] font-semibold">
          <span className="rounded-full bg-white/15 px-[12px] py-[4px]">
            Month
          </span>
          <span className="px-[12px] py-[4px] text-[#85858f]">Week</span>
        </div>
      </div>

      <div className="mx-[16px] mt-[14px] rounded-2xl border border-white/[0.08] bg-[#131319] p-[12px]">
        <p className="text-[13px] font-semibold">December 2026</p>
        <div className="mt-[8px] grid grid-cols-7 gap-y-[4px] text-center">
          {DAYS.map((d, i) => (
            <span key={i} className="text-[10px] text-[#85858f]">
              {d}
            </span>
          ))}
          {cells.map((n, i) => (
            <span
              key={i}
              className={`relative mx-auto flex h-[30px] w-[30px] items-center justify-center rounded-full text-[12px] ${
                n === SELECTED
                  ? "bg-[#8b7cf6] font-semibold text-[#12062b]"
                  : "text-[#ececf1]"
              }`}
            >
              {n || ""}
              {EVENT_DAYS.has(n) && n !== SELECTED && (
                <span className="absolute bottom-[2px] h-[4px] w-[4px] rounded-full bg-[#8b7cf6]" />
              )}
            </span>
          ))}
        </div>
      </div>

      <p className="mx-[16px] mt-[16px] text-[13px] font-semibold">
        Fri 18 December
      </p>
      <div className="mx-[16px] mt-[8px] overflow-hidden rounded-2xl border border-[#8b7cf6]/30 bg-[linear-gradient(135deg,#241a48,#121218)] p-[12px]">
        <span className="rounded-full bg-white/15 px-[8px] py-[2px] text-[10px]">
          Hackathon
        </span>
        <p className="mt-[6px] text-[16px] font-bold">Metaloop</p>
        <p className="mt-[2px] text-[11px] text-[#a1a1ad]">10:00 am · CODE</p>
        <p className="mt-[2px] flex items-center gap-[4px] text-[11px] text-[#a1a1ad]">
          <MapPin className="h-[11px] w-[11px]" /> Auditorium, MLRIT
        </p>
      </div>
      <div className="mx-[16px] mt-[10px] flex h-[38px] items-center justify-center gap-[6px] rounded-xl border border-white/[0.12] bg-[#131319] text-[12px] font-semibold">
        <CalendarPlus className="h-[14px] w-[14px] text-[#8b7cf6]" />
        Add to Google Calendar
      </div>
    </Frame>
  );
}
