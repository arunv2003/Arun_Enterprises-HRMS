'use client';

import React, { useEffect, useRef, useState } from 'react';
import Button from '@mui/material/Button';
import InputAdornment from '@mui/material/InputAdornment';
import TextField from '@mui/material/TextField';
import { LocateFixed, MapPin, Search } from 'lucide-react';

interface GoogleMapsLatLng {
  lat: () => number;
  lng: () => number;
}

interface GoogleMapsInstance {
  setCenter: (pos: { lat: number; lng: number }) => void;
  addListener: (event: string, cb: (e: { latLng?: GoogleMapsLatLng }) => void) => void;
}

interface GoogleMarkerInstance {
  setPosition: (pos: { lat: number; lng: number }) => void;
  addListener: (event: string, cb: () => void) => void;
  getPosition: () => GoogleMapsLatLng | undefined;
}

interface GoogleCircleInstance {
  setCenter: (pos: { lat: number; lng: number }) => void;
  setRadius: (r: number) => void;
}

interface GoogleAddressComponent {
  long_name: string;
  short_name: string;
  types: string[];
}

interface GoogleGeocoderResult {
  formatted_address?: string;
  address_components?: GoogleAddressComponent[];
  geometry?: {
    location?: GoogleMapsLatLng;
  };
}

interface GooglePlacePrediction {
  place_id: string;
  description: string;
  structured_formatting?: {
    main_text?: string;
    secondary_text?: string;
  };
  geocoderResult?: GoogleGeocoderResult;
}

interface GoogleAutocompleteService {
  getPlacePredictions: (
    req: { input: string },
    cb: (predictions: GooglePlacePrediction[] | null, status: string) => void
  ) => void;
}

interface GoogleGeocoderInstance {
  geocode: (
    req:
      | { location: { lat: number; lng: number } }
      | { address: string }
      | { placeId: string },
    cb: (results: GoogleGeocoderResult[] | null, status: string) => void
  ) => void;
}

