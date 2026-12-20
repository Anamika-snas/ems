import { ArrowRight, Award } from "lucide-react";
import { StatusBar } from "./parts";

function CardFoot({ event, sub }: { event: string; sub: string }) {
  return (
    <div className="flex items-center justify-between gap-[8px] bg-[#e9e8ef] px-[12px] py-[8px] text-[#1b1640]">
      <div className="min-w-0">
        <p className="truncate text-[13px] font-medium leading-[16px]">
          {event}
        </p>
        <p className="truncate text-[10px] leading-[13px] text-[#5c5c68]">
          {sub}
        </p>
      </div>
      <span className="flex shrink-0 items-center gap-[3px] text-[12px] font-semibold text-[#4b3fd0]">
        Open <ArrowRight className="h-[12px] w-[12px]" />
      </span>
    </div>
  );
}

function ClassicSheet() {
  return (
    <div className="aspect-[297/210] w-full bg-[#fbf8f1] p-[9px] text-[#2a2418]">
      <div className="h-full border-[1.5px] border-[#b8913f] p-[3px]">
        <div className="flex h-full w-full flex-col items-center justify-between border border-[#b8913f]/60 px-[14px] py-[9px] text-center">
          <p className="text-[10px] uppercase tracking-[1.5px] text-[#7a5c1e]">
            Coding Club MLRIT
          </p>
          <p className="font-serif text-[14px] font-semibold text-[#7a5c1e]">
            Certificate of Participation
          </p>
          <p className="text-[10px] italic">This is to certify that</p>
          <p className="font-serif text-[16px] font-semibold text-[#1c160c]">
            K. Ananya Reddy
          </p>
          <p className="font-mono text-[10px]">23R21A0512</p>
          <p className="max-w-[300px] text-[10px] leading-[14px]">
            participated in TechSurge 2026 organised by Coding Club MLRIT on 14
            November 2026.
          </p>
          <div className="flex w-full justify-between px-[8px]">
            <span className="border-t border-[#2a2418]/50 px-[6px] pt-[2px] text-[10px]">
              Club coordinator
            </span>
            <span className="border-t border-[#2a2418]/50 px-[6px] pt-[2px] text-[10px]">
              Faculty coordinator
            </span>
          </div>
          <p className="w-full truncate font-mono text-[10px] text-[#2a2418]/70">
            EMS-2026-4F8A2C91D0 · Issued 14 November 2026 · Verify at
            ems.mlrit.ac.in
          </p>
        </div>
      </div>
    </div>
  );
}

function ModernSheet() {
  return (
    <div className="relative aspect-[297/210] w-full overflow-hidden bg-white text-[#16161b]">
      <div className="absolute inset-y-0 left-0 w-[10px] bg-[#6d5ee8]" />
      <div className="flex h-full flex-col items-center justify-between py-[12px] pl-[28px] pr-[18px] text-center">
        <p className="text-[10px] uppercase tracking-[1.5px] text-[#16161b]/60">
          Robotics Club MLRIT
        </p>
        <p className="text-[14px] font-semibold">Certificate of Achievement</p>
        <p className="text-[10px] italic text-[#16161b]/70">
          This is to certify that
        </p>
        <p className="text-[16px] font-semibold text-[#4b3fd0]">
          K. Ananya Reddy
        </p>
        <p className="font-mono text-[10px]">23R21A0512</p>
        <p className="max-w-[300px] text-[10px] leading-[14px]">
          secured 1st place in Robo Rumble organised by Robotics Club MLRIT on
          21 November 2026.
        </p>
        <div className="flex w-full justify-between px-[8px]">
          <span className="border-t border-[#16161b]/40 px-[6px] pt-[2px] text-[10px]">
            Club coordinator
          </span>
          <span className="border-t border-[#16161b]/40 px-[6px] pt-[2px] text-[10px]">
            Faculty coordinator
          </span>
        </div>
        <p className="w-full truncate font-mono text-[10px] text-[#16161b]/60">
          EMS-2026-9B3E71C4A2 · Issued 21 November 2026 · Verify at
          ems.mlrit.ac.in
        </p>
      </div>
    </div>
  );
}

export function CertificatesScreen() {
  return (
    <div
      aria-hidden
      className="flex h-full w-full flex-col overflow-hidden bg-[#0b0b0f] text-[#ececf1]"
    >
      <StatusBar />
      <div className="min-h-0 flex-1 overflow-hidden px-[16px] pt-[4px]">
        <h1 className="text-[24px] font-bold tracking-[-0.3px]">
          Certificates
        </h1>
        <div className="mt-[12px] flex items-baseline gap-[8px]">
          <h2 className="text-[15px] font-semibold">Issued</h2>
          <span className="text-[13px] text-[#85858f]">2</span>
        </div>
        <div className="mt-[8px] flex flex-col gap-[12px]">
          <div className="overflow-hidden rounded-xl border border-white/[0.14] bg-white/[0.04]">
            <ClassicSheet />
            <CardFoot
              event="TechSurge 2026"
              sub="Participation · Coding Club MLRIT"
            />
          </div>
          <div className="overflow-hidden rounded-xl border border-white/[0.14] bg-white/[0.04]">
            <ModernSheet />
            <CardFoot event="Robo Rumble" sub="Winner · Robotics Club MLRIT" />
          </div>
        </div>
        <div className="mt-[16px]">
          <h2 className="text-[15px] font-semibold">Awaiting certificate</h2>
          <p className="mt-[3px] flex items-center gap-[6px] text-[11px] leading-[15px] text-[#85858f]">
            <Award className="h-[12px] w-[12px] shrink-0 text-[#8b7cf6]" />
            Events you attended. They show above once the club publishes
            certificates.
          </p>
          <div className="mt-[8px] overflow-hidden rounded-xl border border-white/[0.08] bg-white/[0.04]">
            <div className="relative h-[110px] bg-[repeating-linear-gradient(45deg,rgba(255,255,255,0.025)_0px,rgba(255,255,255,0.025)_10px,transparent_10px,transparent_20px)]">
              <div className="absolute inset-0 bg-gradient-to-br from-[#8b7cf6] to-[#4b3fa8] opacity-[0.35] grayscale" />
              <span className="absolute inset-0 flex items-center justify-center text-[10px] text-white/70">
                Not issued yet
              </span>
            </div>
            <div className="bg-[#e9e8ef] px-[12px] py-[9px] text-[13px] font-medium text-[#1b1640]">
              Designathon 2026
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
