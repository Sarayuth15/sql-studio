import type { Metadata, Viewport } from "next";
import { Providers } from "@/components/layout/providers";
import { THEME_KEY } from "@/lib/preferences";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "SQL Studio", template: "%s · SQL Studio" },
  description:
    "SQL Studio is a browser-based SQL developer toolkit: editor, formatter, query builder, generators, schema designer, analyzer and an in-browser SQLite playground.",
  applicationName: "SQL Studio",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fcfcfd" },
    { media: "(prefers-color-scheme: dark)", color: "#1b1c22" },
  ],
};

// Runs before first paint so the saved theme is applied without a flash.
// The content is a fixed string (no user input), so it is safe to inline.
const themeScript = `(function(){try{var t=localStorage.getItem(${JSON.stringify(THEME_KEY)})||"system";var d=t==="dark"||(t==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;if(d){r.classList.add("dark")}r.style.colorScheme=d?"dark":"light"}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <a
          href="#main"
          className="focus:bg-background sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-md focus:px-3 focus:py-2 focus:shadow"
        >
          Skip to content
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