interface GoogleMapsNamespace {
  maps: {
    Map: new (
      el: HTMLElement,
      opts: Record<string, unknown>
    ) => GoogleMapsInstance;
    Marker: new (opts: Record<string, unknown>) => GoogleMarkerInstance;
    Circle: new (opts: Record<string, unknown>) => GoogleCircleInstance;
    Geocoder: new () => GoogleGeocoderInstance;
    importLibrary?: (lib: string) => Promise<unknown>;
    places?: {
      AutocompleteService: new () => GoogleAutocompleteService;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleMapsNamespace;
    __googleMapsLoaderPromise?: Promise<void>;
  }
}

function loadGoogleMapsScript(apiKey: string): Promise<void> {
  if (typeof window === 'undefined') return Promise.resolve();
  if (window.google?.maps) return Promise.resolve();
  if (window.__googleMapsLoaderPromise) return window.__googleMapsLoaderPromise;

  window.__googleMapsLoaderPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&libraries=places`;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      window.__googleMapsLoaderPromise = undefined;
      reject(new Error('Failed to load Google Maps'));
    };
    document.head.appendChild(script);
  });

  return window.__googleMapsLoaderPromise;
}

export interface ResolvedAddressFields {
  address?: string;
  city?: string;
  state?: string;
  postalCode?: string;
}

function parseGeocoderResult(
  result: GoogleGeocoderResult,
  fallbackAddress?: string
): ResolvedAddressFields {
  const comps = result.address_components ?? [];
  const findComp = (types: string[]) => {
    for (const t of types) {
      const match = comps.find((c) => c.types.includes(t));
      if (match?.long_name) return match.long_name;
    }
    return undefined;
  };

  return {
    address: result.formatted_address || fallbackAddress || undefined,
    city: findComp([
      'locality',
      'postal_town',
      'administrative_area_level_3',
      'administrative_area_level_2',
      'sublocality_level_1',
    ]),
    state: findComp(['administrative_area_level_1']),
    postalCode: findComp(['postal_code']),
  };
}

interface BranchLocationMapPickerProps {
  latitude?: number;
  longitude?: number;
  radius: number;
  autoLocateOnMount?: boolean;
  onChange: (coords: { latitude: number; longitude: number }) => void;
  onAddressResolved?: (fields: ResolvedAddressFields) => void;
}

const DEFAULT_LAT = 28.6139;
const DEFAULT_LNG = 77.209;

export function BranchLocationMapPicker({
  latitude,
  longitude,
  radius,
  autoLocateOnMount = false,
  onChange,
  onAddressResolved,
}: BranchLocationMapPickerProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<GoogleMapsInstance | null>(null);
  const markerRef = useRef<GoogleMarkerInstance | null>(null);
  const circleRef = useRef<GoogleCircleInstance | null>(null);
  const geocoderRef = useRef<GoogleGeocoderInstance | null>(null);
  const autocompleteRef = useRef<GoogleAutocompleteService | null>(null);
  const skipNextSearchRef = useRef(false);
  const onChangeRef = useRef(onChange);
  const onAddressResolvedRef = useRef(onAddressResolved);
  onChangeRef.current = onChange;
  onAddressResolvedRef.current = onAddressResolved;

  const [mapLoadError, setMapLoadError] = useState<string | null>(null);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [locating, setLocating] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [predictions, setPredictions] = useState<GooglePlacePrediction[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);

  const effectiveLat = typeof latitude === 'number' ? latitude : DEFAULT_LAT;
  const effectiveLng = typeof longitude === 'number' ? longitude : DEFAULT_LNG;

  const [latInput, setLatInput] = useState(String(effectiveLat));
  const [lngInput, setLngInput] = useState(String(effectiveLng));

  useEffect(() => {
    setLatInput(String(effectiveLat));
  }, [effectiveLat]);

  useEffect(() => {
    setLngInput(String(effectiveLng));
  }, [effectiveLng]);

  const reverseGeocode = (lat: number, lng: number) => {
    if (!geocoderRef.current || !onAddressResolvedRef.current) return;
    geocoderRef.current.geocode({ location: { lat, lng } }, (results, status) => {
      if (status === 'OK' && results && results[0]) {
        onAddressResolvedRef.current?.(parseGeocoderResult(results[0]));
      }
    });
  };

  useEffect(() => {
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY;
    if (!apiKey) {
      setMapLoadError('Google Maps API key is not configured.');
      return;
    }

    let cancelled = false;
    loadGoogleMapsScript(apiKey)
      .then(() => {
        if (cancelled || !mapContainerRef.current || !window.google?.maps) return;
        const gmaps = window.google.maps;
        const center = { lat: effectiveLat, lng: effectiveLng };

        const map = new gmaps.Map(mapContainerRef.current, {
          center,
          zoom: 16,
          streetViewControl: false,
          mapTypeControl: false,
        });

        const marker = new gmaps.Marker({
          position: center,
          map,
          draggable: true,
        });

        const circle = new gmaps.Circle({
          map,
          center,
          radius: Math.max(10, radius || 100),
          fillColor: '#2563eb',
          fillOpacity: 0.18,
          strokeColor: '#2563eb',
          strokeOpacity: 0.8,
          strokeWeight: 2,
        });

        geocoderRef.current = new gmaps.Geocoder();
        if (gmaps.places?.AutocompleteService) {
          autocompleteRef.current = new gmaps.places.AutocompleteService();
        } else if (typeof gmaps.importLibrary === 'function') {
          gmaps
            .importLibrary('places')
            .then((placesLib) => {
              const lib = placesLib as {
                AutocompleteService?: new () => GoogleAutocompleteService;
              };
              if (lib?.AutocompleteService) {
                autocompleteRef.current = new lib.AutocompleteService();
              } else if (window.google?.maps?.places?.AutocompleteService) {
                autocompleteRef.current =
                  new window.google.maps.places.AutocompleteService();
              }
            })
            .catch(() => {});
        }

        map.addListener('click', (e) => {
          if (!e.latLng) return;
          const nextLat = Number(e.latLng.lat().toFixed(6));
          const nextLng = Number(e.latLng.lng().toFixed(6));
          setLocationNotice(null);
          onChangeRef.current({ latitude: nextLat, longitude: nextLng });
          reverseGeocode(nextLat, nextLng);
        });

        marker.addListener('dragend', () => {
          const pos = marker.getPosition();
          if (!pos) return;
          const nextLat = Number(pos.lat().toFixed(6));
          const nextLng = Number(pos.lng().toFixed(6));
          setLocationNotice(null);
          onChangeRef.current({ latitude: nextLat, longitude: nextLng });
          reverseGeocode(nextLat, nextLng);
        });

        mapRef.current = map;
        markerRef.current = marker;
        circleRef.current = circle;

        if (autoLocateOnMount && navigator.geolocation) {
          navigator.geolocation.getCurrentPosition(
            (pos) => {
              if (cancelled) return;
              const nextLat = Number(pos.coords.latitude.toFixed(6));
              const nextLng = Number(pos.coords.longitude.toFixed(6));
              setLocationNotice(null);
              onChangeRef.current({ latitude: nextLat, longitude: nextLng });
              reverseGeocode(nextLat, nextLng);
            },
            () => {
              // Keep default map center silently or let user click map
            },
            { enableHighAccuracy: true, timeout: 10000 }
          );
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setMapLoadError(err instanceof Error ? err.message : 'Unable to load Google Maps');
        }
      });

    return () => {
      cancelled = true;
    };
    // Initialize map once when component mounts
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const pos = { lat: effectiveLat, lng: effectiveLng };
    if (markerRef.current) markerRef.current.setPosition(pos);
    if (circleRef.current) circleRef.current.setCenter(pos);
    if (mapRef.current) mapRef.current.setCenter(pos);
  }, [effectiveLat, effectiveLng]);

  useEffect(() => {
    if (circleRef.current) {
      circleRef.current.setRadius(Math.max(10, radius || 100));
    }
  }, [radius]);

  const handleUseCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocationNotice('Geolocation is not supported by your browser.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        setLocationNotice(null);
        const nextLat = Number(pos.coords.latitude.toFixed(6));
        const nextLng = Number(pos.coords.longitude.toFixed(6));
        onChange({ latitude: nextLat, longitude: nextLng });
        reverseGeocode(nextLat, nextLng);
      },
      () => {
        setLocating(false);
        setLocationNotice(
          'Location permission denied. Please click or drag the pin on the map below.'
        );
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  useEffect(() => {
    if (skipNextSearchRef.current) {
      skipNextSearchRef.current = false;
      return;
    }

    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) {
      setPredictions([]);
      return;
    }

    const fallbackGeocodeSearch = () => {
      if (!geocoderRef.current) return;
      geocoderRef.current.geocode({ address: trimmed }, (geoResults, geoStatus) => {
        if (geoStatus === 'OK' && geoResults && geoResults.length > 0) {
          setPredictions(
            geoResults.slice(0, 5).map((r, idx) => ({
              place_id: `geo-${idx}-${r.formatted_address ?? trimmed}`,
              description: r.formatted_address ?? trimmed,
              structured_formatting: {
                main_text: r.formatted_address ?? trimmed,
              },
              geocoderResult: r,
            }))
          );
          setShowSuggestions(true);
        } else {
          setPredictions([]);
        }
      });
    };

    const timer = setTimeout(() => {
      if (autocompleteRef.current) {
        autocompleteRef.current.getPlacePredictions(
          { input: trimmed },
          (results, status) => {
            if (status === 'OK' && results && results.length > 0) {
              setPredictions(results);
              setShowSuggestions(true);
            } else {
              fallbackGeocodeSearch();
            }
          }
        );
      } else {
        fallbackGeocodeSearch();
      }
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const handleSelectPrediction = (prediction: GooglePlacePrediction) => {
    skipNextSearchRef.current = true;
    setSearchQuery(prediction.description);
    setPredictions([]);
    setShowSuggestions(false);
    setLocationNotice(null);

    if (prediction.geocoderResult?.geometry?.location) {
      const loc = prediction.geocoderResult.geometry.location;
      const nextLat = Number(loc.lat().toFixed(6));
      const nextLng = Number(loc.lng().toFixed(6));
      onChange({ latitude: nextLat, longitude: nextLng });
      onAddressResolved?.(
        parseGeocoderResult(prediction.geocoderResult, prediction.description)
      );
      return;
    }

    if (!geocoderRef.current) return;
    setSearching(true);
    geocoderRef.current.geocode({ placeId: prediction.place_id }, (results, status) => {
      setSearching(false);
      if (status === 'OK' && results && results[0]?.geometry?.location) {
        const loc = results[0].geometry.location;
        const nextLat = Number(loc.lat().toFixed(6));
        const nextLng = Number(loc.lng().toFixed(6));
        onChange({ latitude: nextLat, longitude: nextLng });
        onAddressResolved?.(
          parseGeocoderResult(results[0], prediction.description)
        );
      } else {
        // Fallback: geocode by description text if placeId lookup fails
        geocoderRef.current?.geocode(
          { address: prediction.description },
          (addrResults, addrStatus) => {
            if (addrStatus === 'OK' && addrResults && addrResults[0]?.geometry?.location) {
              const loc = addrResults[0].geometry.location;
              const nextLat = Number(loc.lat().toFixed(6));
              const nextLng = Number(loc.lng().toFixed(6));
              onChange({ latitude: nextLat, longitude: nextLng });
              onAddressResolved?.(
                parseGeocoderResult(addrResults[0], prediction.description)
              );
            } else {
              onAddressResolved?.({ address: prediction.description });
              setLocationNotice('Could not load coordinates for selected place.');
            }
          }
        );
      }
    });
  };

  const handleSearchLocation = () => {
    const query = searchQuery.trim();
    if (!query) return;
    setShowSuggestions(false);
    if (!geocoderRef.current) {
      setLocationNotice('Map is still loading. Please wait a moment and try again.');
      return;
    }
    setSearching(true);
    setLocationNotice(null);
    geocoderRef.current.geocode({ address: query }, (results, status) => {
      setSearching(false);
      if (status === 'OK' && results && results[0]?.geometry?.location) {
        const loc = results[0].geometry.location;
        const nextLat = Number(loc.lat().toFixed(6));
        const nextLng = Number(loc.lng().toFixed(6));
        onChange({ latitude: nextLat, longitude: nextLng });
        onAddressResolved?.(parseGeocoderResult(results[0]));
      } else {
        setLocationNotice('Location not found. Try a more specific address or city.');
      }
    });
  };

  return (
    <div className="space-y-2 sm:col-span-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        
        <Button
          type="button"
          size="small"
          variant="outlined"
          startIcon={<LocateFixed className="h-3.5 w-3.5" />}
          onClick={handleUseCurrentLocation}
          disabled={locating}
          sx={{ textTransform: 'none' }}
        >
          {locating ? 'Locating...' : 'Use Current Location'}
        </Button>
      </div>

      <div className="relative">
        <TextField
          size="small"
          fullWidth
          placeholder="Search location, area, city or address..."
          value={searchQuery}
          slotProps={{
            input: {
              startAdornment: (
                <InputAdornment position="start">
                  <Search className="h-4 w-4 text-slate-400" />
                </InputAdornment>
              ),
            },
          }}
          onFocus={() => {
            if (predictions.length > 0) setShowSuggestions(true);
          }}
          onBlur={() => {
            setTimeout(() => setShowSuggestions(false), 180);
          }}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            setShowSuggestions(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleSearchLocation();
            } else if (e.key === 'Escape') {
              setShowSuggestions(false);
            }
          }}
        />

        {showSuggestions && predictions.length > 0 && (
          <div className="absolute right-0 left-0 z-50 mt-1 max-h-52 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
            {predictions.map((p) => (
              <button
                key={p.place_id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelectPrediction(p);
                }}
                className="flex w-full items-start gap-2 border-b border-slate-100 px-3 py-2 text-left text-xs transition-colors last:border-b-0 hover:bg-slate-100 dark:border-slate-800 dark:hover:bg-slate-800"
              >
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-blue-600" />
                <div>
                  <div className="font-medium text-slate-900 dark:text-white">
                    {p.structured_formatting?.main_text || p.description}
                  </div>
                  {p.structured_formatting?.secondary_text && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {p.structured_formatting.secondary_text}
                    </div>
                  )}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {locationNotice && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">
          {locationNotice}
        </div>
      )}

      {mapLoadError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
          {mapLoadError}
        </div>
      ) : (
        <div
          ref={mapContainerRef}
          className="h-60 w-full overflow-hidden rounded-lg border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-800"
        />
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <TextField
          label="Latitude"
          required
          type="number"
          size="small"
          fullWidth
          slotProps={{ htmlInput: { step: 'any', min: -90, max: 90 } }}
          value={latInput}
          onChange={(e) => {
            const raw = e.target.value;
            setLatInput(raw);
            const val = parseFloat(raw);
            if (!Number.isNaN(val) && val >= -90 && val <= 90) {
              onChange({ latitude: val, longitude: effectiveLng });
            }
          }}
        />
        <TextField
          label="Longitude"
          required
          type="number"
          size="small"
          fullWidth
          slotProps={{ htmlInput: { step: 'any', min: -180, max: 180 } }}
          value={lngInput}
          onChange={(e) => {
            const raw = e.target.value;
            setLngInput(raw);
            const val = parseFloat(raw);
            if (!Number.isNaN(val) && val >= -180 && val <= 180) {
              onChange({ latitude: effectiveLat, longitude: val });
            }
          }}
        />
      </div>
    </div>
  );
}
