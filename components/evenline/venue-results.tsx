"use client";

import { useState } from "react";
import { ChevronLeft, Coffee, MapPin, Star, ThumbsUp, Utensils } from "lucide-react";
import { AppLink } from "@/components/event/app-navigation";
import { isManshaVenue, manshaMenuPath } from "@/lib/mansha-navigation";
import { formatVenueDistance, getVenueDistanceKm, hasVenueCoordinates, type Venue, type VenuePosition } from "@/lib/venue-catalog";
import { VENUE_AMENITIES } from "@/lib/venue-filters";
import { fa } from "@/lib/types";
import { copy, venueFilterCopy } from "@/locales/fa";
import { VenueFavorite } from "./venue-favorite";
import styles from "./venue-browser.module.css";

const pageSize = 24;

function VenueThumbnail({ venue }: { venue: Venue }) {
  const Icon = venue.kinds.includes("cafe") ? Coffee : Utensils;
  return <>
    <Icon size={23} aria-hidden="true" />
    {/* Catalog media URLs are allowlisted by the importer. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {venue.image && <img src={venue.image} alt="" width={400} height={300} loading="lazy" decoding="async"
      referrerPolicy="no-referrer" onError={event => { event.currentTarget.hidden = true; }} />}
  </>;
}

type ShowVenueOnMap = (venue: Venue & VenuePosition) => void;

function VenueRating({ venue }: { venue: Venue }) {
  if (venue.score && venue.votes) return <span className="el-venue-rating" aria-label={`امتیاز ${fa(venue.score)} از ۵`}>
    <Star size={14} fill="currentColor" /><strong>{fa(venue.score)}</strong><small>({fa(venue.votes)})</small>
  </span>;
  const rating = venue.reviewRating;
  if (!rating) return null;
  const percent = `${fa(rating.likedPercent)}٪`;
  const description = copy.venueRatingSummary(percent, fa(rating.reviewCount));
  return <span className="el-venue-rating" title={description}>
    <span className="el-sr-only">{description}</span>
    <ThumbsUp size={13} aria-hidden="true" />
    <strong aria-hidden="true">{percent}</strong>
    <small aria-hidden="true">({fa(rating.reviewCount)})</small>
  </span>;
}

function VenueCard({ venue, selected, distance, onShowOnMap, featured = false }: {
  venue: Venue;
  selected: boolean;
  distance: number | null;
  onShowOnMap?: ShowVenueOnMap;
  featured?: boolean;
}) {
  const id = encodeURIComponent(venue.id);
  const href = `/cafes/${id}${onShowOnMap ? "?from=map" : ""}`;
  const amenities = VENUE_AMENITIES.filter(amenity => venue.tags?.includes(amenity));
  const limit = featured ? 1 : 3;
  const address = <><MapPin size={13} aria-hidden="true" /><span><bdi>{venue.address || copy.venueShowOnMap}</bdi></span></>;
  const locationProps = {
    className: "el-location",
    title: venue.address || copy.venueShowOnMap,
    "aria-label": `${copy.venueShowOnMap}، ${venue.name}`,
  };
  let location;
  if (hasVenueCoordinates(venue)) {
    location = onShowOnMap
      ? <button {...locationProps} type="button" onClick={() => onShowOnMap(venue)}>{address}</button>
      : <AppLink {...locationProps} href={`/map?layer=places&venue=${id}`}>{address}</AppLink>;
  } else if (venue.address) {
    location = <span className="el-location" title={venue.address}>{address}</span>;
  }
  return <li data-venue-id={venue.id} className={selected ? "el-map-selected" : undefined}>
    <article className={`el-event-list el-venue-card ${onShowOnMap ? styles.compact : styles.card}`}>
      <AppLink className="el-event-image el-venue-thumbnail" href={href} tabIndex={-1}>
        <span className="el-sr-only">{venue.name}</span>
        <VenueThumbnail venue={venue} />
        <VenueRating venue={venue} />
      </AppLink>
      <VenueFavorite venue={venue} />
      <div className="el-event-copy">
        <h3><AppLink href={href}><bdi>{venue.name}</bdi></AppLink></h3>
        <div className="el-venue-meta">
          <span>{venue.kinds.map(kind => kind === "cafe" ? copy.cafe : copy.restaurant).join("، ")}</span>
          {venue.averagePrice && <span>{fa(venue.averagePrice)} تومان برای هر نفر</span>}
          {venue.priceLevel && <span>{venueFilterCopy.priceLevels[venue.priceLevel - 1]}</span>}
          {distance !== null && <span className="el-venue-distance">{formatVenueDistance(distance)}</span>}
          {isManshaVenue(venue.name)
            ? <AppLink href={manshaMenuPath}>{copy.venueMenu}</AppLink>
            : venue.menuUrl && <a href={venue.menuUrl} target="_blank" rel="noopener noreferrer">{copy.venueMenu}</a>}
        </div>
        <div className="el-event-bottom">
          {location}
          {!featured && !selected && <AppLink className={styles.details} href={href}>{copy.venueDetails}<ChevronLeft size={14} aria-hidden="true" /></AppLink>}
        </div>
      </div>
      {amenities.length > 0 && <ul className="el-venue-features" aria-label={venueFilterCopy.features}>
        {amenities.slice(0, limit).map(amenity => <li key={amenity}>{venueFilterCopy.amenities[amenity]}</li>)}
        {amenities.length > limit && <li className="el-venue-more-features"><bdi>+{fa(amenities.length - limit)}</bdi></li>}
      </ul>}
      {selected && <AppLink className={`el-button el-button-primary ${styles.showSelected}`} href={href}>{copy.venueDetails}</AppLink>}
    </article>
  </li>;
}

export function VenueHighlights({ venues, title = venueFilterCopy.highlights, href }: { venues: Venue[]; title?: string; href?: string }) {
  return <section aria-labelledby="popular-venues">
    <div className={styles.heading}>
      <h2 id="popular-venues">{title}</h2>
      {href ? <AppLink href={href}>{copy.all}<ChevronLeft size={15} /></AppLink> : <a href="#venue-results">{copy.all}<ChevronLeft size={15} aria-hidden="true" /></a>}
    </div>
    <ul className={`el-carousel ${styles.rail}`}>
      {venues.map(venue => <VenueCard key={venue.id} venue={venue} selected={false} distance={null} featured />)}
    </ul>
  </section>;
}

export function VenueResults({ venues, selected, origin, onShowOnMap, grid = false }: {
  venues: Venue[];
  selected?: string | null;
  origin?: VenuePosition | null;
  onShowOnMap?: ShowVenueOnMap;
  grid?: boolean;
}) {
  const [limit, setLimit] = useState(pageSize);
  const activeVenue = selected ? venues.find(venue => venue.id === selected) : undefined;
  const visible = activeVenue
    ? [activeVenue, ...venues.filter(venue => venue.id !== selected).slice(0, limit - 1)]
    : venues.slice(0, limit);

  return <>
    <ul className={`el-venue-results ${grid ? styles.grid : ""}`}>
      {visible.map(venue => <VenueCard key={venue.id} venue={venue} selected={selected === venue.id}
        distance={getVenueDistanceKm(venue, origin)} onShowOnMap={onShowOnMap} />)}
    </ul>
    {venues.length > limit && <button type="button" className="el-text-action el-venue-more" onClick={() => setLimit(value => value + pageSize)}>{copy.venueShowMore}</button>}
  </>;
}
