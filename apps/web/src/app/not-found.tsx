import Link from "next/link";
import { Mascot } from "@/components/Mascot";
import { CompanionName } from "@/components/companions/CompanionName";

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-lg flex-col items-center px-4 py-24 text-center">
      <Mascot size={130} mood="thinking" float />
      <h1 className="mt-6 font-display text-5xl font-bold text-gradient">404</h1>
      <p className="mt-3 text-lg text-white/65">
        Même <CompanionName />, qui a pourtant l&apos;œil, ne trouve pas cette page. 🔦
      </p>
      <Link href="/" className="btn-primary mt-8">
        Retour à l&apos;accueil
      </Link>
    </div>
  );
}
