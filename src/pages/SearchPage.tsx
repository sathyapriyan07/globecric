import { GlobalSearch } from '../components/home/GlobalSearch';

export function SearchPage() {
  return (
    <main className="mx-auto max-w-7xl px-4 pb-12 pt-8 sm:px-6 sm:pt-12">
      <header className="mb-6">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">Search the archive</h1>
      </header>
      <GlobalSearch standalone />
    </main>
  );
}
