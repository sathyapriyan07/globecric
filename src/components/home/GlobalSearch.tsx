import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, CalendarDays, Search, Shield, Trophy, UserRound, X } from 'lucide-react';
import { PlayerAvatar } from '../PlayerAvatar';
import {
  useHomeGlobalSearch,
  type HomeGlobalSearchResult,
  type HomeSearchCategory,
} from '../../hooks/useHomeQueries';
import { sanitizeUrl } from '../../lib/constants';

const CATEGORIES: Array<{ key: HomeSearchCategory; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'players', label: 'Players' },
  { key: 'teams', label: 'Teams' },
  { key: 'matches', label: 'Matches' },
  { key: 'competitions', label: 'Competitions' },
];
const RECENT_SEARCH_KEY = 'globecric-recent-searches';

function categoryLabel(kind: HomeGlobalSearchResult['kind']): string {
  if (kind === 'player') return 'Player';
  if (kind === 'team') return 'Team';
  if (kind === 'competition') return 'Competition';
  if (kind === 'appearance') return 'Match appearance';
  return 'Match';
}

function ResultMark({ result }: { result: HomeGlobalSearchResult }) {
  const image = sanitizeUrl(result.imageUrl);
  if (result.kind === 'player') {
    return <PlayerAvatar name={result.title} imageUrl={image} size="sm" />;
  }
  if (image) {
    return (
      <div className="grid h-9 w-9 shrink-0 place-items-center overflow-hidden rounded-lg border border-border bg-muted/40">
        <img src={image} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-7 w-7 object-contain" />
      </div>
    );
  }
  const Icon = result.kind === 'team' ? Shield : result.kind === 'competition' ? Trophy : CalendarDays;
  return (
    <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg border border-border bg-muted/40 text-muted-foreground">
      <Icon aria-hidden="true" className="h-4 w-4" />
    </div>
  );
}

