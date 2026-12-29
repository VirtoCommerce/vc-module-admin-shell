<template>
  <div
    class="as-captcha"
    role="dialog"
    aria-modal="true"
    aria-labelledby="as-captcha-title"
    aria-describedby="as-captcha-text"
  >
    <div
      class="as-captcha__backdrop"
      @click="cancel"
    />
    <div class="as-captcha__dialog">
      <div class="as-captcha__head">
        <span class="as-captcha__icon">
          <VcIcon
            icon="lucide-shield-check"
            size="m"
          />
        </span>
        <h2
          id="as-captcha-title"
          class="as-captcha__title"
        >
          {{ t("SHELL.CAPTCHA.TITLE") }}
        </h2>
        <button
          type="button"
          class="as-captcha__close"
          :aria-label="t('SHELL.CAPTCHA.CLOSE')"
          @click="cancel"
        >
          <VcIcon
            icon="lucide-x"
            size="m"
          />
        </button>
      </div>

      <p
        id="as-captcha-text"
        class="as-captcha__text"
      >
        {{ t("SHELL.CAPTCHA.TEXT") }}
      </p>

      <!-- the live regions stay while empty: screen readers announce only what changes inside an existing one -->
      <div
        ref="messages"
        class="as-captcha__messages"
        tabindex="-1"
      >
        <div role="status">
          <div
            v-if="loading"
            class="as-captcha__loading"
          >
            <VcIcon
              icon="lucide-loader-circle"
              size="s"
              class="as-captcha__spin"
            />
            {{ t("SHELL.CAPTCHA.LOADING") }}
          </div>
        </div>
        <div role="alert">
          <div
            v-if="failed"
            class="as-captcha__error"
          >
            {{ t("SHELL.CAPTCHA.LOAD_ERROR") }}
            <button
              type="button"
              class="as-captcha__retry"
              @click="retry"
            >
              {{ t("SHELL.CAPTCHA.RETRY") }}
            </button>
          </div>
        </div>
      </div>

      <template v-if="isSimulator">
        <button
          type="button"
          class="as-captcha__simulator"
          @click="pass"
        >
          <span class="as-captcha__box" />
          {{ t("SHELL.CAPTCHA.SIMULATOR_BUTTON") }}
        </button>
        <p class="as-captcha__note">{{ t("SHELL.CAPTCHA.SIMULATOR_NOTE") }}</p>
      </template>
      <div
        v-show="!isSimulator && !failed"
        ref="widget"
        class="as-captcha__widget"
      />

      <div class="as-captcha__buttons">
        <button
          ref="cancelButton"
          type="button"
          class="as-captcha__cancel"
          @click="cancel"
        >
          {{ t("SHELL.CAPTCHA.CANCEL") }}
        </button>
      </div>
    </div>
  </div>
</template>

<script lang="ts" setup>
import { VcIcon } from "@vc-shell/framework/ui";
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from "vue";
import { renderWidget, type CaptchaChallenge } from "./providers";

const props = defineProps<{
  challenge: CaptchaChallenge;
  language: string;
  t: (key: string) => string;
}>();
const emit = defineEmits<{ done: [token: string | null] }>();

const widget = ref<HTMLElement>();
const messages = ref<HTMLElement>();
const cancelButton = ref<HTMLButtonElement>();
const loading = ref(false);
const failed = ref(false);
const isSimulator = computed(() => props.challenge.provider === "Simulator");

let removeWidget: () => void = () => undefined;
let finished = false;
// each render gets a number: a widget that finishes loading after a newer render or after the dialog closed is removed
let generation = 0;

function finish(token: string | null) {
  if (finished) return;
  finished = true;
  emit("done", token);
}

function cancel() {
  finish(null);
}

// Simulator tokens are accepted only when the platform enables the Simulator in its settings
function pass() {
  finish(`pass:${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`);
}

function dropWidget() {
  try {
    removeWidget();
  } catch {
    // the provider may already have removed it
  }
  removeWidget = () => undefined;
}

async function render() {
  if (!widget.value) return;
  const current = ++generation;
  dropWidget();
  widget.value.innerHTML = "";
  failed.value = false;
  loading.value = true;
  try {
    const remove = await renderWidget(widget.value, props.challenge, props.language, {
      onToken: (token) => finish(token),
      onExpired: () => void render(),
      onError: () => {
        if (current === generation) failed.value = true;
      },
    });
    if (finished || current !== generation) remove?.();
    else if (remove) removeWidget = remove;
  } catch {
    if (current === generation) failed.value = true;
  } finally {
    if (current === generation) loading.value = false;
  }
}

function retry() {
  // the button disappears with the error: the focus stays in the dialog, next to the loading message
  messages.value?.focus();
  void render();
}

// Escape closes the check wherever the focus is, also inside the provider's widget
function onKeydown(event: KeyboardEvent) {
  if (event.key === "Escape") cancel();
}

