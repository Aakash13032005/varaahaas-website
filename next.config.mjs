/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  // Excel writer is loaded from node_modules: its unzip dependency refers to optional packages we do not install.
  serverExternalPackages: ["exceljs"],
  // The logo is read from disk when a PDF invoice is made.
  outputFileTracingIncludes: { "/admin/billing/[id]/pdf": ["./public/varaahaas-logo-crm.png"] },
  async redirects() {
    return [{ source: "/admin/team", destination: "/admin/users", permanent: false }];
  },
  async headers() {
    return [{
      source: "/admin/:path*",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    }];
  },
};
export default nextConfig;
