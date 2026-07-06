import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "🎙️ Voice RAG — Local Intelligent Assistant",
  description: "A free, multimodal Voice RAG Chatbot. Ingest any document format locally for free, and converse in real-time with automatic voice interruption.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className={`${inter.className} min-h-screen text-slate-100 antialiased overflow-x-hidden`}>
        {children}
      </body>
    </html>
  );
}
