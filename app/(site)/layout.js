import "../globals.css";
import { Playfair_Display, Poppins } from "next/font/google";

const playfair = Playfair_Display({
  subsets: ["latin"],
  variable: "--font-playfair"
});

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-poppins"
});

export const metadata = {
  title: {
    default: "Varaahaas Beauty Salon & Training Institute",
    template: "%s | Varaahaas"
  },
  description:
    "Varaahaas Beauty Salon & Training Institute — salon services, beauty care, professional training and online appointment booking in Porur, Chennai.",
  applicationName: "Varaahaas",
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL || "https://varaahaas.vercel.app"
  )
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className={`${playfair.variable} ${poppins.variable}`}>
        {children}
      </body>
    </html>
  );
}
