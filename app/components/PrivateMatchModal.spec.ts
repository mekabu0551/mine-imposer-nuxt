import { describe, it, expect } from "vitest";
import { mount } from "@vue/test-utils";
import PrivateMatchModal from "./PrivateMatchModal.vue";

describe("PrivateMatchModal.vue", () => {
  it("renders passphrase input and action buttons", () => {
    const wrapper = mount(PrivateMatchModal);
    expect(wrapper.find('[data-testid="passphrase-input"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="join-private-room-btn"]').exists()).toBe(true);
    expect(wrapper.find('[data-testid="cancel-private-modal-btn"]').exists()).toBe(true);
  });

  it("shows validation error and does not emit submit for invalid passphrase", async () => {
    const wrapper = mount(PrivateMatchModal);
    const input = wrapper.find('[data-testid="passphrase-input"]');
    await input.setValue("ab");
    await wrapper.find('[data-testid="join-private-room-btn"]').trigger("click");

    expect(wrapper.find('[data-testid="passphrase-error"]').text()).toContain("3文字以上");
    expect(wrapper.emitted("submit")).toBeFalsy();
  });

  it("emits submit with normalized private roomId and passphrase when valid", async () => {
    const wrapper = mount(PrivateMatchModal);
    const input = wrapper.find('[data-testid="passphrase-input"]');
    await input.setValue("  Delta_99  ");
    await wrapper.find('[data-testid="join-private-room-btn"]').trigger("click");

    expect(wrapper.find('[data-testid="passphrase-error"]').exists()).toBe(false);
    expect(wrapper.emitted("submit")).toEqual([["private-delta_99", "Delta_99"]]);
  });

  it("generates a valid passphrase when generate button is clicked", async () => {
    const wrapper = mount(PrivateMatchModal);
    await wrapper.find('[data-testid="generate-passphrase-btn"]').trigger("click");

    const input = wrapper.find('[data-testid="passphrase-input"]').element as HTMLInputElement;
    expect(input.value.length).toBeGreaterThanOrEqual(4);
  });

  it("emits close when cancel button is clicked", async () => {
    const wrapper = mount(PrivateMatchModal);
    await wrapper.find('[data-testid="cancel-private-modal-btn"]').trigger("click");
    expect(wrapper.emitted("close")).toBeTruthy();
  });
});
