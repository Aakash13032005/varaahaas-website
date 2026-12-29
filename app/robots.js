export default function robots() {
  const baseUrl =
    process.env.NEXT_PUBLIC_SITE_URL ||
    "https://varaahaas-website.vercel.app";

  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/booking/status/"]
      }
    ],
    sitemap: `${baseUrl.replace(/\/+$/, "")}/sitemap.xml`
  };
}
