import { CalendarDays, Download, MapPin } from "lucide-react";
import { Frame, TopBar } from "./parts";

const N = 21;

/** Deterministic QR-like grid with the three finder squares. */
function qrCells() {
  let s = 7;
  const rnd = () => (s = (s * 48271) % 2147483647) / 2147483647 > 0.5;
  const inFinder = (x: number, y: number) =>
    (x < 7 && y < 7) || (x >= N - 7 && y < 7) || (x < 7 && y >= N - 7);
  const finder = (x: number, y: number) => {
    const lx = x < 7 ? x : x - (N - 7);
    const ly = y < 7 ? y : y - (N - 7);
    return (
      lx === 0 ||
      lx === 6 ||
      ly === 0 ||
      ly === 6 ||
      (lx >= 2 && lx <= 4 && ly >= 2 && ly <= 4)
    );
  };
  const out: boolean[] = [];
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) out.push(inFinder(x, y) ? finder(x, y) : rnd());
  return out;
}

const CELLS = qrCells();

/** My bookings: a confirmed registration with its entry pass open. */
export function TicketsScreen() {
  return (
    <Frame>
      <TopBar />
      <div className="px-[16px] pt-[2px]">
        <h2 className="text-[22px] font-bold leading-tight">My bookings</h2>
        <div className="mt-[10px] flex gap-[6px]">
          <span className="rounded-full bg-white/15 px-[12px] py-[4px] text-[11px] font-semibold">
            Upcoming · 2
          </span>
          <span className="rounded-full border border-white/[0.08] px-[12px] py-[4px] text-[11px] text-[#a1a1ad]">
            Past · 5
          </span>
        </div>
      </div>

      <div className="mx-[16px] mt-[12px] overflow-hidden rounded-2xl border border-white/[0.08] bg-[#131319]">
        <div className="flex items-start justify-between p-[12px]">
          <div>
            <p className="text-[15px] font-bold leading-tight">Metaloop</p>
            <p className="mt-[3px] text-[11px] text-[#85858f]">
              Hackathon · CODE
            </p>
          </div>
          <span className="rounded-full bg-[#22c55e]/15 px-[9px] py-[3px] text-[10px] font-semibold text-[#4ade80]">
            Confirmed
          </span>
        </div>
        <div className="flex flex-col gap-[5px] px-[12px] pb-[12px] text-[11px] text-[#a1a1ad]">
          <span className="flex items-center gap-[6px]">
            <CalendarDays className="h-[12px] w-[12px] text-[#85858f]" />
            18 Dec 2026 · 10:00 am
          </span>
          <span className="flex items-center gap-[6px]">
            <MapPin className="h-[12px] w-[12px] text-[#85858f]" />
            Auditorium, MLRIT
          </span>
        </div>

        <div className="border-t border-white/[0.08] bg-[#0e0e13] p-[14px]">
          <p className="text-center text-[11px] font-semibold text-[#8b7cf6]">
            Hide entry pass
          </p>
          <div className="mx-auto mt-[10px] w-[170px] rounded-xl bg-white p-[10px]">
            <div
              className="grid"
              style={{ gridTemplateColumns: `repeat(${N}, 1fr)` }}
            >
              {CELLS.map((on, i) => (
                <span
                  key={i}
                  className={`aspect-square ${on ? "bg-[#0b0b0f]" : "bg-white"}`}
                />
              ))}
            </div>
          </div>
          <p className="mt-[10px] text-center text-[11px] text-[#a1a1ad]">
            Show this at the entrance. One scan per person.
          </p>
          <span className="mx-auto mt-[10px] flex h-[32px] w-[130px] items-center justify-center gap-[6px] rounded-full border border-white/20 text-[11px] font-semibold">
            <Download className="h-[12px] w-[12px]" /> Save image
          </span>
        </div>
      </div>
    </Frame>
  );
}
