import { SpaceBackground } from '@/components/SpaceBackground';

export default function HomePage() {
  return (
    <main className="relative h-dvh w-full overflow-hidden">
      <SpaceBackground />
      <header className="gd-panel absolute left-4 top-4 px-5 py-2">
        <h1 className="font-serif text-sm tracking-[0.4em] text-gold">GUILDIUM</h1>
      </header>
    </main>
  );
}
