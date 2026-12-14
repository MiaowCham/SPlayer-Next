import { mount, flushPromises } from "@vue/test-utils";
import { expect, it } from "vitest";
import { NumberFieldRoot, NumberFieldInput } from "reka-ui";
import { DELAY_ALT_STEP, DELAY_SHIFT_STEP, DELAY_STEP } from "@/utils/delayStep";
import SNumberInput from "./SNumberInput.vue";

it("延迟允许手填任意整数毫秒，Alt 加减不按默认步长取整", async () => {
  const wrapper = mount(SNumberInput, {
    global: {
      components: { NumberFieldRoot, NumberFieldInput },
      stubs: {
        IconLucideMinus: true,
        IconLucidePlus: true,
        NumberFieldDecrement: true,
        NumberFieldIncrement: true,
      },
    },
    props: {
      modelValue: 0,
      min: -60000,
      max: 60000,
      step: DELAY_STEP,
      altStep: DELAY_ALT_STEP,
      shiftStep: DELAY_SHIFT_STEP,
      updateOn: "blur",
    },
  });
  try {
    const input = wrapper.get("input");
    await input.trigger("focus");
    await input.setValue("137");
    await input.trigger("blur");
    await flushPromises();
    expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([137]);
    await wrapper.setProps({ modelValue: 137 });
    const [minus, plus] = wrapper.findAll("button");
    await plus.trigger("click", { altKey: true });
    expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([187]);
    await wrapper.setProps({ modelValue: 187 });
    await minus.trigger("click", { altKey: true });
    expect(wrapper.emitted("update:modelValue")?.at(-1)).toEqual([137]);
  } finally {
    wrapper.unmount();
  }
});
