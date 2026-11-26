import FeesView from "@/app/member/_shared/FeesView";

export const metadata = { title: "Fees" };

export default async function Fees({ searchParams }: { searchParams: Promise<{ pay?: string }> }) {
  const { pay } = await searchParams;
  return <FeesView role="client" autoPay={pay === "1"} />;
}
