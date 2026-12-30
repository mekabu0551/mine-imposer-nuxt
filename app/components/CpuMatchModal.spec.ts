import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import CpuMatchModal from "./CpuMatchModal.vue";

describe("CpuMatchModal.vue", () => {
  it("renders all three CPU difficulty options and turn order options", () => {
    const wrapper = mount(CpuMatchModal);
    expect(wrapper.find('[data-testid="cpu-diff-easy"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="cpu-diff-normal"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="cpu-diff-hard"]').exists()).toBe(true);

    expect(wrapper.find('[data-testid="cpu-order-first"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="cpu-order-second"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="cpu-order-random"]').exists()).toBe(true);

    expect(wrapper.find('[data-testid="cpu-order-first"]').attributes("aria-pressed")).toBe("true");
    expect(wrapper.find('[data-testid="cpu-order-second"]').attributes("aria-pressed")).toBe(
      "false",
    );
    expect(wrapper.find('[data-testid="cpu-order-random"]').attributes("aria-pressed")).toBe(
      "false",
    );
  });

  it("emits select event with chosen difficulty and default 'first' turn order when clicked", async () => {
    const wrapper = mount(CpuMatchModal);

    await wrapper.find('[data-testid="cpu-diff-hard"]').trigger("click");
    expect(wrapper.emitted("select")).toEqual([["hard", "first"]]);
  });

  it("emits select event with 'second' turn order when second is chosen", async () => {
    const wrapper = mount(CpuMatchModal);

    await wrapper.find('[data-testid="cpu-order-second"]').trigger("click");
    expect(wrapper.find('[data-testid="cpu-order-second"]').attributes("aria-pressed")).toBe(
      "true",
    );

    await wrapper.find('[data-testid="cpu-diff-normal"]').trigger("click");
    expect(wrapper.emitted("select")).toEqual([["normal", "second"]]);
  });

  it("emits select event with 'random' turn order when random is chosen", async () => {
    const wrapper = mount(CpuMatchModal);

    await wrapper.find('[data-testid="cpu-order-random"]').trigger("click");
    expect(wrapper.find('[data-testid="cpu-order-random"]').attributes("aria-pressed")).toBe(
      "true",
    );

    await wrapper.find('[data-testid="cpu-diff-easy"]').trigger("click");
    expect(wrapper.emitted("select")).toEqual([["easy", "random"]]);
  });

  it("respects initialTurnOrder prop", async () => {
    const wrapper = mount(CpuMatchModal, {
      props: { initialTurnOrder: "random" },
    });

    expect(wrapper.find('[data-testid="cpu-order-random"]').attributes("aria-pressed")).toBe(
      "true",
    );
    await wrapper.find('[data-testid="cpu-diff-normal"]').trigger("click");
    expect(wrapper.emitted("select")).toEqual([["normal", "random"]]);
  });

  it("emits close when cancel button is clicked", async () => {
    const wrapper = mount(CpuMatchModal);

    await wrapper.find('[data-testid="cancel-cpu-modal-btn"]').trigger("click");
    expect(wrapper.emitted("close")).toBeTruthy();
  });
});
