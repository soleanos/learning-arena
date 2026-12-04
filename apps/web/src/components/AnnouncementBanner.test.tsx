import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AnnouncementCard } from "./AnnouncementBanner";

vi.mock("@/components/Providers", () => ({ useApp: () => ({ toast: vi.fn() }) }));
vi.mock("@/lib/client/api", () => ({ v1: vi.fn() }));

describe("bandeau d'annonce", () => {
  it("affiche le titre et le texte sans interpréter du HTML et préserve les retours à la ligne", () => {
    const html = renderToStaticMarkup(<AnnouncementCard announcement={{ title: "Saison <script>", message: "Bienvenue\n<img src=x onerror=alert(1)>" }} />);
    expect(html).toContain("Saison &lt;script&gt;");
    expect(html).toContain("Bienvenue\n&lt;img");
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).toContain("whitespace-pre-wrap");
  });
});
