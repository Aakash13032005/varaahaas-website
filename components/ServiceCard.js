import Link from "next/link";

export default function ServiceCard({ number, title, text, price }) {
  return (
    <article className="service-card glow-card">
      <div className="service-number">{number}</div>
      <h3>{title}</h3>
      <p>{text}</p>
      {price && <div className="price-line">From ₹{price}</div>}
      <Link href="/booking" className="text-link">Book this service →</Link>
    </article>
  );
}
