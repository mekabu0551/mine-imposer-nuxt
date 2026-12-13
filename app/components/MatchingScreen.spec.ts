import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import MatchingScreen from "./MatchingScreen.vue";

describe("MatchingScreen.vue", () => {
  it("displays random match protocol header, searching status, and elapsed timer", () => {
    const wrapper = mount(MatchingScreen, {
      props: {
        mode: "random",
        status: "searching",
        elapsedSeconds: 12,
      },
    });

    expect(wrapper.text()).toContain("[ MATCH PROTOCOL: RANDOM ]");
    expect(wrapper.text()).toContain("SEARCHING FOR OPPONENT...");
    expect(wrapper.find('[data-testid="matching-timer"]').text()).toBe("00:12");
  });

  it("displays matched status and opponent name when matched", () => {
    const wrapper = mount(MatchingScreen, {
      props: {
        mode: "random",
        status: "matched",
        elapsedSeconds: 5,
        roomId: "random-xyz-1",
        opponentName: "RivalAgent",
      },
    });

    expect(wrapper.text()).toContain("OPPONENT FOUND");
    expect(wrapper.text()).toContain("RivalAgent");
    expect(wrapper.text()).toContain("ROOM: random-xyz-1");
  });

  it("displays private room passphrase and roomId when in private mode", () => {
    const wrapper = mount(MatchingScreen, {
      props: {
        mode: "private",
        status: "waiting",
        elapsedSeconds: 8,
        roomId: "private-alpha",
        passphrase: "alpha",
      },
    });

    expect(wrapper.text()).toContain("[ MATCH PROTOCOL: PRIVATE ]");
    expect(wrapper.text()).toContain("WAITING FOR OPPONENT...");
    expect(wrapper.text()).toContain("ROOM: private-alpha");
    expect(wrapper.text()).toContain("alpha");
  });

  it("displays error message when status is error", () => {
    const wrapper = mount(MatchingScreen, {
      props: {
        mode: "random",
        status: "error",
        elapsedSeconds: 3,
        error: "マッチングサーバーへの接続に失敗しました",
      },
    });

    expect(wrapper.text()).toContain("マッチングサーバーへの接続に失敗しました");
  });

  it("emits cancel when return button is clicked", async () => {
    const wrapper = mount(MatchingScreen, {
      props: {
        mode: "random",
        status: "searching",
        elapsedSeconds: 1,
      },
    });

    await wrapper.find('[data-testid="return-home-btn"]').trigger("click");
    expect(wrapper.emitted("cancel")).toBeTruthy();
  });
});
