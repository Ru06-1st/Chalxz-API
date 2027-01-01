import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Chalxz REST API",
  description: "Developer API platform by Chalxz."
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="id"><body>{children}</body></html>;
}
