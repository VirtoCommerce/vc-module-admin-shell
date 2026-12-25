// the host's dashboard widgets (module plugins add theirs when they load)
import "./shell/dashboard";
import VirtoShellFramework, { notification, useUser, useLanguages } from "@vc-shell/framework";
import { registerRemoteModules } from "@vc-shell/mf-host";
import { createApp } from "vue";
import { router } from "./router";
import * as locales from "./locales";
// the menu's titles, in a file of their own per language (docs/localization.md, "Menu")
import * as menuLocales from "./locales/menu";
// vc-shell's texts in the languages it doesn't ship (docs/localization.md)
import * as frameworkLocales from "./locales/framework";
import { RouterView } from "vue-router";
// the platform's own screens (Settings, Security, Modules, ...) ship with the host
import PlatformModule from "./modules/platform";
// global search: module plugins register their providers through the app ($globalSearch)
import { installGlobalSearch } from "./shell/search";
// menu counters: module plugins register the counts on their menu items through the app ($menuCounters)
import { installMenuCounters } from "./shell/menuCounters";
// installed modules ($modules.isInstalled, for optional dependencies) and shared widgets ($sharedWidgets)
import { installModules } from "./shell/modules";
import { installSharedWidgets } from "./shell/sharedWidgets";
// sign-in methods: module plugins add theirs (a passkey) through the app ($signInMethods)
import { installSignInLogTypes } from "./shell/signInLogTypes";
import { installSignInMethods } from "./shell/signInMethods";
// the user's regional format and time zone for dates and numbers ($regional)
import { installRegionalSettings, regionalSettings } from "./shell/regionalSettings";
// white-labeling: the brand, the sign-in page, Home's welcome card, the theme files
import { loadBranding } from "./shell/branding";
// who may enter: the platform's PlatformUI:Access rules (canAccessAdminUI)
import { installAdminUIAccessGuard } from "./shell/adminUIAccess";
// the platform's security check (vc-module-captcha) on the sign-in and the password reset
import { installCaptcha } from "./shell/captcha";

import "@vc-shell/framework/dist/index.css";

async function startApp() {
  const { loadUser } = useUser();

  // the installation's brand (name, logos, themes) beside the user: the sign-in page shows it too
  await Promise.all([loadUser().catch((e) => console.log(e)), loadBranding()]);

  const { currentLocale, setLocale } = useLanguages();

  const app = createApp(RouterView);

  // before vc-shell's own guards: a user the platform keeps out of the admin UI gets no screen
  installAdminUIAccessGuard(router);

  app.use(VirtoShellFramework, {
    router,
    i18n: {
      locale: import.meta.env.APP_I18N_LOCALE,
      fallbackLocale: import.meta.env.APP_I18N_FALLBACK_LOCALE,
    },
    // vc-shell's date-and-time fields and columns in the user's regional format and time zone, as $regional formats them
    dateTimeFormat: { formatDateTime: regionalSettings.formatDateTime },
  });

  app.use(PlatformModule);

  installGlobalSearch(app);
  installMenuCounters(app);
  installModules(app);
  installSharedWidgets(app);
  installSignInMethods(app);
  installSignInLogTypes(app);
  installRegionalSettings(app);

  app.use(router);

  // vc-shell's texts first, then the shell's own (a key in both is the shell's)
  [frameworkLocales, locales, menuLocales].forEach((source) =>
    Object.entries(source).forEach(([key, message]) => {
      app.config.globalProperties.$mergeLocaleMessage(key, message);
    }),
  );

  setLocale(currentLocale.value);

  installCaptcha({
    t: (key) => app.config.globalProperties.$t(key),
    locale: () => currentLocale.value,
  });

  app.config.errorHandler = (err: unknown) => {
    notification.error((err as Error).toString(), {
      timeout: 5000,
    });
  };

  // Register remote modules BEFORE mount so the provide/inject keys
  // (ModulesReadyKey, ModulesLoadErrorKey) are available to mounted components.
  // Fire-and-forget — sets modulesReady/modulesLoadError when complete.
  registerRemoteModules(app, { router, appName: "admin-shell" });

  await router.isReady();

  app.mount("#app");
}

startApp();
