import Image from "next/image";
import Link from "next/link";
import Header from "../../components/Header";
import Footer from "../../components/Footer";
import {
  CalendarDays,
  Sparkles,
  Scissors,
  Heart,
  GraduationCap,
  Star,
  ArrowRight,
  ShieldCheck,
  Flower2
} from "lucide-react";

const services = [
  {
    title: "Hair Styling",
    image: "/services/hair.jpg",
    description: "Haircuts, styling, colouring, spa and advanced treatments."
  },
  {
    title: "Skin Care",
    image: "/services/skin.jpg",
    description: "Facials, cleanup, brightening and advanced skin care."
  },
  {
    title: "Bridal Makeup",
    image: "/services/bridal.jpg",
    description: "Bridal, engagement, reception, party and HD makeup."
  },
  {
    title: "Nail & Hand Care",
    image: "/services/nails.jpg",
    description: "Manicure, pedicure, nail polish and nail art."
  },
  {
    title: "Face & Body",
    image: "/services/body.jpg",
    description: "Body care, detan, massage, polishing and reflexology."
  },
  {
    title: "Makeup Studio",
    image: "/services/makeup.jpg",
    description: "Professional makeup services for every occasion."
  }
];

export default function HomePage() {
  return (
    <>
      <Header />

      <main className="dark-site">
        <section className="hero-dark">
          <div className="hero-grid-bg" />
          <div className="neon-orb neon-orb-pink" />
          <div className="neon-orb neon-orb-purple" />

          <div className="container hero-dark-grid">
            <div className="hero-dark-copy">
              <div className="hero-eyebrow">
                <Sparkles size={16} />
                LOOK GOOD • FEEL CONFIDENT • BE YOU
              </div>

              <h1>
                Beauty
                <span> Redefined</span>
              </h1>

              <p>
                Professional beauty services and advanced training in Porur,
                Chennai — designed to bring out the best in you.
              </p>

              <div className="hero-actions">
                <Link href="/booking" className="btn btn-primary btn-neon">
                  <CalendarDays size={18} />
                  Book Appointment
                </Link>

                <Link href="/services" className="btn btn-dark-outline">
                  Our Services
                  <ArrowRight size={17} />
                </Link>
              </div>

              <div className="hero-features">
                <div><ShieldCheck /> Expert Professionals</div>
                <div><Flower2 /> Premium Care</div>
                <div><Heart /> Personalized Service</div>
                <div><GraduationCap /> Training Institute</div>
              </div>
            </div>

            <div className="hero-image-shell">
              <div className="hero-ring" />
              <Image
                src="/hero-beauty.jpg"
                alt="Varaahaas beauty salon"
                width={1200}
                height={1000}
                priority
                className="hero-beauty-image"
              />
              <div className="hero-image-glass">
                <Star size={17} fill="currentColor" />
                Premium beauty care in Porur
              </div>
            </div>
          </div>
        </section>

        <section className="dark-section services-photo-section">
          <div className="container">
            <div className="section-heading centered-heading">
              <div>
                <div className="section-kicker neon-kicker">OUR SERVICES</div>
                <h2>Pamper yourself</h2>
                <p>Professional care for your hair, skin and beauty needs.</p>
              </div>
            </div>

            <div className="photo-service-grid">
              {services.map((service) => (
                <article className="photo-service-card" key={service.title}>
                  <div className="service-image-wrap">
                    <Image
                      src={service.image}
                      alt={service.title}
                      width={1000}
                      height={680}
                      className="service-photo"
                    />
                  </div>
                  <div className="service-photo-copy">
                    <h3>{service.title}</h3>
                    <p>{service.description}</p>
                    <Link href="/services">
                      View More <ArrowRight size={14} />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="dark-section stats-dark">
          <div className="container stats-grid-dark">
            <div><strong>2013</strong><span>Established</span></div>
            <div><strong>7+</strong><span>Service Categories</span></div>
            <div><strong>Porur</strong><span>Chennai</span></div>
            <div><strong>100%</strong><span>Personalized Care</span></div>
          </div>
        </section>

        <section className="dark-section about-dark">
          <div className="container about-dark-grid">
            <div className="about-image-card crisp-photo-card">
              <Image
                src="/salon-interior.jpg"
                alt="Varaahaas salon interior"
                width={1600}
                height={900}
                className="about-photo"
              />
              <div className="image-neon-border" />
            </div>

            <div className="about-copy-dark">
              <div className="section-kicker neon-kicker">ABOUT VARAAHAAS</div>
              <h2>Beauty care designed around you.</h2>
              <p>
                Varaahaas Beauty Salon & Training Institute has been serving
                clients in Porur since 2013. We specialize in skin care, hair
                care, bridal makeup and aesthetic services with recommendations
                tailored to every client.
              </p>
              <Link href="/booking" className="btn btn-primary btn-neon">
                Book Your Visit
              </Link>
            </div>
          </div>
        </section>

        <section className="dark-section academy-dark">
          <div className="container academy-grid">
            <div className="academy-copy">
              <div className="section-kicker neon-kicker">TRAIN WITH THE BEST</div>
              <h2>Beauty Training Institute</h2>
              <p>
                Learn practical beauty skills and build your career with
                professional training in makeup, hair styling and skin care.
              </p>

              <div className="academy-mini-grid">
                <div><Scissors /> Hair Styling</div>
                <div><Sparkles /> Makeup Training</div>
                <div><Flower2 /> Skin Care</div>
                <div><GraduationCap /> Career Skills</div>
              </div>
            </div>

            <div className="academy-image-card crisp-photo-card">
              <Image
                src="/training.jpg"
                alt="Varaahaas beauty training institute"
                width={1200}
                height={800}
                className="academy-photo"
              />
            </div>
          </div>
        </section>

        <section className="dark-section final-cta-dark">
          <div className="container final-neon-box">
            <div>
              <div className="section-kicker neon-kicker">YOUR BEAUTY TIME</div>
              <h2>Ready for your next appointment?</h2>
            </div>
            <Link href="/booking" className="btn btn-primary btn-neon">
              Book Now
            </Link>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
}
