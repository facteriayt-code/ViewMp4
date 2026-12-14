import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  Clapperboard,
  Film,
  Loader2,
  MapPin,
  Play,
  Star,
  Tv,
  User as UserIcon,
  X,
} from 'lucide-react';
import { Movie } from '../types.ts';
import {
  CURATED_FRANCHISES,
  fetchTmdbCollectionDetails,
  fetchTmdbPersonDetails,
  PersonCreditItem,
  TmdbFranchiseCollection,
  TmdbPersonProfile,
} from '../services/watchmodeService.ts';

export type PersonFranchiseTarget =
  | { type: 'person'; id: number; name?: string; roleHint?: string }
  | { type: 'franchise'; id: number; name?: string }
  | { type: 'franchises-hub' };

interface PersonFranchiseModalProps {
  target: PersonFranchiseTarget | null;
  onClose: () => void;
  onSelectMovie: (movie: Movie) => void;
  onPlayMovie: (movie: Movie) => void;
  onChangeTarget: (next: PersonFranchiseTarget) => void;
}

const FALLBACK_POSTER =
  'https://images.unsplash.com/photo-1594909122845-11baa439b7bf?q=80&w=600&auto=format&fit=crop';

export const PersonFranchiseModal: React.FC<PersonFranchiseModalProps> = ({
  target,
  onClose,
  onSelectMovie,
  onPlayMovie,
  onChangeTarget,
}) => {
  const [person, setPerson] = useState<TmdbPersonProfile | null>(null);
  const [collection, setCollection] = useState<TmdbFranchiseCollection | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bioExpanded, setBioExpanded] = useState(false);
  const [creditFilter, setCreditFilter] = useState<'all' | 'movies' | 'tv' | 'directing'>('all');
  const [creditSort, setCreditSort] = useState<'popular' | 'newest' | 'rating'>('popular');
  const [franchiseCategory, setFranchiseCategory] = useState<'All' | 'Hollywood' | 'Indian' | 'Sci-Fi & Fantasy'>('All');

  useEffect(() => {
    if (!target) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [target]);

  useEffect(() => {
    if (!target) {
      setPerson(null);
      setCollection(null);
      setErrorMsg(null);
      return;
    }

    let cancelled = false;
    setErrorMsg(null);
    setBioExpanded(false);

    if (target.type === 'person') {
      setIsLoading(true);
      setCollection(null);
      setCreditFilter(target.roleHint?.toLowerCase().includes('director') ? 'directing' : 'all');
      fetchTmdbPersonDetails(target.id)
        .then((data) => {
          if (cancelled) return;
          if (!data) {
            setErrorMsg('Could not load artist profile right now.');
          } else {
            setPerson(data);
            if (
              target.roleHint?.toLowerCase().includes('director') &&
              data.directingCredits.length === 0
            ) {
              setCreditFilter('all');
            }
          }
        })
        .catch(() => {
          if (!cancelled) setErrorMsg('Unable to reach filmography database.');
        })
        .finally(() => {
          if (!cancelled) setIsLoading(false);
        });
    } else if (target.type === 'franchise') {
      setIsLoading(true);
      setPerson(null);
      fetchTmdbCollectionDetails(target.id)
        .then((data) => {
          if (cancelled) return;
          if (!data) {
            setErrorMsg('Could not load franchise saga right now.');
          } else {
            setCollection(data);
          }
        })
        .catch(() => {
          if (!cancelled) setErrorMsg('Unable to reach franchise catalog.');
        })
        .finally(() => {
          if (!cancelled) setIsLoading(false);
        });
    } else {
      setPerson(null);
      setCollection(null);
      setIsLoading(false);
    }

    return () => {
      cancelled = true;
    };
  }, [target]);

  const filteredCredits: PersonCreditItem[] = useMemo(() => {
    if (!person) return [];
    let list: PersonCreditItem[] = [];
    if (creditFilter === 'directing') {
      list = person.directingCredits;
    } else if (creditFilter === 'movies') {
      list = [...person.actingCredits, ...person.directingCredits].filter((c) => !c.movie.isTv);
    } else if (creditFilter === 'tv') {
      list = [...person.actingCredits, ...person.directingCredits].filter((c) => c.movie.isTv);
    } else {
      const seen = new Set<string>();
      for (const item of [...person.actingCredits, ...person.directingCredits]) {
        if (!seen.has(item.movie.id)) {
          seen.add(item.movie.id);
          list.push(item);
        }
      }
    }

    // Deduplicate by movie.id
    const unique: PersonCreditItem[] = [];
    const ids = new Set<string>();
    for (const c of list) {
      if (!ids.has(c.movie.id)) {
        ids.add(c.movie.id);
        unique.push(c);
      }
    }

    if (creditSort === 'newest') {
      return unique.sort((a, b) => (b.releaseDate || '0000').localeCompare(a.releaseDate || '0000'));
    }
    if (creditSort === 'rating') {
      return unique.sort((a, b) => (b.movie.userRating || 0) - (a.movie.userRating || 0));
    }
    return unique.sort((a, b) => b.popularity - a.popularity);
  }, [person, creditFilter, creditSort]);

  const personStats = useMemo(() => {
    if (!person) return { total: 0, movies: 0, tv: 0, avgRating: '—' };
    const allMap = new Map<string, Movie>();
    for (const c of [...person.actingCredits, ...person.directingCredits]) {
      if (!allMap.has(c.movie.id)) allMap.set(c.movie.id, c.movie);
    }
    const all = Array.from(allMap.values());
    const moviesCount = all.filter((m) => !m.isTv).length;
    const tvCount = all.filter((m) => m.isTv).length;
    const rated = all.filter((m) => (m.userRating || 0) > 0);
    const avg =
      rated.length > 0
        ? (rated.reduce((sum, m) => sum + (m.userRating || 0), 0) / rated.length).toFixed(1)
        : '—';
    return { total: all.length, movies: moviesCount, tv: tvCount, avgRating: avg };
  }, [person]);

  const filteredCuratedFranchises = useMemo(() => {
    if (franchiseCategory === 'All') return CURATED_FRANCHISES;
    return CURATED_FRANCHISES.filter((f) => f.category === franchiseCategory);
  }, [franchiseCategory]);

  if (!target) return null;

  const headerTitle =
    target.type === 'person'
      ? person?.name || target.name || 'Artist Profile'
      : target.type === 'franchise'
        ? collection?.name || target.name || 'Franchise Saga'
        : 'Franchise Universes';

  return (
    <div className="fixed inset-0 z-[150] bg-[#06070a] text-white overflow-y-auto selection:bg-white/25 animate-in fade-in duration-200">
      {/* Top Bar */}
      <header className="sticky top-0 z-40 h-16 px-4 sm:px-8 bg-[#06070a]/90 backdrop-blur-xl border-b border-white/10 flex items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-3.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5 transition shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <span className="text-sm sm:text-base font-bold text-white truncate">{headerTitle}</span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {target.type !== 'franchises-hub' && (
            <button
              type="button"
              onClick={() => onChangeTarget({ type: 'franchises-hub' })}
              className="h-9 px-3 rounded-lg bg-white/[0.06] hover:bg-white/15 border border-white/10 text-xs font-semibold text-white/85 hover:text-white flex items-center gap-1.5 transition whitespace-nowrap"
            >
              <Clapperboard className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">All Franchises</span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-lg bg-white/10 hover:bg-red-600 text-white/80 hover:text-white flex items-center justify-center transition"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="max-w-6xl mx-auto px-4 sm:px-8 py-8 pb-24">
        {isLoading ? (
          <div className="py-28 flex flex-col items-center justify-center gap-3 text-white/60">
            <Loader2 className="w-8 h-8 animate-spin text-red-500" />
            <p className="text-sm font-medium">Loading cinema database...</p>
          </div>
        ) : errorMsg ? (
          <div className="py-24 text-center space-y-4">
            <p className="text-sm text-white/75">{errorMsg}</p>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-lg bg-white text-black text-xs font-bold"
            >
              Return
            </button>
          </div>
        ) : target.type === 'person' && person ? (
          /* ── ACTOR / DIRECTOR PROFILE PAGE ── */
          <div className="space-y-10">
            {/* Editorial Split Hero */}
            <section className="grid grid-cols-1 md:grid-cols-[240px_1fr] gap-6 md:gap-10 items-start">
              <div className="w-44 sm:w-52 md:w-full aspect-[3/4] rounded-2xl overflow-hidden bg-zinc-900 border border-white/10 shadow-2xl mx-auto md:mx-0">
                {person.profilePath ? (
                  <img
                    src={person.profilePath}
                    alt={person.name}
                    className="w-full h-full object-cover"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-white/35 gap-2">
                    <UserIcon className="w-12 h-12" />
                    <span className="text-xs font-medium">{person.name}</span>
                  </div>
                )}
              </div>

              <div className="space-y-4 min-w-0">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-white/55 font-medium">
                    <span>{person.knownForDepartment}</span>
                    {person.birthday && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Calendar className="w-3.5 h-3.5 text-white/40" />
                          Born {person.birthday}
                        </span>
                      </>
                    )}
                    {person.placeOfBirth && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-white/40" />
                          {person.placeOfBirth}
                        </span>
                      </>
                    )}
                  </div>
                  <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
                    {person.name}
                  </h1>
                </div>

                {person.biography ? (
                  <div className="space-y-2 max-w-3xl">
                    <p
                      className={`text-sm sm:text-[15px] text-white/75 leading-relaxed ${
                        bioExpanded ? '' : 'line-clamp-4'
                      }`}
                    >
                      {person.biography}
                    </p>
                    {person.biography.length > 320 && (
                      <button
                        type="button"
                        onClick={() => setBioExpanded((prev) => !prev)}
                        className="text-xs font-semibold text-red-400 hover:text-red-300 transition"
                      >
                        {bioExpanded ? 'Show less' : 'Read full biography'}
                      </button>
                    )}
                  </div>
                ) : (
                  <p className="text-sm text-white/50">
                    Explore {person.name}&apos;s complete catalog of movies and television appearances below.
                  </p>
                )}

                {/* Key Career Metrics Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-white/10">
                  <div className="py-2">
                    <p className="text-xs text-white/50">Total Credits</p>
                    <p className="text-xl font-bold text-white tabular-nums">{personStats.total}</p>
                  </div>
                  <div className="py-2">
                    <p className="text-xs text-white/50">Feature Films</p>
                    <p className="text-xl font-bold text-white tabular-nums">{personStats.movies}</p>
                  </div>
                  <div className="py-2">
                    <p className="text-xs text-white/50">TV Series</p>
                    <p className="text-xl font-bold text-white tabular-nums">{personStats.tv}</p>
                  </div>
                  <div className="py-2">
                    <p className="text-xs text-white/50">Avg Rating</p>
                    <p className="text-xl font-bold text-amber-400 tabular-nums">
                      ★ {personStats.avgRating}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Filmography Filter + Sort Toolbar */}
            <section className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
                <div className="flex items-center gap-1 p-1 bg-white/[0.05] rounded-xl overflow-x-auto no-scrollbar">
                  {(
                    [
                      { id: 'all', label: 'All Titles' },
                      { id: 'movies', label: 'Movies' },
                      { id: 'tv', label: 'TV Series' },
                      ...(person.directingCredits.length > 0
                        ? [{ id: 'directing', label: 'Directing & Crew' }]
                        : []),
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setCreditFilter(tab.id as any)}
                      className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                        creditFilter === tab.id
                          ? 'bg-white text-black'
                          : 'text-white/65 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 text-xs">
                  <span className="text-white/45">Sort:</span>
                  <select
                    aria-label="Sort filmography"
                    value={creditSort}
                    onChange={(e) => setCreditSort(e.target.value as any)}
                    className="h-9 px-3 rounded-lg bg-white/[0.06] border border-white/15 text-xs font-semibold text-white focus:outline-none"
                  >
                    <option value="popular" className="bg-[#12131a]">Most Popular</option>
                    <option value="newest" className="bg-[#12131a]">Newest First</option>
                    <option value="rating" className="bg-[#12131a]">Highest Rated</option>
                  </select>
                </div>
              </div>

              {filteredCredits.length === 0 ? (
                <p className="text-sm text-white/50 py-10 text-center">
                  No titles found in this category.
                </p>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                  {filteredCredits.map((credit) => (
                    <div
                      key={`${credit.department}-${credit.movie.id}`}
                      onClick={() => onSelectMovie(credit.movie)}
                      className="group cursor-pointer flex flex-col"
                    >
                      <div className="relative aspect-[2/3] rounded-xl overflow-hidden bg-zinc-900 border border-white/10 group-hover:border-white/35 transition">
                        <img
                          src={credit.movie.thumbnail || FALLBACK_POSTER}
                          alt={credit.movie.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-500"
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.src = FALLBACK_POSTER;
                          }}
                        />
                        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent opacity-60 group-hover:opacity-90 transition" />
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onPlayMovie(credit.movie);
                          }}
                          title={`Play ${credit.movie.title}`}
                          className="absolute inset-0 m-auto w-11 h-11 rounded-full bg-red-600 hover:bg-red-500 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 scale-90 group-hover:scale-100 transition shadow-2xl"
                        >
                          <Play className="w-4 h-4 fill-white ml-0.5" />
                        </button>
                      </div>

                      <div className="mt-2 space-y-0.5">
                        <h3 className="text-xs sm:text-sm font-semibold text-white group-hover:text-red-400 transition truncate">
                          {credit.movie.title}
                        </h3>
                        <p className="text-[11px] text-white/55 truncate">
                          {credit.role}
                        </p>
                        <div className="flex items-center gap-1.5 text-[11px] text-white/45 tabular-nums">
                          <span>{credit.movie.year}</span>
                          <span aria-hidden="true">·</span>
                          <span>{credit.movie.isTv ? 'TV' : 'Film'}</span>
                          {(credit.movie.userRating || 0) > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-400">★ {credit.movie.userRating?.toFixed(1)}</span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        ) : target.type === 'franchise' && collection ? (
          /* ── FRANCHISE / SAGA EXPLORER PAGE ── */
          <div className="space-y-10">
            {/* Franchise Hero Banner */}
            <section className="relative rounded-2xl overflow-hidden border border-white/15 bg-zinc-950 min-h-[260px] sm:min-h-[320px] flex items-end p-6 sm:p-10">
              {collection.backdropPath && (
                <img
                  src={collection.backdropPath}
                  alt={collection.name}
                  className="absolute inset-0 w-full h-full object-cover brightness-[0.38]"
                  referrerPolicy="no-referrer"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-[#06070a] via-black/50 to-transparent" />
              <div className="relative z-10 max-w-3xl space-y-3">
                <div className="flex flex-wrap items-center gap-2 text-xs text-white/70 font-medium tabular-nums">
                  <span className="text-red-400 font-semibold">Franchise Saga</span>
                  <span aria-hidden="true">·</span>
                  <span>{collection.parts.length} Chapters</span>
                  {collection.yearSpan && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{collection.yearSpan}</span>
                    </>
                  )}
                  {collection.avgRating > 0 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="text-amber-400 font-semibold">★ {collection.avgRating.toFixed(1)} avg</span>
                    </>
                  )}
                </div>
                <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-white">
                  {collection.name}
                </h1>
                <p className="text-sm sm:text-[15px] text-white/75 leading-relaxed">
                  {collection.overview}
                </p>
                {collection.parts[0] && (
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => onPlayMovie(collection.parts[0].movie)}
                      className="px-6 py-2.5 rounded-xl bg-white hover:bg-zinc-200 text-black text-xs sm:text-sm font-bold inline-flex items-center gap-2 transition active:scale-95"
                    >
                      <Play className="w-4 h-4 fill-black" />
                      <span>Start From Chapter 01</span>
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* Chronological Saga Order */}
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg sm:text-xl font-bold text-white">
                  Release Order ({collection.parts.length} Films)
                </h2>
              </div>

              <div className="space-y-3">
                {collection.parts.map((part) => (
                  <div
                    key={part.movie.id}
                    onClick={() => onSelectMovie(part.movie)}
                    className="group p-3.5 sm:p-4 rounded-2xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/10 hover:border-white/25 transition flex flex-col sm:flex-row items-start sm:items-center gap-4 cursor-pointer"
                  >
                    <div className="flex items-center gap-4 w-full sm:w-auto">
                      <span className="text-2xl sm:text-3xl font-extrabold text-white/25 group-hover:text-red-500 transition tabular-nums w-9 shrink-0">
                        {String(part.order).padStart(2, '0')}
                      </span>
                      <div className="w-16 sm:w-20 aspect-[2/3] rounded-lg overflow-hidden bg-zinc-900 border border-white/10 shrink-0">
                        <img
                          src={part.movie.thumbnail || FALLBACK_POSTER}
                          alt={part.movie.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                          loading="lazy"
                          referrerPolicy="no-referrer"
                          onError={(e) => {
                            e.currentTarget.src = FALLBACK_POSTER;
                          }}
                        />
                      </div>
                    </div>

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-white/55 tabular-nums">
                        <span>{part.releaseDate || part.movie.year}</span>
                        {(part.movie.userRating || 0) > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-400 font-semibold inline-flex items-center gap-1">
                              <Star className="w-3 h-3 fill-amber-400" />
                              {part.movie.userRating?.toFixed(1)}
                            </span>
                          </>
                        )}
                      </div>
                      <h3 className="text-base sm:text-lg font-bold text-white group-hover:text-red-400 transition">
                        {part.movie.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-white/60 line-clamp-2 leading-relaxed">
                        {part.movie.description}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 w-full sm:w-auto justify-end shrink-0">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onPlayMovie(part.movie);
                        }}
                        className="h-9 px-4 rounded-lg bg-white hover:bg-zinc-200 text-black text-xs font-bold inline-flex items-center gap-1.5 transition"
                      >
                        <Play className="w-3.5 h-3.5 fill-black" />
                        <span>Watch</span>
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectMovie(part.movie);
                        }}
                        className="h-9 px-3.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-semibold text-white transition"
                      >
                        Details
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Quick Explore Other Curated Universes */}
            <section className="space-y-4 pt-4 border-t border-white/10">
              <h3 className="text-base font-bold text-white">More Iconic Franchises</h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {CURATED_FRANCHISES.filter((f) => f.id !== collection.id)
                  .slice(0, 8)
                  .map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => onChangeTarget({ type: 'franchise', id: f.id, name: f.name })}
                      className="p-3.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-white/25 text-left transition space-y-1"
                    >
                      <p className="text-sm font-bold text-white truncate">{f.name}</p>
                      <p className="text-xs text-white/50 truncate">{f.subtitle}</p>
                    </button>
                  ))}
              </div>
            </section>
          </div>
        ) : (
          /* ── CURATED FRANCHISES HUB ── */
          <div className="space-y-8">
            <div className="space-y-2">
              <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
                Cinematic Universes &amp; Franchises
              </h1>
              <p className="text-sm text-white/60 max-w-2xl">
                Jump into complete movie sagas in chronological release order — or click any actor, director, or franchise banner on a movie page to explore their full filmography.
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 bg-white/[0.05] rounded-xl w-fit overflow-x-auto no-scrollbar">
              {(['All', 'Hollywood', 'Indian', 'Sci-Fi & Fantasy'] as const).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setFranchiseCategory(cat)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                    franchiseCategory === cat
                      ? 'bg-white text-black'
                      : 'text-white/65 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {filteredCuratedFranchises.map((f, idx) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => onChangeTarget({ type: 'franchise', id: f.id, name: f.name })}
                  className="group p-5 rounded-2xl bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 hover:border-red-500/50 text-left transition flex flex-col justify-between min-h-[140px]"
                >
                  <div className="flex items-center justify-between text-xs text-white/45">
                    <span>{f.category}</span>
                    <span className="tabular-nums font-semibold">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                  </div>
                  <div className="space-y-1 mt-4">
                    <h3 className="text-base font-bold text-white group-hover:text-red-400 transition flex items-center gap-2">
                      <Film className="w-4 h-4 text-white/50 group-hover:text-red-400 shrink-0" />
                      <span className="truncate">{f.name}</span>
                    </h3>
                    <p className="text-xs text-white/55">{f.subtitle}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

export default PersonFranchiseModal;
