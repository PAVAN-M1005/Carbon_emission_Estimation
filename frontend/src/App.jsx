import React, { useState, useEffect } from 'react';
import { 
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  PieChart, Pie, Cell, LineChart, Line
} from 'recharts';
import { 
  Leaf, Tractor, Wind, Activity, BarChart3, Database, ArrowRight, 
  CheckCircle, AlertCircle, Zap, Droplet, Thermometer, ServerOff
} from 'lucide-react';

// --- CONFIG ---
const API_URL = "http://localhost:8000/api";
// Updated COLORS array for the new Modern Indigo theme
// Colors: Indigo, Cyan, Emerald, Rose, Violet (High contrast, modern data look)
const COLORS = ['#4F46E5', '#06B6D4', '#10B981', '#F43F5E', '#8B5CF6']; 
// Define Tailwind classes for the primary theme color (Indigo 600)
const PRIMARY_COLOR_HEX = '#4F46E5'; // Indigo 600
const PRIMARY_COLOR_TAILWIND = 'indigo'; // Used for dynamic class names

// --- MOCK DATA & UTILS (Fallback for Demo/Preview) ---

const mockStats = {
  total_samples: 50000,
  avg_emission: 3500,
  min_emission: 100,
  max_emission: 9000,
};

const mockBreakdown = [
  { name: "Fuel", value: 20000, percent: 45 },
  { name: "Electricity", value: 8000, percent: 18 },
  { name: "Fertilizer", value: 12000, percent: 27 },
  { name: "Livestock", value: 5000, percent: 10 },
];

const mockModelComparison = {
  "Linear Regression": { mae: 150.1, rmse: 195.2, r2: 0.9010 },
  "Random Forest": { mae: 42.5, rmse: 60.1, r2: 0.9895 },
  "XGBoost": { mae: 39.9, rmse: 55.2, r2: 0.9930 }
};

const mockFeatures = [
  { name: "diesel_consumption_litres", value: 0.40 },
  { name: "nitrogen_fertilizer_kg", value: 0.28 },
  { name: "num_cows", value: 0.12 },
  { name: "electricity_kwh", value: 0.08 },
  { name: "num_goats", value: 0.04 },
  { name: "tractor_hours", value: 0.03 },
  { name: "pumping_hours", value: 0.02 },
  { name: "farm_area_acres", value: 0.01 },
  { name: "soil_type", value: 0.01 },
  { name: "crop_type", value: 0.01 },
];

// Local calculation logic (IPCC formulas)
const calculateMockEmission = (data) => {
    const GWP_N2O = 265;
    const GWP_CH4 = 28;

    const co2_fuel = data.diesel_consumption_litres * 2.68;
    const co2_elec = data.electricity_kwh * 0.5;
    const n2o_emit = data.nitrogen_fertilizer_kg * 0.01 * (44/28) * GWP_N2O;
    const ch4_cows = data.num_cows * (100/365) * 30 * GWP_CH4;
    const ch4_goats = data.num_goats * (5/365) * 30 * GWP_CH4;
    
    const total = co2_fuel + co2_elec + n2o_emit + ch4_cows + ch4_goats;
    
    return {
        total_co2e: parseFloat(total.toFixed(2)),
        breakdown: {
            "Fuel": parseFloat(co2_fuel.toFixed(2)),
            "Electricity": parseFloat(co2_elec.toFixed(2)),
            "Fertilizer (N2O)": parseFloat(n2o_emit.toFixed(2)),
            "Livestock (CH4)": parseFloat((ch4_cows + ch4_goats).toFixed(2))
        },
        model_used: data.selected_model + " (Simulation)"
    };
};


// --- COMPONENTS ---

const Card = ({ children, className = "" }) => (
  <div className={`bg-white rounded-xl shadow-sm border border-gray-100 p-6 ${className}`}>
    {children}
  </div>
);

