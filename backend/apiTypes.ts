export type MatchPlayer = {
  puuid: string;
  gameName: string;
  gameTag: string;
  champion: string;
  kills: number;
  deaths: number;
  assists: number;
  win: boolean;
  role: string;
  teamId: number;
  cs: number;
  items?: (number | null)[];
  spells?: (number | null)[];
  runes?: { primaryStyle: number | null; secondaryStyle: number | null; primary: number[]; secondary: number[]; shards: number[] } | null;
  damage?: number | null;
};

export type SimplifiedMatch = {
  matchId: string;
  duration: number;
  queueId: number;
  playedAt?: number | null;
  gameVersion?: string | null;
  searchedPlayer: MatchPlayer;
  players: MatchPlayer[];
};

export type Pagination = {
  start: number;
  count: number;
  nextStart: number;
  hasMore: boolean;
};

export type RankedEntry = {
  tier: string;
  rank: string;
  lp: number;
  wins: number;
  losses: number;
  totalGames: number;
};

export type PlayerResponse = {
  puuid: string;
  gameName: string;
  gameTag: string;
  region: string;
  rankedSolo: RankedEntry | null;
  rankedFlex: RankedEntry | null;
  profile: { profileIconId: number; summonerLevel: number } | null;
  simplifiedMatches: SimplifiedMatch[];
  pagination: Pagination;
};

export type MatchesResponse = {
  simplifiedMatches: SimplifiedMatch[];
  pagination: Pagination;
};

export type LeaderboardPlayer = {
  position: number;
  puuid: string;
  gameName: string | null;
  gameTag: string | null;
  rank: string;
  lp: number;
  wins: number;
  losses: number;
  totalGames: number;
  winRate: number;
};

export type LeaderboardResponse = {
  region: string;
  tier: string;
  queue: string;
  totalPlayers: number;
  players: LeaderboardPlayer[];
  pagination: Pagination;
};
