"use client";

import { ChevronDown, MapPin } from "lucide-react";
import { cuisineLabels, type Cuisine } from "@/lib/venue-catalog";
import { digits, fa } from "@/lib/types";
import { countVenueFilters, INITIAL_VENUE_FILTERS, VENUE_AMENITIES, VENUE_AREAS, type VenueFilterState } from "@/lib/venue-filters";
import { copy, venueFilterCopy as labels } from "@/locales/fa";
import { Button } from "./primitives";
import { VuesaxIcon } from "./vuesax-icon";
import styles from "./venue-filters.module.css";

type VenueFiltersProps = {
  id?: string;
  filters: VenueFilterState;
  onChange: (filters: VenueFilterState) => void;
  facetsOnly?: boolean;
  canSortByDistance?: boolean;
  onApply?: () => void;
};

export function VenueAreaSelect({ filters, onChange }: Pick<VenueFiltersProps, "filters" | "onChange">) {
  return <label className={styles.area}>
    <MapPin size={17} aria-hidden="true" />
    <select aria-label={labels.area} value={filters.area}
      onChange={event => onChange({ ...filters, area: event.target.value as VenueFilterState["area"] })}>
      <option value="">{labels.allAreas}</option>
      {Object.keys(VENUE_AREAS).map(area => <option key={area} value={area}>{area}</option>)}
    </select>
    <ChevronDown size={14} aria-hidden="true" />
  </label>;
}

