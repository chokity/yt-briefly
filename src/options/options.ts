import { UI_LANGUAGES, UI_LANGUAGE_NAMES, applyTranslations, uiLocale, errorText, getUiLanguage, isUiLanguage, setUiLanguage, t, tn } from "../shared/i18n";
import type { ListModelsRequest, ListModelsResponse } from "../shared/messages";
import { USAGE_KEY, type UsageTotals, loadUsageTotals, normalizeUsageTotals, resetUsageTotals, sumTotals } from "../shared/usage";
import { DEFAULT_MODELS, PROVIDERS, PROVIDER_INFO, type ProviderInfo, isProviderId } from "../shared/providers";
import { loadSettings, saveSettings } from "../shared/settings";
import type { ModelOption, ProviderId, Settings, SummaryLength, TargetLanguage, TokenUsage, UiLanguage } from "../shared/types";

function byId<T extends HTMLElement>(id: string): T {
  const node: HTMLElement | null = document.getElementById(id);
  if (node === null) {
    throw new Error(`Element #${id} is missing`);
  }
  return node as T;
}

const providerSelect: HTMLSelectElement = byId<HTMLSelectElement>("provider");
const apiKeyInput: HTMLInputElement = byId<HTMLInputElement>("apiKey");
const apiKeyLabel: HTMLLabelElement = byId<HTMLLabelElement>("apiKeyLabel");
const keyHint: HTMLParagraphElement = byId<HTMLParagraphElement>("keyHint");
const keyStatus: HTMLParagraphElement = byId<HTMLParagraphElement>("keyStatus");
const modelSelect: HTMLSelectElement = byId<HTMLSelectElement>("model");
const modelStatus: HTMLParagraphElement = byId<HTMLParagraphElement>("modelStatus");
const loadModelsButton: HTMLButtonElement = byId<HTMLButtonElement>("loadModels");
const providerHost: HTMLElement = byId<HTMLElement>("providerHost");
const prefStatus: HTMLParagraphElement = byId<HTMLParagraphElement>("prefStatus");
const languageSelect: HTMLSelectElement = byId<HTMLSelectElement>("language");
const lengthSelect: HTMLSelectElement = byId<HTMLSelectElement>("length");
const uiLanguageSelect: HTMLSelectElement = byId<HTMLSelectElement>("uiLanguage");
const uiStatus: HTMLParagraphElement = byId<HTMLParagraphElement>("uiStatus");
const toggleKey: HTMLButtonElement = byId<HTMLButtonElement>("toggleKey");
/** Most recently loaded model list of the current provider (for re-rendering on language change). */
let loadedModels: ModelOption[] = [];

let settings: Settings;

function setStatus(target: HTMLElement, text: string, kind: "ok" | "err" | ""): void {
  target.textContent = text;
  target.className = `status ${kind}`;
}

function currentProvider(): ProviderId {
  return isProviderId(providerSelect.value) ? providerSelect.value : "anthropic";
}

/** Fills the model select; the saved model stays selectable even if it is no longer listed. */
function fillModels(models: readonly ModelOption[], selected: string): void {
  const options: HTMLOptionElement[] = [];
  const all: ModelOption[] = [...models];
  if (selected !== "" && !all.some((m: ModelOption): boolean => m.id === selected)) {
    all.unshift({ id: selected, label: t("options.savedModel", { id: selected }) });
  }
  if (all.length === 0) {
    const empty: HTMLOptionElement = document.createElement("option");
    empty.value = "";
    empty.textContent = t("options.loadFirst");
    options.push(empty);
  }
  if (all.length > 0 && selected === "") {
    const pick: HTMLOptionElement = document.createElement("option");
    pick.value = "";
    pick.textContent = t("options.pickModel");
    pick.disabled = true;
    options.push(pick);
  }
  for (const model of all) {
    const option: HTMLOptionElement = document.createElement("option");
    option.value = model.id;
    option.textContent = model.label;
    options.push(option);
  }
  modelSelect.replaceChildren(...options);
  modelSelect.value = selected;
  modelSelect.disabled = all.length === 0;
}

