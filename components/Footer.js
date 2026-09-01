import Image from "next/image";
import Link from "next/link";

export default function Footer() {
  return (
    <footer className="footer premium-footer">
      <div className="container footer-grid">
        <div className="footer-logo-column">
          <div className="footer-logo-wrap">
            <Image
              src="/varaahaas-logo.png"
              alt="Varaahaas Beauty Salon & Training Institute"
              width={300}
              height={150}
              className="footer-logo"
            />
          </div>
          <p className="muted">High-end services without the high-end attitude.</p>
        </div>

        <div>
          <h4>Quick Links</h4>
          <Link href="/services">Services</Link>
          <Link href="/booking">Book Appointment</Link>
          <Link href="/admin/login">Admin</Link>
        </div>

        <div>
          <h4>Visit Us</h4>
          <p>No.44, Anna Salai, Lakshmi Nagar, Porur, Chennai, Tamil Nadu 600116</p>
        </div>
      </div>
      <div className="footer-bottom">© 2026 Varaahaas. All rights reserved.</div>
    </footer>
  );
}
