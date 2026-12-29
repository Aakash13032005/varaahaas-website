import Header from "../../../components/Header";
import Footer from "../../../components/Footer";
import Link from "next/link";

const groups = [
  {
    n: "01",
    title: "Makeup & Services",
    items: [
      ["Basic Makeup", "₹4,000"],
      ["HD Makeup", "₹8,000"],
      ["Waterproof / Sweat Proof", "₹12,000"],
      ["Transfer Proof", "₹15,000"],
      ["Air Brush", "₹20,000"],
      ["Glass Skin", "₹25,000"],
      ["Functions", "Half saree, photoshoot, engagement, reception, wedding, baby shower, party, theme based"]
    ]
  },
  {
    n: "02",
    title: "Skin",
    items: [
      ["Fruit Facial", "₹600 / ₹750"],
      ["Herbal Secrets", "₹750 / ₹900"],
      ["Skin Brightening", "₹1,200 / ₹1,500"],
      ["Gold Facial", "₹1,500"],
      ["Bridal Facial", "₹2,500 / ₹3,000"],
      ["Hydra Facial", "₹5,000"],
      ["Glass Skin Treatment", "₹4,000"],
      ["Nano / Micro Needling", "₹4,000"]
    ]
  },
  {
    n: "03",
    title: "Hair",
    items: [
      ["Hair Trim / Straight Cut", "₹150 onwards"],
      ["U Cut", "₹250 onwards"],
      ["Layer Cut", "₹750"],
      ["Feather Cut", "₹800"],
      ["Hair Spa", "₹900 onwards"],
      ["Keratin Treatment", "₹4,000 onwards"],
      ["Botox", "₹6,000 onwards"],
      ["Nanoplastia", "₹8,000 onwards"],
      ["Global Colouring", "₹2,000 onwards"]
    ]
  },
  {
    n: "04",
    title: "Face & Body",
    items: [
      ["Upper Lip Detan", "₹50 onwards"],
      ["Face & Neck Detan", "₹300 onwards"],
      ["Full Body Detan", "₹1,500 onwards"],
      ["Body Cleansing", "₹800"],
      ["Body Polishing", "₹1,000"],
      ["Body Wrap", "₹1,200"],
      ["Back, Neck & Shoulder Reflexology", "₹600"]
    ]
  },
  {
    n: "05",
    title: "Hands & Leg Care",
    items: [
      ["Regular Manicure", "₹450"],
      ["Regular Pedicure", "₹600"],
      ["Tan Removal", "₹600 / ₹900"],
      ["Icecream Manicure / Pedicure", "₹900 / ₹1,200"],
      ["Heel Peel Treatment", "₹2,500"],
      ["Nail Polish Application", "₹100"],
      ["Basic Nail Art", "₹300"]
    ]
  },
  {
    n: "06",
    title: "Waxing",
    items: [
      ["Classic Upper/Lower Lip/Chin", "₹40"],
      ["Classic Full Arms", "₹250"],
      ["Classic Full Legs", "₹500"],
      ["Classic Full Body", "₹1,500"],
      ["Flavoured Full Arms", "₹400"],
      ["Flavoured Full Legs", "₹800"],
      ["Brazilian Full Bikini", "₹2,000"]
    ]
  },
  {
    n: "07",
    title: "Basics & Other Services",
    items: [
      ["Eyebrow Threading", "₹50"],
      ["Upper/Lower Lip/Chin Threading", "₹30"],
      ["Full Face Threading", "₹100"],
      ["Other Services", "Warts removal, freckles removal, eyelash lifting, microblading, tattoo, nail art, skin tag removal"]
    ]
  }
];

export default function ServicesPage() {
  return (
    <>
      <Header />
      <main className="page-main">
        <section className="page-hero">
          <div className="container">
            <div className="section-kicker">SERVICE MENU</div>
            <h1>Beauty services & pricing</h1>
            <p>Choose your service and send us a booking request.</p>
          </div>
        </section>

        <section className="section">
          <div className="container service-list">
            {groups.map((group) => (
              <article className="price-card glow-card" key={group.n}>
                <div className="price-card-head">
                  <span className="service-number">{group.n}</span>
                  <h2>{group.title}</h2>
                </div>
                <div className="price-rows">
                  {group.items.map(([name, price]) => (
                    <div className="price-row" key={name}>
                      <span>{name}</span>
                      <strong>{price}</strong>
                    </div>
                  ))}
                </div>
                <Link href="/booking" className="btn btn-primary">Book {group.title}</Link>
              </article>
            ))}
          </div>
        </section>
      </main>
      <Footer />
    </>
  );
}
