import { pageTitle } from "@/lib/i18n-server";

export const generateMetadata = pageTitle((t) => t.nav.snapBill);

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
