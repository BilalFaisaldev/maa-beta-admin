import AdminPortal from "@/components/AdminPortal";

export const dynamic = "force-dynamic";

export default function AdminPortalHomePage() {
  const customerSiteUrl =
    process.env.NEXT_PUBLIC_KITCHEN_URL || "http://localhost:3000";

  return <AdminPortal customerSiteUrl={customerSiteUrl} />;
}
