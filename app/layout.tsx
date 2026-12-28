import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono, Newsreader } from "next/font/google";
import "./globals.css";

// latin-ext carries the ₹ sign.
const sans = Geist({ variable: "--font-geist-sans", subsets: ["latin", "latin-ext"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin", "latin-ext"] });
// The client's own words, and nothing else. Not preloaded: a phone's start screen shows none of them.
const serif = Newsreader({ variable: "--font-newsreader", subsets: ["latin", "latin-ext"], weight: "400", style: ["normal", "italic"], preload: false });

export const metadata: Metadata = {
  title: "BriefReady: find the gaps before you quote",
  description:
    "Paste a client's project request. BriefReady marks what is confirmed, unclear and missing, and drafts the questions to send back.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafafa" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0b0d" },
  ],
};

// Sets the theme, and reduced motion if it was chosen here, before first paint. Static string, no user input.
const themeScript = `(function(){try{var t=localStorage.getItem('br-theme');if(!t){t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'}document.documentElement.dataset.theme=t;if(localStorage.getItem('br-motion')==='reduce')document.documentElement.dataset.motion='reduce'}catch(e){}})()`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${sans.variable} ${mono.variable} ${serif.variable} h-full`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