onMounted(async () => {
  document.addEventListener("keydown", onKeydown);
  await nextTick();
  cancelButton.value?.focus();
  if (!isSimulator.value) await render();
});

onBeforeUnmount(() => {
  document.removeEventListener("keydown", onKeydown);
  generation++;
  dropWidget();
});
</script>

<style lang="scss">
.as-captcha {
  align-items: center;
  display: flex;
  inset: 0;
  justify-content: center;
  padding: 16px;
  position: fixed;
  z-index: 10000;
}

.as-captcha__backdrop {
  background: rgb(15 23 42 / 55%);
  inset: 0;
  position: absolute;
}

.as-captcha__dialog {
  background: var(--color-neutral-0);
  border: 1px solid var(--color-neutral-200);
  border-radius: 16px;
  box-shadow: 0 24px 64px rgb(0 0 0 / 28%);
  box-sizing: border-box;
  color: var(--color-neutral-900);
  max-width: 420px;
  padding: 24px;
  position: relative;
  width: 100%;
}

.as-captcha__head {
  align-items: center;
  display: flex;
  gap: 12px;
}

.as-captcha__icon {
  align-items: center;
  background: var(--color-primary-50);
  border-radius: 10px;
  color: var(--color-primary-600);
  display: flex;
  flex: none;
  height: 40px;
  justify-content: center;
  width: 40px;
}

.as-captcha__title {
  flex: 1;
  font-size: 18px;
  font-weight: 600;
  line-height: 1.3;
  margin: 0;
}

.as-captcha__close {
  align-items: center;
  background: none;
  border: 0;
  border-radius: 8px;
  color: var(--color-neutral-500);
  cursor: pointer;
  display: flex;
  height: 36px;
  justify-content: center;
  width: 36px;

  &:hover {
    background: var(--color-neutral-100);
    color: var(--color-neutral-800);
  }

  &:focus-visible {
    outline: 2px solid var(--color-primary-500);
    outline-offset: 2px;
  }
}

.as-captcha__text {
  color: var(--color-neutral-600);
  font-size: 14px;
  line-height: 1.5;
  margin: 12px 0 20px;
}

.as-captcha__messages {
  outline: none;
}

.as-captcha__loading {
  align-items: center;
  color: var(--color-neutral-500);
  display: flex;
  font-size: 14px;
  gap: 8px;
  margin-bottom: 16px;
}

.as-captcha__spin {
  animation: as-captcha-spin 1s linear infinite;
}

@keyframes as-captcha-spin {
  to {
    transform: rotate(360deg);
  }
}

.as-captcha__error {
  background: var(--color-danger-50);
  border: 1px solid var(--color-danger-200);
  border-radius: 12px;
  color: var(--color-danger-800);
  font-size: 14px;
  line-height: 1.45;
  margin-bottom: 16px;
  padding: 12px;
}

.as-captcha__retry {
  background: none;
  border: 0;
  color: var(--color-primary-600);
  cursor: pointer;
  font: inherit;
  font-weight: 600;
  padding: 0;
  text-decoration: underline;
}

.as-captcha__simulator {
  align-items: center;
  background: var(--color-neutral-0);
  border: 1px solid var(--color-neutral-300);
  border-radius: 12px;
  color: var(--color-neutral-900);
  cursor: pointer;
  display: flex;
  font-family: inherit;
  font-size: 15px;
  font-weight: 500;
  gap: 12px;
  height: 56px;
  padding: 0 16px;
  width: 100%;

  &:hover {
    border-color: var(--color-primary-500);
  }

  &:focus-visible {
    outline: 2px solid var(--color-primary-500);
    outline-offset: 2px;
  }
}

.as-captcha__box {
  border: 2px solid var(--color-neutral-400);
  border-radius: 6px;
  flex: none;
  height: 24px;
  width: 24px;
}

.as-captcha__note {
  color: var(--color-neutral-500);
  font-size: 13px;
  line-height: 1.45;
  margin: 8px 0 0;
}

.as-captcha__widget {
  display: flex;
  justify-content: center;
  min-height: 65px;
}

.as-captcha__buttons {
  display: flex;
  justify-content: flex-end;
  margin-top: 20px;
}

.as-captcha__cancel {
  background: var(--color-neutral-0);
  border: 1px solid var(--color-neutral-300);
  border-radius: 12px;
  color: var(--color-neutral-800);
  cursor: pointer;
  font-family: inherit;
  font-size: 14px;
  font-weight: 500;
  height: 40px;
  padding: 0 18px;

  &:hover {
    background: var(--color-neutral-50);
  }

  &:focus-visible {
    outline: 2px solid var(--color-primary-500);
    outline-offset: 2px;
  }
}

@media (max-width: 480px) {
  .as-captcha {
    align-items: flex-end;
    padding: 0;
  }

  .as-captcha__dialog {
    border-radius: 16px 16px 0 0;
    max-width: none;
    padding: 20px 16px calc(20px + env(safe-area-inset-bottom));
  }

  .as-captcha__cancel {
    width: 100%;
  }
}
</style>
