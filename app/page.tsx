import CanvasHero from "@/components/CanvasHero";

export default function Home() {
  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#f3f4f5] text-[#141414]">
      <CanvasHero />

      {/* Header */}
      <header className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-between px-5 py-5 sm:px-8">
        <a href="#" className="pointer-events-auto text-sm font-bold tracking-[0.18em] uppercase">
          Newww<span className="text-[#d81f26]">.</span>
        </a>
        <nav className="pointer-events-auto hidden items-center gap-8 text-[13px] font-medium tracking-wide sm:flex">
          <a href="#" className="opacity-70 transition-opacity hover:opacity-100">Work</a>
          <a href="#" className="opacity-70 transition-opacity hover:opacity-100">Studio</a>
          <a href="#" className="opacity-70 transition-opacity hover:opacity-100">Contact</a>
        </nav>
        <span className="text-[11px] font-medium tracking-[0.22em] uppercase opacity-50">
          Canvas — 001
        </span>
      </header>

      {/* Centre copy — sits in the void the cards burst from, cards pass behind it */}
      <main className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center px-6 text-center">
        <p className="mb-4 text-[11px] font-semibold tracking-[0.34em] uppercase opacity-50">
          Home — poster portal
        </p>
        <h1 className="max-w-[13ch] text-[clamp(2.6rem,7vw,5.5rem)] leading-[0.95] font-extrabold tracking-tight text-balance">
          From the middle, outward.
        </h1>
        <p className="mt-5 max-w-md text-sm leading-relaxed text-black/55 sm:text-base">
          Everything here starts as a smear at the centre and becomes a poster
          by the time it reaches you.
        </p>
      </main>

      {/* Bottom hints / coordinates */}
      <footer className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-end justify-between px-5 py-5 text-[11px] font-medium tracking-[0.18em] uppercase sm:px-8">
        <span className="opacity-50">51.5074° N — 0.1278° W</span>
        <span className="hidden opacity-50 sm:block">Move to drift · Click to burst</span>
        <span className="opacity-50">Scroll ↓</span>
      </footer>
    </div>
  );
}
