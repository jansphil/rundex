import { useI18n } from "../i18n";

/** FAQ items for the welcome page — localized via the i18n dictionaries. */
export function useFaqItems() {
  const { t } = useI18n();
  return [
    { question: t("faq.item1Question"), answer: t("faq.item1Answer") },
    { question: t("faq.item2Question"), answer: t("faq.item2Answer") },
    { question: t("faq.item3Question"), answer: t("faq.item3Answer") },
    { question: t("faq.item4Question"), answer: t("faq.item4Answer") },
    { question: t("faq.item5Question"), answer: t("faq.item5Answer") },
    { question: t("faq.item6Question"), answer: t("faq.item6Answer") },
  ] as const;
}
