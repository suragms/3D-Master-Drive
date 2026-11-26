// Persistence: career profile, settings, garage and best runs.
// Everything is versioned and merged defensively so corrupt/partial saves can
// never take the game down.

import { DEFAULT_GARAGE, DEFAULT_SETTINGS, GARAGE_ITEMS, levelFromXp } from "./constants.js";

const STORAGE_KEY = "masterdrive:profile:v1";

export function createDefaultProfile() {
  return {
    version: 1,
    credits: 1200,
    xp: 0,
    totalKm: 0,
    drives: 0,
    bestSprint: 0,
    bestEconomy: 0,
    bestCruiseKm: 0,
    lastMode: "cruise",
    vehicle: "spectre-gt",
    settings: { ...DEFAULT_SETTINGS },
    garage: { ...DEFAULT_GARAGE, owned: [...DEFAULT_GARAGE.owned] },
  };
}

export function loadProfile() {
  const base = createDefaultProfile();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return base;
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object") return base;
    const profile = {
      ...base,
      ...data,
      settings: { ...base.settings, ...(data.settings || {}) },
      garage: {
        ...base.garage,
        ...(data.garage || {}),
        owned: Array.isArray(data.garage && data.garage.owned)
          ? data.garage.owned.filter((id) => GARAGE_ITEMS.some((item) => item.id === id))
          : [...base.garage.owned],
      },
    };
    // Sanitise numerics.
    profile.credits = Math.max(0, Math.round(Number(profile.credits) || 0));
    profile.xp = Math.max(0, Number(profile.xp) || 0);
    profile.totalKm = Math.max(0, Number(profile.totalKm) || 0);
    profile.bestSprint = Math.max(0, Math.round(Number(profile.bestSprint) || 0));
    profile.bestEconomy = Math.max(0, Number(profile.bestEconomy) || 0);
    return profile;
  } catch (err) {
    console.warn("[MasterDrive] could not read save data", err);
    return base;
  }
}

let saveTimer = 0;
export function saveProfile(profile, immediate = false) {
  const write = () => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    } catch (err) {
      console.warn("[MasterDrive] could not persist save data", err);
    }
  };
  if (immediate) {
    saveTimer = 0;
    write();
    return;
  }
  if (saveTimer) return;
  saveTimer = window.setTimeout(() => {
    saveTimer = 0;
    write();
  }, 800);
}

export function resetProfile() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch (err) {
    console.warn("[MasterDrive] could not clear save data", err);
  }
  return createDefaultProfile();
}

export function profileLevel(profile) {
  return levelFromXp(profile.xp);
}
