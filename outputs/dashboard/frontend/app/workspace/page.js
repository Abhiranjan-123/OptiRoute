'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Award,
  LocateFixed,
  MapPin,
  Navigation,
  Pause,
  Play,
  RotateCcw,
  Route,
  Shuffle,
} from 'lucide-react';
import ThemeToggle from '@/components/ThemeToggle';

const AUTH_API = (
  process.env.NEXT_PUBLIC_AUTH_API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'https://optiroute-1.onrender.com'
).replace(/\/$/, '');
const METHODS = ['NN', 'NN_2OPT', 'MULTI_START_2OPT', 'PERTURB_2OPT'];
const DEFAULT_CENTER = [25.4182, 86.1272];

function ordinal(k) {
  if (k % 100 >= 11 && k % 100 <= 13) return `${k}th`;
  const map = { 1: 'st', 2: 'nd', 3: 'rd' };
  return `${k}${map[k % 10] || 'th'}`;
}

function rotateOrderToStartAtZero(order) {
  if (!Array.isArray(order) || order.length === 0) return [0];
  const zeroPos = order.indexOf(0);
  if (zeroPos <= 0) return [...order];
  return [...order.slice(zeroPos), ...order.slice(0, zeroPos)];
}

function parseTourField(tour) {
  if (Array.isArray(tour)) return tour.map(Number).filter((n) => Number.isInteger(n));
  if (typeof tour === 'string') {
    return tour
      .replace(/[{}[\]]/g, '')
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n));
  }
  return [];
}

function buildStepsText(cities, order, matrix) {
  if (!order?.length) return [];
  return order.map((idx, i) => {
    const nextIdx = order[(i + 1) % order.length];
    const legKm = Number(matrix?.[idx]?.[nextIdx] ?? 0).toFixed(2);
    const label =
      i === 0
        ? `${ordinal(i + 1)} city (Current Location - Recommended Start)`
        : `${ordinal(i + 1)} city to travel`;
    if (i < order.length - 1) {
      return `${label}: ${cities[idx]} -> ${cities[nextIdx]} (${legKm} km)`;
    }
    return `${ordinal(i + 1)} city: ${cities[idx]} -> return to ${cities[nextIdx]} (${legKm} km)`;
  });
}

function getAuthToken() {
  if (typeof window === 'undefined') return '';
  return (
    window.localStorage.getItem('optiroute_token') ||
    window.localStorage.getItem('token') ||
    ''
  );
}

