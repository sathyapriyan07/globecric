import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { getSupabase, isSupabaseConfigured } from '../lib/supabase';

export type PlayerRankingCategory = 'batting' | 'bowling' | 'all_rounder';
export type PlayerRankingFormat = 'T20' | 'T20I';

export interface PlayerRankingPeriod {
  period_type: string;
  period_label: string;
}

export interface PlayerRankingRow {
  id: string;
  player_id: string;
  format: PlayerRankingFormat;
  category: PlayerRankingCategory;
  scope: string;
  period_type: string;
  period_label: string;
  rank_position: number;
  previous_rank: number | null;
  rating: number;
  rating_delta: number | null;
  matches_played: number;
  primary_stat_label: string;
  secondary_stat_label: string;
  form_last_5: number[];
  player: {
    id: string;
    name: string;
    image_url: string | null;
    role: string;
  } | Array<{
    id: string;
    name: string;
    image_url: string | null;
    role: string;
  }> | null;
}

export const playerRankingQueryKeys = {
  all: ['player-rankings'] as const,
  periods: (format: PlayerRankingFormat, scope: string) =>
    ['player-rankings', 'periods', format, scope] as const,
  rows: (
    format: PlayerRankingFormat,
    category: PlayerRankingCategory,
    scope: string,
    periodType: string
  ) => ['player-rankings', 'rows', format, category, scope, periodType] as const,
};

export function usePlayerRankingPeriods(format: PlayerRankingFormat, scope: string) {
  return useQuery<PlayerRankingPeriod[]>({
    queryKey: playerRankingQueryKeys.periods(format, scope),
    enabled: isSupabaseConfigured && Boolean(scope),
    queryFn: async () => {
      const { data, error } = await getSupabase().rpc('get_player_ranking_periods', {
        p_format: format,
        p_scope: scope,
      });
      if (error) throw new Error(error.message);
      return (data ?? []) as PlayerRankingPeriod[];
    },
  });
}

export function usePlayerRankings(
  format: PlayerRankingFormat,
  category: PlayerRankingCategory,
  scope: string,
  periodType: string
) {
  return useQuery<PlayerRankingRow[]>({
    queryKey: playerRankingQueryKeys.rows(format, category, scope, periodType),
    enabled: isSupabaseConfigured && Boolean(scope) && Boolean(periodType),
    queryFn: async () => {
      const { data, error } = await getSupabase()
        .from('player_rankings')
        .select(
          'id, player_id, format, category, scope, period_type, period_label, rank_position, previous_rank, rating, rating_delta, matches_played, primary_stat_label, secondary_stat_label, form_last_5, player:players(id, name, image_url, role)'
        )
        .eq('format', format)
        .eq('category', category)
        .eq('scope', scope)
        .eq('period_type', periodType)
        .order('rank_position', { ascending: true })
        .limit(50);
      if (error) throw new Error(error.message);
      return (data ?? []) as PlayerRankingRow[];
    },
  });
}

export function useRefreshPlayerRankings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await getSupabase().rpc('refresh_player_rankings');
      if (error) throw new Error(error.message);
      return data as number;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: playerRankingQueryKeys.all });
    },
  });
}
