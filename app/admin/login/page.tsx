import LoginForm from "@/components/event/login-form";

export default async function AdminLogin({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  return <LoginForm admin operations={(await searchParams).next === "/fast/ops"} />;
}
