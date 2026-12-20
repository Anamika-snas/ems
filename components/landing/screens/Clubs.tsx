import { CalendarDays, Megaphone, UserPlus } from "lucide-react";
import { Frame } from "./parts";

const STATS = [
  ["Members", "128"],
  ["Events", "14"],
  ["Followers", "412"],
] as const;

/** A club profile: follow, join, upcoming events, notices, recruitment. */
export function ClubsScreen() {
  return (
    <Frame tab="Clubs">
      <div className="relative h-[132px] shrink-0 overflow-hidden bg-[linear-gradient(135deg,#251c4b,#352c78_60%,#4b3fa8)]">
        <span className="absolute bottom-[8px] right-[14px] text-[60px] font-bold leading-none text-white/[0.1]">
          CODE
        </span>
      </div>

      <div className="relative px-[16px]">
        <span className="-mt-[28px] flex h-[56px] w-[56px] items-center justify-center rounded-2xl border-2 border-[#0b0b0f] bg-[#191920] text-[24px] font-bold text-[#8b7cf6]">
          C
        </span>
        <h2 className="mt-[8px] text-[20px] font-bold leading-tight">CODE</h2>
        <p className="text-[11.5px] text-[#85858f]">
          Coding club · MLR Institute of Technology
        </p>

        <div className="mt-[12px] flex gap-[8px]">
          <span className="flex h-[34px] flex-1 items-center justify-center rounded-full bg-[#8b7cf6] text-[12px] font-semibold text-[#12062b]">
            Follow
          </span>
          <span className="flex h-[34px] flex-1 items-center justify-center gap-[5px] rounded-full border border-white/20 bg-white/[0.04] text-[12px] font-semibold">
            <UserPlus className="h-[13px] w-[13px]" /> Join club
          </span>
        </div>

        <dl className="mt-[12px] grid grid-cols-3 gap-px overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.08]">
          {STATS.map(([k, v]) => (
            <div key={k} className="bg-[#131319] px-[10px] py-[8px]">
              <dt className="text-[9.5px] text-[#85858f]">{k}</dt>
              <dd className="text-[17px] font-semibold tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>

        <h3 className="mt-[16px] text-[14px] font-semibold">Upcoming events</h3>
        <div className="mt-[8px] flex flex-col gap-[8px]">
          {[
            ["Metaloop", "Hackathon · 18 Dec"],
            ["Code Sprint", "Workshop · 6 Jan"],
          ].map(([t, m]) => (
            <div
              key={t}
              className="flex items-center gap-[10px] rounded-xl border border-white/[0.08] bg-[#131319] p-[10px]"
            >
              <CalendarDays className="h-[16px] w-[16px] text-[#8b7cf6]" />
              <div className="min-w-0 flex-1">
                <p className="text-[12.5px] font-semibold">{t}</p>
                <p className="text-[10.5px] text-[#85858f]">{m}</p>
              </div>
            </div>
          ))}
        </div>

        <h3 className="mt-[16px] text-[14px] font-semibold">
          Latest announcements
        </h3>
        <div className="mt-[8px] flex items-start gap-[10px] rounded-xl border border-white/[0.08] bg-[#131319] p-[10px]">
          <Megaphone className="mt-[2px] h-[14px] w-[14px] shrink-0 text-[#8b7cf6]" />
          <div>
            <p className="text-[12.5px] font-semibold">Recruitment is open</p>
            <p className="mt-[2px] text-[10.5px] leading-snug text-[#85858f]">
              Apply to join the core team before 20 Dec.
            </p>
          </div>
        </div>
      </div>
    </Frame>
  );
}