/** Shows key, hints and model of the selected provider. */
function labelProvider(): void {
  const info: ProviderInfo = PROVIDER_INFO[currentProvider()];
  apiKeyInput.placeholder = info.keyPlaceholder;
  apiKeyLabel.textContent = t("options.apiKeyFor", { provider: info.label });
  const link: HTMLAnchorElement = document.createElement("a");
  link.href = info.keyUrl;
  link.target = "_blank";
  link.rel = "noopener";
  link.textContent = info.keyConsole;
  keyHint.replaceChildren(t("options.keyHintBefore"), link, t("options.keyHintAfter"));
  providerHost.textContent = info.host;
}

/** Shows key and model of the selected provider (the model list must be reloaded). */
function showProvider(): void {
  const provider: ProviderId = currentProvider();
  apiKeyInput.value = settings.apiKeys[provider];
  labelProvider();
  loadedModels = [];
  fillModels([], settings.models[provider] || DEFAULT_MODELS[provider]);
  setStatus(keyStatus, "", "");
  setStatus(modelStatus, "", "");
}

async function saveKey(): Promise<void> {
  const provider: ProviderId = currentProvider();
  settings.apiKeys = { ...settings.apiKeys, [provider]: apiKeyInput.value.trim() };
  await saveSettings({ apiKeys: settings.apiKeys });
  // Remove the old single key (from before multi-provider support) – it now lives in apiKeys.
  await browser.storage.local.remove("apiKey");
}

async function loadModels(): Promise<void> {
  const provider: ProviderId = currentProvider();
  const apiKey: string = apiKeyInput.value.trim();
  if (apiKey === "") {
    setStatus(keyStatus, t("options.enterKeyFirst"), "err");
    return;
  }
  loadModelsButton.disabled = true;
  setStatus(keyStatus, t("options.loadingModels"), "");
  const request: ListModelsRequest = { type: "listModels", provider, apiKey };
  const response: ListModelsResponse = (await browser.runtime.sendMessage(request)) as ListModelsResponse;
  loadModelsButton.disabled = false;
  if (currentProvider() !== provider) {
    return;
  }
  if (!response.ok) {
    setStatus(keyStatus, errorText(response.error, response.detail), "err");
    return;
  }
  // A key that can load the models is valid – so save it right away.
  await saveKey();
  const saved: string = settings.models[provider] || DEFAULT_MODELS[provider];
  loadedModels = response.models;
  fillModels(response.models, saved);
  setStatus(keyStatus, tn("options.keyWorks", response.models.length), "ok");
  if (saved === "") {
    setStatus(modelStatus, t("options.pleasePick"), "err");
  }
}

async function init(): Promise<void> {
  settings = await loadSettings();
  for (const language of UI_LANGUAGES) {
    const option: HTMLOptionElement = document.createElement("option");
    option.value = language;
    option.textContent = UI_LANGUAGE_NAMES[language];
    uiLanguageSelect.append(option);
  }
  uiLanguageSelect.value = settings.uiLanguage;
  providerSelect.value = settings.provider;
  languageSelect.value = settings.language;
  lengthSelect.value = settings.length;
  showProvider();
  translatePage();
}

/** Relabels static texts, the key section and the model list in the current language. */
function translatePage(): void {
  setUiLanguage(settings.uiLanguage);
  document.documentElement.lang = getUiLanguage();
  applyTranslations(document);
  toggleKey.textContent = t(apiKeyInput.type === "text" ? "options.hide" : "options.show");
  const provider: ProviderId = currentProvider();
  labelProvider();
  fillModels(loadedModels, modelSelect.value || settings.models[provider] || DEFAULT_MODELS[provider]);
  renderUsage();
}

providerSelect.addEventListener("change", async (): Promise<void> => {
  settings.provider = currentProvider();
  await saveSettings({ provider: settings.provider });
  showProvider();
  if (settings.apiKeys[settings.provider] !== "") {
    await loadModels();
  }
});