export function GlobalSearch({ standalone = false }: { standalone?: boolean }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const initialQuery = standalone ? searchParams.get('q') ?? '' : '';
  const [query, setQuery] = useState(initialQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(initialQuery);
  const [category, setCategory] = useState<HomeSearchCategory>('all');
  const [activeIndex, setActiveIndex] = useState(-1);
  const [isOpen, setIsOpen] = useState(standalone);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [historyError, setHistoryError] = useState('');
  const { data: results = [], isFetching, isError, error } = useHomeGlobalSearch(debouncedQuery, category);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query), 180);
    return () => window.clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(RECENT_SEARCH_KEY);
      if (!saved) return;
      const parsed: unknown = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.every((value) => typeof value === 'string')) {
        setRecentSearches(parsed.slice(0, 5));
      } else {
        setHistoryError('Recent searches could not be loaded.');
      }
    } catch {
      setHistoryError('Recent searches are unavailable in this browser.');
    }
  }, []);

  useEffect(() => {
    if (standalone) inputRef.current?.focus();
  }, [standalone]);

  useEffect(() => {
    const openSearch = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
      event.preventDefault();
      if (standalone) {
        inputRef.current?.focus();
      } else {
        navigate('/search');
      }
    };
    window.addEventListener('keydown', openSearch);
    return () => window.removeEventListener('keydown', openSearch);
  }, [navigate, standalone]);

  useEffect(() => {
    const closeOnOutsideClick = (event: MouseEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => document.removeEventListener('mousedown', closeOnOutsideClick);
  }, []);

  useEffect(() => setActiveIndex(-1), [debouncedQuery, category]);

  function rememberSearch(value: string) {
    const term = value.trim();
    if (term.length < 2) return;
    const next = [term, ...recentSearches.filter((item) => item.toLowerCase() !== term.toLowerCase())].slice(0, 5);
    setRecentSearches(next);
    try {
      window.localStorage.setItem(RECENT_SEARCH_KEY, JSON.stringify(next));
      setHistoryError('');
    } catch {
      setHistoryError('Recent searches could not be saved in this browser.');
    }
  }

  function selectResult(result: HomeGlobalSearchResult) {
    rememberSearch(query);
    setIsOpen(false);
    navigate(result.href);
  }

  function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (query.trim().length < 2) return;
    rememberSearch(query);
    if (standalone) {
      setSearchParams({ q: query.trim() });
    } else {
      navigate(`/search?q=${encodeURIComponent(query.trim())}`);
    }
    setIsOpen(true);
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      setIsOpen(false);
      return;
    }
    if (results.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setIsOpen(true);
      setActiveIndex((index) => (index + 1) % results.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setIsOpen(true);
      setActiveIndex((index) => (index <= 0 ? results.length - 1 : index - 1));
    } else if (event.key === 'Enter' && activeIndex >= 0) {
      event.preventDefault();
      selectResult(results[activeIndex]);
    }
  }

  function clearHistory() {
    setRecentSearches([]);
    try {
      window.localStorage.removeItem(RECENT_SEARCH_KEY);
      setHistoryError('');
    } catch {
      setHistoryError('Recent searches could not be cleared in this browser.');
    }
  }

  const showResultsPanel = standalone || isOpen;
  const isWaitingForDebounce = query.trim() !== debouncedQuery.trim();

  return (
    <section ref={rootRef} className={`relative w-full ${standalone ? 'mx-auto max-w-3xl' : ''}`}>
      {standalone && (
        <header className="mb-6">
          <p className="text-sm text-muted-foreground">Search players, teams, matches, and competitions</p>
        </header>
      )}
      <form onSubmit={handleSubmit}>
        {!standalone && (
          <label htmlFor="global-archive-search" className="mb-2 block text-sm font-medium text-foreground">
            Search the archive
          </label>
        )}
        <div className="flex h-12 items-center gap-3 rounded-full border border-border bg-card px-4 transition-colors focus-within:border-[#1769aa] focus-within:ring-2 focus-within:ring-[#1769aa]/15">
          <Search aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            id="global-archive-search"
            type="search"
            role="combobox"
            aria-label="Search the T20 archive"
            aria-autocomplete="list"
            aria-expanded={showResultsPanel}
            aria-controls="global-search-results"
            aria-activedescendant={activeIndex >= 0 ? `global-search-result-${activeIndex}` : undefined}
            aria-keyshortcuts="Control+K Meta+K"
            value={query}
            onFocus={() => setIsOpen(true)}
            onChange={(event) => {
              setQuery(event.target.value);
              setIsOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Search players, teams, matches..."
            className="h-full min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setDebouncedQuery('');
                setCategory('all');
                setActiveIndex(-1);
                setIsOpen(true);
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1769aa]"
            >
              <X aria-hidden="true" className="h-4 w-4" />
            </button>
          )}
          <kbd className="hidden shrink-0 rounded border border-border px-1.5 py-1 text-[11px] text-muted-foreground sm:inline">
            Ctrl K
          </kbd>
        </div>
      </form>

      {showResultsPanel && (
        <div
          id="global-search-results"
          className={`z-30 overflow-hidden rounded-xl border border-border bg-card ${
            standalone ? 'mt-4' : 'absolute left-0 right-0 top-full mt-2 shadow-lg'
          }`}
        >
          <div className="flex gap-4 overflow-x-auto border-b border-border px-4 pt-3" role="group" aria-label="Filter search results">
            {CATEGORIES.map((item) => (
              <button
                key={item.key}
                type="button"
                aria-pressed={category === item.key}
                onClick={() => setCategory(item.key)}
                className={`shrink-0 border-b-2 pb-2 text-xs transition-colors ${
                  category === item.key
                    ? 'border-[#1769aa] font-medium text-foreground'
                    : 'border-transparent text-muted-foreground hover:text-foreground'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {query.trim().length < 2 ? (
            <div className="p-4">
              {recentSearches.length > 0 ? (
                <>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-medium text-muted-foreground">Recent searches</span>
                    <button type="button" onClick={clearHistory} className="text-xs text-[#1769aa] hover:underline">Clear</button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {recentSearches.map((item) => (
                      <button
                        key={item}
                        type="button"
                        onClick={() => {
                          setQuery(item);
                          setIsOpen(true);
                          inputRef.current?.focus();
                        }}
                        className="rounded-md border border-border px-2.5 py-1.5 text-xs text-foreground hover:bg-muted"
                      >
                        {item}
                      </button>
                    ))}
                  </div>
                  {historyError && <p role="status" className="mt-2 text-xs text-muted-foreground">{historyError}</p>}
                </>
              ) : (
                <p className="text-xs text-muted-foreground">
                  {historyError || 'Type at least two characters to search the archive.'}
                </p>
              )}
            </div>
          ) : isWaitingForDebounce || isFetching ? (
            <p role="status" className="p-4 text-sm text-muted-foreground">Searching the archive...</p>
          ) : isError ? (
            <p role="alert" className="p-4 text-sm text-muted-foreground">
              Search failed: {error instanceof Error ? error.message : 'The archive could not be searched.'}
            </p>
          ) : results.length > 0 ? (
            <div role="listbox" aria-label="Search results" className="max-h-[min(60vh,420px)] overflow-y-auto p-1">
              {results.map((result, index) => (
                <Link
                  id={`global-search-result-${index}`}
                  key={`${result.kind}-${result.id}`}
                  to={result.href}
                  role="option"
                  aria-selected={activeIndex === index}
                  onClick={() => rememberSearch(query)}
                  onMouseEnter={() => setActiveIndex(index)}
                  className={`flex min-w-0 items-center gap-3 rounded-lg px-3 py-2.5 ${
                    activeIndex === index ? 'bg-muted' : 'hover:bg-muted/60'
                  }`}
                >
                  <ResultMark result={result} />
                  <span className="min-w-0 flex-1">
                    <span className="flex min-w-0 items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium text-foreground">{result.title}</span>
                      <span className="shrink-0 text-[11px] text-muted-foreground">{categoryLabel(result.kind)}</span>
                    </span>
                    {result.detail && <span className="mt-0.5 block truncate text-xs text-muted-foreground">{result.detail}</span>}
                    {result.stats && <span className="mt-0.5 block truncate text-xs tabular-nums text-[#1769aa]">{result.stats}</span>}
                  </span>
                  <ArrowRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
                </Link>
              ))}
            </div>
          ) : (
            <p role="status" className="p-4 text-sm text-muted-foreground">No matching archive records.</p>
          )}
        </div>
      )}
    </section>
  );
}
