import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["pdfkit", "@sparticuz/chromium", "puppeteer-core"],
  outputFileTracingIncludes: {"/quotation/*/pdf": ["./public/fonts/NotoSansDevanagari.ttf", "./public/brand/samerika-logo.svg", "./app/quotation-print.css", "./node_modules/@sparticuz/chromium/bin/**"], "/api/quotations/*/pdf": ["./public/fonts/NotoSansDevanagari.ttf", "./public/brand/samerika-logo.svg", "./app/quotation-print.css", "./node_modules/@sparticuz/chromium/bin/**"]},
  async headers() {
    return [{source:'/downloads/Samerika-Power.apk',headers:[{key:'Cache-Control',value:'no-store, max-age=0'}]},{source:'/downloads/latest.json',headers:[{key:'Cache-Control',value:'no-store, max-age=0'}]},{source:'/downloads/:file*',headers:[{key:'Content-Disposition',value:'attachment'},{key:'X-Content-Type-Options',value:'nosniff'}]},{source:'/quotation/:path*',headers:[
      {key:'Referrer-Policy',value:'no-referrer'},
      {key:'X-Robots-Tag',value:'noindex, nofollow, noarchive'},
      {key:'Cache-Control',value:'private, no-store, max-age=0'},
      {key:'X-Frame-Options',value:'DENY'},
    ]}];
  },
};

export default nextConfig;
