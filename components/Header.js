"use client";

import Image from "next/image";
import Link from "next/link";
import { Menu, X } from "lucide-react";
import { useState } from "react";

export default function Header() {
  const [open, setOpen] = useState(false);

  const links = [
    ["Home", "/"],
    ["Services", "/services"],
    ["Booking", "/booking"],
    ["Admin", "/admin/login"]
  ];

  return (
    <header className="site-header dark-header">
      <div className="container nav-wrap">
        <Link href="/" className="brand-logo-link" onClick={() => setOpen(false)}>
          <span className="logo-neon-halo" aria-hidden="true" />
          <Image
            src="/varaahaas-logo.png"
            alt="Varaahaas Beauty Salon & Training Institute"
            width={360}
            height={170}
            priority
            className="site-logo"
          />
        </Link>

        <nav className={`nav-links ${open ? "open" : ""}`}>
          {links.map(([label, href]) => (
            <Link key={label} href={href} onClick={() => setOpen(false)}>
              {label}
            </Link>
          ))}
          <Link href="/booking" className="btn btn-primary btn-neon" onClick={() => setOpen(false)}>
            Book Now
          </Link>
        </nav>

        <button className="menu-btn" onClick={() => setOpen(!open)} aria-label="Menu">
          {open ? <X /> : <Menu />}
        </button>
      </div>
    </header>
  );
}
