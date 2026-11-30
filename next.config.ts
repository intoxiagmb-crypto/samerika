import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pdfkit"],
  outputFileTracingIncludes: {"/quotation/*/pdf": ["./public/fonts/NotoSansDevanagari.ttf"], "/api/quotations/*/pdf": ["./public/fonts/NotoSansDevanagari.ttf"]},
  async headers() {
    return [{source:'/quotation/:path*',headers:[
      {key:'Referrer-Policy',value:'no-referrer'},
      {key:'X-Robots-Tag',value:'noindex, nofollow, noarchive'},
      {key:'Cache-Control',value:'private, no-store, max-age=0'},
      {key:'X-Frame-Options',value:'DENY'},
    ]}];
  },
};

export default nextConfig;
