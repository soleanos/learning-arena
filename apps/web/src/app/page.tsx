import { ArrowRight, Bot, Code2, Gamepad2, Layers, Sparkles, Target, Trophy } from "lucide-react";
import Link from "next/link";
import { OnboardingChat } from "@/components/chat/OnboardingChat";
import { RecentCourses } from "@/components/course/RecentCourses";
import { QuickPlay } from "@/components/home/QuickPlay";
import { Mascot } from "@/components/Mascot";
import { CompanionName } from "@/components/companions/CompanionName";
import { getConfig } from "@/lib/server-config";

const FEATURES = [
  { icon: Layers, title: "Leçons en diapositives", text: "Des contenus courts et visuels, avec des analogies qui marquent les esprits.", color: "from-sky-500 to-indigo-500" },
  { icon: Target, title: "Quiz vérifiés", text: "Chaque question est relue par une seconde IA examinatrice avant d'être publiée.", color: "from-amber-400 to-orange-500" },
  { icon: Code2, title: "Laboratoire de code", text: "Un éditeur façon VS Code, des tests exécutés dans le navigateur et une revue par l'IA.", color: "from-emerald-500 to-teal-500", desktop: true },
  { icon: Gamepad2, title: "Sept mini-jeux", text: "Memory, vrai ou faux, grand tri, mot mystère, chasse à l'erreur, textes à trous…", color: "from-fuchsia-500 to-pink-500" },
  { icon: Bot, title: "Tuteur disponible", text: "Votre compagnon répond à vos questions à tout moment, sans jamais donner la réponse toute faite.", color: "from-violet-500 to-purple-600" },
  { icon: Trophy, title: "Progression visible", text: "XP, niveaux, séries, badges, certificat : chaque effort est reconnu.", color: "from-rose-500 to-red-500" },
];

