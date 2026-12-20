import {
  Calendar,
  CalendarDays,
  ChevronRight,
  Clock,
  MapPin,
  Sparkles,
  Ticket,
  User,
  Users,
} from "lucide-react";
import { StatusBar } from "./parts";

export function EventDetailScreen() {
  return (
    <div
      aria-hidden
      className="flex h-full w-full flex-col overflow-hidden bg-[#0b0b0f] text-[#ececf1]"
    >
      <StatusBar />

      {/* breadcrumb: Events > Event details */}
      <div className="flex shrink-0 items-center gap-[4px] px-[16px] pb-[8px] pt-[4px] text-[10px] text-[#85858f]">
        <span>Events</span>
        <ChevronRight className="h-[10px] w-[10px]" />
        <span className="text-[#ececf1]">Event details</span>
      </div>

      {/* 21:9 event poster */}
      <div className="relative mx-[16px] h-[152px] shrink-0 overflow-hidden rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[linear-gradient(145deg,#1b1631,#2c2461_58%,#3d3487)]">
        <Sparkles className="absolute left-[16px] top-[16px] h-[22px] w-[22px] text-[rgba(255,255,255,0.75)]" />
        <div className="absolute bottom-[14px] left-[16px] text-[17px] font-bold tracking-[0.06em] text-[rgba(255,255,255,0.92)]">
          HACKFEST 2025
        </div>
        <div className="absolute bottom-[14px] right-[16px] rounded-full bg-[rgba(0,0,0,0.35)] px-[8px] py-[3px] text-[10px] font-medium text-[#e1d4ff]">
          24–25 hrs · MLRIT
        </div>
      </div>

      {/* title header */}
      <div className="shrink-0 px-[16px] pt-[14px]">
        <span className="inline-flex items-center gap-[4px] rounded-full bg-[rgba(255,255,255,0.16)] px-[9px] py-[3px] text-[10px] font-semibold uppercase tracking-[0.08em] text-[#e1d4ff]">
          <Sparkles className="h-[10px] w-[10px]" />
          Hackathon
        </span>
        <h1 className="mt-[8px] text-[22px] font-bold leading-[1.15]">
          HackFest 2025
        </h1>
        <div className="mt-[7px] flex items-center gap-[7px]">
          <div className="flex h-[20px] w-[20px] items-center justify-center rounded-full bg-[#191920] text-[10px] font-semibold text-[#8b7cf6] ring-1 ring-[rgba(255,255,255,0.14)]">
            T
          </div>
          <span className="text-[11px] text-[#85858f]">
            Tech Innovators Club
          </span>
        </div>
      </div>

      {/* Registration card on poster-toned mesh */}
      <div className="mx-[16px] mt-[14px] shrink-0 rounded-2xl border border-[rgba(255,255,255,0.14)] bg-[linear-gradient(150deg,#1a1631,#272058_60%,#322a6b)] p-[14px]">
        <h2 className="text-[13px] font-semibold">Registration</h2>
        <div className="my-[10px] border-t border-[rgba(255,255,255,0.18)]" />
        <div className="flex flex-col gap-[9px] text-[11px]">
          <div className="flex items-center gap-[8px]">
            <CalendarDays className="h-[13px] w-[13px] shrink-0 text-[#e1d4ff]" />
            <span className="font-medium">14 Feb 2026</span>
            <span className="rounded-full bg-[rgba(255,255,255,0.16)] px-[7px] py-[2px] text-[10px] text-[#e1d4ff]">
              In 12 days
            </span>
          </div>
          <div className="flex items-center gap-[8px]">
            <Clock className="h-[13px] w-[13px] shrink-0 text-[#e1d4ff]" />
            <span>From 9:00 am to 5:00 pm</span>
          </div>
          <div className="flex items-start gap-[8px]">
            <MapPin className="mt-[1px] h-[13px] w-[13px] shrink-0 text-[#e1d4ff]" />
            <span className="underline decoration-[rgba(255,255,255,0.35)] underline-offset-2">
              MLR Institute of Technology, Main Auditorium, Hyderabad
            </span>
          </div>
          <div className="flex items-center gap-[8px]">
            <Ticket className="h-[13px] w-[13px] shrink-0 text-[#e1d4ff]" />
            <span className="font-medium">Free</span>
          </div>
        </div>
        <div className="mt-[11px] flex items-center gap-[8px] rounded-xl bg-[rgba(0,0,0,0.28)] px-[10px] py-[8px]">
          <Clock className="h-[13px] w-[13px] shrink-0 text-[#e1d4ff]" />
          <div className="leading-[1.3]">
            <span className="block text-[11px] font-semibold">
              Closes in 3 days
            </span>
            <span className="block text-[10px] text-[rgba(255,255,255,0.65)]">
              13 Feb 2026, 5:00 pm
            </span>
          </div>
        </div>
        <div className="mt-[12px] rounded-xl bg-[#ececf1] py-[10px] text-center text-[12px] font-semibold text-[#16161b]">
          Register · Free
        </div>
        <div className="mt-[10px] flex items-center justify-center gap-[14px] text-[10px] text-[rgba(255,255,255,0.72)]">
          <span>Share</span>
          <span className="h-[3px] w-[3px] rounded-full bg-[rgba(255,255,255,0.35)]" />
          <span className="inline-flex items-center gap-[4px]">
            <Calendar className="h-[11px] w-[11px]" />
            Add to calendar
          </span>
        </div>
      </div>

      {/* About the event */}
      <div className="mx-[16px] mt-[12px] shrink-0 rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[#131319] p-[14px]">
        <h2 className="text-[13px] font-semibold">About the event</h2>
        <p className="mt-[7px] text-[11px] leading-[1.55] text-[#85858f]">
          A 24-hour build sprint by Tech Innovators Club. Form a team, ship a
          working prototype, and pitch it to industry mentors. Top builds win
          prizes and incubation support at MLRIT.
        </p>
      </div>

      {/* Participation details */}
      <div className="mx-[16px] mt-[12px] shrink-0 rounded-2xl border border-[rgba(255,255,255,0.08)] bg-[#131319] p-[14px]">
        <h2 className="text-[13px] font-semibold">Participation details</h2>
        <div className="mt-[10px] grid grid-cols-2 gap-[8px]">
          <div className="rounded-xl bg-[#191920] p-[10px]">
            <div className="flex items-center gap-[5px] text-[10px] text-[#85858f]">
              <Users className="h-[11px] w-[11px] text-[#8b7cf6]" />
              Who can join
            </div>
            <div className="mt-[4px] text-[11px] font-medium">
              All years · all branches
            </div>
          </div>
          <div className="rounded-xl bg-[#191920] p-[10px]">
            <div className="flex items-center gap-[5px] text-[10px] text-[#85858f]">
              <User className="h-[11px] w-[11px] text-[#8b7cf6]" />
              Format
            </div>
            <div className="mt-[4px] text-[11px] font-medium">Teams of 2–4</div>
          </div>
          <div className="col-span-2 rounded-xl bg-[#191920] p-[10px]">
            <div className="flex items-center gap-[5px] text-[10px] text-[#85858f]">
              <CalendarDays className="h-[11px] w-[11px] text-[#8b7cf6]" />
              Registration
            </div>
            <div className="mt-[4px] text-[11px] font-medium">
              Opens 10 Jan, 9:00 am · Closes 13 Feb, 5:00 pm
            </div>
          </div>
          <div className="rounded-xl bg-[#191920] p-[10px]">
            <div className="flex items-center gap-[5px] text-[10px] text-[#85858f]">
              <Ticket className="h-[11px] w-[11px] text-[#8b7cf6]" />
              Seats
            </div>
            <div className="mt-[4px] text-[11px] font-medium">Up to 200</div>
          </div>
        </div>
      </div>
    </div>
  );
}
