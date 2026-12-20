/**
 * OpenWeatherMap 7-day forecast hook.
 * Gracefully returns null when the API key is not configured.
 * Free tier: 1,000 calls/day — we cache in sessionStorage to minimise usage.
 */
import { useState, useEffect } from 'react'

const API_KEY  = import.meta.env.VITE_OPENWEATHER_API_KEY
const CACHE_MS = 1000 * 60 * 60 // 1 hour

// Kansas City coordinates
const KC_COORDS = { lat: 39.0997, lon: -94.5786 }

// Vtopia serves Kansas City only
const CITY_COORDS = {
  'kansas-city':   { lat: 39.0997, lon: -94.5786 },
}

function cacheKey(lat, lon) { return `vtopia_weather_${lat}_${lon}` }

function readCache(lat, lon) {
  try {
    const raw = sessionStorage.getItem(cacheKey(lat, lon))
    if (!raw) return null
    const { ts, data } = JSON.parse(raw)
    if (Date.now() - ts < CACHE_MS) return data
    return null
  } catch { return null }
}

function writeCache(lat, lon, data) {
  try {
    sessionStorage.setItem(cacheKey(lat, lon), JSON.stringify({ ts: Date.now(), data }))
  } catch { /* quota */ }
}

export function useWeather(citySlug) {
  const [weather, setWeather] = useState(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!API_KEY || !citySlug) return

    let cancelled = false
    const coords = CITY_COORDS[citySlug] || KC_COORDS

    async function load() {
      const cached = readCache(coords.lat, coords.lon)
      if (cached) {
        if (!cancelled) setWeather(cached)
        return
      }
      if (!cancelled) setLoading(true)
      try {
        const r    = await fetch(
          `https://api.openweathermap.org/data/3.0/onecall?lat=${coords.lat}&lon=${coords.lon}&exclude=minutely,hourly,alerts&units=imperial&appid=${API_KEY}`
        )
        const data = await r.json()
        const forecast = data.daily?.slice(0, 7).map(day => ({
          dt:          day.dt,
          tempHigh:    Math.round(day.temp.max),
          tempLow:     Math.round(day.temp.min),
          description: day.weather[0]?.description ?? '',
          icon:        day.weather[0]?.icon ?? '',
          isRainy:     ['Rain','Drizzle','Thunderstorm','Snow'].includes(day.weather[0]?.main),
          isHot:       day.temp.max > 95,
          isCold:      day.temp.max < 45,
        })) ?? null
        writeCache(coords.lat, coords.lon, forecast)
        if (!cancelled) setWeather(forecast)
      } catch {
        if (!cancelled) setWeather(null)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    load()
    return () => { cancelled = true }
  }, [citySlug])

  return { weather, loading, available: !!API_KEY }
}
