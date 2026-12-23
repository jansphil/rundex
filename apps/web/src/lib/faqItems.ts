import { useI18n } from "../i18n";

/**
 * FAQ items for the welcome page — localized via the i18n dictionaries.
 * Grouped into two labeled clusters of at most four questions each
 * (critique F15): "Joining" (free / sign up / pace) and "Stamps & prizes".
 */
export function useFaqGroups() {
  const { t } = useI18n();
  const item = (n: number) => ({ question: t(`faq.item${n}Question`), answer: t(`faq.item${n}Answer`) });
  return [
    { label: t("faq.groupJoining"), items: [item(1), item(2), item(4)] },
    { label: t("faq.groupStamps"), items: [item(3), item(5), item(6)] },
  ];
}
