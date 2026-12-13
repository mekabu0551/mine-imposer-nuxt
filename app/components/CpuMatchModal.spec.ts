import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import CpuMatchModal from "./CpuMatchModal.vue";

describe("CpuMatchModal.vue", () => {
  it("renders all three CPU difficulty options", () => {
    const wrapper = mount(CpuMatchModal);
    expect(wrapper.find('[data-testid="cpu-diff-easy"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="cpu-diff-normal"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="cpu-diff-hard"]').exists()).toBe(true);
  });

  it("emits select event with chosen difficulty when clicked", async () => {
    const wrapper = mount(CpuMatchModal);

    await wrapper.find('[data-testid="cpu-diff-hard"]').trigger("click");
    expect(wrapper.emitted("select")).toEqual([["hard"]]);
  });

  it("emits close when cancel button is clicked", async () => {
    const wrapper = mount(CpuMatchModal);

    await wrapper.find('[data-testid="cancel-cpu-modal-btn"]').trigger("click");
    expect(wrapper.emitted("close")).toBeTruthy();
  });
});
