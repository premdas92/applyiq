import { Button } from "@/components/ui/button";
import { Sparkles } from "lucide-react";

export default function Home() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6">
      <h1 className="text-5xl font-bold">
        Apply<span className="text-primary">IQ</span>
      </h1>

      <p className="text-muted-foreground">
        Apply smarter. Stand out.
      </p>

      <Button>
        <Sparkles size={18} />
        Analyze a Job
      </Button>
    </main>
  );
}