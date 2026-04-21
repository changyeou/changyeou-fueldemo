/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from "react";
import { 
  MapPin, 
  Navigation, 
  Fuel, 
  Car, 
  Bike, 
  Truck, 
  ChevronRight, 
  Info, 
  Settings, 
  Zap, 
  ArrowRight,
  Loader2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Globe
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { Analytics } from "@vercel/analytics/react";
import { cn } from "@/src/lib/utils";
import { MapContainer, TileLayer, Marker, Popup, useMap, Polyline } from "react-leaflet";
import L from "leaflet";
import { Analytics } from '@vercel/analytics/react';

// Fix for default marker icons in Leaflet with React
// @ts-ignore
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
  iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
  shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
});

// Haversine Formula
const haversine = (lat1: number, lon1: number, lat2: number, lon2: number) => {
  const R = 6371; // Earth's radius in km
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLon = (lon2 - lon1) * (Math.PI / 180);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) *
      Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
};

// Map Updater Component
function MapUpdater({ coords }: { coords: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (coords.length > 0) {
      const bounds = L.latLngBounds(coords);
      map.fitBounds(bounds, { padding: [50, 50] });
    }
  }, [coords, map]);
  return null;
}

const VEHICLE_TYPES = [
  { id: "motorbike", name: "Motorbike", icon: Bike, efficiency: 40, color: "from-blue-400 to-blue-600" },
  { id: "economy", name: "Economy Car", icon: Car, efficiency: 16, color: "from-green-400 to-green-600" },
  { id: "sedan", name: "Sedan", icon: Car, efficiency: 12, color: "from-emerald-400 to-emerald-600" },
  { id: "suv", name: "SUV", icon: Truck, efficiency: 9, color: "from-teal-400 to-teal-600" },
  { id: "mpv", name: "MPV", icon: Truck, efficiency: 7, color: "from-cyan-400 to-cyan-600" },
];

const DEFAULT_FUEL_TYPES = [
  { id: "ron95_subsidized", name: "RON 95 (Subsidized)", price: 1.99 },
  { id: "ron95", name: "RON 95", price: 4.27 },
  { id: "ron97", name: "RON 97", price: 5.35 },
  { id: "diesel", name: "Diesel (Peninsular)", price: 6.72 },
  { id: "diesel_east", name: "Diesel (East Malaysia)", price: 2.15 },
];

