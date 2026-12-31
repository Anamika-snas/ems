import Image from "next/image";
import {
  ArrowRight,
  Bell,
  Calendar,
  CalendarDays,
  ChevronRight,
  MapPin,
  Search,
  Users,
} from "lucide-react";
import { StatusBar } from "./parts";

type MiniEvent = {
  title: string;
  category: string;
  club: string;
  date: string;
  venue: string;
  blurb: string;
  upcoming: boolean;
  poster: string;
};

const EVENTS: MiniEvent[] = [
  {
    title: "Metaloop",
    category: "Hackathon",
    club: "CODE",
    date: "18 Dec 2026 · 10:00 am",
    venue: "Auditorium, MLRIT",
    blurb: "Build, break and ship in 24 hours.",
    upcoming: true,
    poster: "/landing/img/metaloop.jpg",
  },
  {
    title: "Equinox 2.0",
    category: "Cultural Event",
    club: "LIT",
    date: "9 Jan 2027 · 5:30 pm",
    venue: "Venue TBA",
    blurb: "Campus-wide culturals, showcases and stage nights.",
    upcoming: true,
    poster: "/events/equniox.webp",
  },
  {
    title: "Hustle Mania",
    category: "Competition",
    club: "CIE",
    date: "2 Nov 2026 · 11:00 am",
    venue: "Online",
    blurb: "Pitch, trade and outsmart the room.",
    upcoming: false,
    poster: "/landing/img/hustle.jpg",
  },
];

const CATEGORIES = [
  {
    name: "Hackathon",
    count: 4,
    blurb: "4 events. Next on 18 Dec. By CIE, CODE.",
    bg: "bg-[linear-gradient(160deg,#35297a,#131319)]",
  },
  {
    name: "Cultural Event",
    count: 3,
    blurb: "3 events. Next on 9 Jan. By LIT, MUN.",
    bg: "bg-[linear-gradient(160deg,#4a2e78,#131319)]",
  },
];

