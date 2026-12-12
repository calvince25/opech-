"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import { supabase } from '../lib/supabase';
import { User as UserIcon, LogOut, ShoppingBag, Menu, X, Heart } from 'lucide-react';

interface NavbarProps { cartCount: number; onOpenCart: () => void; user: any; isAdmin: boolean; }

const Navbar: React.FC<NavbarProps> = ({ cartCount, onOpenCart, user, isAdmin }) => {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const router = useRouter();
  const pathname = usePathname();
  useEffect(() => { const onScroll = () => setScrolled(window.scrollY > 24); window.addEventListener('scroll', onScroll); return () => window.removeEventListener('scroll', onScroll); }, []);
  const handleLogout = async () => { await supabase.auth.signOut(); router.push('/'); };
  const scrollToSection = (id: string) => { setMobileMenuOpen(false); if (pathname !== '/') { router.push(`/#${id}`); return; } document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' }); };
  const navClass = scrolled || mobileMenuOpen ? 'bg-[#f7f4ee]/95 text-[#231f1b] shadow-[0_1px_0_rgba(35,31,27,.08)] backdrop-blur-md' : 'bg-[#f7f4ee]/10 text-[#231f1b]';

  return <>
    <div className="hidden h-8 items-center justify-center bg-[#231f1b] text-[9px] font-semibold uppercase tracking-[.25em] text-[#f7f4ee] sm:flex">Complimentary delivery across Kenya on orders over KES 15,000</div>
    <nav className={`fixed left-0 right-0 top-0 z-50 border-b border-transparent transition-all duration-500 sm:top-8 ${navClass}`}>
      <div className="mx-auto flex h-20 max-w-[1800px] items-center justify-between px-6 lg:px-12">
        <Link href="/" className="font-serif text-2xl tracking-[-.04em]">Mel&rsquo;s <span className="italic text-[#a8644e]">Fashion</span></Link>
        <div className="hidden items-center gap-8 md:flex">
          <Link href="/shop" className="nav-link">Shop</Link><Link href="/blog" className="nav-link">Journal</Link><button onClick={() => scrollToSection('reviews')} className="nav-link">Reviews</button><Link href="/about" className="nav-link">About</Link><Link href="/contact" className="nav-link">Contact</Link>
          {isAdmin && <Link href="/admin" className="border border-[#a8644e] px-3 py-2 text-[9px] font-semibold uppercase tracking-[.18em] text-[#a8644e]">Admin</Link>}
        </div>
        <div className="flex items-center gap-2 sm:gap-4">
          <Link href="/wishlist" className="hidden p-2 transition-colors hover:text-[#a8644e] sm:block" aria-label="Wishlist"><Heart className="h-[18px] w-[18px]" /></Link>
          <button onClick={onOpenCart} className="relative p-2 transition-colors hover:text-[#a8644e]" aria-label="Open cart"><ShoppingBag className="h-[19px] w-[19px]" />{cartCount > 0 && <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#a8644e] px-1 text-[9px] font-bold text-white">{cartCount}</span>}</button>
          {user ? <><Link href="/dashboard" className="hidden p-2 transition-colors hover:text-[#a8644e] sm:block" aria-label="My account"><UserIcon className="h-[18px] w-[18px]" /></Link><button onClick={handleLogout} className="hidden p-2 transition-colors hover:text-[#a8644e] sm:block" aria-label="Log out"><LogOut className="h-[18px] w-[18px]" /></button></> : <Link href="/auth" className="hidden p-2 transition-colors hover:text-[#a8644e] sm:block" aria-label="Log in"><UserIcon className="h-[18px] w-[18px]" /></Link>}
          <button className="p-2 md:hidden" onClick={() => setMobileMenuOpen(!mobileMenuOpen)} aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}>{mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}</button>
        </div>
      </div>
    </nav>
    <div className={`fixed inset-0 z-40 flex flex-col items-center justify-center bg-[#f7f4ee] transition-all duration-500 md:hidden ${mobileMenuOpen ? 'translate-y-0 opacity-100' : 'pointer-events-none -translate-y-5 opacity-0'}`}>
      <div className="flex flex-col items-center gap-7 font-serif text-3xl text-[#231f1b]"><Link href="/shop" onClick={() => setMobileMenuOpen(false)}>Shop</Link><Link href="/blog" onClick={() => setMobileMenuOpen(false)}>Journal</Link><button onClick={() => scrollToSection('reviews')}>Reviews</button><Link href="/about" onClick={() => setMobileMenuOpen(false)}>About</Link><Link href="/contact" onClick={() => setMobileMenuOpen(false)}>Contact</Link><Link href="/wishlist" onClick={() => setMobileMenuOpen(false)}>Wishlist</Link></div>
      <div className="mt-10 flex gap-4 border-t border-[#ded8cf] pt-8 text-[10px] font-semibold uppercase tracking-[.2em]"><Link href={user ? '/dashboard' : '/auth'} onClick={() => setMobileMenuOpen(false)}>{user ? 'My account' : 'Login / Sign up'}</Link>{user && <button onClick={handleLogout}>Sign out</button>}</div>
    </div>
    <style jsx>{`.nav-link{font-size:10px;font-weight:600;text-transform:uppercase;letter-spacing:.2em;transition:color .2s}.nav-link:hover{color:#a8644e}`}</style>
  </>;
};
export default Navbar;
