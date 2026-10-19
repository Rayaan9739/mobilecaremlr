import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";

export default function Terms() {
  return (
    <div className="min-h-screen bg-secondary">
      <Header />
      <main className="pt-32 pb-16 container mx-auto px-4">
        <h1 className="text-3xl font-bold mb-6">Terms of Service</h1>
        <div className="prose max-w-none text-muted-foreground">
          <p>
            Welcome to MobileCare. By using our website and services, you agree
            to comply with and be bound by the following terms and conditions.
          </p>
          <p className="mt-4">
            This page is currently under construction. Please check back later
            for the full terms of service.
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
