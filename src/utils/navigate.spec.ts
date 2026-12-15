import { expect, it, vi } from "vitest";
import router from "@/router";
import { navigateToAlbum, navigateToArtist } from "./navigate";

vi.mock("@/router", () => ({ default: { push: vi.fn() } }));

it("歌手与专辑链接兼容数字和字符串 ID，保留本地名称路由", () => {
  navigateToArtist("A", { source: "netease", artistId: 123 });
  navigateToAlbum("B", { source: "netease", albumId: " 456 " });
  navigateToArtist("C", { source: "local" });
  expect(vi.mocked(router.push).mock.calls.map(([route]) => route)).toMatchObject([
    { name: "artist", params: { id: "123" } },
    { name: "collection", params: { type: "album", id: "456" } },
    { name: "artist", params: { id: "C" } },
  ]);
});
