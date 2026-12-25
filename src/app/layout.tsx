import type { Metadata } from "next";
import {
  AppPreferencesProvider,
  SkipLink,
} from "@/components/AppPreferences";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Studio — Make room for better work",
  description:
    "Turn everyday work into a private, useful app your team can call its own.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body>
        <AppPreferencesProvider>
          <SkipLink />
          {children}
        </AppPreferencesProvider>
      </body>
    </html>
  );
}
