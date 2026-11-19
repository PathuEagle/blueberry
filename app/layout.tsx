import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/Navbar";
import { BlueberryProvider } from "@/lib/store";
import AskBlueberryDrawer from "@/components/assistant/AskBlueberryDrawer";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Blueberry | USNA Academic Workspace",
  description: "Courses, weighted grades, AI syllabus parsing, and calendar sync.",
  icons: {
    icon: "/icon.jpg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className={`${inter.className} bg-slate-50 text-slate-900 antialiased`}>
        <BlueberryProvider>
          <Navbar />
          {children}
          <AskBlueberryDrawer />
        </BlueberryProvider>
      </body>
    </html>
  );
}