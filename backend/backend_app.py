import os
import json
import joblib
import asyncio
import numpy as np
import pandas as pd
from typing import List, Optional, Dict, Any
from datetime import datetime
from pydantic import BaseModel
from fastapi import FastAPI, HTTPException, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

# ML Libraries
from sklearn.model_selection import train_test_split
from sklearn.linear_model import LinearRegression
from sklearn.ensemble import RandomForestRegressor
from sklearn.preprocessing import LabelEncoder, StandardScaler
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score
import xgboost as xgb

# MongoDB Motor (Async)
from motor.motor_asyncio import AsyncIOMotorClient

# --- CONFIGURATION & CONSTANTS ---
MONGO_URL = os.getenv("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = "agri_carbon_db"
MODEL_DIR = "models"
DATASET_NAME = "synthetic_agriculture_dataset.csv"
DATASET_SIZE = 400

# IPCC GWP Factors
GWP_N2O = 265
GWP_CH4 = 28

# --- DATA MODELS ---

class PredictionInput(BaseModel):
    crop_type: str
    nitrogen_fertilizer_kg: float
    organic_manure_kg: float
    soil_type: str
    diesel_consumption_litres: float
    tractor_hours: float
    electricity_kwh: float
    num_cows: int
    num_goats: int
    manure_system: str
    pumping_hours: float
    water_usage_litres: float
    farm_area_acres: float
    farming_method: str
    selected_model: str = "Random Forest"

class PredictionOutput(BaseModel):
    total_co2e: float
    breakdown: Dict[str, float]
    model_used: str
    timestamp: datetime

# --- ML PIPELINE CLASS ---

class AgriMLPipeline:
    def __init__(self):
        self.models = {}
        self.encoders = {}
        self.scaler = None
        self.feature_names = []
        self.metadata = {}
        self.data = None
        
        if not os.path.exists(MODEL_DIR):
            os.makedirs(MODEL_DIR)

    def generate_synthetic_data(self):
        """Generates 400 samples of agricultural data with calculated emissions."""
        np.random.seed(42)
        
        data = {
            'crop_type': np.random.choice(['Wheat', 'Rice', 'Corn', 'Soybean', 'Cotton', 'Vegetables'], DATASET_SIZE),
            'nitrogen_fertilizer_kg': np.random.uniform(50, 300, DATASET_SIZE),
            'organic_manure_kg': np.random.uniform(0, 500, DATASET_SIZE),
            'soil_type': np.random.choice(['Clay', 'Sandy', 'Loamy', 'Silty'], DATASET_SIZE),
            'diesel_consumption_litres': np.random.uniform(10, 200, DATASET_SIZE),
            'tractor_hours': np.random.uniform(5, 100, DATASET_SIZE),
            'electricity_kwh': np.random.uniform(0, 500, DATASET_SIZE),
            'num_cows': np.random.randint(0, 51, DATASET_SIZE),
            'num_goats': np.random.randint(0, 101, DATASET_SIZE),
            'manure_system': np.random.choice(['Solid', 'Liquid', 'Daily_Spread', 'Anaerobic_Lagoon'], DATASET_SIZE),
            'pumping_hours': np.random.uniform(0, 100, DATASET_SIZE),
            'water_usage_litres': np.random.uniform(1000, 50000, DATASET_SIZE),
            'farm_area_acres': np.random.uniform(5, 100, DATASET_SIZE),
            'farming_method': np.random.choice(['Organic', 'Chemical'], DATASET_SIZE)
        }
        
        df = pd.DataFrame(data)
        
        # Calculate Emissions (Target)
        co2_fuel = df['diesel_consumption_litres'] * 2.68
        co2_elec = df['electricity_kwh'] * 0.5
        # N2O from fertilizer: kg * 0.01 emission factor * (44/28 conversion N to N2O) * GWP
        n2o_emit = df['nitrogen_fertilizer_kg'] * 0.01 * (44/28) * GWP_N2O
        # CH4 from livestock
        ch4_cows = df['num_cows'] * (100/365) * 30 * GWP_CH4 # Simplified annual logic distributed
        ch4_goats = df['num_goats'] * (5/365) * 30 * GWP_CH4
        
        df['co2e_total'] = co2_fuel + co2_elec + n2o_emit + ch4_cows + ch4_goats
        
        # Save pure data for stats
        self.data = df.copy()
        return df

    def feature_engineering(self, df, is_training=True):
        """Applies feature engineering and encoding."""
        df_eng = df.copy()
        
        # Derived Features
        df_eng['fertilizer_per_acre'] = df_eng['nitrogen_fertilizer_kg'] / df_eng['farm_area_acres']
        df_eng['diesel_per_acre'] = df_eng['diesel_consumption_litres'] / df_eng['farm_area_acres']
        df_eng['livestock_total'] = df_eng['num_cows'] + (df_eng['num_goats'] * 0.1)
        df_eng['irrigation_intensity'] = df_eng['pumping_hours'] / df_eng['farm_area_acres']
        
        cat_cols = ['crop_type', 'soil_type', 'manure_system', 'farming_method']
        
        if is_training:
            self.encoders = {}
            for col in cat_cols:
                le = LabelEncoder()
                df_eng[col] = le.fit_transform(df_eng[col])
                self.encoders[col] = le
                joblib.dump(le, f"{MODEL_DIR}/{col}_encoder.pkl")
        else:
            for col in cat_cols:
                if col in self.encoders:
                    # Handle unseen labels carefully or assume robust input
                    # For demo simplicity, we map directly, assuming UI restricts choices
                    try:
                        df_eng[col] = self.encoders[col].transform(df_eng[col])
                    except:
                        # Fallback for unseen data in demo
                        df_eng[col] = 0 
        
        return df_eng

    def train_models(self):
        print("Starting Model Training...")
        df = self.generate_synthetic_data()
        
        # Save dataset with specific name
        df.to_csv(f"{MODEL_DIR}/{DATASET_NAME}", index=False)
        
        X_raw = df.drop(columns=['co2e_total'])
        y = df['co2e_total']
        
        X_eng = self.feature_engineering(X_raw, is_training=True)
        
        # Split
        X_train, X_test, y_train, y_test = train_test_split(X_eng, y, test_size=0.2, random_state=42)
        
        # Scaling
        self.scaler = StandardScaler()
        X_train_scaled = self.scaler.fit_transform(X_train)
        X_test_scaled = self.scaler.transform(X_test)
        self.feature_names = X_eng.columns.tolist()
        
        joblib.dump(self.scaler, f"{MODEL_DIR}/scaler.pkl")
        joblib.dump(self.feature_names, f"{MODEL_DIR}/feature_names.pkl")
        
        # Define Models
        models_to_train = {
            "Linear Regression": LinearRegression(),
            "Random Forest": RandomForestRegressor(n_estimators=100, max_depth=10, random_state=42),
            "XGBoost": xgb.XGBRegressor(n_estimators=100, max_depth=6, learning_rate=0.1, random_state=42)
        }
        
        metrics = {}
        
        for name, model in models_to_train.items():
            model.fit(X_train_scaled, y_train)
            preds = model.predict(X_test_scaled)
            
            metrics[name] = {
                "mae": float(mean_absolute_error(y_test, preds)),
                "rmse": float(np.sqrt(mean_squared_error(y_test, preds))),
                "r2": float(r2_score(y_test, preds))
            }
            
            joblib.dump(model, f"{MODEL_DIR}/{name.replace(' ', '_').lower()}.pkl")
            self.models[name] = model
            
        # Save Metadata
        self.metadata = metrics
        with open(f"{MODEL_DIR}/metadata.json", "w") as f:
            json.dump(metrics, f)
            
        print("Training Complete. Metrics:", metrics)
        return metrics

    def load_models(self):
        """Loads models and artifacts from disk."""
        try:
            self.scaler = joblib.load(f"{MODEL_DIR}/scaler.pkl")
            self.feature_names = joblib.load(f"{MODEL_DIR}/feature_names.pkl")
            
            # Load Encoders
            cat_cols = ['crop_type', 'soil_type', 'manure_system', 'farming_method']
            for col in cat_cols:
                self.encoders[col] = joblib.load(f"{MODEL_DIR}/{col}_encoder.pkl")
            
            # Load Models
            model_files = {
                "Linear Regression": "linear_regression.pkl",
                "Random Forest": "random_forest.pkl",
                "XGBoost": "xgboost.pkl"
            }
            for name, file in model_files.items():
                self.models[name] = joblib.load(f"{MODEL_DIR}/{file}")
                
            # Load Metadata
            if os.path.exists(f"{MODEL_DIR}/metadata.json"):
                with open(f"{MODEL_DIR}/metadata.json", "r") as f:
                    self.metadata = json.load(f)
                    
            # Load specific dataset for stats consistency
            dataset_path = f"{MODEL_DIR}/{DATASET_NAME}"
            if os.path.exists(dataset_path):
                self.data = pd.read_csv(dataset_path)
            else:
                # Fallback: Regenerate if file missing
                self.generate_synthetic_data()
                
            print("Models loaded successfully.")
            return True
        except Exception as e:
            print(f"Model loading failed ({e}). Triggering training.")
            return False

    def predict(self, input_data: PredictionInput):
        # 1. Prepare DataFrame
        input_dict = input_data.dict(exclude={'selected_model'})
        df_input = pd.DataFrame([input_dict])
        
        # 2. Feature Engineering
        df_eng = self.feature_engineering(df_input, is_training=False)
        
        # 3. Scale
        # Ensure columns are in correct order
        df_eng = df_eng[self.feature_names]
        X_scaled = self.scaler.transform(df_eng)
        
        # 4. Predict
        model_name = input_data.selected_model
        if model_name not in self.models:
            raise HTTPException(status_code=400, detail="Model not found")
            
        prediction = float(self.models[model_name].predict(X_scaled)[0])
        
        # 5. Calculate Breakdown (Analytical, not ML derived)
        # We calculate the deterministic components to show user where emission comes from
        co2_fuel = input_data.diesel_consumption_litres * 2.68
        co2_elec = input_data.electricity_kwh * 0.5
        n2o_emit = input_data.nitrogen_fertilizer_kg * 0.01 * (44/28) * GWP_N2O
        ch4_cows = input_data.num_cows * (100/365) * 30 * GWP_CH4
        ch4_goats = input_data.num_goats * (5/365) * 30 * GWP_CH4
        
        breakdown = {
            "Fuel": round(co2_fuel, 2),
            "Electricity": round(co2_elec, 2),
            "Fertilizer (N2O)": round(n2o_emit, 2),
            "Livestock (CH4)": round(ch4_cows + ch4_goats, 2)
        }
        
        return prediction, breakdown

# --- APP SETUP ---

pipeline = AgriMLPipeline()
db_client = None
predictions_collection = None

# In-memory fallback for demo purposes if MongoDB isn't running
in_memory_predictions = []

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    global db_client, predictions_collection
    
    # Check if models exist, else train
    if not pipeline.load_models():
        pipeline.train_models()
        
    # Connect to DB
    try:
        db_client = AsyncIOMotorClient(MONGO_URL, serverSelectionTimeoutMS=2000)
        # Check connection
        await db_client.server_info()
        db = db_client[DB_NAME]
        predictions_collection = db["predictions"]
        print("Connected to MongoDB")
    except Exception as e:
        print(f"MongoDB connection failed: {e}. Using in-memory storage.")
        predictions_collection = None

    yield
    
    # Shutdown
    if db_client:
        db_client.close()

app = FastAPI(title="AgriCarbon AI", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# --- ENDPOINTS ---

@app.post("/api/predict")
async def predict_emission(input_data: PredictionInput):
    try:
        total_pred, breakdown = pipeline.predict(input_data)
        
        result = {
            "total_co2e": round(total_pred, 2),
            "breakdown": breakdown,
            "model_used": input_data.selected_model,
            "timestamp": datetime.now().isoformat()
        }
        
        # Save to DB
        if predictions_collection is not None:
            await predictions_collection.insert_one(result.copy())
        else:
            in_memory_predictions.append(result)
            
        return result
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/models/comparison")
def get_model_comparison():
    return pipeline.metadata

@app.get("/api/analytics/feature-importance")
def get_feature_importance():
    if "Random Forest" not in pipeline.models:
        return []
    
    rf_model = pipeline.models["Random Forest"]
    importances = rf_model.feature_importances_
    features = pipeline.feature_names
    
    # Create sorted list
    feat_imp = [{"name": f, "value": float(i)} for f, i in zip(features, importances)]
    feat_imp = sorted(feat_imp, key=lambda x: x['value'], reverse=True)[:10]
    return feat_imp

@app.get("/api/analytics/emission-breakdown")
def get_emission_breakdown():
    # Calculate average breakdown from synthetic dataset
    df = pipeline.data
    if df is None:
        return {}
        
    co2_fuel = (df['diesel_consumption_litres'] * 2.68).mean()
    co2_elec = (df['electricity_kwh'] * 0.5).mean()
    n2o_emit = (df['nitrogen_fertilizer_kg'] * 0.01 * (44/28) * GWP_N2O).mean()
    ch4_emit = ((df['num_cows'] * (100/365) * 30 * GWP_CH4) + (df['num_goats'] * (5/365) * 30 * GWP_CH4)).mean()
    
    total = co2_fuel + co2_elec + n2o_emit + ch4_emit
    
    return [
        {"name": "Fuel", "value": round(co2_fuel, 2), "percent": round((co2_fuel/total)*100, 1)},
        {"name": "Electricity", "value": round(co2_elec, 2), "percent": round((co2_elec/total)*100, 1)},
        {"name": "Fertilizer", "value": round(n2o_emit, 2), "percent": round((n2o_emit/total)*100, 1)},
        {"name": "Livestock", "value": round(ch4_emit, 2), "percent": round((ch4_emit/total)*100, 1)},
    ]

@app.get("/api/dataset/stats")
def get_dataset_stats():
    df = pipeline.data
    if df is None:
        return {}
        
    return {
        "total_samples": int(len(df)),
        "avg_emission": float(df['co2e_total'].mean()),
        "min_emission": float(df['co2e_total'].min()),
        "max_emission": float(df['co2e_total'].max())
    }

@app.post("/api/train-models")
def trigger_training(background_tasks: BackgroundTasks):
    background_tasks.add_task(pipeline.train_models)
    return {"message": "Training started in background"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)