export default async function HomePage() {
  const { features, brandName } = await getConfig();
  const playground = [
    features.reviewDojo && { href: "/review", emoji: "🔎", title: "Dojo de revue de code", text: "Repérez les pièges de merge requests réalistes et comparez votre revue à celle d'un expert.", accent: "from-violet-500/25" },
    features.scenarios && { href: "/scenarios", emoji: "🎭", title: "Mises en situation", text: "BA, lead dev ou développeur·se : décidez, dialoguez, assumez les conséquences.", accent: "from-emerald-500/25" },
    features.arena && { href: "/arena", emoji: "⚔️", title: "L'Arène", text: "Défi du jour, salles en direct, Trônes à conquérir et Table du Savoir.", accent: "from-amber-500/25" },
    features.cards && { href: "/cards", emoji: "🃏", title: "Cartes concepts", text: "Collectionnez les grands concepts du métier, échangez-les et affrontez l'IA.", accent: "from-sky-500/25" },
  ].filter(Boolean) as { href: string; emoji: string; title: string; text: string; accent: string }[];

  return (
    <div className="mx-auto max-w-6xl px-4 pb-24 sm:px-6">
      <section className="flex flex-col items-center pt-6 text-center sm:pt-16">
        <div className="relative">
          <Mascot size={132} float className="h-[84px] w-[84px] sm:h-[132px] sm:w-[132px]" />
          <span className="absolute -top-2 -right-28 hidden rotate-6 rounded-2xl rounded-bl-sm border border-white/10 bg-white/10 px-3 py-1.5 text-sm font-medium backdrop-blur sm:block">
            Bonjour, je suis <CompanionName /> 👋
          </span>
        </div>
        <span className="chip mt-4 border-violet-400/30 sm:mt-6 bg-violet-500/10 text-violet-200">
          <Sparkles size={13} /> Parcours sur mesure, générés en temps réel
        </span>
        <h1 className="mt-4 max-w-5xl font-display text-[2.15rem] leading-[1.05] font-bold tracking-tight text-balance sm:mt-5 sm:text-6xl md:text-7xl">
          Apprenez <span className="text-gradient">ce qui compte</span>.
          <br />
          Avec plaisir, et pour de bon.
        </h1>
        <p className="mt-4 max-w-2xl text-base text-white/60 sm:mt-5 sm:text-lg">Indiquez ce que vous souhaitez apprendre : {brandName} construit un parcours adapté à votre niveau, avec des leçons, des quiz, des jeux et des exercices pratiques.</p>
        <div className="mt-7 w-full max-w-3xl sm:mt-10">
          <OnboardingChat />
        </div>
      </section>

      <RecentCourses />

      <QuickPlay features={features} />

      {playground.length > 0 && (
        <section className="mt-24 hidden md:block">
          <h2 className="text-center font-display text-3xl font-bold sm:text-4xl">
            Entraînez-vous <span className="text-gradient">comme en conditions réelles</span>
          </h2>
          <p className="mx-auto mt-3 max-w-xl text-center text-white/55">Des formats inspirés du quotidien des équipes, pour s&apos;exercer seul·e ou se mesurer à ses collègues.</p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2">
            {playground.map((p) => (
              <Link key={p.href} href={p.href} className="glass group relative overflow-hidden p-6 transition hover:-translate-y-1 hover:border-white/20">
                <div className={`pointer-events-none absolute inset-0 bg-gradient-to-br ${p.accent} to-transparent opacity-70`} />
                <div className="relative flex items-start gap-4">
                  <span className="text-5xl">{p.emoji}</span>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-display text-xl font-bold">{p.title}</h3>
                    <p className="mt-1 text-sm text-white/65">{p.text}</p>
                  </div>
                  <ArrowRight size={20} className="mt-1 shrink-0 text-white/40 transition group-hover:translate-x-1 group-hover:text-white" />
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="mt-16 sm:mt-24">
        <h2 className="text-center font-display text-3xl font-bold sm:text-4xl">
          Tout pour <span className="text-gradient">vraiment retenir</span>
        </h2>
        <p className="mx-auto mt-3 max-w-xl text-center text-white/55">Les meilleures techniques des sciences cognitives, au service de votre progression.</p>
        <div className="mt-8 grid gap-3 sm:mt-10 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text, color, desktop }) => (
            <div key={title} className={`glass group flex items-start gap-4 p-5 transition hover:-translate-y-1 hover:border-white/20 sm:block sm:p-6 ${desktop ? "max-sm:order-last" : ""}`}>
              <span className={`on-accent grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-gradient-to-br ${color} shadow-lg transition group-hover:scale-110 group-hover:rotate-3 sm:h-12 sm:w-12`}>
                <Icon size={22} className="text-white" />
              </span>
              <div className="min-w-0">
                <h3 className="font-display text-lg font-bold sm:mt-4">{title}</h3>
                <p className="mt-1 text-sm text-white/60 sm:mt-1.5">{text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-14 grid gap-2 sm:mt-24 sm:gap-6 md:grid-cols-3">
        {[
          { n: "1", t: "Exprimez votre besoin",           d: "Votre compagnon vous pose deux ou trois questions pour cerner votre niveau et votre objectif." },
          { n: "2", t: "Recevez votre parcours", d: "Modules, leçons, jeux, quiz et examen final, générés sur mesure." },
                    { n: "3", t: "Progressez à votre rythme", d: "Gagnez de l'XP et des gemmes, faites évoluer votre compagnon et obtenez votre certificat." },
        ].map((s) => (
          <div key={s.n} className="relative p-6">
            <span className="font-display text-7xl font-bold text-white/5">{s.n}</span>
            <h3 className="-mt-8 font-display text-xl font-bold">{s.t}</h3>
            <p className="mt-2 text-white/55">{s.d}</p>
          </div>
        ))}
      </section>

      <footer className="mt-14 flex sm:mt-20 flex-wrap items-center justify-center gap-x-4 gap-y-2 border-t border-white/5 pt-8 text-sm text-white/35">
        <span>{brandName}</span>
        {features.publicApi && (
          <Link href="/developers" className="hover:text-white/70">
            API et intégrations
          </Link>
        )}
        {features.leaderboard && (
          <Link href="/leaderboard" className="hover:text-white/70">
            Classements
          </Link>
        )}
      </footer>
    </div>
  );
}
