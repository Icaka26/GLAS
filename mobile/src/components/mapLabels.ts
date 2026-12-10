export const categoryLabels: Record<string, string> = {
  electricity: "Електричество",
  water: "ВиК",
  municipal: "Общинска инфраструктура",
  unknown: "Неопределена категория",
};

export const statusLabels: Record<string, string> = {
  Draft: "Чернова",
  "AI Analyzed": "Подаден",
  Dispatched: "Изпратен",
  Acknowledged: "Получен от институцията",
  Resolved: "Решен",
  "Test Delivered": "Тестово писмо изпратено",
  Failed: "Не е изпратен",
};

export const severityLabels: Record<string, string> = {
  low: "Ниска",
  medium: "Средна",
  high: "Висока",
  critical: "Критична",
  unknown: "Неопределена",
};