toggleKey.addEventListener("click", (event: MouseEvent): void => {
  const visible: boolean = apiKeyInput.type === "text";
  apiKeyInput.type = visible ? "password" : "text";
  (event.currentTarget as HTMLButtonElement).textContent = t(visible ? "options.show" : "options.hide");
});

byId<HTMLButtonElement>("saveKey").addEventListener("click", async (): Promise<void> => {
  await saveKey();
  setStatus(keyStatus, t(apiKeyInput.value.trim() === "" ? "options.keyRemoved" : "options.saved"), "ok");
});

loadModelsButton.addEventListener("click", (): void => {
  void loadModels();
});

byId<HTMLButtonElement>("deleteKey").addEventListener("click", async (): Promise<void> => {
  apiKeyInput.value = "";
  await saveKey();
  setStatus(keyStatus, t("options.keyDeleted"), "ok");
});

modelSelect.addEventListener("change", async (): Promise<void> => {
  const provider: ProviderId = currentProvider();
  settings.models = { ...settings.models, [provider]: modelSelect.value };
  await saveSettings({ models: settings.models });
  setStatus(modelStatus, t("options.usingModel", { model: modelSelect.value }), "ok");
});

languageSelect.addEventListener("change", async (): Promise<void> => {
  await saveSettings({ language: languageSelect.value as TargetLanguage });
  setStatus(prefStatus, t("options.saved"), "ok");
});

lengthSelect.addEventListener("change", async (): Promise<void> => {
  await saveSettings({ length: lengthSelect.value as SummaryLength });
  setStatus(prefStatus, t("options.saved"), "ok");
});

uiLanguageSelect.addEventListener("change", async (): Promise<void> => {
  const language: UiLanguage = isUiLanguage(uiLanguageSelect.value) ? uiLanguageSelect.value : "en";
  settings.uiLanguage = language;
  await saveSettings({ uiLanguage: language });
  translatePage();
  setStatus(uiStatus, t("options.saved"), "ok");
});

const usageRows: HTMLTableSectionElement = byId<HTMLTableSectionElement>("usageRows");
const usageSince: HTMLSpanElement = byId<HTMLSpanElement>("usageSince");
const usageStatus: HTMLParagraphElement = byId<HTMLParagraphElement>("usageStatus");
let usageTotals: UsageTotals | null = null;

function usageRow(label: string, usage: TokenUsage, className?: string): HTMLTableRowElement {
  const row: HTMLTableRowElement = document.createElement("tr");
  if (className !== undefined) {
    row.className = className;
  }
  const number: Intl.NumberFormat = new Intl.NumberFormat(uiLocale());
  for (const [text, numeric] of [[label, false], [number.format(usage.input), true], [number.format(usage.output), true]] as const) {
    const cell: HTMLTableCellElement = document.createElement("td");
    cell.textContent = text;
    if (numeric) {
      cell.className = "num";
    }
    row.append(cell);
  }
  return row;
}

/** Table with exact numbers per provider and the overall total. */
function renderUsage(): void {
  if (usageTotals === null) {
    return;
  }
  const totals: UsageTotals = usageTotals;
  usageRows.replaceChildren(
    ...PROVIDERS.map((id: ProviderId): HTMLTableRowElement => usageRow(PROVIDER_INFO[id].label, totals.byProvider[id])),
    usageRow(t("options.usageTotal"), sumTotals(totals), "total"),
  );
  usageSince.textContent = t("options.usageSince", { date: new Date(totals.since).toLocaleDateString(uiLocale()) });
}

byId<HTMLButtonElement>("resetUsage").addEventListener("click", async (): Promise<void> => {
  if (window.confirm(t("options.usageConfirm"))) {
    await resetUsageTotals();
    setStatus(usageStatus, t("options.usageCleared"), "ok");
  }
});

browser.storage.onChanged.addListener((changes: Record<string, { newValue?: unknown }>, area: string): void => {
  if (area === "local" && USAGE_KEY in changes) {
    usageTotals = normalizeUsageTotals(changes[USAGE_KEY].newValue);
    renderUsage();
  }
});

void init().then(async (): Promise<void> => {
  usageTotals = await loadUsageTotals();
  renderUsage();
});
