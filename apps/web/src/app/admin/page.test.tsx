import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import AdminPage from "./page";

const state = vi.hoisted(() => ({ calls: 0, byPurpose: undefined as Record<string, number> | undefined }));

vi.mock("react", async (importOriginal) => {
  const react = await importOriginal<typeof import("react")>();
  return {
    ...react,
    useState: (initial: unknown) => {
      const overview = {
        llm: {
          mode: "litellm",
          provider: "openai",
          guard: { userDailyTokens: 10000, userDailyRequests: 100, globalDailyTokens: 100000, maxConcurrency: 4, fallbackToMock: true },
          status: { activeCalls: 0, queued: 0, circuitOpen: false },
          today: { requests: 3, tokens: 3500, byPurpose: state.byPurpose },
          topUsers: [{ userId: "player", requests: 3, tokens: 3500 }],
        },
        eventTypes: [],
      };
      return react.useState(state.calls++ === 2 ? overview : initial);
    },
  };
});

vi.mock("@/components/Providers", () => ({ useApp: () => ({ toast: vi.fn(), refreshUser: vi.fn() }) }));
vi.mock("@/components/admin/CoursesAdmin", () => ({ CoursesAdmin: () => null }));
vi.mock("@/components/admin/AnnouncementsAdmin", () => ({ AnnouncementsAdmin: () => null }));
vi.mock("@/components/admin/PlayersAdmin", () => ({ PlayersAdmin: () => null }));
vi.mock("@/components/admin/ClockAdmin", () => ({ ClockAdmin: () => null }));
vi.mock("@/components/admin/SeasonsAdmin", () => ({ SeasonsAdmin: () => null }));
vi.mock("@/components/ui/Page", () => ({
  PageHeader: () => null,
  Section: ({ children }: { children: import("react").ReactNode }) => children,
}));
vi.mock("@/lib/client/api", () => ({ ApiError: class extends Error {} }));
vi.mock("@/lib/client/labels", () => ({ formatDate: vi.fn() }));
vi.mock("@/lib/paths", () => ({ appPath: (path: string) => path }));

beforeEach(() => {
  state.calls = 0;
  state.byPurpose = undefined;
});

describe("consommation IA de la page admin", () => {
  it("affiche les compteurs numeriques de l'API, tries par consommation decroissante", () => {
    state.byPurpose = { parcours: 1000, revue: 2500, autre: 0 };
    const html = renderToStaticMarkup(<AdminPage />);

    expect(html).toContain(`${(1000).toLocaleString("fr-FR")} jetons`);
    expect(html).toContain(`${(2500).toLocaleString("fr-FR")} jetons`);
    expect(html).toContain("0 jetons");
    expect(html.indexOf("revue")).toBeLessThan(html.indexOf("parcours"));
    expect(html.indexOf("parcours")).toBeLessThan(html.indexOf("autre"));
  });

  it.each([undefined, {}])("affiche l'etat vide sans ventilation par usage (%j)", (byPurpose) => {
    state.byPurpose = byPurpose;
    expect(renderToStaticMarkup(<AdminPage />)).toContain("Aucun appel au modèle aujourd");
  });
});