export function EventsScreen() {
  return (
    <div
      aria-hidden
      className="flex h-full w-full flex-col overflow-hidden bg-[#0b0b0f] text-[#ececf1]"
    >
      <StatusBar />
      <div className="flex items-center justify-between px-[16px] pb-[10px] pt-[4px]">
        <p className="text-[16px] font-bold tracking-tight">
          EMS<span className="font-semibold text-[#85858f]">.MLRIT</span>
        </p>
        <div className="relative flex h-[32px] w-[32px] items-center justify-center rounded-full border border-white/[0.08] bg-[#131319]">
          <Bell size={14} className="text-[#a1a1ad]" />
          <span className="absolute right-[7px] top-[7px] h-[5px] w-[5px] rounded-full bg-[#8b7cf6]" />
        </div>
      </div>
      <div className="flex-1 overflow-hidden px-[16px]">
        <div className="flex h-[40px] items-center gap-[8px] rounded-xl border border-white/[0.08] bg-[#131319] px-[12px]">
          <Search size={14} className="text-[#85858f]" />
          <span className="flex-1 text-[12px] text-[#85858f]">
            Search events…
          </span>
          <span className="rounded-md border border-white/[0.08] bg-[#191920] px-[6px] py-[1px] text-[10px] text-[#85858f]">
            ⌘K
          </span>
        </div>
        <div className="relative mt-[12px] h-[180px] overflow-hidden rounded-2xl border border-white/[0.08]">
          <Image
            src={EVENTS[0].poster}
            alt=""
            fill
            sizes="356px"
            className="object-cover object-[center_20%]"
          />
          <div className="absolute inset-0 bg-[linear-gradient(90deg,rgba(0,0,0,0.75),rgba(0,0,0,0.3)_70%,transparent)]" />
          <div className="relative flex h-full flex-col justify-end gap-[5px] p-[14px]">
            <span className="flex items-center gap-[5px] text-[10px] font-semibold uppercase tracking-[0.14em] text-[#c4bdfb]">
              Coming up next
            </span>
            <div className="flex gap-[6px]">
              <span className="rounded-full bg-white/15 px-[8px] py-[2px] text-[10px]">
                Hackathon
              </span>
              <span className="rounded-full bg-white/15 px-[8px] py-[2px] text-[10px]">
                18 Dec
              </span>
            </div>
            <p className="text-[21px] font-bold leading-none">Metaloop</p>
            <p className="text-[11px] text-white/75">
              CODE · Auditorium, MLRIT
            </p>
            <div className="mt-[4px] flex gap-[8px]">
              <span className="flex h-[30px] items-center gap-[5px] rounded-full bg-[#8b7cf6] px-[14px] text-[11px] font-semibold text-[#12062b]">
                View event
                <ArrowRight size={12} />
              </span>
              <span className="flex h-[30px] items-center gap-[5px] rounded-full border border-white/25 bg-black/30 px-[14px] text-[11px] font-medium">
                <Calendar size={12} />
                Calendar
              </span>
            </div>
          </div>
        </div>
        <div className="mt-[16px] flex items-center justify-between">
          <p className="text-[13px] font-semibold">Browse by type</p>
          <span className="text-[10px] font-medium text-[#8b7cf6]">
            Show all types
          </span>
        </div>
        <div className="mt-[8px] flex gap-[8px]">
          {CATEGORIES.map((c) => (
            <div
              key={c.name}
              className={`relative h-[96px] flex-1 overflow-hidden rounded-xl border border-white/[0.08] ${c.bg}`}
            >
              <span className="absolute right-[8px] top-[8px] rounded-full bg-black/50 px-[7px] py-[1px] text-[10px] font-semibold">
                {c.count}
              </span>
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-[9px] pt-[18px]">
                <p className="text-[12px] font-semibold leading-tight">
                  {c.name}
                </p>
                <p className="mt-[2px] text-[10px] leading-snug text-white/65">
                  {c.blurb}
                </p>
              </div>
            </div>
          ))}
        </div>
        <div className="mt-[16px] flex items-center justify-between">
          <p className="text-[15px] font-bold">All events</p>
          <span className="rounded-full border border-white/[0.08] bg-[#131319] px-[8px] py-[2px] text-[10px] text-[#a1a1ad]">
            12 events
          </span>
        </div>
        <div className="mt-[8px] flex gap-[6px]">
          <span className="rounded-full bg-white/15 px-[12px] py-[4px] text-[11px] font-semibold">
            All
          </span>
          <span className="rounded-full border border-white/[0.08] px-[12px] py-[4px] text-[11px] text-[#a1a1ad]">
            Upcoming
          </span>
          <span className="rounded-full border border-white/[0.08] px-[12px] py-[4px] text-[11px] text-[#a1a1ad]">
            Past
          </span>
        </div>
        <div className="mt-[10px] flex flex-col gap-[12px]">
          {EVENTS.map((e) => (
            <div
              key={e.title}
              className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#131319]"
            >
              <div className="relative h-[118px] w-full">
                <Image
                  src={e.poster}
                  alt=""
                  fill
                  sizes="356px"
                  className="object-cover object-[center_20%]"
                />
                <span className="absolute left-[10px] top-[10px] rounded-full bg-black/55 px-[8px] py-[3px] text-[10px] font-medium">
                  {e.category}
                </span>
                <span className="absolute right-[10px] top-[10px] flex items-center gap-[4px] rounded-full bg-black/55 px-[8px] py-[3px] text-[10px]">
                  <span
                    className={`h-[5px] w-[5px] rounded-full ${e.upcoming ? "bg-[#6ee7b7]" : "bg-[#85858f]"}`}
                  />
                  {e.upcoming ? "Upcoming" : "Ended"}
                </span>
              </div>
              <div className="flex flex-col gap-[5px] p-[12px]">
                <p className="text-[14px] font-semibold leading-tight">
                  {e.title}
                </p>
                <p className="text-[11px] text-[#85858f]">{e.blurb}</p>
                <div className="mt-[3px] flex flex-col gap-[4px] text-[11px] text-[#a1a1ad]">
                  <span className="flex items-center gap-[6px]">
                    <CalendarDays size={12} className="text-[#85858f]" />
                    {e.date}
                  </span>
                  <span className="flex items-center gap-[6px]">
                    <MapPin size={12} className="text-[#85858f]" />
                    {e.venue}
                  </span>
                  <span className="flex items-center gap-[6px]">
                    <Users size={12} className="text-[#85858f]" />
                    {e.club}
                  </span>
                </div>
              </div>
              {e.upcoming ? (
                <div className="flex h-[38px] items-center justify-center gap-[6px] bg-[#8b7cf6] text-[12px] font-semibold text-[#12062b]">
                  View & register
                  <ArrowRight size={13} />
                </div>
              ) : (
                <div className="flex h-[38px] items-center justify-center gap-[6px] bg-white/[0.06] text-[12px] font-medium text-[#a1a1ad]">
                  View details
                  <ChevronRight size={13} />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