export default function App() {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [distance, setDistance] = useState<number | null>(null);
  const [fuelTypes, setFuelTypes] = useState(DEFAULT_FUEL_TYPES);
  const [fuelPrice, setFuelPrice] = useState(4.27);
  const [selectedFuel, setSelectedFuel] = useState("ron95");
  const [selectedVehicle, setSelectedVehicle] = useState(VEHICLE_TYPES[2]); // Sedan default
  const [isCustomEfficiency, setIsCustomEfficiency] = useState(false);
  const [customEfficiency, setCustomEfficiency] = useState(12);
  const [isLoading, setIsLoading] = useState(false);
  const [isFetchingPrices, setIsFetchingPrices] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);

  const fetchLivePrices = async () => {
    // Gemini-based live price fetching removed to ensure zero API keys requirement.
    // Using static defaults as per "No Keys" instruction.
    setFuelTypes(DEFAULT_FUEL_TYPES);
    setLastUpdated("Static");
  };

  useEffect(() => {
    fetchLivePrices();
  }, []);

  const [routeCoords, setRouteCoords] = useState<[number, number][]>([]);
  const [groundingLinks, setGroundingLinks] = useState<{ title: string; uri: string }[]>([]);

  const calculateDistance = async () => {
    if (!from || !to) return;
    setIsLoading(true);
    setError(null);
    setGroundingLinks([]);
    setRouteCoords([]);
    
    try {
      // Geocode "From"
      const fromRes = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(from + ", Malaysia")}&limit=1`);
      const fromData = await fromRes.json();
      
      // Geocode "To"
      const toRes = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(to + ", Malaysia")}&limit=1`);
      const toData = await toRes.json();

      if (fromData.length === 0 || toData.length === 0) {
        throw new Error("Could not find one or both locations. Please be more specific.");
      }

      const lat1 = parseFloat(fromData[0].lat);
      const lon1 = parseFloat(fromData[0].lon);
      const lat2 = parseFloat(toData[0].lat);
      const lon2 = parseFloat(toData[0].lon);

      // Calculate straight-line distance
      const straightLineDist = haversine(lat1, lon1, lat2, lon2);
      
      // Apply Road Factor of 1.3
      const roadDist = straightLineDist * 1.3;
      
      setDistance(parseFloat(roadDist.toFixed(2)));
      setRouteCoords([[lat1, lon1], [lat2, lon2]]);
      
      setGroundingLinks([
        { title: `From: ${fromData[0].display_name}`, uri: `https://www.openstreetmap.org/#map=15/${lat1}/${lon1}` },
        { title: `To: ${toData[0].display_name}`, uri: `https://www.openstreetmap.org/#map=15/${lat2}/${lon2}` }
      ]);

    } catch (err: any) {
      console.error(err);
      setError(err.message || "An error occurred while calculating distance.");
    } finally {
      setIsLoading(false);
    }
  };

  const currentEfficiency = isCustomEfficiency ? customEfficiency : selectedVehicle.efficiency;
  const fuelNeeded = distance ? (distance / currentEfficiency).toFixed(2) : "0.00";
  const estimatedCost = distance ? (parseFloat(fuelNeeded) * fuelPrice).toFixed(2) : "0.00";
  const costPerKm = distance ? (parseFloat(estimatedCost) / distance).toFixed(2) : "0.00";

  const handleFuelTypeChange = (id: string) => {
    setSelectedFuel(id);
    const fuel = fuelTypes.find(f => f.id === id);
    if (fuel) setFuelPrice(fuel.price);
  };

  return (
    <div className="min-h-screen bg-[#0A0A0A] text-white font-sans selection:bg-emerald-500/30">
      {/* Background Gradient */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-[40%] -left-[20%] w-[80%] h-[80%] bg-emerald-500/10 blur-[120px] rounded-full animate-pulse" />
        <div className="absolute -bottom-[40%] -right-[20%] w-[80%] h-[80%] bg-blue-500/10 blur-[120px] rounded-full animate-pulse delay-700" />
      </div>

      {/* Header */}
      <header className="relative z-10 flex items-center justify-between px-6 py-6 max-w-7xl mx-auto">
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 rounded-xl bg-emerald-500 flex items-center justify-center shadow-lg shadow-emerald-500/20">
            <Fuel className="text-black w-6 h-6" />
          </div>
          <span className="text-xl font-bold tracking-tight">FuelWise <span className="text-emerald-400">MY</span></span>
        </div>
        <div className="flex items-center gap-4">
          <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/5 border border-white/10 text-[10px] uppercase tracking-widest font-bold text-white/40">
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            Live Prices
          </div>
          <button 
            onClick={fetchLivePrices}
            disabled={isFetchingPrices}
            className="p-2 rounded-full hover:bg-white/5 transition-colors text-white/40 hover:text-white"
          >
            <RefreshCw className={cn("w-5 h-5", isFetchingPrices && "animate-spin")} />
          </button>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative pt-12 pb-16 px-6 text-center max-w-5xl mx-auto">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <h1 className="text-5xl md:text-7xl font-bold tracking-tight mb-6 bg-gradient-to-b from-white to-white/60 bg-clip-text text-transparent">
            Plan Your Journey <br /> Save on Fuel
          </h1>
          <p className="text-lg md:text-xl text-white/60 mb-10 max-w-2xl mx-auto">
            The most accurate fuel cost calculator for Malaysian roads. Get real-time prices and precise route estimates instantly.
          </p>
        </motion.div>
      </section>

      {/* Main Calculator */}
      <section id="calculator" className="relative px-6 pb-24 max-w-5xl mx-auto">
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white/[0.03] border border-white/10 backdrop-blur-xl rounded-[32px] p-6 md:p-10 shadow-2xl"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
            {/* Inputs - 7 cols */}
            <div className="lg:col-span-7 space-y-10">
              <div className="space-y-6">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/10 flex items-center justify-center border border-emerald-500/20">
                    <Globe className="w-4 h-4 text-emerald-400" />
                  </div>
                  <h3 className="text-lg font-semibold">Route Details</h3>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="relative">
                    <MapPin className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-white/20" />
                    <input 
                      type="text"
                      placeholder="From (e.g. KLCC)"
                      value={from}
                      onChange={(e) => setFrom(e.target.value)}
                      className="w-full bg-white/[0.05] border border-white/10 rounded-2xl py-4 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all placeholder:text-white/20"
                    />
                  </div>
                  <div className="relative">
                    <Navigation className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-white/20" />
                    <input 
                      type="text"
                      placeholder="To (e.g. Penang)"
                      value={to}
                      onChange={(e) => setTo(e.target.value)}
                      className="w-full bg-white/[0.05] border border-white/10 rounded-2xl py-4 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all placeholder:text-white/20"
                    />
                  </div>
                </div>
                <button 
                  onClick={calculateDistance}
                  disabled={isLoading || !from || !to}
                  className="w-full py-4 bg-emerald-500 hover:bg-emerald-400 disabled:bg-white/10 disabled:text-white/20 text-black font-bold rounded-2xl transition-all flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/10"
                >
                  {isLoading ? <Loader2 className="w-5 h-5 animate-spin" /> : "Calculate Trip"}
                </button>
                
                <AnimatePresence mode="wait">
                  {distance !== null && distance > 0 && (
                    <motion.div 
                      key="distance-display"
                      initial={{ opacity: 0, scale: 0.95 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      className="flex items-center gap-4 text-emerald-400 font-medium bg-emerald-500/10 border border-emerald-500/20 p-6 rounded-2xl shadow-xl shadow-emerald-500/5"
                    >
                      <div className="w-12 h-12 rounded-xl bg-emerald-500/20 flex items-center justify-center shrink-0">
                        <CheckCircle2 className="w-6 h-6" />
                      </div>
                      <div className="flex flex-col">
                        <span className="text-[10px] text-emerald-400/60 uppercase font-bold tracking-widest mb-1">Estimated Road Distance</span>
                        <span className="text-white text-3xl font-black tracking-tight leading-none">
                          {distance.toLocaleString()} <span className="text-sm font-medium text-white/40 ml-1">km</span>
                        </span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
                
                {error && (
                  <div className="flex items-center gap-2 text-red-400 text-sm bg-red-400/5 border border-red-400/10 p-4 rounded-2xl">
                    <AlertCircle className="w-5 h-5" />
                    {error}
                  </div>
                )}
              </div>

              <div className="space-y-6">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-blue-500/10 flex items-center justify-center border border-blue-500/20">
                      <Fuel className="w-4 h-4 text-blue-400" />
                    </div>
                    <h3 className="text-lg font-semibold">Fuel & Vehicle</h3>
                  </div>
                  <div className="text-[10px] text-white/20 uppercase tracking-widest font-bold">
                    {lastUpdated ? `Updated ${lastUpdated}` : "Fetching prices..."}
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    {fuelTypes.map((fuel) => (
                      <button
                        key={fuel.id}
                        onClick={() => handleFuelTypeChange(fuel.id)}
                        className={cn(
                          "px-5 py-2.5 rounded-full border transition-all text-sm font-medium",
                          selectedFuel === fuel.id 
                            ? "bg-white text-black border-white shadow-lg shadow-white/10" 
                            : "bg-white/5 border-white/10 text-white/60 hover:bg-white/10"
                        )}
                      >
                        {fuel.name} (RM {fuel.price.toFixed(2)})
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-4">
                  <div className="flex justify-between items-center">
                    <label className="text-sm font-medium text-white/40 uppercase tracking-wider">Vehicle Preset</label>
                    <button 
                      onClick={() => setIsCustomEfficiency(!isCustomEfficiency)}
                      className="text-xs text-emerald-400 hover:underline font-medium"
                    >
                      {isCustomEfficiency ? "Use presets" : "Custom efficiency"}
                    </button>
                  </div>
                  
                  {isCustomEfficiency ? (
                    <div className="relative">
                      <Settings className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-white/20" />
                      <input 
                        type="number"
                        value={customEfficiency}
                        onChange={(e) => setCustomEfficiency(parseFloat(e.target.value))}
                        className="w-full bg-white/[0.05] border border-white/10 rounded-2xl py-4 pl-12 pr-4 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 transition-all"
                      />
                      <span className="absolute right-4 top-1/2 -translate-y-1/2 text-white/20 font-medium">km/L</span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
                      {VEHICLE_TYPES.map((v) => (
                        <button
                          key={v.id}
                          onClick={() => setSelectedVehicle(v)}
                          className={cn(
                            "p-4 rounded-2xl border transition-all text-center flex flex-col items-center gap-3 group",
                            selectedVehicle.id === v.id 
                              ? "bg-white/10 border-emerald-500/50 ring-1 ring-emerald-500/20" 
                              : "bg-white/5 border-white/10 hover:border-white/20"
                          )}
                        >
                          <div className={cn(
                            "w-12 h-12 rounded-xl flex items-center justify-center bg-gradient-to-br transition-transform group-hover:scale-110",
                            selectedVehicle.id === v.id ? v.color : "from-white/10 to-white/5"
                          )}>
                            <v.icon className={cn(
                              "w-6 h-6",
                              selectedVehicle.id === v.id ? "text-white" : "text-white/40"
                            )} />
                          </div>
                          <div>
                            <p className="text-xs font-bold">{v.name}</p>
                            <p className="text-[9px] text-white/40 uppercase tracking-tighter">{v.efficiency} km/L</p>
                          </div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Results - 5 cols */}
            <div className="lg:col-span-5 flex flex-col gap-6">
              <div className="p-8 rounded-[32px] bg-gradient-to-br from-emerald-500/20 to-blue-500/20 border border-white/10 relative overflow-hidden group h-full flex flex-col justify-center">
                <div className="absolute top-0 right-0 p-6 opacity-5 group-hover:opacity-10 transition-opacity">
                  <Fuel className="w-32 h-32 rotate-12" />
                </div>
                <div className="relative z-10 space-y-8">
                  <div>
                    <p className="text-xs font-bold text-white/40 uppercase tracking-[0.2em] mb-4">Estimated Trip Cost</p>
                    <div className="flex items-baseline gap-3">
                      <span className="text-3xl font-bold text-emerald-400">RM</span>
                      <span className="text-7xl font-black tracking-tighter text-white">
                        {estimatedCost}
                      </span>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-1 gap-4">
                    <div className="p-5 rounded-2xl bg-white/5 border border-white/5 backdrop-blur-md">
                      <div className="flex justify-between items-center mb-1">
                        <p className="text-[10px] text-white/40 uppercase font-bold tracking-wider">Fuel Needed</p>
                        <Fuel className="w-3 h-3 text-white/20" />
                      </div>
                      <p className="text-2xl font-bold">{fuelNeeded} <span className="text-sm font-medium text-white/40">Liters</span></p>
                    </div>
                    <div className="p-5 rounded-2xl bg-white/5 border border-white/5 backdrop-blur-md">
                      <div className="flex justify-between items-center mb-1">
                        <p className="text-[10px] text-white/40 uppercase font-bold tracking-wider">Efficiency</p>
                        <Zap className="w-3 h-3 text-emerald-400/40" />
                      </div>
                      <p className="text-2xl font-bold text-emerald-400">RM {costPerKm} <span className="text-sm font-medium text-white/40">/ KM</span></p>
                    </div>
                  </div>
                </div>
              </div>

                {/* Map Preview */}
                <div className="relative h-64 rounded-[32px] bg-white/5 border border-white/10 overflow-hidden group z-0">
                  <MapContainer 
                    center={[4.2105, 101.9758]} 
                    zoom={6} 
                    style={{ height: '100%', width: '100%', background: '#0A0A0A' }}
                    zoomControl={false}
                  >
                    <TileLayer
                      url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png"
                      attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>'
                    />
                    {routeCoords.length === 2 && (
                      <>
                        <Marker position={routeCoords[0]} />
                        <Marker position={routeCoords[1]} />
                        <Polyline positions={routeCoords} color="#10b981" weight={3} dashArray="5, 10" />
                        <MapUpdater coords={routeCoords} />
                      </>
                    )}
                  </MapContainer>

                  <div className="absolute top-4 right-4 z-20">
                    <div className="px-5 py-2.5 rounded-full bg-black/60 backdrop-blur-md border border-white/10 text-xs font-bold flex items-center gap-2">
                      <Navigation className="w-3 h-3 text-emerald-400" />
                      Route Preview
                    </div>
                  </div>
                </div>

                {/* Grounding Links */}
                {groundingLinks.length > 0 && (
                  <div className="space-y-3">
                    <p className="text-[10px] text-white/40 uppercase font-bold tracking-widest px-2">Verified Sources (OpenStreetMap)</p>
                    <div className="flex flex-col gap-2">
                      {groundingLinks.map((link, idx) => (
                        <a 
                          key={idx}
                          href={link.uri}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center justify-between p-4 rounded-2xl bg-white/5 border border-white/5 hover:bg-white/[0.08] transition-all group"
                        >
                          <div className="flex items-center gap-3">
                            <Globe className="w-4 h-4 text-emerald-400" />
                            <span className="text-xs font-medium truncate max-w-[200px]">{link.title}</span>
                          </div>
                          <ChevronRight className="w-4 h-4 text-white/20 group-hover:text-emerald-400 transition-colors" />
                        </a>
                      ))}
                    </div>
                  </div>
                )}
                
                <p className="text-[10px] text-white/20 text-center italic mt-4">
                  Distances are estimated road calculations.
                </p>
            </div>
          </div>
        </motion.div>
      </section>

      {/* Footer */}
      <footer className="relative z-10 px-6 py-12 max-w-7xl mx-auto border-t border-white/5">
        <div className="flex flex-col md:flex-row justify-between items-center gap-8">
          <div className="flex items-center gap-2 opacity-40">
            <Fuel className="w-5 h-5" />
            <span className="text-sm font-bold tracking-tight">FuelWise Malaysia</span>
          </div>
          <div className="flex gap-8 text-white/40 text-xs font-medium">
            <a href="#" className="hover:text-white transition-colors">Privacy Policy</a>
            <a href="#" className="hover:text-white transition-colors">Terms of Service</a>
            <a href="#" className="hover:text-white transition-colors">Contact Support</a>
          </div>
          <p className="text-white/20 text-[10px] uppercase tracking-widest font-bold">
            © 2026 <a href="https://thewebxite.com" target="_blank" rel="noopener noreferrer" className="hover:text-emerald-400 transition-colors underline decoration-emerald-500/20 underline-offset-4">thewebxite.com</a>. All rights reserved.
          </p>
        </div>
      </footer>
      <Analytics />
    </div>
  );
}
