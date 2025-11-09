"use client";

import "./globals.css";

export default function RootLayout({ children }) {
  return (
    <html lang="fa">
      <head>
        <title>سازنده موزیک ترنس</title>
        <meta
          name="description"
          content="ساخت موزیک ترنس با استفاده از ابزارهای مختلف به صورت آنلاین"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
