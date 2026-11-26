import { SimulatorView } from "./View";

export const dynamic = "force-dynamic";
export const metadata = { title: "Mobile simulator" };

export default async function JourneyPage({ searchParams }: { searchParams: Promise<{ m?: string; type?: string }> }) {
  const { m, type } = await searchParams;
  return <SimulatorView m={m} type={type} base="/owner/simulator/journey" />;
}