function makePinIcon(L, { color, size = 22, label = '', pulse = false, ring = '#ffffff' }) {
  return L.divIcon({
    className: 'optiroute-pin',
    html: `<div class="optiroute-marker ${pulse ? 'is-pulse' : ''}" style="
      width:${size}px;height:${size}px;border-radius:9999px;
      background:${color};border:2.5px solid ${ring};
      box-shadow:0 4px 14px rgba(0,0,0,.38);
      display:flex;align-items:center;justify-content:center;
      color:#fff;font-size:${size >= 28 ? 12 : 10}px;font-weight:800;
    ">${label}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

export default function WorkspaceDashboard() {
  const [placeCount, setPlaceCount] = useState(4);
  const [cities, setCities] = useState(['Begusarai', 'Patna', 'Muzaffarpur', 'Gaya']);
  const [budgetMs, setBudgetMs] = useState(500);

  const [phase, setPhase] = useState('idle');
  const [shuffleSeconds, setShuffleSeconds] = useState(0);
  const [activeMethod, setActiveMethod] = useState('NN');
  const [shuffleOrder, setShuffleOrder] = useState([]);

  const [currentDistances, setCurrentDistances] = useState([]);
  const [liveCoords, setLiveCoords] = useState([]);
  const [report, setReport] = useState(null);
  const [activeLeg, setActiveLeg] = useState(0);
  const [simProgress, setSimProgress] = useState(0);
  const [simSpeed, setSimSpeed] = useState(1);
  const [error, setError] = useState('');

  const leafletRef = useRef(null);
  const lastReportKeyRef = useRef('');

  const inputMapRef = useRef(null);
  const inputMapInstRef = useRef(null);
  const inputLayerRef = useRef(null);

  const outputMapRef = useRef(null);
  const outputMapInstRef = useRef(null);
  const outputLayerRef = useRef(null);

  const shuffleIntervalRef = useRef(null);
  const rafRef = useRef(null);
  const simStateRef = useRef({
    coords: null,
    order: null,
    fullLatLngs: null,
    legIndex: 0,
    legT: 0,
    lastTs: 0,
    speed: 1,
    activeLine: null,
    traveler: null,
    stopMarkers: [],
  });

  useEffect(() => {
    simStateRef.current.speed = simSpeed;
  }, [simSpeed]);

  const stopShuffle = useCallback(() => {
    if (shuffleIntervalRef.current) {
      window.clearInterval(shuffleIntervalRef.current);
      shuffleIntervalRef.current = null;
    }
  }, []);

  const stopSimulation = useCallback(() => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    simStateRef.current.lastTs = 0;
  }, []);

  const clearMaps = useCallback(() => {
    stopShuffle();
    stopSimulation();
    inputLayerRef.current?.clearLayers();
    outputLayerRef.current?.clearLayers();
    simStateRef.current.activeLine = null;
    simStateRef.current.traveler = null;
    simStateRef.current.stopMarkers = [];
    setSimProgress(0);
    setActiveLeg(0);
  }, [stopShuffle, stopSimulation]);

  const initLeafletMaps = useCallback(async () => {
    if (typeof window === 'undefined') return null;
    if (!leafletRef.current) {
      const mod = await import('leaflet');
      leafletRef.current = mod.default || mod;
    }
    const L = leafletRef.current;

    const tileUrl = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png';
    const tileOpts = { attribution: '&copy; OpenStreetMap', maxZoom: 19 };

    if (inputMapRef.current && !inputMapInstRef.current) {
      const m = L.map(inputMapRef.current, { scrollWheelZoom: false }).setView(DEFAULT_CENTER, 7);
      L.tileLayer(tileUrl, tileOpts).addTo(m);
      inputLayerRef.current = L.layerGroup().addTo(m);
      inputMapInstRef.current = m;
    }

    if (outputMapRef.current && !outputMapInstRef.current) {
      const m = L.map(outputMapRef.current, { scrollWheelZoom: false }).setView(DEFAULT_CENTER, 7);
      L.tileLayer(tileUrl, tileOpts).addTo(m);
      outputLayerRef.current = L.layerGroup().addTo(m);
      outputMapInstRef.current = m;
    }

    inputMapInstRef.current?.invalidateSize();
    outputMapInstRef.current?.invalidateSize();
    return L;
  }, []);

  useEffect(() => {
    initLeafletMaps();
    const onResize = () => {
      inputMapInstRef.current?.invalidateSize();
      outputMapInstRef.current?.invalidateSize();
    };
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      stopShuffle();
      stopSimulation();
      inputMapInstRef.current?.remove();
      outputMapInstRef.current?.remove();
      inputMapInstRef.current = null;
      outputMapInstRef.current = null;
      outputLayerRef.current = null;
    };
  }, [initLeafletMaps, stopShuffle, stopSimulation]);

  const renderInputRedDots = useCallback(
    async (coords, order = []) => {
      const L = await initLeafletMaps();
      const map = inputMapInstRef.current;
      const layer = inputLayerRef.current;
      if (!L || !map || !layer || !coords?.length) return;

      layer.clearLayers();
      const latLngs = [];

      coords.forEach((c, idx) => {
        const ll = [Number(c.lat), Number(c.lng)];
        latLngs.push(ll);
        L.marker(ll, {
          icon: makePinIcon(L, {
            color: '#ef4444',
            size: idx === 0 ? 26 : 20,
            label: idx === 0 ? '1' : '',
            pulse: idx === 0,
          }),
        })
          .bindTooltip(`${idx + 1}. ${c.name}${idx === 0 ? ' (Current Location)' : ''}`)
          .addTo(layer);
      });

      const validOrder = order.filter((i) => i >= 0 && i < coords.length);
      if (validOrder.length > 1) {
        const poly = [...validOrder, validOrder[0]].map((i) => [
          Number(coords[i].lat),
          Number(coords[i].lng),
        ]);
        L.polyline(poly, {
          color: '#ef4444',
          weight: 3,
          opacity: 0.7,
          dashArray: '7 7',
        }).addTo(layer);
      }

      map.fitBounds(L.latLngBounds(latLngs), { padding: [40, 40] });
    },
    [initLeafletMaps]
  );

  const updateStopMarkerStyles = useCallback((currentStopIdx, completedUpToIdx) => {
    const L = leafletRef.current;
    const markers = simStateRef.current.stopMarkers;
    if (!L || !markers?.length) return;

    markers.forEach(({ marker, seqIdx, isStart }) => {
      let color = '#2563eb';
      let pulse = false;
      if (seqIdx === currentStopIdx) {
        color = '#f59e0b';
        pulse = true;
      } else if (seqIdx <= completedUpToIdx) {
        color = '#10b981';
      } else if (isStart) {
        color = '#059669';
      }

      marker.setIcon(
        makePinIcon(L, {
          color,
          size: seqIdx === currentStopIdx ? 34 : 28,
          label: String(seqIdx + 1),
          pulse,
        })
      );
    });
  }, []);

  const runRafLoop = useCallback(() => {
    stopSimulation();
    const state = simStateRef.current;
    if (!state.fullLatLngs || state.fullLatLngs.length < 2) return;

    const totalLegs = state.fullLatLngs.length - 1;

    const step = (ts) => {
      if (!state.lastTs) state.lastTs = ts;
      const dt = Math.min(0.08, (ts - state.lastTs) / 1000);
      state.lastTs = ts;

      state.legT += dt * 0.88 * state.speed;

      while (state.legT >= 1 && state.legIndex < totalLegs - 1) {
        state.legT -= 1;
        state.legIndex += 1;
      }

      if (state.legIndex >= totalLegs - 1 && state.legT >= 1) {
        state.legIndex = totalLegs - 1;
        state.legT = 1;
        const endPt = state.fullLatLngs[totalLegs];
        state.traveler?.setLatLng(endPt);
        state.activeLine?.setLatLngs(state.fullLatLngs);
        setActiveLeg(totalLegs - 1);
        setSimProgress(100);
        updateStopMarkerStyles(0, totalLegs);
        setPhase('done');
        stopSimulation();
        return;
      }

      const a = state.fullLatLngs[state.legIndex];
      const b = state.fullLatLngs[state.legIndex + 1];
      const pos = [a[0] + (b[0] - a[0]) * state.legT, a[1] + (b[1] - a[1]) * state.legT];

      state.traveler?.setLatLng(pos);
      state.activeLine?.setLatLngs([...state.fullLatLngs.slice(0, state.legIndex + 1), pos]);

      const overall = ((state.legIndex + state.legT) / totalLegs) * 100;
      setActiveLeg(state.legIndex);
      setSimProgress(Math.min(100, Math.round(overall)));
      updateStopMarkerStyles((state.legIndex + 1) % state.order.length, state.legIndex);

      rafRef.current = window.requestAnimationFrame(step);
    };

    rafRef.current = window.requestAnimationFrame(step);
  }, [stopSimulation, updateStopMarkerStyles]);

  const startLiveTravel = useCallback(
    async (coords, order) => {
      const validOrder = (order || []).filter(
        (idx) => Number.isInteger(idx) && idx >= 0 && idx < (coords?.length || 0)
      );
      if (!coords?.length || validOrder.length < 2) return;

      let L = await initLeafletMaps();
      for (let attempt = 0; attempt < 8 && !outputMapInstRef.current; attempt += 1) {
        await new Promise((r) => window.requestAnimationFrame(r));
        L = await initLeafletMaps();
      }

      const map = outputMapInstRef.current;
      const layer = outputLayerRef.current;
      if (!L || !map || !layer) return;

      stopSimulation();
      layer.clearLayers();

      const fullOrder = [...validOrder, validOrder[0]];
      const fullLatLngs = fullOrder.map((idx) => [Number(coords[idx].lat), Number(coords[idx].lng)]);

      L.polyline(fullLatLngs, {
        color: '#64748b',
        weight: 3.5,
        opacity: 0.45,
        dashArray: '8 8',
      }).addTo(layer);

      const activeLine = L.polyline([fullLatLngs[0]], {
        color: '#10b981',
        weight: 5.5,
        opacity: 0.96,
      }).addTo(layer);

      const stopMarkers = validOrder.map((cityIdx, seqIdx) => {
        const c = coords[cityIdx];
        const marker = L.marker([Number(c.lat), Number(c.lng)], {
          icon: makePinIcon(L, {
            color: seqIdx === 0 ? '#10b981' : '#2563eb',
            size: 28,
            label: String(seqIdx + 1),
            pulse: seqIdx === 0,
          }),
        })
          .bindTooltip(`Stop ${seqIdx + 1}: ${c.name}${seqIdx === 0 ? ' (Start / Return)' : ''}`, {
            direction: 'top',
          })
          .addTo(layer);
        return { marker, seqIdx, isStart: seqIdx === 0 };
      });

      const traveler = L.marker(fullLatLngs[0], {
        icon: makePinIcon(L, {
          color: '#f59e0b',
          size: 20,
          label: '➤',
          pulse: true,
          ring: '#0f172a',
        }),
        zIndexOffset: 1000,
      }).addTo(layer);

      simStateRef.current = {
        ...simStateRef.current,
        coords,
        order: validOrder,
        fullLatLngs,
        legIndex: 0,
        legT: 0,
        lastTs: 0,
        activeLine,
        traveler,
        stopMarkers,
      };

      map.invalidateSize();
      window.setTimeout(() => {
        outputMapInstRef.current?.invalidateSize();
        try {
          outputMapInstRef.current?.fitBounds(L.latLngBounds(fullLatLngs), { padding: [44, 44] });
        } catch {
          // ignore if unmounted
        }
      }, 90);

      setActiveLeg(0);
      setSimProgress(0);
      setPhase('traveling');
      runRafLoop();
    },
    [initLeafletMaps, stopSimulation, runRafLoop]
  );

  useEffect(() => {
    if (!report?.coords?.length || !report?.chosen?.order?.length) return;
    const key = `${report.runId}-${report.chosen.method}-${report.chosen.order.join('-')}`;
    if (lastReportKeyRef.current === key) return;
    lastReportKeyRef.current = key;
    startLiveTravel(report.coords, report.chosen.order);
  }, [report, startLiveTravel]);

  const handleReplay = useCallback(() => {
    if (!report?.coords?.length || !report?.chosen?.order?.length) return;
    startLiveTravel(report.coords, report.chosen.order);
  }, [report, startLiveTravel]);

  const togglePauseResume = () => {
    if (phase === 'traveling') {
      stopSimulation();
      setPhase('paused');
    } else if (phase === 'paused') {
      simStateRef.current.lastTs = 0;
      setPhase('traveling');
      runRafLoop();
    }
  };

  const autofillGpsFirstCity = () => {
    if (!navigator.geolocation) {
      setError('Geolocation is not supported in this browser.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`
          );
          const data = await res.json();
          const place =
            data?.address?.city ||
            data?.address?.town ||
            data?.address?.county ||
            `${lat.toFixed(2)}, ${lng.toFixed(2)}`;
          setCities((prev) => [place, ...prev.slice(1)]);
        } catch {
          setCities((prev) => [`${lat.toFixed(2)}, ${lng.toFixed(2)}`, ...prev.slice(1)]);
        }
      },
      () => setError('Unable to fetch GPS location. Type your 1st city manually.')
    );
  };

  const handlePlaceCountChange = (val) => {
    const n = Math.max(2, Math.min(10, Number(val) || 2));
    clearMaps();
    setReport(null);
    lastReportKeyRef.current = '';
    setPlaceCount(n);
    setCities((prev) => {
      if (prev.length === n) return prev;
      if (prev.length > n) return prev.slice(0, n);
      return [
        ...prev,
        ...Array.from({ length: n - prev.length }, (_, i) => `City ${prev.length + i + 1}`),
      ];
    });
  };

  const updateCity = (idx, value) => {
    setCities((prev) => prev.map((c, i) => (i === idx ? value : c)));
  };

  const geocodeCities = async (cityList) => {
    const coords = [];
    for (let i = 0; i < cityList.length; i += 1) {
      const name = cityList[i].trim();
      if (!name) throw new Error(`Please enter city name for stop ${i + 1}.`);

      let resolved = null;
      try {
        const proxyRes = await fetch(`/api/geocode?q=${encodeURIComponent(`${name}, India`)}`);
        if (proxyRes.ok) {
          const proxyData = await proxyRes.json();
          const row = Array.isArray(proxyData) ? proxyData[0] : proxyData;
          if (row?.lat && row?.lon) {
            resolved = { name, lat: Number(row.lat), lng: Number(row.lon) };
          }
        }
      } catch {
        // Fallback to direct Nominatim below
      }

      if (!resolved) {
        const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(
          `${name}, India`
        )}`;
        const res = await fetch(url);
        if (!res.ok) throw new Error(`Geocoding request failed for "${name}" (HTTP ${res.status}).`);
        const rows = await res.json();
        if (!rows?.length) throw new Error(`Location not found on OpenStreetMap: "${name}".`);
        resolved = { name, lat: Number(rows[0].lat), lng: Number(rows[0].lon) };
      }

      coords.push(resolved);
    }
    setLiveCoords(coords);
    return coords;
  };

  const fetchOsrmMatrix = async (coords) => {
    const pts = coords.map((c) => `${c.lng},${c.lat}`).join(';');
    const url = `https://router.project-osrm.org/table/v1/driving/${pts}?annotations=distance`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`OSRM road matrix failed (HTTP ${res.status}).`);
    const data = await res.json();
    if (data?.code !== 'Ok' || !Array.isArray(data?.distances)) {
      throw new Error('OSRM did not return valid road distances.');
    }
    return data.distances.map((row, i) =>
      row.map((meters, j) => (i === j ? 0 : Number((Number(meters) / 1000).toFixed(2))))
    );
  };

  const handleFindRoutes = async () => {
    clearMaps();
    setError('');
    setReport(null);
    lastReportKeyRef.current = '';
    setPhase('shuffling');
    setShuffleSeconds(4);

    let coords;
    let matrix;
    try {
      coords = await geocodeCities(cities);
      await renderInputRedDots(coords, []);
      matrix = await fetchOsrmMatrix(coords);
      setCurrentDistances(
        coords.slice(1).map((c, idx) => ({
          city: c.name,
          km: matrix[0][idx + 1],
        }))
      );
    } catch (err) {
      setError(err.message || 'Failed to geocode cities or fetch OSRM distances.');
      setPhase('error');
      return;
    }

    const cityNames = coords.map((c) => c.name);
    const n = coords.length;
    const baseIndices = Array.from({ length: n }, (_, i) => i);
    const token = getAuthToken();

    const apiPromise = (async () => {
      const res = await fetch(`${AUTH_API}/api/route/optimize`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        credentials: 'include',
        body: JSON.stringify({
          num_cities: n,
          cities: cityNames,
          budget_ms: budgetMs,
          distance_matrix: matrix,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || data?.detail || `Backend/ML error (HTTP ${res.status}).`);
      }
      return data;
    })();

    const shufflePromise = new Promise((resolve) => {
      let tick = 0;
      const start = Date.now();
      shuffleIntervalRef.current = window.setInterval(() => {
        tick += 1;
        const elapsed = (Date.now() - start) / 1000;
        setShuffleSeconds(Math.max(0, Math.ceil(4 - elapsed)));
        setActiveMethod(METHODS[tick % METHODS.length]);

        const rotated = [
          0,
          ...baseIndices.slice(1).map((_, i) => baseIndices[1 + ((i + tick) % Math.max(1, n - 1))]),
        ];
        setShuffleOrder(rotated);
        renderInputRedDots(coords, rotated);

        if (elapsed >= 4) {
          stopShuffle();
          resolve();
        }
      }, 220);
    });

    let apiData;
    try {
      const [data] = await Promise.all([apiPromise, shufflePromise]);
      apiData = data;
    } catch (err) {
      clearMaps();
      setError(err.message || 'Backend or ML service unreachable.');
      setPhase('error');
      return;
    }

    const comparison = apiData?.comparison || {};
    const results = METHODS.map((method) => {
      const item = comparison[method];
      if (!item || typeof item !== 'object') return null;
      const parsed = parseTourField(item.tour_indices ?? item.tour).filter(
        (idx) => idx >= 0 && idx < n
      );
      const km = Number(item.total_distance ?? item.distance);
      if (!parsed.length && !Number.isFinite(km)) return null;
      const order = parsed.length ? rotateOrderToStartAtZero(parsed) : baseIndices;
      return {
        method,
        order,
        totalKm: Number.isFinite(km) ? km : Number(apiData.distance ?? 0),
        runtimeMs: Number(item.runtime_ms ?? 0),
      };
    }).filter(Boolean);

    const modelUsedMethod = apiData.rf_predicted_method || apiData.selected_method || 'PERTURB_2OPT';
    const fallbackOrder = rotateOrderToStartAtZero(
      parseTourField(apiData.tour).filter((idx) => idx >= 0 && idx < n)
    );
    const fallbackKm = Number(apiData.distance ?? 0);

    const effectiveResults = results.length
      ? results
      : [
          {
            method: modelUsedMethod,
            order: fallbackOrder.length ? fallbackOrder : baseIndices,
            totalKm: fallbackKm,
            runtimeMs: 0,
          },
        ];

    const chosen =
      effectiveResults.find((r) => r.method === modelUsedMethod) || effectiveResults[0];
    const stepsText =
      Array.isArray(apiData.steps_text) && apiData.steps_text.length
        ? apiData.steps_text
        : buildStepsText(cityNames, chosen.order, matrix);

    setActiveMethod(chosen.method);
    await renderInputRedDots(coords, chosen.order);

    setReport({
      runId: Date.now(),
      coords,
      cityNames,
      matrix,
      results: effectiveResults,
      modelUsedMethod: chosen.method,
      chosen,
      stepsText,
      hasComparisonMetrics: results.length > 0,
    });
  };

  const maxKm = useMemo(
    () => Math.max(...(report?.results?.map((r) => r.totalKm) || [1]), 1),
    [report]
  );

  return (
    <div className="min-h-screen w-full bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur">
        <div className="w-full max-w-[1680px] mx-auto px-3 sm:px-6 py-2.5 sm:h-16 flex flex-wrap sm:flex-nowrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link
              href="/"
              className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Home
            </Link>
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 text-white flex items-center justify-center shadow shrink-0">
              <Route className="w-4 h-4" />
            </div>
            <div className="truncate">
              <h1 className="text-sm sm:text-lg font-extrabold tracking-tight truncate">OptiRoute Studio</h1>
              <p className="hidden sm:block text-[11px] text-slate-500 dark:text-slate-400">
                Leaflet + OSM · Strict ML Pipeline
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <label className="flex items-center gap-1.5 text-xs font-semibold">
              <span className="hidden sm:inline">Time (ms)</span>
              <input
                type="number"
                min={1}
                max={60000}
                step={10}
                value={budgetMs}
                onChange={(e) => setBudgetMs(Math.max(1, Number(e.target.value) || 1))}
                className="w-20 sm:w-24 px-2 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </label>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className="w-full max-w-[1680px] mx-auto px-3 sm:px-6 py-5 sm:py-7 space-y-6">
        <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 px-4 sm:px-5 py-3 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <span>
            <strong>Recommendation:</strong> Keep the 1st city as your <strong>Current Location</strong> (you can edit it manually or use the GPS autofill button).
          </span>
          <button
            type="button"
            onClick={autofillGpsFirstCity}
            className="inline-flex items-center justify-center gap-1.5 text-xs font-bold px-3.5 py-2 rounded-lg bg-emerald-600 text-white cursor-pointer shrink-0"
          >
            <LocateFixed className="w-3.5 h-3.5" />
            Use GPS for 1st City
          </button>
        </div>

        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 shadow-sm space-y-5">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 mb-1">
                Enter number of places you travel
              </label>
              <input
                type="number"
                min={2}
                max={10}
                value={placeCount}
                onChange={(e) => handlePlaceCountChange(e.target.value)}
                className="w-full sm:w-44 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 font-semibold"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleFindRoutes}
                disabled={phase === 'shuffling'}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm shadow-lg shadow-blue-600/20 disabled:opacity-60 cursor-pointer"
              >
                <Play className="w-4 h-4" />
                {phase === 'shuffling' ? `Shuffling (${shuffleSeconds}s)...` : 'Find Routes'}
              </button>
              <button
                type="button"
                onClick={() => {
                  clearMaps();
                  setPhase('idle');
                  setReport(null);
                  lastReportKeyRef.current = '';
                  setError('');
                }}
                className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-semibold cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                Reset
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {cities.map((city, idx) => (
              <div
                key={idx}
                className={`rounded-xl border p-2.5 ${
                  idx === 0
                    ? 'border-emerald-500/60 bg-emerald-50/60 dark:bg-emerald-950/20'
                    : 'border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950'
                }`}
              >
                <div className="flex items-center justify-between text-[11px] font-bold mb-1">
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-red-500" />
                    {idx === 0 ? '1st (Current)' : `${ordinal(idx + 1)} City`}
                  </span>
                  {idx === 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[10px]">
                      Recommended
                    </span>
                  )}
                </div>
                <input
                  type="text"
                  value={city}
                  onChange={(e) => updateCity(idx, e.target.value)}
                  placeholder={idx === 0 ? 'Enter your current location' : `City ${idx + 1}`}
                  className="w-full px-2.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-bold">
              <Shuffle className={`w-4 h-4 text-blue-600 ${phase === 'shuffling' ? 'animate-spin' : ''}`} />
              <span>{phase === 'shuffling' ? 'Shuffling Method & Cities:' : 'Model Used Method:'}</span>
              <span className="px-3 py-1 rounded-full bg-blue-600 text-white">{activeMethod}</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {METHODS.map((m) => (
                <span
                  key={m}
                  className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border ${
                    activeMethod === m
                      ? 'border-emerald-600 bg-emerald-600/15 text-emerald-600 dark:text-emerald-400'
                      : 'border-slate-200 dark:border-slate-800 text-slate-500'
                  }`}
                >
                  {m}
                </span>
              ))}
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-400 font-semibold">
              {error}
            </div>
          )}
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-5 shadow-sm space-y-4">
            <h2 className="text-sm font-bold">Distance From Current Location</h2>
            <div className="space-y-2 text-sm max-h-[260px] overflow-y-auto pr-1">
              {currentDistances.length ? (
                currentDistances.map((d, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 bg-slate-50 dark:bg-slate-950"
                  >
                    <span className="font-medium truncate pr-2">
                      {cities[0]} → <strong>{d.city}</strong>
                    </span>
                    <span className="font-extrabold text-blue-600 dark:text-blue-400 shrink-0">{d.km} km</span>
                  </div>
                ))
              ) : (
                <p className="text-xs text-slate-500">
                  Click Find Routes to view the road distance from your current location to each city.
                </p>
              )}
            </div>

            {report?.hasComparisonMetrics && report?.results?.length > 0 && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Heuristics Comparison (km)
                </p>
                {report.results.map((r) => {
                  const pct = Math.max(8, (r.totalKm / maxKm) * 100);
                  const isUsed = r.method === report.modelUsedMethod;
                  return (
                    <div key={r.method}>
                      <div className="flex justify-between text-xs font-semibold mb-1">
                        <span className={isUsed ? 'text-emerald-600 dark:text-emerald-400 font-bold' : ''}>
                          {r.method} {isUsed ? '(Model Used)' : ''}
                        </span>
                        <span>{r.totalKm} km</span>
                      </div>
                      <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${isUsed ? 'bg-emerald-500' : 'bg-blue-600'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <span className="text-sm font-bold flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-red-500 animate-ping" />
                Input Cities Map (Red Dots)
              </span>
              <span className="text-xs text-slate-500 truncate">
                {phase === 'shuffling'
                  ? `Shuffling: ${shuffleOrder.map((i) => cities[i]).join(' -> ')}`
                  : `${liveCoords.length || cities.length} cities`}
              </span>
            </div>
            <div
              ref={inputMapRef}
              style={{ minHeight: '340px' }}
              className="h-[340px] sm:h-[460px] lg:h-[540px] w-full bg-slate-100 dark:bg-slate-800"
            />
          </div>
        </section>

        {report && (
          <section className="space-y-5">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:p-6 shadow-sm space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-bold text-sm sm:text-base">
                  <Award className="w-5 h-5" />
                  Model Output & Travel Order
                </div>
                <span className="px-3 py-1 rounded-full bg-emerald-600/15 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
                  Model Used Method: {report.modelUsedMethod} · Total: {report.chosen.totalKm} km
                </span>
              </div>

              <div className="rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5 text-xs sm:text-sm">
                {report.stepsText.map((line, idx) => (
                  <p key={idx} className={idx === activeLeg ? 'font-bold text-emerald-600 dark:text-emerald-400' : ''}>
                    {line}
                  </p>
                ))}
              </div>

              <div className="flex flex-wrap gap-2">
                {report.chosen.order.map((cityIdx, stopIdx) => (
                  <span
                    key={`${cityIdx}-${stopIdx}`}
                    className="px-3 py-1.5 rounded-xl text-xs font-bold border border-blue-500/30 bg-blue-500/10 text-blue-700 dark:text-blue-300"
                  >
                    {stopIdx + 1}. {report.cityNames[cityIdx]}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-sm">
              <div className="px-4 sm:px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-sm font-bold">
                  <Navigation className="w-4 h-4 text-emerald-500" />
                  Live Animated Tour Map · {simProgress}%
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={togglePauseResume}
                    disabled={phase !== 'traveling' && phase !== 'paused'}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold disabled:opacity-40 cursor-pointer"
                  >
                    {phase === 'paused' ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                    {phase === 'paused' ? 'Resume' : 'Pause'}
                  </button>

                  <button
                    type="button"
                    onClick={handleReplay}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Replay
                  </button>

                  {[1, 2, 4].map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => setSimSpeed(sp)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        simSpeed === sp ? 'bg-blue-600 text-white' : 'border border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>
              </div>

              <div
                ref={outputMapRef}
                style={{ minHeight: '360px' }}
                className="h-[360px] sm:h-[480px] lg:h-[560px] w-full bg-slate-100 dark:bg-slate-800"
              />
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
