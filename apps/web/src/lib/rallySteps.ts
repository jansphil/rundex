import { useI18n } from "../i18n";

/** Rally steps for the "How it works" section — localized via the i18n dictionaries. */
export function useRallySteps() {
  const { t } = useI18n();
  return [
    { title: t("rallySteps.step1Title"), description: t("rallySteps.step1Description") },
    { title: t("rallySteps.step2Title"), description: t("rallySteps.step2Description") },
    { title: t("rallySteps.step3Title"), description: t("rallySteps.step3Description") },
  ] as const;
}
