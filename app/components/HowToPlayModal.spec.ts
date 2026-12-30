import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import HowToPlayModal from "./HowToPlayModal.vue";
import { BOARD_SIZE, DEFAULT_BOMB_COUNT, TURN_DURATION_MS } from "../../shared/game";

describe("HowToPlayModal.vue", () => {
  it("renders initial step 1 with overview screenshot and basic rule details", () => {
    const wrapper = mount(HowToPlayModal);

    expect(wrapper.find('[data-testid="how-to-play-modal"]').exists()).toBe(true);
    expect(wrapper.text()).toContain("HOW TO PLAY");
    expect(wrapper.text()).toContain(`${BOARD_SIZE}×${BOARD_SIZE}`);
    expect(wrapper.text()).toContain(`${DEFAULT_BOMB_COUNT}`);

    const img = wrapper.find('[data-testid="how-to-play-image"]');
    expect(img.exists()).toBe(true);
    expect(img.attributes("src")).toBe("/images/how-to-play/step1-overview.png");
    expect(img.attributes("alt")).toBeTruthy();

    // ステップ1では前へボタンが無効
    const prevBtn = wrapper.find('[data-testid="how-to-play-prev-btn"]');
    expect(prevBtn.attributes("disabled")).toBeDefined();
  });

  it("navigates across all 4 steps with next and prev buttons and updates screenshot images", async () => {
    const wrapper = mount(HowToPlayModal);
    const nextBtn = wrapper.find('[data-testid="how-to-play-next-btn"]');
    const prevBtn = wrapper.find('[data-testid="how-to-play-prev-btn"]');

    // Step 1 -> Step 2 (10秒ターン & 連続スコア加算)
    await nextBtn.trigger("click");
    expect(wrapper.find('[data-testid="how-to-play-image"]').attributes("src")).toBe(
      "/images/how-to-play/step2-turn-score.png",
    );
    expect(wrapper.text()).toContain(`${TURN_DURATION_MS / 1000}秒`);
    expect(wrapper.text()).toContain("+1");

    // Step 2 -> Step 3 (フラッグ & 爆弾)
    await nextBtn.trigger("click");
    expect(wrapper.find('[data-testid="how-to-play-image"]').attributes("src")).toBe(
      "/images/how-to-play/step3-flag-bomb.png",
    );
    expect(wrapper.text()).toContain("フラッグ");
    expect(wrapper.text()).toContain("爆弾");

    // Step 3 -> Step 4 (勝利条件 & 対戦モード)
    await nextBtn.trigger("click");
    expect(wrapper.find('[data-testid="how-to-play-image"]').attributes("src")).toBe(
      "/images/how-to-play/step4-modes.png",
    );
    expect(wrapper.text()).toContain("勝利条件");
    const victoryTextEl = wrapper.find('[data-testid="how-to-play-point-text-0"]');
    expect(victoryTextEl.classes()).toContain("whitespace-pre-line");
    expect(victoryTextEl.text()).toBe(
      "①相手のライフを 0 にする（ノックアウト勝利）\n②すべての安全マスが開かれた時点でスコアが相手より高い",
    );

    // Step 4 -> Step 3 へ戻る
    await prevBtn.trigger("click");
    expect(wrapper.find('[data-testid="how-to-play-image"]').attributes("src")).toBe(
      "/images/how-to-play/step3-flag-bomb.png",
    );
  });

  it("allows jumping directly to any step via step tab buttons", async () => {
    const wrapper = mount(HowToPlayModal);

    const step3Tab = wrapper.find('[data-testid="how-to-play-step-tab-2"]');
    expect(step3Tab.exists()).toBe(true);
    await step3Tab.trigger("click");

    expect(wrapper.find('[data-testid="how-to-play-image"]').attributes("src")).toBe(
      "/images/how-to-play/step3-flag-bomb.png",
    );
    expect(step3Tab.attributes("aria-selected")).toBe("true");
  });

  it("emits close event when close button, backdrop, final confirm button, or Escape key is triggered", async () => {
    const wrapper = mount(HowToPlayModal);

    // 閉じるボタン
    await wrapper.find('[data-testid="close-how-to-play-btn"]').trigger("click");
    expect(wrapper.emitted("close")).toHaveLength(1);

    // 背景クリック
    await wrapper.find('[data-testid="how-to-play-backdrop"]').trigger("click");
    expect(wrapper.emitted("close")).toHaveLength(2);

    // Escape キー
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(wrapper.emitted("close")).toHaveLength(3);

    // 最終ステップの「理解した / 閉じる」ボタン
    await wrapper.find('[data-testid="how-to-play-step-tab-3"]').trigger("click");
    const finishBtn = wrapper.find('[data-testid="how-to-play-finish-btn"]');
    expect(finishBtn.exists()).toBe(true);
    await finishBtn.trigger("click");
    expect(wrapper.emitted("close")).toHaveLength(4);

    wrapper.unmount();
  });

  it("hides minesweeper basics guide by default and lets beginners toggle it without disrupting the main steps", async () => {
    const wrapper = mount(HowToPlayModal);

    // 知っている人は読まなくていいようにデフォルトでは非表示
    expect(wrapper.find('[data-testid="minesweeper-basics-panel"]').exists()).toBe(false);
    const toggleBtn = wrapper.find('[data-testid="toggle-minesweeper-basics-btn"]');
    expect(toggleBtn.exists()).toBe(true);
    expect(toggleBtn.attributes("aria-expanded")).toBe("false");

    // ステップ2に移動してから基礎ガイドを開く
    await wrapper.find('[data-testid="how-to-play-step-tab-1"]').trigger("click");
    expect(wrapper.find('[data-testid="how-to-play-image"]').attributes("src")).toBe(
      "/images/how-to-play/step2-turn-score.png",
    );

    await toggleBtn.trigger("click");
    expect(toggleBtn.attributes("aria-expanded")).toBe("true");
    const basicsPanel = wrapper.find('[data-testid="minesweeper-basics-panel"]');
    expect(basicsPanel.exists()).toBe(true);
    expect(basicsPanel.text()).toContain("周囲8マス");
    expect(basicsPanel.text()).toContain("安全");

    // 戻るボタンで元のステップ2に復帰できる
    await wrapper.find('[data-testid="back-to-rules-btn"]').trigger("click");
    expect(wrapper.find('[data-testid="minesweeper-basics-panel"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="how-to-play-image"]').attributes("src")).toBe(
      "/images/how-to-play/step2-turn-score.png",
    );

    // 基礎ガイド表示中に別ステップのタブを押すと自動で閉じてそのステップへ移動する
    await toggleBtn.trigger("click");
    expect(wrapper.find('[data-testid="minesweeper-basics-panel"]').exists()).toBe(true);
    await wrapper.find('[data-testid="how-to-play-step-tab-3"]').trigger("click");
    expect(wrapper.find('[data-testid="minesweeper-basics-panel"]').exists()).toBe(false);
    expect(wrapper.find('[data-testid="how-to-play-image"]').attributes("src")).toBe(
      "/images/how-to-play/step4-modes.png",
    );
  });
});
