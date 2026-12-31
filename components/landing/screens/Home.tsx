import Image from "next/image";
import {
  ArrowRight,
  Bell,
  Calendar,
  CalendarDays,
  ChevronRight,
  Home,
  Search,
  Users,
} from "lucide-react";
import { StatusBar } from "./parts";

const tiles = [
  {
    name: "Equinox",
    caption: "CIE · E-Summit",
    poster: "/events/equniox.webp",
  },
  {
    name: "Hustle Mania",
    caption: "CIE · Competition",
    poster: "/landing/img/hustle.jpg",
  },
];

const clubs = ["APEX", "CODE", "CIE", "LIT", "SCOPE"];

const nav = [
  { label: "Home", Icon: Home, active: true },
  { label: "Events", Icon: CalendarDays, active: false },
  { label: "Clubs", Icon: Users, active: false },
  { label: "Calendar", Icon: Calendar, active: false },
];

export function HomeScreen() {
  return (
    <div
      aria-hidden
      className="flex h-full w-full flex-col overflow-hidden bg-[#0b0b0f] text-[#ececf1]"
    >
      <StatusBar />

      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[200px] bg-[radial-gradient(70%_100%_at_50%_100%,rgba(139,124,246,0.12),transparent)]" />

        {/* top bar */}
        <div className="flex h-[46px] shrink-0 items-center justify-between px-[16px]">
          <span className="text-[15px] font-bold tracking-tight">
            EMS<span className="font-semibold text-[#7d7d8a]">.MLRIT</span>
          </span>
          <div className="flex items-center gap-[10px]">
            <span className="flex h-[28px] w-[28px] items-center justify-center rounded-full border border-white/[0.08] bg-[#131319]">
              <Bell className="h-[14px] w-[14px] text-[#a1a1ad]" />
            </span>
            <span className="flex h-[28px] w-[28px] items-center justify-center rounded-full border border-[#8b7cf6]/40 bg-[#191920] text-[12px] font-semibold text-[#8b7cf6]">
              F
            </span>
          </div>
        </div>

        {/* search pill */}
        <div className="mx-[16px] mb-[12px] flex h-[36px] shrink-0 items-center gap-[8px] rounded-full border border-white/[0.08] bg-[#131319] px-[14px]">
          <Search className="h-[14px] w-[14px] text-[#85858f]" />
          <span className="text-[12px] text-[#85858f]">
            Search events or clubs
          </span>
        </div>

        <div className="relative mx-[16px] h-[170px] shrink-0 overflow-hidden rounded-2xl border border-white/[0.08] bg-[url('/landing/img/metaloop.jpg')] bg-cover bg-[center_20%]">
          <div className="absolute inset-0 flex items-end justify-between gap-[10px] bg-linear-to-t from-black/95 via-black/25 to-transparent p-[14px]">
            <div>
              <h2 className="text-[20px] font-bold leading-tight">Metaloop</h2>
              <div className="mt-[2px] text-[12px] text-white/80">
                CODE · Hackathon
              </div>
            </div>
            <span className="flex shrink-0 items-center gap-[5px] rounded-full bg-[#8b7cf6] px-[12px] py-[7px] text-[11px] font-semibold text-[#12062b]">
              View event <ArrowRight className="h-[12px] w-[12px]" />
            </span>
          </div>
        </div>

        {/* coming up */}
        <div className="mt-[16px] flex shrink-0 items-center justify-between px-[16px]">
          <h3 className="text-[15px] font-semibold">Featured events</h3>
          <span className="flex items-center text-[11px] font-medium text-[#8b7cf6]">
            All events <ChevronRight className="h-[12px] w-[12px]" />
          </span>
        </div>
        <div className="mt-[10px] grid shrink-0 grid-cols-2 gap-[12px] px-[16px]">
          {tiles.map((t) => (
            <div key={t.name} className="flex flex-col gap-[6px]">
              <div className="relative aspect-[4/5] overflow-hidden rounded-xl border border-white/[0.08]">
                <Image
                  src={t.poster}
                  alt=""
                  fill
                  sizes="172px"
                  className="object-cover"
                />
              </div>
              <div>
                <div className="text-[12px] font-semibold leading-tight">
                  {t.name}
                </div>
                <div className="mt-[1px] text-[10.5px] text-[#85858f]">
                  {t.caption}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* browse by club */}
        <div className="mt-[16px] flex shrink-0 items-center justify-between px-[16px]">
          <h3 className="text-[15px] font-semibold">Browse by club</h3>
          <span className="flex items-center text-[11px] font-medium text-[#8b7cf6]">
            All clubs <ChevronRight className="h-[12px] w-[12px]" />
          </span>
        </div>
        <div className="mt-[10px] flex gap-[14px] overflow-hidden px-[16px]">
          {clubs.map((club) => (
            <div
              key={club}
              className="flex w-[84px] shrink-0 flex-col items-center gap-[6px]"
            >
              <Image
                src={`/landing/img/club-${club.toLowerCase()}.jpg`}
                alt=""
                width={84}
                height={84}
                unoptimized
                className="size-[84px] rounded-full border border-white/15 object-cover"
              />
              <span className="text-[10.5px] text-[#a1a1ad]">{club}</span>
            </div>
          ))}
        </div>
      </div>

      {/* bottom nav */}
      <div className="relative flex h-[66px] shrink-0 items-start justify-around border-t border-white/[0.08] bg-[#0e0e13] px-[8px] pt-[9px]">
        {nav.map(({ label, Icon, active }) => (
          <span
            key={label}
            className={`flex flex-col items-center gap-[3px] ${active ? "text-[#8b7cf6]" : "text-[#7d7d8a]"}`}
          >
            <Icon className="h-[18px] w-[18px]" />
            <span className="text-[10px] font-medium">{label}</span>
          </span>
        ))}
        <span className="absolute bottom-[6px] left-1/2 h-[4px] w-[120px] -translate-x-1/2 rounded-full bg-white/25" />
      </div>
    </div>
  );
}
