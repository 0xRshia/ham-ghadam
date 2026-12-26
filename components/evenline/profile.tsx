"use client";

import {
  Bell, CalendarHeart, ChevronLeft, CircleHelp, Gift, Heart, LogOut, MapPin, Pencil,
  Settings, Ticket, UserRound, Users, Wallet, X, type LucideIcon,
} from "lucide-react";
import { useAuth } from "@/components/event/auth-context";
import { AppLink } from "@/components/event/app-navigation";
import { useFollowRefresh } from "@/hooks/use-follow-state";
import { useResource } from "@/hooks/use-resource";
import type { Profile } from "@/lib/community-types";
import { fa, faDigits, type User } from "@/lib/types";
import { copy } from "@/locales/fa";
import { walletCopy } from "@/locales/wallet-fa";
import { Avatar } from "./avatar";
import { ProfileSections } from "./community";
import { DestinationLink, ErrorState, LoadingState, useFavorites } from "./primitives";
import { TicketList } from "./ticket-list";
import styles from "./profile.module.css";

type Account = {
  user: User;
  profile: Profile;
  counts: { following: number };
  wallet: { balance: number };
};

export function ProfilePage() {
  const { user, loading } = useAuth();
  return <main className={`el-account-page ${styles.profile}`}>
    <header className={styles.header}>
      <h1>{copy.myAccount}</h1>
      <AppLink className={styles.circle} href="/settings" aria-label={copy.settings}><Settings size={19} /></AppLink>
      <DestinationLink className={styles.circle} href="/" aria-label={copy.close}><X size={20} /></DestinationLink>
    </header>
    {loading ? <LoadingState /> : user ? <MemberProfile key={user.id} /> : <AccountOverview />}
  </main>;
}

function MemberProfile() {
  const account = useResource<Account>("/api/profile");
  useFollowRefresh(account.reload);
  const favorites = useFavorites();
  if (account.loading) return <LoadingState />;
  if (!account.data) return <ErrorState message={account.error} retry={account.reload} />;
  return <>
    <AccountOverview account={account.data} favoriteCount={favorites.loading || favorites.error ? undefined : favorites.ids.length} />
    <TicketList embedded />
    <ProfileSections profile={account.data.profile} user={account.data.user} favorites={favorites} />
  </>;
}

function AccountRow({ icon: Icon, href, label, detail }: {
  icon: LucideIcon; href: string; label: string; detail?: string;
}) {
  return <DestinationLink className={styles.row} href={href}>
    <span><Icon size={18} aria-hidden="true" /></span>
    <strong>{label}</strong>
    {detail && <small>{detail}</small>}
    <ChevronLeft size={16} aria-hidden="true" />
  </DestinationLink>;
}

function AccountOverview({ account, favoriteCount }: { account?: Account; favoriteCount?: number }) {
  const { logout, loggingOut } = useAuth();
  return <div className={styles.overview}>
    <div className={`el-profile-identity ${styles.identity}`}>
      {account ? <>
        <Avatar name={account.user.name} src={account.profile.avatar_url} />
        <div><h2>{account.user.name || copy.profile}</h2><bdi dir="ltr">{faDigits(account.user.phone)}</bdi></div>
        <AppLink href="/account/edit" className={styles.circle} aria-label={copy.editProfile}><Pencil size={17} /></AppLink>
      </> : <>
        <span className="el-avatar"><UserRound size={28} aria-hidden="true" /></span>
        <div><h2>{copy.guest}</h2><p>{copy.guestProfileHint}</p></div>
      </>}
    </div>
    <div className={styles.actions}>
      {account
        ? <a href="/game"><Gift size={20} aria-hidden="true" />{copy.playFandogh}</a>
        : <AppLink href="/login?next=%2Faccount"><UserRound size={19} aria-hidden="true" />{copy.login}</AppLink>}
      <DestinationLink href="/?page=plans"><CalendarHeart size={18} aria-hidden="true" />{copy.myPlans}</DestinationLink>
    </div>
    <div className={styles.menu}>
      <AccountRow icon={Ticket} label={copy.myOrders} href="/reservations" />
      <AccountRow icon={Heart} label={copy.savedItems} href={account ? "/favorites" : "/?group=hearts"} detail={favoriteCount === undefined ? undefined : fa(favoriteCount)} />
      <AccountRow icon={Wallet} label={walletCopy.title} href="/wallet"
        detail={account && `${fa(account.wallet.balance)} ${walletCopy.credits}`} />
      {account
        ? <AccountRow icon={Users} label={copy.following} href="/following" detail={fa(account.counts.following)} />
        : <AccountRow icon={Gift} label={copy.playFandogh} href="/game" />}
      {account && <AccountRow icon={Pencil} label={copy.personalInfo} href="/account/edit" />}
      <AccountRow icon={MapPin} label={copy.myCity} href={account ? "/account/details" : "/?page=cities"} detail={account?.profile.city} />
      <AccountRow icon={Bell} label={copy.notifications} href="/notifications" />
      <AccountRow icon={CircleHelp} label={copy.support} href="/faq" />
    </div>
    {account && <button className={styles.logout} disabled={loggingOut} type="button" onClick={() => void logout()}>
      <LogOut size={17} aria-hidden="true" />{copy.logout}
    </button>}
  </div>;
}