const StatCard = ({ title, value, icon: Icon, color }) => (
  <Card className="border-l-4" style={{ borderLeftColor: color }}>
    <div className="flex items-center justify-between">
      <div>
        <p className="text-sm text-gray-500 font-medium">{title}</p>
        <h3 className="text-2xl font-bold text-gray-900 mt-1">{value.toLocaleString()}</h3> {/* Use toLocaleString for clarity */}
      </div>
      <div className={`p-3 rounded-full bg-opacity-10`} style={{ backgroundColor: `${color}20` }}>
        <Icon className="w-6 h-6" style={{ color: color }} />
      </div>
    </div>
  </Card>
);

// --- DASHBOARD SECTIONS ---

const DashboardOverview = ({ stats, breakdown }) => (
  <div className="space-y-6 animate-fadeIn">
    {/* Stat Cards using Indigo, Emerald, Gray, Rose/Red */}
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
      <StatCard title="Total Samples" value={stats.total_samples || 0} icon={Database} color="#4F46E5" /> {/* Indigo */}
      <StatCard title="Avg Emission (kg)" value={Math.round(stats.avg_emission || 0)} icon={Wind} color="#10B981" /> {/* Emerald */}
      <StatCard title="Lowest Emission" value={Math.round(stats.min_emission || 0)} icon={ArrowRight} color="#4B5563" /> {/* Gray/Stone */}
      <StatCard title="Highest Emission" value={Math.round(stats.max_emission || 0)} icon={AlertCircle} color="#F43F5E" /> {/* Rose/Red for alert */}
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <Card>
        <h3 className="text-lg font-bold text-gray-800 mb-4">Emission Source Breakdown</h3>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={breakdown}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={80}
                paddingAngle={5}
                dataKey="value"
              >
                {breakdown.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <Card>
        <h3 className="text-lg font-bold text-gray-800 mb-4">Source Distribution (%)</h3>
        <div className="space-y-4">
          {breakdown.map((item, idx) => (
            <div key={idx} className="space-y-1">
              <div className="flex justify-between text-sm">
                <span className="font-medium text-gray-700">{item.name}</span>
                <span className="text-gray-500">{item.percent}%</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2.5">
                {/* Use indigo as the main progress bar color */}
                <div 
                  className="bg-indigo-600 h-2.5 rounded-full transition-all duration-500" 
                  style={{ width: `${item.percent}%` }}
                ></div>
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  </div>
);

const ModelComparison = ({ models }) => {
  if (!models) return <div>Loading...</div>;

  const data = Object.entries(models).map(([name, metrics]) => ({
    name,
    ...metrics
  }));

  return (
    <div className="space-y-6 animate-fadeIn">
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* R2 Score: Indigo */}
        <Card className="text-center">
          <h4 className="text-indigo-600 font-bold">R² Score</h4>
          <p className="text-sm text-gray-500 mt-2">Higher is better</p>
          <div className="mt-4 h-40">
             <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data}>
                  <XAxis dataKey="name" hide />
                  <Tooltip />
                  <Bar dataKey="r2" fill="#4F46E5" radius={[4, 4, 0, 0]} />
                </BarChart>
             </ResponsiveContainer>
          </div>
        </Card>
        {/* RMSE: Cyan */}
        <Card className="text-center">
          <h4 className="text-cyan-600 font-bold">RMSE</h4>
          <p className="text-sm text-gray-500 mt-2">Lower is better</p>
          <div className="mt-4 h-40">
             <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data}>
                  <XAxis dataKey="name" hide />
                  <Tooltip />
                  <Bar dataKey="rmse" fill="#06B6D4" radius={[4, 4, 0, 0]} />
                </BarChart>
             </ResponsiveContainer>
          </div>
        </Card>
        {/* MAE: Emerald */}
        <Card className="text-center">
          <h4 className="text-emerald-600 font-bold">MAE</h4>
          <p className="text-sm text-gray-500 mt-2">Lower is better</p>
          <div className="mt-4 h-40">
             <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data}>
                  <XAxis dataKey="name" hide />
                  <Tooltip />
                  <Bar dataKey="mae" fill="#10B981" radius={[4, 4, 0, 0]} />
                </BarChart>
             </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <Card>
        <h3 className="text-lg font-bold text-gray-800 mb-4">Detailed Performance Metrics</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-gray-50 border-b border-gray-200">
                <th className="p-4 text-sm font-semibold text-gray-600">Model Name</th>
                <th className="p-4 text-sm font-semibold text-gray-600">R² Score</th>
                <th className="p-4 text-sm font-semibold text-gray-600">RMSE</th>
                <th className="p-4 text-sm font-semibold text-gray-600">MAE</th>
              </tr>
            </thead>
            <tbody>
              {data.map((row, idx) => (
                <tr key={idx} className="border-b border-gray-100 hover:bg-gray-50">
                  <td className="p-4 font-medium text-gray-800">{row.name}</td>
                  <td className="p-4 text-indigo-600 font-bold">{row.r2.toFixed(4)}</td>
                  <td className="p-4 text-gray-600">{row.rmse.toFixed(2)}</td>
                  <td className="p-4 text-gray-600">{row.mae.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
};

const FeatureImportance = ({ features }) => (
  <div className="space-y-6 animate-fadeIn">
    <Card>
      <h3 className="text-lg font-bold text-gray-800 mb-6">Top 10 Driver Features (Random Forest)</h3>
      <div className="h-96">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart layout="vertical" data={features} margin={{ left: 40 }}>
            <CartesianGrid strokeDasharray="3 3" horizontal={false} />
            <XAxis type="number" />
            <YAxis dataKey="name" type="category" width={150} tick={{fontSize: 12}} />
            <Tooltip cursor={{fill: '#EEF2FF'}} /> {/* Use Indigo-50 light color for cursor */}
            {/* Use the primary color Indigo for the feature importance chart */}
            <Bar dataKey="value" fill="#4F46E5" radius={[0, 4, 4, 0]} barSize={20} /> 
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Use complementary colors for callout cards */}
        <Card>
            <h4 className="font-bold text-gray-700 flex items-center gap-2">
                <Tractor className="w-4 h-4 text-indigo-500"/> Diesel Usage
            </h4>
            <p className="text-sm text-gray-500 mt-2">Often the highest contributor due to heavy machinery operations.</p>
        </Card>
        <Card>
            <h4 className="font-bold text-gray-700 flex items-center gap-2">
                <Leaf className="w-4 h-4 text-emerald-500"/> Nitrogen
            </h4>
            <p className="text-sm text-gray-500 mt-2">Fertilizer application releases N₂O, a potent greenhouse gas.</p>
        </Card>
        <Card>
            <h4 className="font-bold text-gray-700 flex items-center gap-2">
                <Zap className="w-4 h-4 text-cyan-500"/> Livestock
            </h4>
            <p className="text-sm text-gray-500 mt-2">Methane from enteric fermentation significantly impacts total CO₂e.</p>
        </Card>
    </div>
  </div>
);

// --- PREDICTION FORM ---

const PredictionForm = ({ onSubmit, result, loading, isDemo }) => {
  const [formData, setFormData] = useState({
    crop_type: 'Wheat',
    nitrogen_fertilizer_kg: 100,
    organic_manure_kg: 50,
    soil_type: 'Loamy',
    diesel_consumption_litres: 50,
    tractor_hours: 10,
    electricity_kwh: 100,
    num_cows: 5,
    num_goats: 0,
    manure_system: 'Solid',
    pumping_hours: 20,
    water_usage_litres: 5000,
    farm_area_acres: 10,
    farming_method: 'Chemical',
    selected_model: 'XGBoost'
  });

  const handleChange = (e) => {
    const { name, value, type } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'number' ? parseFloat(value) || 0 : value
    }));
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    onSubmit(formData);
  };
  
  // Use Indigo for the prediction section
  const formColor = PRIMARY_COLOR_TAILWIND; 

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 animate-fadeIn">
      <div className="lg:col-span-2">
        <Card>
            <div className="mb-6 border-b pb-4 flex justify-between items-start">
                <div>
                    <h2 className="text-2xl font-bold text-gray-800">Farm Parameters</h2>
                    <p className="text-gray-500">Enter your agricultural details below.</p>
                </div>
                {isDemo && (
                    <span className="bg-yellow-100 text-yellow-800 text-xs px-2 py-1 rounded-full flex items-center gap-1 border border-yellow-200">
                        <ServerOff className="w-3 h-3"/> Demo Mode
                    </span>
                )}
            </div>
          <form onSubmit={handleSubmit} className="space-y-8">
            {/* Section 1 */}
            <div className="space-y-4">
              <h3 className={`text-lg font-semibold text-${formColor}-700 flex items-center gap-2`}>
                <Leaf className="w-5 h-5"/> Crop & Soil
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700">Crop Type</label>
                  <select name="crop_type" value={formData.crop_type} onChange={handleChange} className={`mt-1 block w-full rounded-md border border-gray-300 p-2 focus:ring-${formColor}-500 focus:border-${formColor}-500`}>
                    {['Wheat', 'Rice', 'Corn', 'Soybean', 'Cotton', 'Vegetables'].map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Soil Type</label>
                  <select name="soil_type" value={formData.soil_type} onChange={handleChange} className={`mt-1 block w-full rounded-md border border-gray-300 p-2 focus:ring-${formColor}-500 focus:border-${formColor}-500`}>
                    {['Clay', 'Sandy', 'Loamy', 'Silty'].map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Nitrogen Fertilizer (kg)</label>
                  <input type="number" name="nitrogen_fertilizer_kg" value={formData.nitrogen_fertilizer_kg} onChange={handleChange} className={`mt-1 block w-full rounded-md border border-gray-300 p-2 focus:ring-${formColor}-500 focus:border-${formColor}-500`} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Organic Manure (kg)</label>
                  <input type="number" name="organic_manure_kg" value={formData.organic_manure_kg} onChange={handleChange} className={`mt-1 block w-full rounded-md border border-gray-300 p-2 focus:ring-${formColor}-500 focus:border-${formColor}-500`} />
                </div>
              </div>
            </div>

            {/* Section 2 */}
            <div className="space-y-4 border-t pt-4">
              <h3 className={`text-lg font-semibold text-${formColor}-700 flex items-center gap-2`}>
                <Tractor className="w-5 h-5"/> Energy & Machinery
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700">Diesel (Litres)</label>
                  <input type="number" name="diesel_consumption_litres" value={formData.diesel_consumption_litres} onChange={handleChange} className={`mt-1 block w-full rounded-md border border-gray-300 p-2 focus:ring-${formColor}-500 focus:border-${formColor}-500`} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Tractor Hours</label>
                  <input type="number" name="tractor_hours" value={formData.tractor_hours} onChange={handleChange} className={`mt-1 block w-full rounded-md border border-gray-300 p-2 focus:ring-${formColor}-500 focus:border-${formColor}-500`} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Electricity (kWh)</label>
                  <input type="number" name="electricity_kwh" value={formData.electricity_kwh} onChange={handleChange} className={`mt-1 block w-full rounded-md border border-gray-300 p-2 focus:ring-${formColor}-500 focus:border-${formColor}-500`} />
                </div>
              </div>
            </div>

            {/* Section 3 */}
            <div className="space-y-4 border-t pt-4">
              <h3 className={`text-lg font-semibold text-${formColor}-700 flex items-center gap-2`}>
                <Wind className="w-5 h-5"/> Livestock
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700">Cows (Heads)</label>
                  <input type="number" name="num_cows" value={formData.num_cows} onChange={handleChange} className={`mt-1 block w-full rounded-md border border-gray-300 p-2 focus:ring-${formColor}-500 focus:border-${formColor}-500`} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Goats (Heads)</label>
                  <input type="number" name="num_goats" value={formData.num_goats} onChange={handleChange} className={`mt-1 block w-full rounded-md border border-gray-300 p-2 focus:ring-${formColor}-500 focus:border-${formColor}-500`} />
                </div>
                <div>
                    <label className="block text-sm font-medium text-gray-700">Manure System</label>
                    <select name="manure_system" value={formData.manure_system} onChange={handleChange} className={`mt-1 block w-full rounded-md border border-gray-300 p-2 focus:ring-${formColor}-500 focus:border-${formColor}-500`}>
                        {['Solid', 'Liquid', 'Daily_Spread', 'Anaerobic_Lagoon'].map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                </div>
              </div>
            </div>

            {/* Section 4 */}
            <div className="space-y-4 border-t pt-4">
              <h3 className={`text-lg font-semibold text-${formColor}-700 flex items-center gap-2`}>
                <Droplet className="w-5 h-5"/> Water & Land
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700">Farm Area (Acres)</label>
                  <input type="number" name="farm_area_acres" value={formData.farm_area_acres} onChange={handleChange} className={`mt-1 block w-full rounded-md border border-gray-300 p-2 focus:ring-${formColor}-500 focus:border-${formColor}-500`} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Farming Method</label>
                  <select name="farming_method" value={formData.farming_method} onChange={handleChange} className={`mt-1 block w-full rounded-md border border-gray-300 p-2 focus:ring-${formColor}-500 focus:border-${formColor}-500`}>
                        {['Organic', 'Chemical'].map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Water Usage (L)</label>
                  <input type="number" name="water_usage_litres" value={formData.water_usage_litres} onChange={handleChange} className={`mt-1 block w-full rounded-md border border-gray-300 p-2 focus:ring-${formColor}-500 focus:border-${formColor}-500`} />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700">Pumping Hours</label>
                  <input type="number" name="pumping_hours" value={formData.pumping_hours} onChange={handleChange} className={`mt-1 block w-full rounded-md border border-gray-300 p-2 focus:ring-${formColor}-500 focus:border-${formColor}-500`} />
                </div>
              </div>
            </div>
            
            <div className="border-t pt-6 flex flex-col md:flex-row items-end gap-4">
                <div className="flex-1 w-full">
                    <label className="block text-sm font-bold text-gray-700 mb-1">Select Model</label>
                    <select name="selected_model" value={formData.selected_model} onChange={handleChange} className={`block w-full rounded-md border-2 border-${formColor}-100 p-3 focus:ring-${formColor}-500 focus:border-${formColor}-500`}>
                        <option value="Linear Regression">Linear Regression</option>
                        <option value="Random Forest">Random Forest</option>
                        <option value="XGBoost">XGBoost</option>
                    </select>
                </div>
                <button 
                    type="submit" 
                    disabled={loading}
                    className={`w-full md:w-auto px-8 py-3 bg-${formColor}-600 text-white font-bold rounded-lg hover:bg-${formColor}-700 transition-colors shadow-lg flex items-center justify-center gap-2`}
                >
                    {loading ? 'Calculating...' : 'Predict Emissions'} <ArrowRight className="w-5 h-5"/>
                </button>
            </div>
          </form>
        </Card>
      </div>

      {/* Results Panel */}
      <div className="lg:col-span-1">
        <div className="sticky top-6 space-y-6">
            {result ? (
                <Card className={`border-${formColor}-200 bg-${formColor}-50`}>
                    <h3 className="text-xl font-bold text-stone-900 mb-2">Prediction Results</h3>
                    <div className="text-center py-6">
                        <span className={`text-sm text-${formColor}-600 font-semibold uppercase tracking-wider`}>Total CO₂ Equivalent</span>
                        <div className={`text-5xl font-bold text-${formColor}-700 my-2`}>
                            {result.total_co2e} <span className={`text-lg font-medium text-${formColor}-500`}>kg</span>
                        </div>
                        <div className="inline-flex items-center gap-1 px-3 py-1 bg-white rounded-full shadow-sm text-xs text-gray-500 mt-2">
                            <Activity className="w-3 h-3"/> using {result.model_used}
                        </div>
                    </div>
                    
                    <div className="space-y-3 mt-4">
                        <h4 className="text-sm font-bold text-gray-700 border-b pb-2">Contribution Breakdown</h4>
                        {Object.entries(result.breakdown).map(([key, val]) => {
                            const percent = Math.min(100, Math.round((val / result.total_co2e) * 100));
                            return (
                                <div key={key}>
                                    <div className="flex justify-between text-xs mb-1">
                                        <span>{key}</span>
                                        <span className="font-mono">{val} kg</span>
                                    </div>
                                    <div className={`w-full bg-${formColor}-200 rounded-full h-1.5`}>
                                        <div className={`bg-${formColor}-600 h-1.5 rounded-full`} style={{width: `${percent}%`}}></div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </Card>
            ) : (
                <Card className="text-center py-12 text-gray-400 border-dashed">
                    <Leaf className="w-12 h-12 mx-auto mb-4 opacity-50"/>
                    <p>Fill the form and run prediction to see emission estimates.</p>
                </Card>
            )}
        </div>
      </div>
    </div>
  );
};

// --- MAIN APP COMPONENT ---

export default function AgriCarbonApp() {
  const [view, setView] = useState('dashboard');
  const [stats, setStats] = useState({});
  const [modelComparison, setModelComparison] = useState(null);
  const [features, setFeatures] = useState([]);
  const [breakdown, setBreakdown] = useState([]);
  const [loading, setLoading] = useState(true);
  const [predictResult, setPredictResult] = useState(null);
  const [predictLoading, setPredictLoading] = useState(false);
  const [isDemoMode, setIsDemoMode] = useState(false);

  const fetchData = async () => {
    console.log("Attempting to fetch data from backend...");
    try {
      // Create a timeout promise to fail fast if backend isn't there
      const timeout = new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Timeout')), 1000)
      );

      const fetchWithTimeout = (url) => Promise.race([fetch(url), timeout]);

      // Note: We use Promise.allSettled here to ensure we don't block on a single failure
      const results = await Promise.allSettled([
        fetchWithTimeout(`${API_URL}/dataset/stats`),
        fetchWithTimeout(`${API_URL}/models/comparison`),
        fetchWithTimeout(`${API_URL}/analytics/feature-importance`),
        fetchWithTimeout(`${API_URL}/analytics/emission-breakdown`)
      ]);

      const successful = results.filter(r => r.status === 'fulfilled' && r.value.ok).map(r => r.value);
      
      if (successful.length > 0) {
        console.log("Successfully fetched data from backend.");
        const [statsRes, modelsRes, featsRes, breakRes] = successful;
        
        // Only set data if all were successful to avoid partial state
        if (successful.length === 4) {
            setStats(await statsRes.json());
            setModelComparison(await modelsRes.json());
            setFeatures(await featsRes.json());
            setBreakdown(await breakRes.json());
            setIsDemoMode(false);
        } else {
            throw new Error("Partial backend data received. Switching to Demo Mode.");
        }
      } else {
        throw new Error("Backend unreachable or all endpoints failed.");
      }

      setLoading(false);

    } catch (err) {
      console.warn("Backend unreachable, switching to Demo Mode with mock data.", err.message);
      // Fallback to mock data on failure/timeout
      setStats(mockStats);
      setModelComparison(mockModelComparison);
      setFeatures(mockFeatures);
      setBreakdown(mockBreakdown);
      setIsDemoMode(true);
      console.log("DEMO MODE STATS LOADED:", mockStats);
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handlePrediction = async (data) => {
    setPredictLoading(true);
    
    // If we are already in demo mode or the fetch fails, use local calc
    if (isDemoMode) {
        // Simulate network delay for realism
        await new Promise(resolve => setTimeout(resolve, 600));
        setPredictResult(calculateMockEmission(data));
        setPredictLoading(false);
        return;
    }

    try {
      const res = await fetch(`${API_URL}/predict`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      if (!res.ok) throw new Error("API Error");
      const result = await res.json();
      setPredictResult(result);
    } catch (err) {
      console.error("Prediction failed, falling back to local calculation", err);
      setPredictResult(calculateMockEmission(data));
      // Optionally switch entirely to demo mode if one call fails
      setIsDemoMode(true); 
    }
    setPredictLoading(false);
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-indigo-50/30 font-sans text-gray-800">
      {/* Header - Stays Indigo for consistency */}
      <header className="bg-white shadow-sm border-b border-gray-100 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="bg-indigo-600 p-2 rounded-lg">
                <Leaf className="w-6 h-6 text-white" />
            </div>
            <h1 className="text-xl font-bold text-gray-900 tracking-tight">AgriCarbon<span className="text-indigo-600">AI</span></h1>
          </div>
          <div className="flex items-center gap-4">
            {isDemoMode && (
                <span className="hidden md:flex items-center gap-1 text-xs font-medium text-yellow-700 bg-yellow-50 px-3 py-1 rounded-full border border-yellow-200">
                    <ServerOff className="w-3 h-3"/> Backend Offline (Demo Mode)
                </span>
            )}
            <nav className="flex space-x-1 bg-gray-100 p-1 rounded-lg">
                <button 
                onClick={() => setView('dashboard')}
                className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${view === 'dashboard' ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                >
                Dashboard
                </button>
                <button 
                onClick={() => setView('predict')}
                className={`px-4 py-2 text-sm font-medium rounded-md transition-colors ${view === 'predict' ? 'bg-white text-indigo-700 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                >
                New Prediction
                </button>
            </nav>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {loading ? (
           <div className="flex justify-center items-center h-96">
             <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-indigo-600"></div>
           </div>
        ) : view === 'dashboard' ? (
          <div className="space-y-8">
            <div className="flex justify-between items-end">
                <div>
                    <h2 className="text-3xl font-bold text-gray-900">Analytics Overview</h2>
                    <p className="text-gray-500 mt-1">Real-time insights from agricultural data.</p>
                </div>
                {isDemoMode && (
                    <div className="text-right hidden lg:block">
                        <p className="text-xs text-gray-400">Data Source: Synthetic (Local)</p>
                    </div>
                )}
            </div>

            {/* Tabs for sub-dashboard */}
            <div className="space-y-8">
               <section>
                  <h3 className="text-xl font-bold text-gray-800 mb-4 flex items-center gap-2">
                    {/* Primary color for Dashboard title */}
                    <Activity className="w-5 h-5 text-indigo-500"/> Performance Metrics
                  </h3>
                  <DashboardOverview stats={stats} breakdown={breakdown} />
               </section>

               <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    <section>
                         <h3 className="text-xl font-bold text-gray-800 mb-4 flex items-center gap-2">
                            {/* Primary color for Dashboard title */}
                            <BarChart3 className="w-5 h-5 text-indigo-500"/> Model Benchmarks
                         </h3>
                         <ModelComparison models={modelComparison} />
                    </section>
                    <section>
                         <h3 className="text-xl font-bold text-gray-800 mb-4 flex items-center gap-2">
                            {/* Primary color for Dashboard title */}
                            <Thermometer className="w-5 h-5 text-indigo-500"/> Impact Factors
                         </h3>
                         <FeatureImportance features={features} />
                    </section>
               </div>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div>
                <h2 className="text-3xl font-bold text-gray-900">Emission Estimator</h2>
                <p className="text-gray-500 mt-1">Use ML models to predict farm carbon footprint.</p>
            </div>
            <PredictionForm onSubmit={handlePrediction} result={predictResult} loading={predictLoading} isDemo={isDemoMode} />
          </div>
        )}
      </main>
    </div>
  );
}