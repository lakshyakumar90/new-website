import CanvasHero from "@/components/CanvasHero";

export default function Home() {
  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#f5f5f7] text-[#1d1d1f]">
      <CanvasHero />

      {/* Floating glass header matching clean canvas hero */}
      <header className="pointer-events-none fixed inset-x-4 top-5 z-10 mx-auto max-w-6xl sm:inset-x-8">
        <div className="pointer-events-auto flex h-14 items-center justify-between rounded-full border border-black/10 bg-white/50 px-5 backdrop-blur-md">
          <a
            href="#"
            className="text-sm font-bold tracking-[0.18em] uppercase"
          >
            Newww<span className="text-[#d81f26]">.</span>
          </a>
          <nav className="hidden items-center gap-7 text-[13px] font-medium tracking-wide sm:flex">
            <a
              href="#"
              className="opacity-70 transition-opacity hover:opacity-100"
            >
              Work
            </a>
            <a
              href="#"
              className="opacity-70 transition-opacity hover:opacity-100"
            >
              Studio
            </a>
            <a
              href="#"
              className="opacity-70 transition-opacity hover:opacity-100"
            >
              Contact
            </a>
          </nav>
          <span className="text-[11px] font-medium tracking-[0.22em] uppercase opacity-50">
            Canvas — 001
          </span>
        </div>
      </header>
    </div>
  );
}
