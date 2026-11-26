"use client";
import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Dumbbell, Monitor, User, UserCog } from "lucide-react";
import Dropdown from "@/components/Dropdown";
import type { Person } from "./data";

const ICON = { pt: Dumbbell, member: User, client: Monitor, trainer: UserCog };

/** Searchable list of everyone; picking a person shows their phone. */
export default function PersonPicker({ people, value }: { people: Person[]; value: number }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className={pending ? "is-busy" : undefined} style={{ opacity: pending ? 0.6 : 1 }}>
      <Dropdown size="md" block searchable label="Person" value={String(value)}
        onChange={(v) => start(() => router.push(`/phone?u=${v}`, { scroll: false }))}
        options={people.map((p) => { const Icon = ICON[p.kind]; return { value: String(p.userId), label: p.name, hint: p.hint, icon: <Icon size={16} /> }; })} />
    </div>
  );
}
