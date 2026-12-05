import { pageTitle } from "@/lib/i18n-server";

export const generateMetadata = pageTitle((t) => t.setup.title);

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
