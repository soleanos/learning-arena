import { Aurora } from "@/components/Aurora";
import { Shell } from "@pocket/components/Shell";
import { PocketProvider } from "@pocket/lib/providers-bridge";
import { useRoute } from "@pocket/lib/router";
import { CatalogPage } from "@pocket/pages/CatalogPage";
import { CertificatePage } from "@pocket/pages/CertificatePage";
import { CoursePage } from "@pocket/pages/CoursePage";
import { LearnPage } from "@pocket/pages/LearnPage";
import { ProgressPage } from "@pocket/pages/ProgressPage";
import { SettingsPage } from "@pocket/pages/SettingsPage";

function PocketRouter() {
  const route = useRoute();

  return (
    <Shell route={route}>
      {route.name === "catalog" && <CatalogPage />}
      {route.name === "course" && <CoursePage slug={route.slug} />}
      {route.name === "learn" && <LearnPage slug={route.slug} stepId={route.stepId} />}
      {route.name === "certificate" && <CertificatePage slug={route.slug} />}
      {route.name === "progress" && <ProgressPage />}
      {route.name === "settings" && <SettingsPage />}
    </Shell>
  );
}

export function App() {
  return (
    <PocketProvider>
      <Aurora />
      <PocketRouter />
    </PocketProvider>
  );
}
