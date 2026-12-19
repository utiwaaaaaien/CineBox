import type { Metadata } from "next";
import "./globals.css";
import "./macos.css";
import { publicAsset, siteUrl } from "./site-config";
import { UmamiAnalytics } from "./umami-analytics";

const description = "CineBox 是摄影团队的器材筹备工作台。用项目模板复用配置，按品牌、用途和规格筛选器材，核对配套后导出 Excel、Word、PDF 或 PNG 器材单。";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: "CineBox",
  description,
  manifest: publicAsset("/site-v2.webmanifest"),
  icons: {
    icon: [
      { url: publicAsset("/brand/favicon-v2-32.png"), type: "image/png", sizes: "32x32" },
      { url: publicAsset("/brand/favicon-v2-48.png"), type: "image/png", sizes: "48x48" },
      { url: publicAsset("/brand/icon-v2-192.png"), type: "image/png", sizes: "192x192" },
    ],
    shortcut: publicAsset("/brand/favicon-v2-32.png"),
    apple: [{ url: publicAsset("/brand/apple-touch-icon-v2.png"), sizes: "180x180" }],
  },
  openGraph: {
    title: "CineBox",
    description,
    images: [{ url: publicAsset("/brand/icon-v2-1024.png"), width: 1024, height: 1024, alt: "CineBox Logo · 摄影器材与项目工作台" }],
  },
  twitter: {
    card: "summary",
    title: "CineBox",
    description,
    images: [publicAsset("/brand/icon-v2-1024.png")],
  },
};

const themeInitializationScript = `
(() => {
  try {
    const stored = localStorage.getItem("cinbox-theme-preference");
    const preference = stored === "light" || stored === "dark" ? stored : "system";
    const theme = preference === "system"
      ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
      : preference;
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.themePreference = preference;
  } catch {
    document.documentElement.dataset.theme =
      matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
    document.documentElement.dataset.themePreference = "system";
  }
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitializationScript }} />
        <UmamiAnalytics />
      </head>
      <body>
        {children}
      </body>
    </html>
  );
}
