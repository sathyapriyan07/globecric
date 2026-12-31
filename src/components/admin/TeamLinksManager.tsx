import { useEffect, useMemo, useState } from 'react';
import { Check, Link2, Search } from '../ui/muiIcons';
import {
  useMatches,
  useUpdateTeamNameLinksMutation,
} from '../../hooks/useMatchQueries';
import { useTeams } from '../../hooks/useQueries';
import type { CricketMatch, Team } from '../../types/database';
import { TeamEmblem } from '../TeamEmblem';

interface TeamNameLink {
  key: string;
  name: string;
  names: string[];
  matchIds: string[];
  matchLabels: string[];
  teamId: string;
  hasMixedLinks: boolean;
}

function normalizeTeamName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}

function collectTeamNameLinks(matches: CricketMatch[]): TeamNameLink[] {
  const grouped = new Map<string, {
    name: string;
    names: Set<string>;
    matchIds: Set<string>;
    matchLabels: Set<string>;
    teamIds: Set<string>;
    hasUnlinkedMatches: boolean;
  }>();

  for (const match of matches) {
    const matchLabel = getMatchLabel(match);
    for (const side of [
      { name: match.home_team_name, teamId: match.home_team_id },
      { name: match.away_team_name, teamId: match.away_team_id },
    ]) {
      const key = normalizeTeamName(side.name);
      if (!key) continue;

      const item = grouped.get(key) ?? {
        name: side.name.trim(),
        names: new Set<string>(),
        matchIds: new Set<string>(),
        matchLabels: new Set<string>(),
        teamIds: new Set<string>(),
        hasUnlinkedMatches: false,
      };
      item.names.add(side.name);
      item.matchIds.add(match.id);
      item.matchLabels.add(matchLabel);
      if (side.teamId) item.teamIds.add(side.teamId);
      else item.hasUnlinkedMatches = true;
      grouped.set(key, item);
    }
  }

  return [...grouped.entries()]
    .map(([key, item]) => {
      const hasMixedLinks = item.teamIds.size > 1 || (item.teamIds.size === 1 && item.hasUnlinkedMatches);
      return {
        key,
        name: item.name,
        names: [...item.names],
        matchIds: [...item.matchIds],
        matchLabels: [...item.matchLabels],
        teamId: !hasMixedLinks ? [...item.teamIds][0] ?? '' : '',
        hasMixedLinks,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

function TeamLinkSelector({
  label,
  teamId,
  teams,
  hasMixedLinks,
  onChange,
}: {
  label: string;
  teamId: string;
  teams: Team[];
  hasMixedLinks: boolean;
  onChange: (teamId: string) => void;
}) {
  const linkedTeam = teams.find((team) => team.id === teamId);

  return (
    <label className="block min-w-0">
      <span className="mb-1 block text-[10px] font-semibold text-[#6E6E73] dark:text-[#A1A1AA]">
        {label}
      </span>
      <select
        value={teamId}
        onChange={(event) => onChange(event.target.value)}
        className="w-full rounded-lg border border-black/10 bg-white px-2.5 py-2 text-[11px] text-[#1D1D1F] dark:border-white/10 dark:bg-[#1C1C21] dark:text-[#F5F5F7]"
      >
        <option value="">No club linked</option>
        {teams.map((team) => (
          <option key={team.id} value={team.id}>
            {team.short_code} · {team.name}
          </option>
        ))}
      </select>
      {linkedTeam ? (
        <span className="mt-1.5 flex min-h-8 items-center gap-2">
          <TeamEmblem team={linkedTeam} size="sm" />
          <span className="text-[10px] leading-4 text-[#6E6E73] dark:text-[#A1A1AA]">
            {linkedTeam.logo_url ? `Linked to ${linkedTeam.name}.` : `No logo configured for ${linkedTeam.name}.`}
          </span>
        </span>
      ) : (
        <span className="mt-1.5 block min-h-8 text-[10px] leading-4 text-[#6E6E73] dark:text-[#A1A1AA]">
          {hasMixedLinks
            ? 'These matches have different links. Choose one club to apply everywhere.'
            : 'Choose the club to link all matches with this team name.'}
        </span>
      )}
    </label>
  );
}

function getMatchLabel(match: CricketMatch): string {
  return match.title || `${match.home_team_name} vs ${match.away_team_name}`;
}

export function TeamLinksManager() {
  const { data: matches = [], isLoading, isError, error } = useMatches();
  const { data: teams = [], isLoading: teamsLoading } = useTeams(undefined, false);
  const updateLinks = useUpdateTeamNameLinksMutation();
  const [search, setSearch] = useState('');
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [visibleLimit, setVisibleLimit] = useState(50);
  const [savedTeamKey, setSavedTeamKey] = useState<string | null>(null);
  const teamNameLinks = useMemo(() => collectTeamNameLinks(matches), [matches]);

  useEffect(() => {
    setDrafts(
      teamNameLinks.reduce<Record<string, string>>((next, item) => {
        next[item.key] = item.teamId;
        return next;
      }, {})
    );
  }, [teamNameLinks]);

  const filteredTeamNames = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return teamNameLinks;
    return teamNameLinks.filter((item) =>
      [item.name, ...item.names, ...item.matchLabels].some((value) =>
        value.toLowerCase().includes(query)
      )
    );
  }, [teamNameLinks, search]);
  const visibleTeamNames = filteredTeamNames.slice(0, visibleLimit);

  const updateDraft = (
    teamKey: string,
    teamId: string
  ) => {
    setSavedTeamKey(null);
    setDrafts((current) => ({
      ...current,
      [teamKey]: teamId,
    }));
  };

  const hasChanges = (item: TeamNameLink, draft: string) =>
    draft !== item.teamId || item.hasMixedLinks;

  const saveLink = (item: TeamNameLink, teamId: string) => {
    setSavedTeamKey(null);
    updateLinks.mutate(
      {
        teamNames: item.names,
        teamId: teamId || null,
      },
      { onSuccess: () => setSavedTeamKey(item.key) }
    );
  };

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
            Team Links
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-[#6E6E73] dark:text-[#A1A1AA]">
            Link each team name to a club once. The link applies to every match using that name.
          </p>
        </div>
        <div className="inline-flex items-center gap-1.5 rounded-full bg-[#EEF5FF] px-2.5 py-1 text-[10px] font-medium text-[#2454A6] dark:bg-[#142A48] dark:text-[#B9D7FF]">
          <Link2 className="h-3.5 w-3.5" />
          {teamNameLinks.filter((item) => item.teamId && !item.hasMixedLinks).length} teams linked
        </div>
      </header>

      <label className="relative block">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#8A929E]" />
        <input
          type="search"
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setVisibleLimit(50);
          }}
          placeholder="Search teams or matches"
          className="w-full rounded-xl border border-black/10 bg-white py-2.5 pl-9 pr-3 text-xs text-[#1D1D1F] dark:border-white/10 dark:bg-[#1C1C21] dark:text-[#F5F5F7]"
        />
      </label>

      {isError ? (
        <div className="rounded-xl border border-red-500/20 bg-red-50 p-3 text-xs text-red-700 dark:bg-red-950/20 dark:text-red-300">
          Unable to load matches for team linking: {error instanceof Error ? error.message : 'Unknown error'}
        </div>
      ) : updateLinks.error ? (
        <div className="rounded-xl border border-red-500/20 bg-red-50 p-3 text-xs text-red-700 dark:bg-red-950/20 dark:text-red-300">
          Unable to save team links: {updateLinks.error.message}
        </div>
      ) : null}

      {isLoading || teamsLoading ? (
        <div className="apple-card bg-white p-6 text-center text-xs text-[#6E6E73] dark:bg-[#1C1C21] dark:text-[#A1A1AA]">
          Loading matches and clubs…
        </div>
      ) : filteredTeamNames.length === 0 ? (
        <div className="apple-card bg-white p-6 text-center text-xs text-[#6E6E73] dark:bg-[#1C1C21] dark:text-[#A1A1AA]">
          No team names found.
        </div>
      ) : (
        <div className="space-y-3">
          {visibleTeamNames.map((item) => {
            const draft = drafts[item.key] ?? item.teamId;
            const changed = hasChanges(item, draft);

            return (
              <article
                key={item.key}
                className="apple-card space-y-3 bg-white p-3 dark:bg-[#1C1C21] sm:p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-xs font-semibold text-[#1D1D1F] dark:text-[#F5F5F7]">
                      {item.name}
                    </h3>
                    <p className="mt-0.5 truncate text-[10px] text-[#6E6E73] dark:text-[#A1A1AA]">
                      Used in {item.matchIds.length} {item.matchIds.length === 1 ? 'match' : 'matches'}
                      {item.names.length > 1 ? ` · ${item.names.length} name variations` : ''}
                    </p>
                  </div>
                  <span className={`rounded-full px-2 py-1 text-[9px] font-medium ${
                    item.hasMixedLinks
                      ? 'bg-[#FFF6E5] text-[#8A5A00] dark:bg-[#382C16] dark:text-[#F4D084]'
                      : item.teamId
                        ? 'bg-[#F0F7F1] text-[#26733A] dark:bg-[#16291C] dark:text-[#9AD5A5]'
                        : 'bg-[#F2F2F4] text-[#6E6E73] dark:bg-white/[0.06] dark:text-[#A1A1AA]'
                  }`}>
                    {item.hasMixedLinks ? 'Mixed links' : item.teamId ? 'Linked' : 'Unlinked'}
                  </span>
                </div>

                <TeamLinkSelector
                  label="Club for all matching matches"
                  teamId={draft}
                  teams={teams}
                  hasMixedLinks={item.hasMixedLinks}
                  onChange={(teamId) => updateDraft(item.key, teamId)}
                />

                <div className="flex items-center justify-end gap-2 border-t border-black/[0.06] pt-2 dark:border-white/[0.08]">
                  {savedTeamKey === item.key && (
                    <span className="inline-flex items-center gap-1 text-[10px] font-medium text-green-700 dark:text-green-400">
                      <Check className="h-3.5 w-3.5" />
                      Saved
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={!changed || updateLinks.isPending}
                    onClick={() => saveLink(item, draft)}
                    className="rounded-lg bg-[#203F91] px-3 py-1.5 text-[10px] font-semibold text-white transition-colors hover:bg-[#183374] disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {updateLinks.isPending ? 'Saving…' : 'Save team link'}
                  </button>
                </div>
              </article>
            );
          })}
          {filteredTeamNames.length > visibleTeamNames.length && (
            <button
              type="button"
              onClick={() => setVisibleLimit((limit) => limit + 50)}
              className="w-full rounded-xl border border-black/10 bg-white px-3 py-2 text-xs font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] dark:border-white/10 dark:bg-[#1C1C21] dark:text-[#F5F5F7] dark:hover:bg-white/[0.06]"
            >
              Show more teams ({filteredTeamNames.length - visibleTeamNames.length} remaining)
            </button>
          )}
        </div>
      )}
    </div>
  );
}
