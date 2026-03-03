import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ScopeDoc — Professional SOWs & Proposals in Minutes",
  description: "Generate polished Statements of Work, proposals, and project scopes. Built for consultants, agencies, and freelancers. $12/mo.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
