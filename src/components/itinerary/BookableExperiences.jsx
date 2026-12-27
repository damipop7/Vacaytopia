import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../../lib/supabase";
import { cityLabel } from "../../lib/cities";
import { fetchTripPicks } from "../../lib/tripPicks";
import ExperienceCard from "../cards/ExperienceCard";

export default function BookableExperiences({ cityKey, interests = [], allLink = false }) {
  const cityName = cityLabel(cityKey);
  const interestKey = interests.join(",");
  const requestKey = `${cityName}|${interestKey}`;
  // rows are stored with the request they answer, so "loading" is derived, not set in the effect
  const [result, setResult] = useState({ key: null, rows: [] });

  useEffect(() => {
    if (!cityName) return;
    let cancelled = false;
    fetchTripPicks(supabase, cityName, interestKey ? interestKey.split(",") : [])
      .catch(() => [])
      .then(rows => { if (!cancelled) setResult({ key: requestKey, rows }); });
    return () => { cancelled = true; };
  }, [cityName, interestKey, requestKey]);

  const loading = Boolean(cityName) && result.key !== requestKey;
  const experiences = result.key === requestKey ? result.rows : [];

  if (!loading && experiences.length === 0) return null;

  return (
    <div className="mt-10">
      <div className="flex items-end justify-between mb-6">
        <div>
          <div className="text-xs text-blue-400 uppercase tracking-widest font-semibold mb-1">Add to your trip</div>
          <h2 className="text-xl font-bold text-white">Top places in {cityName}</h2>
          <p className="text-white/50 text-sm mt-1">Highly rated by thousands of Google reviewers</p>
        </div>
        <Link to={`/browse?city=${cityKey}`} className="hidden md:flex items-center gap-1.5 text-sm text-blue-400 hover:text-blue-300 transition flex-shrink-0">See all →</Link>
      </div>
      {loading ? (
        <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((i) => <div key={i} className="h-72 rounded-2xl bg-white/5 border border-white/10 animate-pulse" />)}
        </div>
      ) : (
        <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" data-testid="trip-picks">
          {experiences.map((exp) => <ExperienceCard key={exp.id} experience={exp} />)}
        </div>
      )}
      <div className="mt-5 md:hidden text-center">
        <Link to={`/browse?city=${cityKey}`} className="text-sm text-blue-400 hover:text-blue-300 transition">{allLink ? `See all experiences in ${cityName} →` : "See all →"}</Link>
      </div>
    </div>
  );
}
