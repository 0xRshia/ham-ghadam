"use client";
import { useEffect, type ReactNode } from "react";
import { authHref } from "@/lib/auth-navigation";
import { LoadingState } from "@/components/evenline/primitives";
import { useAuth } from "./auth-context";
import { useAppNavigate } from "./app-navigation";

export function SignedIn({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  const navigate = useAppNavigate();
  useEffect(() => {
    if (!loading && !user) navigate(authHref("/login", location.pathname + location.search, null), { replace: true });
  }, [loading, user, navigate]);
  if (loading || !user) return <LoadingState />;
  return <div key={user.id}>{children}</div>;
}