export function VenueFilters({ id, filters, onChange, facetsOnly = false, canSortByDistance = false, onApply }: VenueFiltersProps) {
  const reset = facetsOnly
    ? { ...INITIAL_VENUE_FILTERS, query: filters.query, sort: filters.sort }
    : INITIAL_VENUE_FILTERS;
  const activeCount = countVenueFilters(filters) - countVenueFilters(reset);
  return <form
    id={id}
    className={styles.form}
    aria-label={copy.venueFilters}
    dir="rtl"
    onSubmit={event => {
      event.preventDefault();
      onApply?.();
    }}
  >
    {!facetsOnly && <label className={`el-field ${styles.field}`}>
      {labels.search}
      <input
        type="search"
        placeholder={labels.searchPlaceholder}
        value={filters.query}
        onChange={event => onChange({ ...filters, query: event.target.value })}
      />
    </label>}

    {!facetsOnly && <VenueAreaSelect filters={filters} onChange={onChange} />}
    {!facetsOnly && canSortByDistance && <fieldset className={styles.amenities}>
      <legend>{labels.radius}</legend>
      <div className={styles.options}>
        {[0, 1, 2, 5].map(radiusKm => <button type="button" key={radiusKm} aria-pressed={filters.radiusKm === radiusKm}
          className={styles.option} onClick={() => onChange({ ...filters, radiusKm })}>
          {radiusKm ? `${fa(radiusKm)} ${copy.kilometers}` : labels.noRadius}
        </button>)}
      </div>
    </fieldset>}
    <div className={styles.selects}>
      <label className={`el-field ${styles.field}`}>
        {labels.kind}
        <span className="el-filter-select">
          <select value={filters.kind} onChange={event => onChange({ ...filters, cuisine: undefined, kind: event.target.value as VenueFilterState["kind"] })}>
            <option value="all">{labels.allKinds}</option>
            <option value="cafe">{copy.cafe}</option>
            <option value="restaurant">{copy.restaurant}</option>
          </select>
          <VuesaxIcon name="arrow-down" />
        </span>
      </label>
      <label className={`el-field ${styles.field}`}>
        {labels.priceLevel}
        <span className="el-filter-select">
          <select
            value={filters.priceLevel ?? ""}
            onChange={event => onChange({ ...filters, priceLevel: event.target.value === "" ? null : Number(event.target.value) })}
          >
            <option value="">{copy.anyPrice}</option>
            {labels.priceLevels.map((label, index) => <option key={label} value={index + 1}>{label}</option>)}
          </select>
          <VuesaxIcon name="arrow-down" />
        </span>
      </label>
      <label className={`el-field ${styles.field}`}>نوع غذا
        <select value={filters.cuisine ?? ""} onChange={event => onChange({ ...filters,
          kind: event.target.value ? "restaurant" : filters.kind, cuisine: (event.target.value || undefined) as Cuisine | undefined })}>
          <option value="">همه</option>
          {Object.entries(cuisineLabels).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
        </select>
      </label>
      <label className={`el-field ${styles.field}`}>سقف هر نفر (تومان)
        <input inputMode="numeric" placeholder="بدون محدودیت" value={filters.maxPrice ? fa(filters.maxPrice) : ""}
          onChange={event => {
            const amount = digits(event.target.value).replace(/[,٬]/g, "");
            if (/^\d{0,10}$/.test(amount)) onChange({ ...filters, maxPrice: Number(amount) || undefined });
          }} />
      </label>
    </div>

    <fieldset className={styles.amenities}>
      <legend>حداقل امتیاز هم‌قدم</legend>
      <div className={styles.options}>
        {[0, 3, 4, 5].map(value => <button type="button" key={value} aria-pressed={(filters.minScore ?? 0) === value}
          className={styles.option} onClick={() => onChange({ ...filters, minScore: value || undefined })}>
          {value ? `${fa(value)} ستاره` : labels.allRatings}
        </button>)}
      </div>
    </fieldset>
    <fieldset className={styles.amenities}>
      <legend>{labels.likedAtLeast}</legend>
      <div className={styles.options}>
        {[0, 50, 70, 90].map(value => <button type="button" key={value} aria-pressed={filters.minLikes === value}
          className={styles.option} onClick={() => onChange({ ...filters, minLikes: value })}>
          {value ? `${fa(value)}٪` : labels.allRatings}
        </button>)}
      </div>
    </fieldset>

    <fieldset className={styles.amenities}>
      <legend>{labels.features}</legend>
      <div className={styles.options}>
        <label className={styles.option}>
          <input type="checkbox" className="el-checkbox" checked={filters.savedOnly}
            onChange={event => onChange({ ...filters, savedOnly: event.target.checked })} />
          {labels.saved}
        </label>
        <label className={styles.option}>
          <input type="checkbox" className="el-checkbox" checked={filters.withMenu}
            onChange={event => onChange({ ...filters, withMenu: event.target.checked })} />
          {labels.withMenu}
        </label>
        {VENUE_AMENITIES.map(amenity => <label key={amenity} className={styles.option}>
          <input
            className="el-checkbox"
            type="checkbox"
            value={amenity}
            checked={filters.amenities.includes(amenity)}
            onChange={event => onChange({
              ...filters,
              amenities: event.target.checked
                ? [...filters.amenities, amenity]
                : filters.amenities.filter(selected => selected !== amenity),
            })}
          />
          {labels.amenities[amenity]}
        </label>)}
      </div>
    </fieldset>

    {!facetsOnly && <label className={`el-field ${styles.field}`}>
      {labels.sortLabel}
      <span className="el-filter-select">
        <select value={filters.sort} onChange={event => onChange({ ...filters, sort: event.target.value as VenueFilterState["sort"] })}>
          <option value="recommended">{labels.sort.recommended}</option>
          <option value="name">{labels.sort.name}</option>
          {(canSortByDistance || filters.sort === "distance") &&
            <option value="distance" disabled={!canSortByDistance}>{labels.sort.distance}</option>}
          <option value="score">{labels.sort.score}</option>
          <option value="price">{labels.sort.price}</option>
          <option value="expensive">{labels.sort.expensive}</option>
        </select>
        <VuesaxIcon name="arrow-down" />
      </span>
    </label>}

    <div className={styles.actions}>
      <button
        type="button"
        className="el-text-action"
        disabled={activeCount === 0}
        onClick={() => onChange(reset)}
      >{copy.reset}</button>
      {onApply && <Button type="submit" small>{labels.apply}</Button>}
    </div>
  </form>;
}
