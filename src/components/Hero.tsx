"use client";

import React from 'react';
import Image from 'next/image';

const Hero: React.FC = () => {
  const handleNavClick = (e: React.MouseEvent<HTMLAnchorElement>, targetId: string) => {
    e.preventDefault();
    const element = document.getElementById(targetId);
    if (!element) return;
    window.scrollTo({ top: element.getBoundingClientRect().top + window.scrollY - 88, behavior: 'smooth' });
    try { window.history.pushState(null, '', `#${targetId}`); } catch { /* restricted browsers may reject history updates */ }
  };

  return (
    <section className="relative overflow-hidden border-b border-[#ded8cf] bg-[#eee8de] pt-20">
      <div className="mx-auto grid min-h-[680px] max-w-[1800px] grid-cols-1 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="relative z-10 flex flex-col justify-center px-7 py-20 sm:px-12 lg:px-20 xl:px-28">
          <p className="eyebrow mb-8">Nairobi · Kenya · Est. 2018</p>
          <h1 className="max-w-xl text-6xl font-normal leading-[.92] tracking-[-.04em] text-[#231f1b] sm:text-7xl lg:text-[7.25rem]">
            Carry the <em className="text-[#a8644e]">extraordinary.</em>
          </h1>
          <p className="mt-8 max-w-md text-base font-light leading-7 text-[#655c54] sm:text-lg">
            Handcrafted leather handbags designed in Nairobi for the woman who collects beautiful, useful things.
          </p>
          <div className="mt-10 flex flex-wrap items-center gap-5">
            <a href="#products" onClick={(e) => handleNavClick(e, 'products')} className="btn-premium">Explore the collection</a>
            <a href="/about" className="border-b border-[#231f1b] pb-1 text-[10px] font-semibold uppercase tracking-[.25em] text-[#231f1b] transition-colors hover:text-[#a8644e]">Our atelier</a>
          </div>
          <div className="mt-20 flex gap-10 border-t border-[#d4c9bc] pt-5 text-[10px] uppercase tracking-[.2em] text-[#817970]">
            <span>Small-batch craft</span><span>Nationwide delivery</span>
          </div>
        </div>
        <div className="relative min-h-[520px] overflow-hidden lg:min-h-0">
          <Image src="/mells-home-hero.jpg" alt="Luxury leather handbag styled in warm architectural light" fill priority unoptimized sizes="(max-width: 1024px) 100vw, 60vw" className="object-cover object-center saturate-[.75]" />
          <div className="absolute inset-0 bg-[#5a4035]/10 mix-blend-multiply" />
          <div className="absolute bottom-8 left-8 border border-white/60 px-5 py-3 text-[9px] uppercase tracking-[.25em] text-white backdrop-blur-sm">The Mells edit / 01</div>
        </div>
      </div>
    </section>
  );
};

export default Hero;
