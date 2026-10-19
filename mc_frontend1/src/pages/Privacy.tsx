import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";

export default function Privacy() {
  return (
    <div className="min-h-screen bg-secondary">
      <Header />
      <main className="pt-32 pb-16 container mx-auto px-4">
        <h1 className="text-3xl font-bold mb-6">Privacy Policy</h1>
        <div className="prose max-w-none text-muted-foreground">
          <p>
            Welcome to MobileCare's Privacy Policy. We respect your privacy and
            are committed to protecting your personal data.
          </p>
          <p className="mt-4">
            This page is currently under construction. Please check back later
            for the full privacy policy details.
          </p>
        </div>
      </main>
      <Footer />
    </div>
  );
}
