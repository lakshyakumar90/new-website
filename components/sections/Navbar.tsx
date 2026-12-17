"use client";

import { useEffect, useRef, useState } from "react";

const NAV_LINKS = ["Work", "Studio", "Contact"] as const;

function RollNavLink({ label, href }: { label: string; href: string }) {
  return (
    <a href={href} className="app-link--roll" aria-label={label}>
      {Array.from(label).map((ch, idx) => {
        const display = ch === " " ? "\u00A0" : ch;
        const delay = `${idx * 20}ms`;
        return (
          <span key={idx} className="app-link__char" aria-hidden="true">
            <span
              className="app-link__char-top"
              style={{ transitionDelay: delay }}
            >
              {display}
            </span>
            <span
              className="app-link__char-bot"
              style={{ transitionDelay: delay }}
            >
              {display}
            </span>
          </span>
        );
      })}
    </a>
  );
}

export default function Navbar() {
  const [navVisible, setNavVisible] = useState(true);
  const lastScrollYRef = useRef(0);
  const navHoverRef = useRef(false);

  useEffect(() => {
    lastScrollYRef.current = window.scrollY;

    const handleScroll = () => {
      const y = window.scrollY;
      const delta = y - lastScrollYRef.current;
      lastScrollYRef.current = y;

      if (y < 24 || navHoverRef.current) {
        setNavVisible(true);
      } else if (delta > 4) {
        setNavVisible(false);
      } else if (delta < -4) {
        setNavVisible(true);
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      if (e.clientY <= 84) {
        setNavVisible(true);
      }
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("mousemove", handleMouseMove, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("mousemove", handleMouseMove);
    };
  }, []);

  return (
    <header
      className={`pointer-events-none fixed inset-x-4 top-5 z-30 mx-auto max-w-6xl transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] sm:inset-x-8 ${
        navVisible
          ? "translate-y-0 opacity-100"
          : "-translate-y-[140%] opacity-0"
      }`}
    >
      <div
        onMouseEnter={() => {
          navHoverRef.current = true;
          setNavVisible(true);
        }}
        onMouseLeave={() => {
          navHoverRef.current = false;
        }}
        className={`flex h-[50px] items-center justify-between rounded-full border border-[#1d1d1f]/10 bg-white/50 px-5 backdrop-blur-[9px] ${
          navVisible ? "pointer-events-auto" : "pointer-events-none"
        }`}
      >
        <a
          href="#"
          className="text-sm font-bold tracking-[0.18em] uppercase"
        >
          Newww<span className="text-[#d81f26]">.</span>
        </a>
        <nav className="hidden items-center gap-7 text-[13px] font-medium tracking-wide sm:flex">
          {NAV_LINKS.map((label) => (
            <RollNavLink
              key={label}
              label={label}
              href={label === "Work" ? "#work" : "#"}
            />
          ))}
        </nav>
        <span className="text-[11px] font-medium tracking-[0.22em] uppercase opacity-50">
          Canvas — 001
        </span>
      </div>
    </header>
  );
}
