// Light / dark looks for the 3D explorer map (CityExplorer3D).
// Both base maps are OpenFreeMap's free styles; dark is tinted toward Vtopia navy.
import { BLUE } from './exploreGeo'

export const MAP_THEME_KEY = 'vtopia_map_theme' // device-only preference, never sent anywhere

export const MAP_THEMES = {
  light: {
    style: 'https://tiles.openfreemap.org/styles/positron',
    // building colour by height
    buildings: [0, '#E8EEF7', 30, '#B7C8E2', 90, '#5F82BA', 180, BLUE],
    buildingOpacity: 0.88,
    pointStroke: '#ffffff',
    nearbyStroke: BLUE,
    stopStroke: '#ffffff',
    districtFill: [0.04, 0.14], // [normal, active]
    base: {}, // keep the style as published
  },
  dark: {
    style: 'https://tiles.openfreemap.org/styles/dark',
    buildings: [0, '#16264A', 30, '#22396A', 90, '#3A5F9E', 180, '#6F95D6'],
    buildingOpacity: 0.92,
    pointStroke: '#0D1B3E',
    nearbyStroke: '#8FB4FF',
    stopStroke: '#0D1B3E',
    districtFill: [0.06, 0.2],
    // layer id -> paint overrides on OpenFreeMap "dark" (near-black greys -> navy)
    base: {
      background: { 'background-color': '#0A1530' },
      water: { 'fill-color': '#0F2B57' },
      waterway: { 'line-color': '#0F2B57' },
      landuse_park: { 'fill-color': '#0F2A2A' },
      landcover_wood: { 'fill-color': '#0F2A2A' },
      landuse_residential: { 'fill-color': '#0D1A38' },
      highway_minor: { 'line-color': '#18264A' },
      highway_major_inner: { 'line-color': '#1E3160' },
      highway_major_casing: { 'line-color': '#2A3F72' },
      highway_motorway_inner: { 'line-color': '#27407A' },
      highway_motorway_casing: { 'line-color': '#34508C' },
      'aeroway-runway': { 'line-color': '#1E3160' },
      'aeroway-taxiway': { 'line-color': '#18264A' },
      'aeroway-area': { 'fill-color': '#0D1A38' },
      place_suburb: { 'text-color': '#9FB3D8' },
      place_city: { 'text-color': '#C9D6EE' },
      place_city_large: { 'text-color': '#C9D6EE' },
      place_other: { 'text-color': '#9FB3D8' },
      highway_name_other: { 'text-color': '#7F93BA' },
      water_name: { 'text-color': '#7FA3D8', 'text-halo-color': '#0A1530' },
    },
  },
}

export function themeFor(dark) {
  return dark ? MAP_THEMES.dark : MAP_THEMES.light
}

// Saved choice first, else the device's light/dark setting.
export function initialMapDark(storage = globalThis.localStorage, matchMedia = globalThis.matchMedia) {
  try {
    const saved = storage?.getItem(MAP_THEME_KEY)
    if (saved === 'dark') return true
    if (saved === 'light') return false
  } catch { /* storage blocked */ }
  return Boolean(matchMedia?.('(prefers-color-scheme: dark)')?.matches)
}

export function saveMapDark(dark, storage = globalThis.localStorage) {
  try { storage?.setItem(MAP_THEME_KEY, dark ? 'dark' : 'light') } catch { /* storage blocked */ }
}

// Recolour the published base style; layers a style lacks are skipped.
export function applyBaseTheme(map, theme) {
  for (const [id, paint] of Object.entries(theme.base)) {
    if (!map.getLayer(id)) continue
    for (const [prop, value] of Object.entries(paint)) map.setPaintProperty(id, prop, value)
  }
}
