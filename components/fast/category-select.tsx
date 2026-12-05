import type { EventCategory } from "@/lib/types";
import styles from "./fast.module.css";

export function FastCategorySelect({ label, value, categories, disabled, onChange }: {
  label: string;
  value: string;
  categories: EventCategory[];
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  return <label className={styles.field}>{label}
    <select value={value} disabled={disabled} onChange={event => onChange(event.target.value)}>
      {value && !categories.some(category => category.id === value) && <option value={value}>{value}</option>}
      {categories.map(category => <option key={category.id} value={category.id}>{category.label}</option>)}
    </select>
  </label>;
}
