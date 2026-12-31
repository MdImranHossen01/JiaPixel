import ServiceWizard from "../../../dashboard/components/ServiceWizard";

export default function CreateServicePage() {
  return (
    <div className="space-y-6">
      <div className="min-w-0">
        <h1 className="text-lg sm:text-2xl md:text-3xl font-bold text-foreground whitespace-nowrap truncate">Create New Service</h1>
      </div>

      <ServiceWizard/>
    </div>
  );
}