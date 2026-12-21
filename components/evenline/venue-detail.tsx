"use client";

import { ArrowRight, BookOpen, Coffee, Expand, MapPin, Navigation, ThumbsUp, TramFront, Utensils } from "lucide-react";
import { useState } from "react";
import { AppLink } from "@/components/event/app-navigation";
import { googleMapsUrl } from "@/lib/google-maps";
import { isManshaVenue, manshaMenuPath } from "@/lib/mansha-navigation";
import type { MapConfiguration } from "@/lib/map-configuration";
import { fa } from "@/lib/types";
import { cuisineLabels, hasVenueCoordinates } from "@/lib/venue-catalog";
import { venueCuisine, VENUE_AMENITIES } from "@/lib/venue-filters";
import type { VenueProfile } from "@/lib/venue-profile";
import { copy, venueFilterCopy as labels } from "@/locales/fa";
import { MapAttribution, MapPreview } from "./map-preview";
import { PhotoViewer } from "./photo-viewer";
import { PlaceReviews } from "./venue-community";
import { SavePlace } from "@/components/date-night/venue-lists";
import { VenueFavorite } from "./venue-favorite";
import styles from "./venue-detail.module.css";

export function VenueDetail({ venue, fromMap, configuration }: {
  venue: VenueProfile;
  fromMap: boolean;
  configuration: MapConfiguration;
}) {
  const mapHref = `/map?layer=places&venue=${encodeURIComponent(venue.id)}`;
  const located = hasVenueCoordinates(venue);
  const amenities = VENUE_AMENITIES.filter(amenity => venue.tags?.includes(amenity));
  const cuisine = venueCuisine(venue);
  const tags = venue.tags?.filter(tag => !amenities.some(key => key === tag)) ?? [];
  const price = venue.priceLevel ? labels.priceLevels[venue.priceLevel - 1] : undefined;
  const rating = venue.reviewRating;
  const internalMenu = isManshaVenue(venue.name);
  const [selected, select] = useState<string>();
  const [failed, setFailed] = useState<string[]>([]);
  const originals = (venue.photos ?? []).filter(url => !failed.includes(url));
  const photos = originals.length ? originals : venue.image && !failed.includes(venue.image) ? [venue.image] : [];
  const hero = photos[0];
  const title = (url: string) => `عکس ${fa(photos.indexOf(url) + 1)} از ${venue.name}`;
  const Icon = venue.kinds.includes("cafe") ? Coffee : Utensils;

  return <main className="el-detail" dir="rtl">
    <article className={`el-detail-content ${styles.content}`} aria-labelledby="venue-title">
      <div className={styles.gallery}>
        {hero && <button type="button" className={styles.hero} onClick={() => select(hero)}>
          {/* The importer restricts photos to the public venue-photo collection. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={hero} alt={title(hero)} width={800} height={480}
            decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(items => [...items, hero])} />
          <Expand size={18} aria-hidden="true" />
        </button>}
        <AppLink href={fromMap ? mapHref : "/cafes"} className={styles.back} aria-label={copy.back}><ArrowRight size={20} /></AppLink>
        <VenueFavorite venue={venue} />
        <span className={styles.symbol} aria-hidden="true"><Icon size={29} /></span>
      </div>
      <header className={styles.identity}>
        <h1 id="venue-title"><bdi>{venue.name}</bdi></h1>
        {venue.address && <p className={styles.location}><bdi>{venue.address}</bdi></p>}
        <div className={styles.kinds}>{venue.kinds.map(kind => <span key={kind}>{kind === "cafe" ? copy.cafe : copy.restaurant}</span>)}{cuisine && <span>{cuisineLabels[cuisine]}</span>}</div>
        {venue.averagePrice && <strong>میانگین هر نفر {fa(venue.averagePrice)} تومان</strong>}
        {(rating || price) && <div className={styles.summary}>
          {rating && <span><ThumbsUp size={16} aria-hidden="true"/>{copy.venueRatingSummary(`${fa(rating.likedPercent)}٪`, fa(rating.reviewCount))}</span>}
          {price && <span>{labels.priceLevel} · {price}</span>}
        </div>}
      </header>
      <SavePlace id={venue.id} />
      {(internalMenu || venue.menuUrl) && <div className={styles.menu}>
        {internalMenu
          ? <AppLink href={manshaMenuPath} className="el-button el-button-primary"><BookOpen size={18} />{labels.menuOrder}</AppLink>
          : <a href={venue.menuUrl} className="el-button el-button-primary" target="_blank" rel="noopener noreferrer"><BookOpen size={18} />{labels.menuView}</a>}
      </div>}
      {photos.length > 1 && <section className="el-detail-section">
        <h2>{labels.photos} <small>{fa(photos.length)}</small></h2>
        <div className={styles.thumbs}>
          {photos.map(url => <button type="button" key={url} aria-label={title(url)} onClick={() => select(url)}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer"
              onError={() => setFailed(items => [...items, url])} />
          </button>)}
        </div>
      </section>}
      {selected && <PhotoViewer src={selected} alt={title(selected)} onClose={() => select(undefined)} />}
      {(amenities.length > 0 || tags.length > 0) && <section className="el-detail-section">
        <h2>{labels.features}</h2>
        <ul className="el-venue-features">
          {amenities.map(amenity => <li key={amenity}>{labels.amenities[amenity]}</li>)}
          {tags.map(tag => <li key={tag}>{tag}</li>)}
        </ul>
      </section>}
      {(venue.metro || located) && <section className="el-detail-section el-detail-location">
        <h2>{labels.access}</h2>
        {venue.metro && <div className={styles.metro}>
          <TramFront size={19}/><div><span>{labels.nearestStation}</span><strong>{venue.metro.name}</strong>
          {venue.metro.lines.length > 0 && <small>خط {venue.metro.lines.map(line => fa(line)).join(" و ")}</small>}</div>
        </div>}
        {located && <>
          <div className="el-venue-map"><MapPreview lat={venue.lat} lng={venue.lng} configuration={configuration} /></div>
          <MapAttribution configuration={configuration} />
          <div className={styles.actions}>
            <AppLink className="el-button el-button-secondary" href={mapHref}><MapPin size={18} />{copy.venueShowOnMap}</AppLink>
            <a className={styles.directions} href={googleMapsUrl(venue.lat, venue.lng)} target="_blank" rel="noopener noreferrer"><Navigation size={17} />{labels.directions}</a>
          </div>
        </>}
      </section>}
      <PlaceReviews id={venue.id} />
    </article>
  </main>;
}
