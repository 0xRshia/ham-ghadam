"use client";
import { useEffect, useState } from "react";
import { useAppNavigate, AppLink } from "@/components/event/app-navigation";
import { useAuth } from "@/components/event/auth-context";
import { Header, LoadingState } from "@/components/evenline/primitives";
import { api, ClientError } from "@/lib/client";
import { invitationStorageKey, planChange } from "@/lib/date-plans";
import styles from "./date-night.module.css";

export function Invitation() {
  const { loading, user } = useAuth();
  const navigate = useAppNavigate();
  const [error, setError] = useState("");
  useEffect(() => {
    if (loading) return;
    let active = true;
    async function open() {
      const token = location.hash.slice(1) || sessionStorage.getItem(invitationStorageKey);
      if (!token || !/^[a-f0-9]{64}$/.test(token)) throw new Error("پیوند دعوت ناقص است. دوباره پیوند میزبان را باز کنید.");
      if (!user) {
        sessionStorage.setItem(invitationStorageKey, token);
        navigate("/login?next=%2Fdate-night%2Finvite", { replace: true });
        return;
      }
      const result = await api<{ id: string }>("/api/date-plans/join", { token });
      if (!active) return;
      sessionStorage.removeItem(invitationStorageKey);
      window.dispatchEvent(new Event(planChange));
      navigate(`/date-night/${result.id}`, { replace: true });
    }
    void open().catch(e => {
      if (!active) return;
      if (e instanceof ClientError && [404, 409].includes(e.status)) sessionStorage.removeItem(invitationStorageKey);
      setError(e instanceof Error && e.name !== "SecurityError" ? e.message : "برای ادامه، ذخیره‌سازی مرورگر را فعال کنید.");
    });
    return () => { active = false; };
  }, [loading, user, navigate]);
  return <main className={styles.narrow}><Header title="دعوت به قرار" back="/date-night" />
    {error ? <div className={styles.body}><p role="alert">{error}</p>
      <AppLink href="/date-night" className="el-button el-button-secondary">بازگشت به دیت نایت</AppLink></div> : <LoadingState />}
  </main>;
}
