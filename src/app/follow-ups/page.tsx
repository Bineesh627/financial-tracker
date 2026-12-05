import { redirect } from "next/navigation";

// merged into the single Leads & Clients page
export default function Page() {
  redirect("/crm?tab=followups");
}
