import { describe, it, expect, beforeEach } from "vitest";
import { mount } from "@vue/test-utils";
import HomeScreen from "./HomeScreen.vue";
import { useUser } from "../composables/useUser";
import {
  OPEN_CELL_MODE_STORAGE_KEY,
  resetSettingsForTest,
  useSettings,
} from "../composables/useSettings";

describe("HomeScreen.vue", () => {
  const { user, resetUser, updateUsername } = useUser();

  beforeEach(() => {
    localStorage.clear();
    resetSettingsForTest();
    resetUser();
  });
  it("renders user information correctly", () => {
    const wrapper = mount(HomeScreen);
    expect(wrapper.text()).toMatch(/Guest_\d+/);
    expect(wrapper.text()).toContain("1500");
    expect(wrapper.text()).toContain("13x13");
  });

  it("allows username editing", async () => {
    const wrapper = mount(HomeScreen);

    // 最初は編集モードではない
    expect(wrapper.find("input").exists()).toBe(false);

    // 編集ボタンをクリック
    const editBtn = wrapper.find('[data-testid="edit-username-btn"]');
    await editBtn.trigger("click");

    // 入力欄が表示される
    const input = wrapper.find("input");
    expect(input.exists()).toBe(true);

    // 新しいユーザー名を入力して保存
    await input.setValue("NewPlayer");
    const saveBtn = wrapper.find('[data-testid="save-username-btn"]');
    await saveBtn.trigger("click");

    // user の値が更新されたことを検証
    expect(user.value.username).toBe("NewPlayer");
  });

  it("emits match selection events", async () => {
    const wrapper = mount(HomeScreen);

    const randomMatchBtn = wrapper.find('[data-testid="random-match-btn"]');
    await randomMatchBtn.trigger("click");
    expect(wrapper.emitted("select-mode")).toBeTruthy();
    expect(wrapper.emitted("select-mode")?.[0]).toEqual(["random"]);

    const privateMatchBtn = wrapper.find('[data-testid="private-match-btn"]');
    await privateMatchBtn.trigger("click");
    expect(wrapper.emitted("select-mode")?.[1]).toEqual(["private"]);
  });

  it("emits open-profile event when dossier button is clicked", async () => {
    const wrapper = mount(HomeScreen);
    const profileBtn = wrapper.find('[data-testid="open-profile-btn"]');
    expect(profileBtn.exists()).toBe(true);
    await profileBtn.trigger("click");
    expect(wrapper.emitted("open-profile")).toBeTruthy();
  });

  it("emits open-leaderboard event when rankings button is clicked", async () => {
    const wrapper = mount(HomeScreen);
    const leaderboardBtn = wrapper.find('[data-testid="open-leaderboard-btn"]');
    expect(leaderboardBtn.exists()).toBe(true);
    await leaderboardBtn.trigger("click");
    expect(wrapper.emitted("open-leaderboard")).toBeTruthy();
  });

  it("emits open-how-to-play event when help button is clicked", async () => {
    const wrapper = mount(HomeScreen);
    const helpBtn = wrapper.find('[data-testid="open-how-to-play-btn"]');
    expect(helpBtn.exists()).toBe(true);
    await helpBtn.trigger("click");
    expect(wrapper.emitted("open-how-to-play")).toBeTruthy();
  });

  it("displays online player count and queue badge when props are provided", () => {
    const fallbackWrapper = mount(HomeScreen);
    expect(fallbackWrapper.find('[data-testid="online-players-count"]').text()).toBe("--");
    expect(fallbackWrapper.find('[data-testid="searching-players-badge"]').exists()).toBe(false);

    const activeWrapper = mount(HomeScreen, {
      props: {
        onlineCount: 4,
        searchingCount: 1,
      },
    });
    expect(activeWrapper.find('[data-testid="online-players-count"]').text()).toBe("4");
    const queueBadge = activeWrapper.find('[data-testid="searching-players-badge"]');
    expect(queueBadge.exists()).toBe(true);
    expect(queueBadge.text()).toContain("1");
  });

  it("allows switching cell open mode between single and double and persists to localStorage", async () => {
    const wrapper = mount(HomeScreen);

    const singleBtn = wrapper.find('[data-testid="open-mode-single-btn"]');
    const doubleBtn = wrapper.find('[data-testid="open-mode-double-btn"]');
    expect(singleBtn.exists()).toBe(true);
    expect(doubleBtn.exists()).toBe(true);
    expect(singleBtn.attributes("aria-pressed")).toBe("true");
    expect(doubleBtn.attributes("aria-pressed")).toBe("false");

    await doubleBtn.trigger("click");
    expect(singleBtn.attributes("aria-pressed")).toBe("false");
    expect(doubleBtn.attributes("aria-pressed")).toBe("true");
    expect(localStorage.getItem(OPEN_CELL_MODE_STORAGE_KEY)).toBe("double");
    expect(useSettings().openCellMode.value).toBe("double");

    await singleBtn.trigger("click");
    expect(singleBtn.attributes("aria-pressed")).toBe("true");
    expect(doubleBtn.attributes("aria-pressed")).toBe("false");
    expect(localStorage.getItem(OPEN_CELL_MODE_STORAGE_KEY)).toBe("single");
  });
});
