export default function sitemap() {
  const baseUrl = (
    process.env.NEXT_PUBLIC_SITE_URL ||
    "https://varaahaas-website.vercel.app"
  ).replace(/\/+$/, "");

  const now = new Date();

  return [
    {
      url: baseUrl,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1
    },
    {
      url: `${baseUrl}/services`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9
    },
    {
      url: `${baseUrl}/booking`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9
    }
  ];
}
